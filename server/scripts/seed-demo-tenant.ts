/**
 * Seeds AzBioma with a fictional tenant ("AzPilot" by default): a registered tenant profile plus several weeks of
 * assessment history (KQL, Az, M365, Az Governance, RG Governance), Entra Spector snapshots and an automation log.
 * All data is generated, deterministic for a given --seed, and contains no real people, tenants or credentials.
 *
 *   cd server
 *   npx tsx scripts/seed-demo-tenant.ts                      # from a source checkout
 *   node scripts/seed-demo-tenant.standalone.js              # from a built install (no TypeScript needed)
 *   ... --export ../demo-data/azpilot                        # also write the latest data as JSON
 *
 * Stop the AzBioma server first: the tenant registry is a single file the running app also writes.
 */

import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { buildWorld, World } from './demo/world';
import { Rng, addDays, isoDate } from './demo/rng';
import { azureRun } from './demo/azure';
import { buildDirectory } from './demo/directory';
import { m365Run } from './demo/m365';
import { azGovRun, rgGovernanceRun } from './demo/governance';
import { entraSnapshots, Snapshot, SchemaEntry } from './demo/entra';

// ─── Arguments ────────────────────────────────────────────────────────────────

interface Args { name: string; weeks: number; seed: string; activate: boolean; force: boolean; exportDir: string | null; dryRun: boolean; help: boolean }

function parseArgs(argv: string[]): Args {
  const a: Args = { name: 'AzPilot', weeks: 8, seed: 'azpilot-demo-v1', activate: true, force: false, exportDir: null, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${k} needs a value`); return v; };
    if (k === '--name') a.name = next();
    else if (k === '--weeks') a.weeks = Math.max(2, Math.min(26, Number(next()) || 8));
    else if (k === '--seed') a.seed = next();
    else if (k === '--export') a.exportDir = next();
    else if (k === '--no-activate') a.activate = false;
    else if (k === '--force') a.force = true;
    else if (k === '--dry-run') a.dryRun = true;
    else if (k === '-h' || k === '--help') a.help = true;
    else throw new Error(`Unknown option ${k}`);
  }
  return a;
}

const HELP = `Seed a fictional tenant into AzBioma.

  --name <text>      Tenant name (default AzPilot)
  --weeks <n>        Weekly runs of history, 2-26 (default 8)
  --seed <text>      Different seed = a different but equally consistent tenant
  --export <dir>     Also write the latest data as JSON files (for fixtures / MCP work)
  --no-activate      Do not make the tenant the active one
  --force            Overwrite an existing tenant of that name even if it looks real
  --dry-run          Generate and report, but write nothing (use with --export to only export)
`;

// ─── What exists on disk ──────────────────────────────────────────────────────

const SERVER_DIR = path.resolve(__dirname, '..');
const ROOT = path.resolve(SERVER_DIR, '..');
const DATA_DIR = process.env.AZBIOMA_DATA_DIR ? path.resolve(process.env.AZBIOMA_DATA_DIR) : path.join(SERVER_DIR, 'data');

/**
 * Loads one of the app's own service modules. A built install ships it compiled in dist/services (plain JavaScript);
 * a source checkout has it in src/services (TypeScript, loadable only when running under tsx).
 */
function loadApp(name: string, optional = false): any {
  const candidates = [path.join(SERVER_DIR, 'dist', 'services', `${name}.js`), path.join(SERVER_DIR, 'src', 'services', `${name}.ts`)];
  const found = candidates.find(c => fs.existsSync(c) && (c.endsWith('.js') || !!(require as any).extensions?.['.ts']));
  if (!found) {
    if (optional) return null;
    throw new Error(`Cannot find the AzBioma module "${name}". Looked in:\n    ${candidates.join('\n    ')}\n` +
      `  Run this from AzBioma's server folder, e.g. "cd <install>\\server" then "node scripts\\seed-demo-tenant.standalone.js".`);
  }
  return require(found);
}

function listFiles(dir: string, ext: string): string[] {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith(ext)).sort() : [];
}
/** category (folder) → file names, for the report families that are organised in folders. */
function listCategorised(dir: string, ext: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!fs.existsSync(dir)) return map;
  for (const cat of fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory())) {
    for (const f of listFiles(path.join(dir, cat.name), ext)) map.set(f, cat.name);
  }
  return map;
}

// ─── Run model ────────────────────────────────────────────────────────────────

export type ReportType = 'az' | 'kql' | 'm365' | 'azgov' | 'governance';
export interface Run { type: ReportType; name: string; category: string; rows: any[] }

// Keep in sync with INACTIVE_STATUSES in server/src/services/db.ts: this is what the dashboard counts as "inactive".
const INACTIVE_STATUSES = new Set([
  'INACTIVE', 'DISABLED', 'STOPPED', 'DEALLOCATED', 'EMPTY', 'IDLE', 'ORPHANED', 'STALE', 'UNASSIGNED',
  'OVERSIZED', 'OVER-PROVISIONED', 'OVER-REDUNDANT', 'SCHEDULE CANDIDATE',
]);
const countInactive = (rows: any[]) => rows.filter(r => INACTIVE_STATUSES.has(String(r?.Status ?? r?.status ?? '').toUpperCase())).length;

// ─── Database ─────────────────────────────────────────────────────────────────

// Same schema as server/src/services/db.ts (initSchema). Created here so seeding works before the app ever opened the file.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS assessment_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, script_name TEXT NOT NULL, script_type TEXT NOT NULL DEFAULT 'az', category TEXT NOT NULL,
    run_date TEXT NOT NULL, run_timestamp TEXT NOT NULL, record_count INTEGER NOT NULL DEFAULT 0, inactive_count INTEGER NOT NULL DEFAULT 0,
    result_json TEXT NOT NULL, UNIQUE (script_name, run_date)
  );
  CREATE INDEX IF NOT EXISTS idx_runs_date ON assessment_runs (run_date);
  CREATE INDEX IF NOT EXISTS idx_runs_script ON assessment_runs (script_name);
  CREATE INDEX IF NOT EXISTS idx_runs_type ON assessment_runs (script_type);
  CREATE INDEX IF NOT EXISTS idx_runs_category ON assessment_runs (category);
  CREATE TABLE IF NOT EXISTS autorun_log (id INTEGER PRIMARY KEY AUTOINCREMENT, run_timestamp TEXT NOT NULL, status TEXT NOT NULL, details TEXT);
  CREATE TABLE IF NOT EXISTS entra_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT, taken_at TEXT NOT NULL, source TEXT NOT NULL, label TEXT,
    entry_count INTEGER NOT NULL DEFAULT 0, error_count INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS entra_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, snapshot_id INTEGER NOT NULL REFERENCES entra_snapshots (id) ON DELETE CASCADE,
    path TEXT NOT NULL, area TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok', error TEXT, record_count INTEGER NOT NULL DEFAULT 0,
    data_json TEXT, UNIQUE (snapshot_id, path)
  );
  CREATE INDEX IF NOT EXISTS idx_entra_snapshots_taken ON entra_snapshots (taken_at);
  CREATE TABLE IF NOT EXISTS entra_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

// ─── JSON export (fixtures / MCP work) ────────────────────────────────────────

function safeName(p: string) { return p.replace(/[^A-Za-z0-9._/-]/g, '_'); }
function writeJson(file: string, data: unknown) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8'); }

/**
 * Latest run of every report as one JSON file per report, the Entra snapshot in EntraExporter's folder layout
 * (so it can also be loaded with Entra Spector's "Import folder"), plus the run history and a manifest.
 */
function exportDataset(dir: string, world: World, weekly: Run[][], snapshots: Snapshot[]) {
  const latest = weekly[weekly.length - 1];
  const manifest: any[] = [];
  for (const r of latest) {
    const rel = `reports/${r.type}/${safeName(r.name.replace(/\.(kql|ps1)$/i, ''))}.json`;
    writeJson(path.join(dir, rel), r.rows);
    manifest.push({ type: r.type, name: r.name, category: r.category, file: rel, rows: r.rows.length, inactive: countInactive(r.rows), columns: r.rows[0] ? Object.keys(r.rows[0]) : [] });
  }
  const history = weekly[0].map((_, i) => i).length && Object.fromEntries(latest.map(r => [`${r.type}:${r.name}`,
    weekly.map((runs, w) => ({ runDate: isoDate(world.runDates[w]), rows: runs.find(x => x.type === r.type && x.name === r.name)?.rows.length ?? 0 }))]));
  writeJson(path.join(dir, 'history.json'), history);
  writeJson(path.join(dir, 'manifest.json'), manifest);
  writeJson(path.join(dir, 'tenant.json'), {
    name: world.tenantName, tenantId: world.tenantId, domain: world.domain, generated: 'synthetic — no real tenant, person or credential',
    subscriptions: world.subs.map(s => ({ id: s.id, name: s.name })), resourceGroups: world.rgs.length, members: world.members.length, guests: world.guests.length,
    runDates: world.runDates.map(isoDate),
  });
  let entraFiles = 0;
  const snap = snapshots[snapshots.length - 1];
  if (snap) for (const e of snap.entries) if (e.status === 'ok') { writeJson(path.join(dir, 'entra', safeName(e.path) + '.json'), e.data); entraFiles++; }
  console.log(`\nExported ${manifest.length} reports${entraFiles ? ` and ${entraFiles} Entra source files` : ''} to ${path.relative(process.cwd(), dir) || '.'}`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return; }

  const now = new Date();
  const world = buildWorld({ weeks: args.weeks, now, seed: args.seed, tenantName: args.name });
  const ctx = { world, weeks: args.weeks };
  const dir = buildDirectory(world);

  // What the installed AzBioma actually ships, so generated data always lines up with real report names and categories.
  if (!fs.existsSync(path.join(ROOT, 'KQLScripts')) && !fs.existsSync(path.join(ROOT, 'AzScripts'))) {
    throw new Error(`Cannot find the KQLScripts / AzScripts folders next to the server folder (looked in ${ROOT}). Run this from <install>\\server.`);
  }
  const kqlCats = listCategorised(path.join(ROOT, 'KQLScripts'), '.kql');
  const azFiles = listFiles(path.join(ROOT, 'AzScripts'), '.ps1').filter(f => /^Az-Report/i.test(f));
  const m365Cats = listCategorised(path.join(ROOT, 'M365Scripts'), '.ps1');
  const govCats = listCategorised(path.join(ROOT, 'AzGovScripts'), '.kql');
  const warnings: string[] = [];

  // ── Generate every week ──
  const weekly: Run[][] = world.runDates.map((_, w) => {
    const runs: Run[] = [];
    const az = azureRun(ctx, w);
    for (const [name, rows] of Object.entries(az.kql)) {
      const cat = kqlCats.get(name);
      if (!cat) { if (w === 0) warnings.push(`KQL query ${name} is not in KQLScripts/ — skipped`); continue; }
      runs.push({ type: 'kql', name, category: cat, rows });
    }
    for (const [name, rows] of Object.entries(az.az)) {
      if (!azFiles.includes(name)) { if (w === 0) warnings.push(`Az script ${name} is not in AzScripts/ — skipped`); continue; }
      runs.push({ type: 'az', name, category: 'az', rows });
    }
    for (const [name, rows] of Object.entries(m365Run(world, dir, w))) {
      const cat = m365Cats.get(name);
      if (!cat) { if (w === 0) warnings.push(`M365 script ${name} is not in M365Scripts/ — skipped`); continue; }
      runs.push({ type: 'm365', name, category: cat, rows });
    }
    for (const [name, rows] of Object.entries(azGovRun(world, dir, w))) {
      const cat = govCats.get(name);
      if (!cat) { if (w === 0) warnings.push(`Az Governance report ${name} is not in AzGovScripts/ — skipped`); continue; }
      runs.push({ type: 'azgov', name, category: cat, rows });
    }
    runs.push({ type: 'governance', name: 'Governance-ResourceGroups', category: 'governance', rows: rgGovernanceRun(world, dir, w) });
    return runs;
  });

  // Reports that exist on disk but produced no data in the latest run
  const have = new Set(weekly[weekly.length - 1].map(r => `${r.type}:${r.name}`));
  for (const [file] of kqlCats) if (!have.has(`kql:${file}`)) warnings.push(`KQL query ${file} produced no rows in the latest run (ok if nothing is wasted there)`);
  for (const f of azFiles) if (!have.has(`az:${f}`)) warnings.push(`Az script ${f} has no demo generator`);
  for (const [f] of m365Cats) if (!have.has(`m365:${f}`)) warnings.push(`M365 script ${f} has no demo generator`);
  for (const [f] of govCats) if (!have.has(`azgov:${f}`)) warnings.push(`Az Governance report ${f} has no demo generator`);

  // Entra Spector snapshots: only when this install has Entra Spector (its schema file), one per weekly automation run.
  let snapshots: Snapshot[] = [];
  try {
    const schemaModule = loadApp('entraSchema', true);
    if (!schemaModule) throw new Error('missing');
    snapshots = entraSnapshots(world, dir, schemaModule.ENTRA_SCHEMA as SchemaEntry[], args.weeks);
  } catch {
    warnings.push('This install has no Entra Spector, so Entra snapshots are skipped (everything else is seeded)');
  }

  // ── Summary ──
  const latest = weekly[weekly.length - 1];
  console.log(`\nTenant "${world.tenantName}"  ${world.tenantId}  ${world.domain}`);
  console.log(`Subscriptions: ${world.subs.map(s => s.name).join(', ')}   Resource groups: ${world.rgs.length}   People: ${world.members.length} members + ${world.guests.length} guests`);
  console.log(`History: ${world.runDates.length} weekly runs, ${isoDate(world.runDates[0])} → ${isoDate(world.latest)}`);
  const byType = new Map<string, { reports: number; rows: number }>();
  for (const r of latest) { const e = byType.get(r.type) ?? { reports: 0, rows: 0 }; e.reports++; e.rows += r.rows.length; byType.set(r.type, e); }
  for (const [t, e] of byType) console.log(`  ${t.padEnd(10)} ${String(e.reports).padStart(3)} reports  ${String(e.rows).padStart(5)} rows (latest run)`);
  if (snapshots.length) {
    const last = snapshots[snapshots.length - 1];
    console.log(`  entra      ${String(snapshots.length).padStart(3)} snapshots  ${last.entries.filter(e => e.status === 'ok').length} sources ok, ${last.entries.filter(e => e.status === 'error').length} unavailable (latest)`);
  }
  for (const w of warnings) console.log(`  ! ${w}`);

  if (args.exportDir) exportDataset(path.resolve(args.exportDir), world, weekly, snapshots);

  if (args.dryRun) { console.log('\nDry run: nothing written to the database.'); return; }

  // ── Registry + database ──
  const store = loadApp('settingsStore');
  const { createTenant, getAllTenants, setActiveTenant, getSettings, saveSettings, getAutorunSettings, saveAutorunSettings } = store;
  if (typeof createTenant !== 'function') {
    throw new Error('This AzBioma build has no multi-tenant support (no tenant switcher in the top bar), so a second tenant cannot be registered. ' +
      'Use a newer build, or seed an empty install and accept that the data lands in the single default tenant.');
  }
  const { runWithTenant } = loadApp('tenantContext');

  let profile = getAllTenants().find((t: any) => t.name.toLowerCase() === args.name.toLowerCase());
  if (profile) {
    const looksReal = !!(profile.settings.clientId || profile.settings.clientSecret || profile.settings.certificatePath);
    const dbPath = path.join(DATA_DIR, profile.dbFile);
    const hasData = fs.existsSync(dbPath) && fs.statSync(dbPath).size > 100_000;
    if ((looksReal || hasData) && !args.force) {
      throw new Error(`A tenant named "${args.name}" already exists and ${looksReal ? 'has credentials configured' : 'already holds data'}. ` +
        `Pick another name with --name, or re-run with --force to overwrite its data.`);
    }
  } else {
    profile = createTenant(args.name);
  }

  runWithTenant(profile.key, () => {
    // No client id / secret on purpose: the tenant shows as "not configured", so nothing can try to reach a real tenant with fake IDs.
    saveSettings({ ...getSettings(), tenantId: world.tenantId, exchangeOrganization: world.domain });
    saveAutorunSettings({
      ...getAutorunSettings(),
      enabled: false, schedule: '0 6 * * 1', runKql: true, runM365: true, runAz: true, runAzGov: true, runEntra: true,
    });
  });
  if (args.activate) setActiveTenant(profile.key);

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const dbFile = path.join(DATA_DIR, profile.dbFile);
  const db = new Database(dbFile);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  db.pragma('user_version = 1');
  db.exec('DELETE FROM assessment_runs; DELETE FROM autorun_log; DELETE FROM entra_entries; DELETE FROM entra_snapshots; DELETE FROM entra_settings;');

  const insertRun = db.prepare(`INSERT OR REPLACE INTO assessment_runs
    (script_name, script_type, category, run_date, run_timestamp, record_count, inactive_count, result_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const log = db.prepare('INSERT INTO autorun_log (run_timestamp, status, details) VALUES (?, ?, ?)');

  const insertSnapshot = db.prepare('INSERT INTO entra_snapshots (taken_at, source, label, entry_count, error_count) VALUES (?, ?, ?, ?, ?)');
  const insertEntry = db.prepare('INSERT INTO entra_entries (snapshot_id, path, area, status, error, record_count, data_json) VALUES (?, ?, ?, ?, ?, ?, ?)');

  const stamp = new Rng(`${args.seed}|timestamps`);
  db.transaction(() => {
    weekly.forEach((runs, w) => {
      const day = isoDate(world.runDates[w]);
      let t = world.runDates[w].getTime() + 6 * 3_600_000 + stamp.int(0, 40) * 1000;   // scheduled for 06:00 UTC on Mondays
      log.run(new Date(t).toISOString(), 'started', 'schedule: 0 6 * * 1');
      let findings = 0;
      for (const r of runs) {
        t += (r.type === 'kql' ? stamp.int(4, 22) : r.type === 'm365' ? stamp.int(18, 150) : r.type === 'az' ? stamp.int(30, 260) : stamp.int(4, 18)) * 1000;
        insertRun.run(r.name, r.type, r.category, day, new Date(t).toISOString(), r.rows.length, countInactive(r.rows), JSON.stringify(r.rows));
        if (r.type !== 'governance') findings += r.rows.length;
      }

      // Entra Spector runs last, as in the real automation, and its outcome goes into the log line
      let entraNote = '';
      const snap = snapshots.find(sn => sn.week === w);
      if (snap) {
        t += stamp.int(25, 70) * 1000;
        const failed = snap.entries.filter(e => e.status === 'error').length;
        const snapshotId = Number(insertSnapshot.run(new Date(t).toISOString(), 'graph', null, snap.entries.length, failed).lastInsertRowid);
        for (const e of snap.entries) {
          const count = Array.isArray(e.data) ? e.data.length : e.data ? 1 : 0;
          insertEntry.run(snapshotId, e.path, e.area, e.status, e.error, count, e.data === null ? null : JSON.stringify(e.data));
        }
        entraNote = `; Entra Spector snapshot of ${snap.entries.length - failed} source(s)${failed ? `, ${failed} unavailable` : ''}`;
      }
      t += stamp.int(2, 9) * 1000;
      // One run in the history hit a transient failure, so the log is not a wall of identical lines
      const hiccup = w === Math.min(2, weekly.length - 2);
      log.run(new Date(t).toISOString(), hiccup ? 'completed_with_errors' : 'completed', `${findings} findings across all assessments, ${hiccup ? 1 : 0} error(s)${entraNote}`);
    });
  })();

  const total = db.prepare('SELECT COUNT(*) AS n, SUM(record_count) AS rows FROM assessment_runs').get() as { n: number; rows: number };
  db.close();
  console.log(`\nWrote ${total.n} report runs (${total.rows} rows) and ${snapshots.length} Entra snapshot(s) to ${path.relative(process.cwd(), dbFile)}`);
  console.log(`Tenant "${profile.name}" ${args.activate ? 'is now the active tenant' : 'registered (not activated)'}. Start AzBioma and pick it in the tenant switcher.`);
}

try { main(); } catch (err: any) { console.error(`\nSeed failed: ${err.message}`); process.exit(1); }

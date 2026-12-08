/**
 * Produces the data files for the static demo site.
 *
 * It seeds a throw-away AzPilot database (never touching real data: AZBIOMA_DATA_DIR points at a temp folder), starts
 * the real server against it, saves every response the web app reads, and writes the flattened Entra rows. The web app
 * built in demo mode answers all its "API calls" from these files, so the hosted demo needs no server at all.
 *
 *   cd server
 *   npm run export:demo                         # writes ../client/public-demo/demo-data
 *   npm run export:demo -- --out ./some/folder  # elsewhere
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import net from 'net';
import crypto from 'crypto';
import { spawn, spawnSync, ChildProcess } from 'child_process';
import Database from 'better-sqlite3';
import { flattenEntry, SettingRow } from '../src/services/entraFlatten';

const SERVER_DIR = path.resolve(__dirname, '..');

function parseArgs(argv: string[]) {
  const a = { out: path.resolve(SERVER_DIR, '../client/public-demo/demo-data'), weeks: '8', name: 'AzPilot', seed: '', keep: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${k} needs a value`); return v; };
    if (k === '--out') a.out = path.resolve(next());
    else if (k === '--weeks') a.weeks = next();
    else if (k === '--name') a.name = next();
    else if (k === '--seed') a.seed = next();
    else if (k === '--keep') a.keep = true;
    else throw new Error(`Unknown option ${k}`);
  }
  return a;
}

/** Runs a TypeScript entry point with the same loader this script was started with (tsx). */
function nodeArgs(entry: string, extra: string[] = []): string[] {
  return [...process.execArgv, entry, ...extra];
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'azbioma-demo-'));
  // A random key: the temp registry holds no credentials, but nothing here should ever share a key with a real install.
  const env = { ...process.env, AZBIOMA_DATA_DIR: tmp, SETTINGS_KEY: crypto.randomBytes(24).toString('hex') };
  let server: ChildProcess | null = null;

  try {
    // 1) Seed the fictional tenant into the temp folder
    console.log(`Seeding "${args.name}" into a temporary database (${tmp}) …`);
    const seedArgs = ['--name', args.name, '--weeks', args.weeks, ...(args.seed ? ['--seed', args.seed] : [])];
    const seed = spawnSync(process.execPath, nodeArgs(path.join('scripts', 'seed-demo-tenant.ts'), seedArgs), { cwd: SERVER_DIR, env, encoding: 'utf8' });
    if (seed.status !== 0) throw new Error(`Seeding failed:\n${seed.stdout}\n${seed.stderr}`);

    // 2) Start the real server on a free port
    const port = await freePort();
    console.log(`Starting the AzBioma server on port ${port} …`);
    server = spawn(process.execPath, nodeArgs(path.join('src', 'index.ts')), { cwd: SERVER_DIR, env: { ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    server.stdout?.on('data', d => { log += d; });
    server.stderr?.on('data', d => { log += d; });
    const base = `http://127.0.0.1:${port}/api`;

    for (let i = 0; ; i++) {
      try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* not up yet */ }
      if (i > 120) throw new Error(`Server did not start:\n${log}`);
      await sleep(250);
    }

    const get = async (p: string) => {
      const res = await fetch(`${base}${p}`);
      if (!res.ok) throw new Error(`GET ${p} → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return res.json() as Promise<any>;
    };
    const post = async (p: string, body: unknown) => {
      const res = await fetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(`POST ${p} → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return res.json() as Promise<any>;
    };

    // 3) Save every response the web app reads
    fs.rmSync(args.out, { recursive: true, force: true });
    fs.mkdirSync(args.out, { recursive: true });
    const files: Record<string, unknown> = {};
    const save = (name: string, data: unknown) => { files[name] = data; fs.writeFileSync(path.join(args.out, `${name}.json`), JSON.stringify(data)); };

    const tenants = await get('/tenants');
    save('tenants', { ...tenants, tenants: tenants.tenants.filter((t: any) => t.name === args.name) });
    save('settings', await get('/settings'));
    save('settings-autorun', await get('/settings/autorun'));
    save('kql-all', await get('/kql/all'));
    save('azscripts-scripts', await get('/azscripts/scripts'));
    save('m365-scripts', await get('/m365/scripts'));
    save('azgov-reports', await get('/azgov/reports'));
    save('azscripts-dashboard-bars', await get('/azscripts/dashboard-bars'));
    save('azscripts-run-totals', await get('/azscripts/run-totals'));
    save('m365-dashboard-bars', await get('/m365/dashboard-bars'));
    save('dashboard-report-history', await get('/dashboard/report-history'));
    save('governance-latest', await get('/governance/latest'));
    save('autorun-status', await get('/autorun/status'));
    save('autorun-log', await get('/autorun/log'));
    save('autorun-variables', await get('/autorun/variables'));
    save('autorun-email-reports', await get('/autorun/email-reports'));
    save('autorun-preview', await post('/autorun/preview', {}));
    save('docs-setup-guide', await get('/docs/setup-guide'));

    // Latest results for every report, whichever family asks: the pages pass a list of names and the demo filters this map.
    const bars = [...(await get('/azscripts/dashboard-bars')), ...(await get('/m365/dashboard-bars'))];
    const names: string[] = [...new Set<string>(bars.map((b: any) => b.scriptName))];
    const allNames = names.concat(['Governance-ResourceGroups']);
    // All three endpoints read the same table, so one file serves every family.
    save('latest-runs', await get(`/azscripts/latest-runs?scripts=${encodeURIComponent(allNames.join(','))}`));

    // Subscriptions come from Azure in a real install; here they are the ones that appear in the RG Governance data.
    const gov = (files['governance-latest'] as any)?.data ?? [];
    const subs = [...new Map<string, string>(gov.map((r: any) => [r.SubscriptionId, r.SubscriptionName])).entries()]
      .map(([subscriptionId, displayName]) => ({ subscriptionId, displayName, state: 'Enabled' }));
    save('subscriptions', subs);

    // Entra Spector
    const snapshots = await get('/entra/snapshots');
    save('entra-snapshots', snapshots);
    save('entra-schema', await get('/entra/schema'));
    save('entra-config', await get('/entra/config'));
    save('entra-run-status', await get('/entra/run/status'));
    for (const s of snapshots) save(`entra-entries-${s.id}`, await get(`/entra/snapshots/${s.id}/entries`));

    // Flattened rows for every snapshot, read straight from the temp database (the API caps results, the demo needs them all).
    // Strings repeat heavily between snapshots, so they are stored once in a table and rows hold indexes into it.
    const dbFile = fs.readdirSync(tmp).find(f => /^azbioma-.*\.db$/.test(f) && f !== 'azbioma.db');
    if (!dbFile) throw new Error('Could not find the seeded tenant database');
    const db = new Database(path.join(tmp, dbFile), { readonly: true });
    const table: string[] = [];
    const index = new Map<string, number>();
    const idx = (s: string) => { let i = index.get(s); if (i === undefined) { i = table.length; table.push(s); index.set(s, i); } return i; };
    const rowsBySnapshot: Record<number, number[][]> = {};
    for (const s of snapshots) {
      const entries = db.prepare(`SELECT path, area, data_json FROM entra_entries WHERE snapshot_id = ? AND status = 'ok' AND data_json IS NOT NULL ORDER BY area, path`).all(s.id) as Array<{ path: string; area: string; data_json: string }>;
      const rows: SettingRow[] = entries.flatMap(e => flattenEntry(e.area, e.path, JSON.parse(e.data_json)));
      rowsBySnapshot[s.id] = rows.map(r => [idx(r.area), idx(r.source), idx(r.object), idx(r.objectId), idx(r.setting), idx(r.value)]);
    }
    db.close();
    save('entra-rows', { strings: table, snapshots: rowsBySnapshot });

    // Safety net: a demo must never ship a credential, whatever the seed did.
    const blob = Object.values(files).map(v => JSON.stringify(v)).join('\n');
    if (/"clientSecret"\s*:\s*"[^"]+"/.test(blob) || /"smtpPassword"\s*:\s*"[^"]+"/.test(blob)) throw new Error('A credential-looking value was found in the export — refusing to write the demo data.');

    fs.writeFileSync(path.join(args.out, 'manifest.json'), JSON.stringify({
      generatedAt: new Date().toISOString(), tenant: args.name, files: Object.keys(files).sort(), entraSnapshots: snapshots.length,
    }));
    const bytes = fs.readdirSync(args.out).reduce((n, f) => n + fs.statSync(path.join(args.out, f)).size, 0);
    console.log(`\nWrote ${Object.keys(files).length} data files (${(bytes / 1024 / 1024).toFixed(1)} MB) to ${path.relative(process.cwd(), args.out) || '.'}`);
  } finally {
    server?.kill();
    if (!args.keep) fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch(err => { console.error(`\nExport failed: ${err.message}`); process.exit(1); });

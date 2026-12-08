import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { getCurrentTenant } from './settingsStore';

// AZBIOMA_DATA_DIR relocates the databases (and the tenant registry, see settingsStore). Unset = server/data as always.
const DATA_DIR = process.env.AZBIOMA_DATA_DIR ? path.resolve(process.env.AZBIOMA_DATA_DIR) : path.resolve(__dirname, '../../data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// One SQLite database per tenant, opened on first use and kept open.
// Every function below resolves the database for the tenant bound to the
// current request / job, so reports never mix between tenants.
const connections = new Map<string, Database.Database>();

function openDatabase(file: string): Database.Database {
  const conn = new Database(path.join(DATA_DIR, file));
  conn.pragma('journal_mode = WAL');
  conn.pragma('foreign_keys = ON');
  initSchema(conn);
  return conn;
}

function getDb(): Database.Database {
  const file = getCurrentTenant().dbFile;
  let conn = connections.get(file);
  if (!conn) {
    conn = openDatabase(file);
    connections.set(file, conn);
  }
  return conn;
}

function initSchema(db: Database.Database): void {
db.exec(`
  CREATE TABLE IF NOT EXISTS assessment_runs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    script_name   TEXT    NOT NULL,
    script_type   TEXT    NOT NULL DEFAULT 'az',
    category      TEXT    NOT NULL,
    run_date      TEXT    NOT NULL,
    run_timestamp TEXT    NOT NULL,
    record_count  INTEGER NOT NULL DEFAULT 0,
    inactive_count INTEGER NOT NULL DEFAULT 0,
    result_json   TEXT    NOT NULL,
    UNIQUE (script_name, run_date)
  );

  CREATE INDEX IF NOT EXISTS idx_runs_date     ON assessment_runs (run_date);
  CREATE INDEX IF NOT EXISTS idx_runs_script   ON assessment_runs (script_name);
  CREATE INDEX IF NOT EXISTS idx_runs_type     ON assessment_runs (script_type);
  CREATE INDEX IF NOT EXISTS idx_runs_category ON assessment_runs (category);

  CREATE TABLE IF NOT EXISTS autorun_log (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    run_timestamp TEXT    NOT NULL,
    status        TEXT    NOT NULL,
    details       TEXT
  );

  CREATE TABLE IF NOT EXISTS entra_snapshots (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    taken_at      TEXT    NOT NULL,
    source        TEXT    NOT NULL,
    label         TEXT,
    entry_count   INTEGER NOT NULL DEFAULT 0,
    error_count   INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS entra_entries (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_id   INTEGER NOT NULL REFERENCES entra_snapshots (id) ON DELETE CASCADE,
    path          TEXT    NOT NULL,
    area          TEXT    NOT NULL,
    status        TEXT    NOT NULL DEFAULT 'ok',
    error         TEXT,
    record_count  INTEGER NOT NULL DEFAULT 0,
    data_json     TEXT,
    UNIQUE (snapshot_id, path)
  );

  CREATE INDEX IF NOT EXISTS idx_entra_snapshots_taken ON entra_snapshots (taken_at);

  CREATE TABLE IF NOT EXISTS entra_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

  // v1: the "Get-" prefix was dropped from M365 script file names. History is stored
  // under the script name, so rename it too or every renamed script would lose its
  // history and "last run". Guarded by user_version so it runs once per database — a
  // script added later that is genuinely named Get-… is left alone.
  if ((db.pragma('user_version', { simple: true }) as number) < 1) {
    db.exec(`UPDATE OR IGNORE assessment_runs SET script_name = substr(script_name, 5)
             WHERE script_type = 'm365' AND script_name LIKE 'Get-%'`);
    db.pragma('user_version = 1');
  }
}

const INACTIVE_STATUSES = new Set([
  'INACTIVE', 'DISABLED', 'STOPPED', 'DEALLOCATED',
  'EMPTY', 'IDLE', 'ORPHANED', 'STALE', 'UNASSIGNED',
  'OVERSIZED', 'OVER-PROVISIONED', 'OVER-REDUNDANT', 'SCHEDULE CANDIDATE',
]);

function countInactive(data: any[]): number {
  return data.filter(r => INACTIVE_STATUSES.has(String(r.Status ?? r.status ?? '').toUpperCase())).length;
}

export function saveAssessmentRun(
  scriptName: string,
  scriptType: 'az' | 'kql' | 'm365' | 'governance' | 'azgov',
  category: string,
  data: Record<string, any>[]
): void {
  const today     = new Date().toISOString().slice(0, 10);
  const timestamp = new Date().toISOString();
  const inactive  = countInactive(data);

  getDb().prepare(`
    INSERT OR REPLACE INTO assessment_runs
      (script_name, script_type, category, run_date, run_timestamp, record_count, inactive_count, result_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(scriptName, scriptType, category, today, timestamp, data.length, inactive, JSON.stringify(data));
}

export function getLatestRuns(
  scriptNames: string[]
): Record<string, { runDate: string; runTimestamp: string; recordCount: number; inactiveCount: number; data: any[] }> {
  const out: Record<string, { runDate: string; runTimestamp: string; recordCount: number; inactiveCount: number; data: any[] }> = {};
  const stmt = getDb().prepare(`
    SELECT run_date, run_timestamp, record_count, inactive_count, result_json
    FROM assessment_runs
    WHERE script_name = ?
    ORDER BY run_date DESC
    LIMIT 1
  `);

  for (const name of scriptNames) {
    const row = stmt.get(name) as
      | { run_date: string; run_timestamp: string; record_count: number; inactive_count: number; result_json: string }
      | undefined;
    if (!row) continue;

    let data: any[] = [];
    try {
      const parsed = JSON.parse(row.result_json);
      data = Array.isArray(parsed) ? parsed : [parsed];
    } catch { /* ignore */ }

    out[name] = {
      runDate: row.run_date,
      runTimestamp: row.run_timestamp,
      recordCount: row.record_count,
      inactiveCount: row.inactive_count,
      data,
    };
  }
  return out;
}

export interface DashboardBar {
  scriptName: string;
  category: string;
  scriptType: string;
  total: number;
  inactive: number;
  runDate: string;
}

export function getDashboardBars(): DashboardBar[] {
  const rows = getDb().prepare(`
    SELECT script_name, script_type, category, run_date, record_count, inactive_count
    FROM assessment_runs
    WHERE run_date = (
      SELECT MAX(run_date) FROM assessment_runs ar2 WHERE ar2.script_name = assessment_runs.script_name
    )
    ORDER BY script_type, category, script_name
  `).all() as Array<{
    script_name: string; script_type: string; category: string;
    run_date: string; record_count: number; inactive_count: number;
  }>;

  return rows.map(r => ({
    scriptName: r.script_name,
    category: r.category,
    scriptType: r.script_type,
    total: r.record_count,
    inactive: r.inactive_count,
    runDate: r.run_date,
  }));
}

/** Latest run per script (az + kql), with parsed row data (for cost estimation). */
export function getLatestAzRuns(): Array<{ scriptName: string; data: any[] }> {
  const rows = getDb().prepare(`
    SELECT script_name, result_json
    FROM assessment_runs
    WHERE run_date = (
      SELECT MAX(run_date) FROM assessment_runs ar2 WHERE ar2.script_name = assessment_runs.script_name
    )
  `).all() as Array<{ script_name: string; result_json: string }>;

  return rows.map(r => {
    let data: any[] = [];
    try {
      const parsed = JSON.parse(r.result_json);
      data = Array.isArray(parsed) ? parsed : [parsed];
    } catch { /* ignore */ }
    return { scriptName: r.script_name, data };
  });
}

export function getAllLatestData(): any[] {
  const rows = getDb().prepare(`
    SELECT result_json
    FROM assessment_runs
    WHERE run_date = (
      SELECT MAX(run_date) FROM assessment_runs ar2 WHERE ar2.script_name = assessment_runs.script_name
    )
  `).all() as Array<{ result_json: string }>;

  const combined: any[] = [];
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.result_json);
      if (Array.isArray(parsed)) combined.push(...parsed);
    } catch { /* ignore */ }
  }
  return combined;
}

export function getRunHistory(scriptName: string): Array<{ runDate: string; recordCount: number }> {
  const rows = getDb().prepare(`
    SELECT run_date, record_count
    FROM assessment_runs
    WHERE script_name = ?
    ORDER BY run_date ASC
  `).all(scriptName) as Array<{ run_date: string; record_count: number }>;

  return rows.map(r => ({ runDate: r.run_date, recordCount: r.record_count }));
}

/** Total record counts per run date for the trend chart (last N run dates). */
export function getRunTotalsHistory(limit = 20): Array<{ runDate: string; azTotal: number; kqlTotal: number; m365Total: number }> {
  const rows = getDb().prepare(`
    SELECT run_date, script_type, SUM(record_count) AS total
    FROM assessment_runs
    WHERE script_type IN ('az', 'kql', 'm365')
    GROUP BY run_date, script_type
    ORDER BY run_date DESC
  `).all() as Array<{ run_date: string; script_type: string; total: number }>;

  const byDate = new Map<string, { azTotal: number; kqlTotal: number; m365Total: number }>();
  for (const r of rows) {
    if (!byDate.has(r.run_date)) {
      if (byDate.size >= limit) continue; // rows are date-desc; keep newest N dates
      byDate.set(r.run_date, { azTotal: 0, kqlTotal: 0, m365Total: 0 });
    }
    const e = byDate.get(r.run_date)!;
    if (r.script_type === 'az') e.azTotal += r.total;
    else if (r.script_type === 'm365') e.m365Total += r.total;
    else e.kqlTotal += r.total;
  }

  return [...byDate.entries()]
    .map(([runDate, t]) => ({ runDate, ...t }))
    .sort((a, b) => a.runDate.localeCompare(b.runDate));
}

export interface ReportHistory {
  name: string;          // script name as stored (file name)
  category: string;
  /** Items found by the most recent run — the number shown next to the name in selectors. */
  current: number;
  lastRunDate: string;
  /** Item count per run date, oldest first (newest N runs). */
  history: Array<{ runDate: string; count: number }>;
}

/** Per-report run history for one assessment type ('kql' | 'm365' | 'az' | 'azgov'). */
export function getReportHistory(scriptType: string, limit = 20): ReportHistory[] {
  const rows = getDb().prepare(`
    SELECT script_name, category, run_date, record_count
    FROM assessment_runs
    WHERE script_type = ?
    ORDER BY script_name, run_date DESC
  `).all(scriptType) as Array<{ script_name: string; category: string; run_date: string; record_count: number }>;

  const byName = new Map<string, ReportHistory>();
  for (const r of rows) {
    let entry = byName.get(r.script_name);
    if (!entry) {
      // first row per script is its newest run (date DESC)
      entry = { name: r.script_name, category: r.category, current: r.record_count, lastRunDate: r.run_date, history: [] };
      byName.set(r.script_name, entry);
    }
    if (entry.history.length < limit) entry.history.push({ runDate: r.run_date, count: r.record_count });
  }
  for (const e of byName.values()) e.history.reverse();
  return [...byName.values()];
}

export function logAutorun(status: string, details?: string): void {
  getDb().prepare(`
    INSERT INTO autorun_log (run_timestamp, status, details) VALUES (?, ?, ?)
  `).run(new Date().toISOString(), status, details || null);
}

export function getAutorunLog(limit = 20): Array<{ id: number; runTimestamp: string; status: string; details: string | null }> {
  return (getDb().prepare(`
    SELECT id, run_timestamp, status, details FROM autorun_log ORDER BY id DESC LIMIT ?
  `).all(limit) as any[]).map(r => ({
    id: r.id,
    runTimestamp: r.run_timestamp,
    status: r.status,
    details: r.details,
  }));
}


// ─── Entra configuration snapshots ────────────────────────────────────────────

export interface EntraSnapshot {
  id: number;
  takenAt: string;
  source: 'graph' | 'import';
  label: string | null;
  entryCount: number;
  errorCount: number;
}

export interface EntraEntryRecord {
  path: string;
  area: string;
  status: 'ok' | 'error';
  error: string | null;
  data: any;
}

export function saveEntraSnapshot(
  source: EntraSnapshot['source'],
  takenAt: string,
  label: string | null,
  entries: EntraEntryRecord[],
): number {
  const db = getDb();
  const errorCount = entries.filter(e => e.status === 'error').length;
  const insertEntry = db.prepare(`
    INSERT INTO entra_entries (snapshot_id, path, area, status, error, record_count, data_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (snapshot_id, path) DO UPDATE SET
      area = excluded.area, status = excluded.status, error = excluded.error,
      record_count = excluded.record_count, data_json = excluded.data_json
  `);

  return db.transaction(() => {
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO entra_snapshots (taken_at, source, label, entry_count, error_count)
      VALUES (?, ?, ?, ?, ?)
    `).run(takenAt, source, label, entries.length, errorCount);
    const id = Number(lastInsertRowid);
    for (const e of entries) {
      const count = Array.isArray(e.data) ? e.data.length : e.data ? 1 : 0;
      insertEntry.run(id, e.path, e.area, e.status, e.error, count, e.data === null || e.data === undefined ? null : JSON.stringify(e.data));
    }
    return id;
  })();
}

export function listEntraSnapshots(): EntraSnapshot[] {
  return (getDb().prepare(`
    SELECT id, taken_at, source, label, entry_count, error_count
    FROM entra_snapshots ORDER BY taken_at DESC, id DESC
  `).all() as any[]).map(r => ({
    id: r.id, takenAt: r.taken_at, source: r.source, label: r.label,
    entryCount: r.entry_count, errorCount: r.error_count,
  }));
}

export function getEntraSnapshot(id: number): EntraSnapshot | undefined {
  return listEntraSnapshots().find(s => s.id === id);
}

export function deleteEntraSnapshot(id: number): boolean {
  return getDb().prepare('DELETE FROM entra_snapshots WHERE id = ?').run(id).changes > 0;
}

export function getEntraEntries(snapshotId: number, path?: string): EntraEntryRecord[] {
  const db = getDb();
  const rows = (path
    ? db.prepare('SELECT path, area, status, error, data_json FROM entra_entries WHERE snapshot_id = ? AND path = ?').all(snapshotId, path)
    : db.prepare('SELECT path, area, status, error, data_json FROM entra_entries WHERE snapshot_id = ? ORDER BY area, path').all(snapshotId)
  ) as any[];
  return rows.map(r => {
    let data: any = null;
    try { data = r.data_json ? JSON.parse(r.data_json) : null; } catch { /* leave null */ }
    return { path: r.path, area: r.area, status: r.status, error: r.error, data };
  });
}

export function getEntraEntrySummaries(snapshotId: number): Array<{ path: string; area: string; status: string; error: string | null; recordCount: number }> {
  return (getDb().prepare(`
    SELECT path, area, status, error, record_count FROM entra_entries WHERE snapshot_id = ? ORDER BY area, path
  `).all(snapshotId) as any[]).map(r => ({
    path: r.path, area: r.area, status: r.status, error: r.error, recordCount: r.record_count,
  }));
}


/** Source paths this tenant chose to snapshot, or null when it never saved a choice (use the default). */
export function getEntraSelection(): string[] | null {
  const row = getDb().prepare("SELECT value FROM entra_settings WHERE key = 'selection'").get() as { value: string } | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed.map(String) : null;
  } catch { return null; }
}

export function saveEntraSelection(paths: string[]): void {
  getDb().prepare(`
    INSERT INTO entra_settings (key, value) VALUES ('selection', ?)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value
  `).run(JSON.stringify(paths));
}

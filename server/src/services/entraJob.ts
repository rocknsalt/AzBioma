import { runEntraExport, ExportProgress } from './entraExporter';
import { ENTRA_SCHEMA, DEFAULT_SELECTION } from './entraSchema';
import { getEntraSelection, saveEntraSnapshot } from './db';
import { getSettings, getCurrentTenant } from './settingsStore';

export interface ExportJob {
  running: boolean;
  stopRequested: boolean;
  startedAt: string | null;
  progress: ExportProgress;
  error: string | null;
  snapshotId: number | null;
  sourcesOk: number;
  sourcesFailed: number;
}

/** Carries the HTTP status the route should answer with. */
export class EntraExportError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

// One export job per tenant: tenant A's export neither blocks tenant B's nor reports into it.
const jobs = new Map<string, ExportJob>();

export function getJob(): ExportJob {
  const key = getCurrentTenant().key;
  let job = jobs.get(key);
  if (!job) {
    job = {
      running: false, stopRequested: false, startedAt: null,
      progress: { done: 0, total: 0, current: '' }, error: null, snapshotId: null,
      sourcesOk: 0, sourcesFailed: 0,
    };
    jobs.set(key, job);
  }
  return job;
}

const KNOWN_PATHS = new Set(ENTRA_SCHEMA.map(e => e.path));

/** Keeps only paths the schema still knows, so a stale saved selection can't break an export. */
export function sanitizeSelection(paths: string[]): string[] {
  return [...new Set(paths)].filter(p => KNOWN_PATHS.has(p));
}

/** The tenant's saved selection, or the default when it never saved one. */
export function resolveSelection(): { selected: string[]; isDefault: boolean } {
  const saved = getEntraSelection();
  return saved === null
    ? { selected: DEFAULT_SELECTION, isDefault: true }
    : { selected: sanitizeSelection(saved), isDefault: false };
}

/**
 * Starts a snapshot of the tenant's selected sources. Throws EntraExportError synchronously when it can't
 * start; otherwise returns a promise that settles (never rejects) once the job is finished, with the job
 * state carrying the outcome. The tenant binding follows the promise chain, so the export and the save stay
 * on the tenant that started it even if the UI switches tenants meanwhile.
 */
export function startEntraExport(): Promise<ExportJob> {
  const job = getJob();
  if (job.running) throw new EntraExportError('An export is already running for this tenant', 409);

  const s = getSettings();
  if (!s.tenantId || !s.clientId) throw new EntraExportError('Configure Tenant ID and Client ID in Settings first', 400);

  const { selected } = resolveSelection();
  if (selected.length === 0) throw new EntraExportError('No sources are selected — choose what to snapshot first', 400);

  Object.assign(job, {
    running: true, stopRequested: false, startedAt: new Date().toISOString(),
    progress: { done: 0, total: selected.length, current: '' }, error: null, snapshotId: null,
    sourcesOk: 0, sourcesFailed: 0,
  });

  return runEntraExport({ paths: selected }, p => { job.progress = p; }, () => job.stopRequested)
    .then(results => {
      job.sourcesOk = results.filter(r => r.status === 'ok').length;
      job.sourcesFailed = results.length - job.sourcesOk;
      if (results.length === 0) { job.error = 'Export stopped before any data was collected'; return; }
      if (job.sourcesOk === 0) { job.error = `Every request failed. First error: ${results[0].error}`; return; }
      job.snapshotId = saveEntraSnapshot('graph', job.startedAt!, null, results);
    })
    .catch((err: any) => { job.error = err.message; })
    .then(() => { job.running = false; return job; });
}

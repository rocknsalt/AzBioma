import { getGraphToken } from './auth';
import { getSettings, getCurrentTenant } from './settingsStore';
import { ENTRA_SCHEMA, EntraChild, EntraEntry } from './entraSchema';

const GRAPH = 'https://graph.microsoft.com';
const CHILD_CONCURRENCY = 5;
const MAX_RETRIES = 4;
const REQUEST_TIMEOUT_MS = 60_000;
// Log a progress line to the backend console every N child objects.
const LOG_EVERY = 25;

export interface ExportedEntry {
  path: string;
  area: string;
  status: 'ok' | 'error';
  error: string | null;
  data: any;
}

export interface ExportProgress {
  done: number;
  total: number;
  current: string;
  /** Sub-progress inside the current source, e.g. "Owners (2/10) — 140/412 objects". */
  detail?: string;
}

/** Lets the long-running per-object fetches report progress and honour Stop. */
interface RunContext {
  shouldStop: () => boolean;
  report: (detail: string) => void;
  log: (message: string) => void;
}

const MAX_ERROR_LENGTH = 1000;

/** Decodes an error body, honouring a UTF-16 byte-order mark; some Microsoft backends don't answer in plain UTF-8. */
function decodeBody(raw: Buffer): string {
  if (raw[0] === 0xFF && raw[1] === 0xFE) return raw.subarray(2).toString('utf16le');
  if (raw[0] === 0xFE && raw[1] === 0xFF) return Buffer.from(raw.subarray(2)).swap16().toString('utf16le');
  return raw.toString('utf8').replace(/^\uFEFF/, '');
}

/**
 * A readable one-line message for a failed Graph call. Graph is not consistent about where the text lives
 * (error.message, Message, message), and a few backends answer with bytes that are not text at all — those are
 * reported as such, with the start of the body, instead of being stored as unprintable characters.
 */
function describeError(res: Response, raw: Buffer): string {
  const status = `HTTP ${res.status}`;
  if (raw.length === 0) return status;

  const body = decodeBody(raw);
  let message = body;
  try {
    const parsed = JSON.parse(body);
    message = parsed?.error?.message ?? parsed?.Message ?? parsed?.message ?? body;
    if (typeof message !== 'string') message = JSON.stringify(message);
  } catch { /* not JSON — use the body as it is */ }

  // eslint-disable-next-line no-control-regex
  const cleaned = message.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFD\uE000-\uF8FF]/g, '').trim();
  const readable = cleaned.length > 0 && /\p{L}/u.test(cleaned) && cleaned.length >= message.length * 0.5;
  if (readable) return cleaned.length > MAX_ERROR_LENGTH ? `${cleaned.slice(0, MAX_ERROR_LENGTH)}…` : cleaned;

  const start = [...raw.subarray(0, 24)].map(b => b.toString(16).padStart(2, '0')).join(' ');
  const type = res.headers.get('content-type') || 'unknown content-type';
  return `${status} — the response was not readable text (${type}, ${raw.length} bytes, starts with: ${start})`;
}

class GraphError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function graphGet(url: string): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const token = await getGraphToken();
    let res: Response;
    try {
      res = await fetch(url, {
        // Node's fetch defaults to "Accept-Language: *", which some Graph backends (PIM) reject as an invalid culture.
        headers: { Authorization: `Bearer ${token}`, ConsistencyLevel: 'eventual', 'Accept-Language': 'en-US' },
        // Without a timeout a stalled connection would hang the whole export indefinitely.
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err: any) {
      if (attempt < MAX_RETRIES) { await sleep(2 ** attempt * 1000); continue; }
      const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      throw new GraphError(0, timedOut ? `Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s` : `Network error: ${err?.cause?.code || err?.message}`);
    }

    if (res.ok) return res.json() as Promise<any>;

    if ((res.status === 429 || res.status === 503 || res.status === 504) && attempt < MAX_RETRIES) {
      const retryAfter = Number(res.headers.get('retry-after'));
      await sleep((retryAfter > 0 ? retryAfter : 2 ** attempt) * 1000);
      continue;
    }

    throw new GraphError(res.status, describeError(res, Buffer.from(await res.arrayBuffer())));
  }
}

function buildUrl(uri: string, beta: boolean | undefined, q: { select?: string[]; expand?: string; filter?: string }): string {
  const params: string[] = [];
  if (q.select?.length) params.push(`$select=${q.select.join(',')}`);
  if (q.expand) params.push(`$expand=${q.expand}`);
  if (q.filter) params.push(`$filter=${encodeURIComponent(q.filter)}`);
  return `${GRAPH}/${beta ? 'beta' : 'v1.0'}/${uri}${params.length ? '?' + params.join('&') : ''}`;
}

/** Follows @odata.nextLink; returns an array for collections, the object itself for singletons. */
async function fetchAll(url: string): Promise<any> {
  let page = await graphGet(url);
  if (!Array.isArray(page?.value)) {
    const { ['@odata.context']: _ctx, ...rest } = page ?? {};
    return rest;
  }
  const items: any[] = [...page.value];
  while (page['@odata.nextLink']) {
    page = await graphGet(page['@odata.nextLink']);
    items.push(...(page.value ?? []));
  }
  return items;
}

async function mapLimit<T>(items: T[], limit: number, shouldStop: () => boolean, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length && !shouldStop()) await fn(items[next++]);
  }));
}

async function fetchChildren(source: string, parents: any[], children: EntraChild[], ctx: RunContext): Promise<void> {
  for (let i = 0; i < children.length && !ctx.shouldStop(); i++) {
    const child = children[i];
    const targets = parents.filter(p => p?.id && (!child.when || child.when(p)));
    const label = `${child.name} (${i + 1}/${children.length})`;
    const started = Date.now();
    let done = 0;
    ctx.report(`${label} — 0/${targets.length} objects`);

    await mapLimit(targets, CHILD_CONCURRENCY, ctx.shouldStop, async parent => {
      try {
        const url = buildUrl(child.uri.replace('{id}', parent.id), child.beta, child);
        parent[child.name] = await fetchAll(url);
      } catch (err: any) {
        // Child endpoints commonly 404/403 for individual objects; record rather than fail the whole entry.
        parent[child.name] = { _error: err.message };
      }
      done++;
      ctx.report(`${label} — ${done}/${targets.length} objects`);
      if (done % LOG_EVERY === 0 && done < targets.length) ctx.log(`${source} › ${child.name}: ${done}/${targets.length}`);
    });
    ctx.log(`${source} › ${child.name}: ${done}/${targets.length} in ${Math.round((Date.now() - started) / 1000)}s`);
  }
}

async function exportEntry(entry: EntraEntry, tenantId: string, ctx: RunContext): Promise<ExportedEntry> {
  const base = { path: entry.path, area: entry.area };
  try {
    const url = buildUrl(entry.uri.replace('{TenantID}', tenantId), entry.beta, entry);
    const data = await fetchAll(url);
    if (entry.children && Array.isArray(data)) {
      ctx.log(`${entry.path}: ${data.length} object(s), fetching ${entry.children.length} related list(s) for each`);
      await fetchChildren(entry.path, data, entry.children, ctx);
      // A stop mid-way leaves some objects without their related data — don't save that as if it were complete.
      if (ctx.shouldStop()) return { ...base, status: 'error', error: 'Stopped before this source finished', data: null };
    }
    return { ...base, status: 'ok', error: null, data };
  } catch (err: any) {
    return { ...base, status: 'error', error: err.message, data: null };
  }
}

export async function runEntraExport(
  opts: { paths: string[] },
  onProgress: (p: ExportProgress) => void,
  shouldStop: () => boolean,
): Promise<ExportedEntry[]> {
  const tenantId = getSettings().tenantId;
  const tag = `[EntraSpector:${getCurrentTenant().name}]`;
  const wanted = new Set(opts.paths);
  const entries = ENTRA_SCHEMA.filter(e => wanted.has(e.path));
  const results: ExportedEntry[] = [];
  console.log(`${tag} Starting export of ${entries.length} source(s)`);

  for (const entry of entries) {
    if (shouldStop()) break;
    const at = { done: results.length, total: entries.length, current: entry.path };
    onProgress(at);
    const started = Date.now();
    const ctx: RunContext = {
      shouldStop,
      report: detail => onProgress({ ...at, detail }),
      log: message => console.log(`${tag} ${message}`),
    };
    const result = await exportEntry(entry, tenantId, ctx);
    results.push(result);
    console.log(`${tag} ${entry.path}: ${result.status === 'ok' ? 'ok' : `failed — ${result.error}`} (${Math.round((Date.now() - started) / 1000)}s)`);
  }
  onProgress({ done: results.length, total: entries.length, current: '' });
  console.log(`${tag} Export finished: ${results.filter(r => r.status === 'ok').length} ok, ${results.filter(r => r.status === 'error').length} failed${shouldStop() ? ' (stopped)' : ''}`);
  return results;
}

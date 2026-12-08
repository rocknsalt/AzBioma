// The static demo's stand-in for the AzBioma API. Reads come from the JSON files produced by `npm run export:demo`;
// anything that would change data or run a script is refused. Entra Spector's search / compare / history run here in the
// browser using the same module (entraView) the real server uses, so results match the real app.

import { DemoDisabledError } from './demoMode';
import type { SettingRow } from '@server/entraFlatten';
import { buildView, settingValue, type SearchField } from '@server/entraView';

const cache = new Map<string, Promise<any>>();

/** Relative to the page, so the site works from any folder or sub-path on any static host. */
function load<T = any>(name: string): Promise<T> {
  let p = cache.get(name);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}demo-data/${name}.json`).then(res => {
      if (!res.ok) throw new Error(`Demo data "${name}" could not be loaded (HTTP ${res.status})`);
      return res.json();
    });
    p.catch(() => cache.delete(name));        // let a transient failure be retried
    cache.set(name, p);
  }
  return p;
}

// ── Entra rows: a string table plus rows of indexes (see export-demo-site.ts) ──

interface RowsFile { strings: string[]; snapshots: Record<string, number[][]> }
const decoded = new Map<number, SettingRow[]>();

async function rowsOf(id: number): Promise<SettingRow[]> {
  let rows = decoded.get(id);
  if (!rows) {
    const file = await load<RowsFile>('entra-rows');
    const t = file.strings;
    rows = (file.snapshots[String(id)] ?? []).map(r => ({ area: t[r[0]], source: t[r[1]], object: t[r[2]], objectId: t[r[3]], setting: t[r[4]], value: t[r[5]] }));
    decoded.set(id, rows);
  }
  return rows;
}

async function entraSettings(id: number, p: URLSearchParams) {
  const snapshots = await load<Array<{ id: number }>>('entra-snapshots');
  if (!snapshots.some(s => s.id === id)) throw new Error('Snapshot not found');
  const compareTo = p.get('compareTo') ? Number(p.get('compareTo')) : null;
  if (compareTo !== null && !snapshots.some(s => s.id === compareTo)) throw new Error('Comparison snapshot not found');

  const field = (['all', 'setting', 'object', 'value'].includes(p.get('field') ?? '') ? p.get('field') : 'all') as SearchField;
  return buildView(await rowsOf(id), compareTo !== null ? await rowsOf(compareTo) : null, {
    q: p.get('q') ?? '', field, area: p.get('area') ?? '', source: p.get('source') ?? '',
    onlyChanges: p.get('onlyChanges') === 'true', hideEmpty: p.get('hideEmpty') === 'true',
  });
}

async function entraHistory(p: URLSearchParams) {
  const source = p.get('source') ?? '', objectId = p.get('objectId') ?? '', setting = p.get('setting') ?? '';
  if (!source || !setting) throw new Error('source and setting are required');
  const snapshots = await load<Array<{ id: number; takenAt: string }>>('entra-snapshots');
  const ordered = [...snapshots].sort((a, b) => a.takenAt.localeCompare(b.takenAt) || a.id - b.id);
  return Promise.all(ordered.map(async s => ({ snapshotId: s.id, takenAt: s.takenAt, value: settingValue(await rowsOf(s.id), source, objectId, setting) })));
}

/** The pages pass the report names they want; the export holds every report, so return just those. */
async function pick(name: string, scripts: string | null) {
  const all = await load<Record<string, unknown>>(name);
  const wanted = (scripts ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return Object.fromEntries(wanted.filter(n => n in all).map(n => [n, all[n]]));
}

// The one write the demo can answer: the email preview, rendered once with the default template.
const READ_ONLY_POSTS = new Set(['/autorun/preview']);

export async function demoRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const url = new URL(path, 'http://demo.invalid');
  const p = url.pathname;
  const method = (options?.method ?? 'GET').toUpperCase();

  if (method !== 'GET' && !(method === 'POST' && READ_ONLY_POSTS.has(p))) throw new DemoDisabledError();

  const entriesMatch = p.match(/^\/entra\/snapshots\/(\d+)\/entries$/);
  const settingsMatch = p.match(/^\/entra\/snapshots\/(\d+)\/settings$/);
  if (entriesMatch) return load(`entra-entries-${entriesMatch[1]}`);
  if (settingsMatch) return entraSettings(Number(settingsMatch[1]), url.searchParams) as Promise<T>;
  if (p === '/entra/history') return entraHistory(url.searchParams) as Promise<T>;

  switch (p) {
    case '/health': return { status: 'ok', timestamp: new Date().toISOString() } as T;
    case '/tenants': return load('tenants');
    case '/settings': {
      // Shown as a configured connection so the dashboard doesn't look broken; the values are plainly fake.
      const s = await load<Record<string, unknown>>('settings');
      return { ...s, clientId: '11111111-2222-3333-4444-555555555555', clientSecret: 'demo-not-a-real-secret' } as T;
    }
    case '/settings/autorun': return load('settings-autorun');
    case '/settings/subscriptions':
    case '/governance/subscriptions': return load('subscriptions');
    case '/kql/all': return load('kql-all');
    case '/azscripts/scripts': return load('azscripts-scripts');
    case '/m365/scripts': return load('m365-scripts');
    case '/azgov/reports': return load('azgov-reports');
    case '/azscripts/dashboard-bars': return load('azscripts-dashboard-bars');
    case '/azscripts/run-totals': return load('azscripts-run-totals');
    case '/azscripts/run-history': return [] as T;
    case '/m365/dashboard-bars': return load('m365-dashboard-bars');
    case '/azscripts/latest-runs':
    case '/m365/latest-runs':
    case '/azgov/latest-runs': return pick('latest-runs', url.searchParams.get('scripts')) as Promise<T>;
    case '/dashboard/report-history': return load('dashboard-report-history');
    case '/governance/latest': return load('governance-latest');
    case '/autorun/status': return load('autorun-status');
    case '/autorun/log': return load('autorun-log');
    case '/autorun/variables': return load('autorun-variables');
    case '/autorun/email-reports': return load('autorun-email-reports');
    case '/autorun/preview': return load('autorun-preview');
    case '/docs/setup-guide': return load('docs-setup-guide');
    case '/entra/snapshots': return load('entra-snapshots');
    case '/entra/schema': return load('entra-schema');
    case '/entra/config': return load('entra-config');
    case '/entra/run/status': return load('entra-run-status');
    default: throw new Error(`Not available in the demo: ${p}`);
  }
}

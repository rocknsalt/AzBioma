// Search / compare / history over flattened Entra rows. Pure functions with no server dependencies, so the same
// code answers queries in the API and in the static demo build (which runs them in the browser).

import { SettingRow, rowKey } from './entraFlatten';

export type SearchField = 'all' | 'setting' | 'object' | 'value';
export type RowStatus = 'unchanged' | 'changed' | 'added' | 'removed';
export interface ViewRow extends SettingRow { status: RowStatus; previousValue: string | null }

export interface ViewQuery {
  q: string;
  field: SearchField;
  area: string;
  source: string;
  onlyChanges: boolean;
  hideEmpty: boolean;
}

export interface ViewResult {
  total: number;
  truncated: boolean;
  rows: ViewRow[];
  summary: { added: number; changed: number; removed: number; unchanged: number } | null;
  areas: string[];
  sources: string[];
}

export const MAX_ROWS = 5000;

// Values that carry no information: empty list, empty object, null, blank.
const EMPTY_VALUES = new Set(['', '[]', '{}', 'null']);
const isEmpty = (v: string | null) => v === null || EMPTY_VALUES.has(v.trim());

function matcher(q: string, field: SearchField): (r: SettingRow) => boolean {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return () => true;
  const hay = (r: SettingRow) => {
    if (field === 'setting') return r.setting;
    if (field === 'object') return r.object;
    if (field === 'value') return r.value;
    return `${r.source} ${r.object} ${r.setting} ${r.value}`;
  };
  return r => { const h = hay(r).toLowerCase(); return terms.every(t => h.includes(t)); };
}

/** `base` is the older snapshot to compare against, or null for a plain view. */
export function buildView(current: SettingRow[], base: SettingRow[] | null, query: ViewQuery): ViewResult {
  const baseMap = base ? new Map(base.map(r => [rowKey(r), r])) : null;

  const rows: ViewRow[] = [];
  const summary = { added: 0, changed: 0, removed: 0, unchanged: 0 };
  const seen = new Set<string>();

  for (const r of current) {
    const k = rowKey(r);
    seen.add(k);
    const prev = baseMap?.get(k);
    const status: RowStatus = !baseMap ? 'unchanged' : !prev ? 'added' : prev.value !== r.value ? 'changed' : 'unchanged';
    rows.push({ ...r, status, previousValue: status === 'changed' ? prev!.value : null });
  }
  if (baseMap) {
    for (const [k, r] of baseMap) if (!seen.has(k)) rows.push({ ...r, value: '', status: 'removed', previousValue: r.value });
  }

  const test = matcher(query.q, query.field);
  const filtered = rows.filter(r =>
    (!query.area || r.area === query.area) &&
    (!query.source || r.source === query.source) &&
    (!query.onlyChanges || r.status !== 'unchanged') &&
    // Hide a row only if it is empty on every date being viewed: a real value that became empty (or the reverse) is a change.
    (!query.hideEmpty || !(isEmpty(r.value) && isEmpty(r.previousValue))) &&
    test(r.status === 'removed' ? { ...r, value: r.previousValue ?? '' } : r));

  for (const r of filtered) summary[r.status]++;

  return {
    total: filtered.length,
    truncated: filtered.length > MAX_ROWS,
    rows: filtered.slice(0, MAX_ROWS),
    summary: baseMap ? summary : null,
    areas: [...new Set(current.map(r => r.area))].sort(),
    sources: [...new Set(current.filter(r => !query.area || r.area === query.area).map(r => r.source))].sort(),
  };
}

/** The value of one setting in a snapshot's rows, or null when it is not present. */
export function settingValue(rows: SettingRow[], source: string, objectId: string, setting: string): string | null {
  const row = rows.find(r => r.source === source && r.objectId === objectId && r.setting === setting);
  return row ? row.value : null;
}

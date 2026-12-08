export interface SettingRow {
  area: string;
  source: string;
  object: string;
  objectId: string;
  setting: string;
  value: string;
}

const MAX_VALUE_LENGTH = 2000;
const NAME_KEYS = ['displayName', 'userPrincipalName', 'name', 'id'];

function labelOf(item: any, fallback: string): string {
  if (item && typeof item === 'object') {
    for (const k of NAME_KEYS) if (typeof item[k] === 'string' && item[k]) return item[k];
  }
  return fallback;
}

/** Stable key for array elements so a reordered list doesn't read as a change. */
function elementKey(item: any, index: number): string {
  if (item && typeof item === 'object') {
    for (const k of ['id', 'displayName', 'name']) if (typeof item[k] === 'string' && item[k]) return item[k];
  }
  return String(index);
}

function isPrimitive(v: any): boolean {
  return v === null || typeof v !== 'object';
}

function render(v: any): string {
  const s = v === null ? 'null' : String(v);
  return s.length > MAX_VALUE_LENGTH ? s.slice(0, MAX_VALUE_LENGTH) + '…' : s;
}

function walk(value: any, prefix: string, out: Array<[string, string]>): void {
  if (Array.isArray(value)) {
    if (value.length === 0) { out.push([prefix, '[]']); return; }
    if (value.every(isPrimitive)) { out.push([prefix, render(value.join(', '))]); return; }
    value.forEach((el, i) => walk(el, `${prefix}[${elementKey(el, i)}]`, out));
    return;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter(k => !k.startsWith('@odata'));
    if (keys.length === 0) { out.push([prefix, '{}']); return; }
    for (const k of keys) walk(value[k], prefix ? `${prefix}.${k}` : k, out);
    return;
  }
  out.push([prefix, render(value)]);
}

export function flattenEntry(area: string, source: string, data: any): SettingRow[] {
  if (data === null || data === undefined) return [];

  const rows: SettingRow[] = [];
  const items: any[] = Array.isArray(data) ? data : [data];
  const seen = new Map<string, number>();

  items.forEach((item, i) => {
    const tail = source.split('/').pop() ?? source;
    const object = labelOf(item, Array.isArray(data) ? `#${i + 1}` : tail);
    let objectId = item && typeof item === 'object' && typeof item.id === 'string' && item.id ? item.id : object;
    const dup = seen.get(objectId) ?? 0;
    seen.set(objectId, dup + 1);
    if (dup > 0) objectId = `${objectId}#${dup}`;

    const pairs: Array<[string, string]> = [];
    if (isPrimitive(item)) pairs.push([tail, render(item)]);
    else walk(item, '', pairs);

    for (const [setting, value] of pairs) rows.push({ area, source, object, objectId, setting, value });
  });

  return rows;
}

export const rowKey = (r: Pick<SettingRow, 'source' | 'objectId' | 'setting'>) =>
  `${r.source}\u0000${r.objectId}\u0000${r.setting}`;

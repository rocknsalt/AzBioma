import { getAzureManagementToken } from './auth';
import { getSettings, getCurrentTenant } from './settingsStore';

export interface AzSubscription {
  subscriptionId: string;
  displayName: string;
  state: string;
}

// Per-tenant — each tenant's Service Principal sees a different set.
const caches = new Map<string, { list: AzSubscription[]; fetchedAt: number }>();

async function resourceGraphRows(token: string, query: string): Promise<any[]> {
  const rows: any[] = [];
  let skipToken: string | null = null;
  do {
    const options: Record<string, unknown> = { $top: 1000, resultFormat: 'objectArray' };
    if (skipToken) options.$skipToken = skipToken;
    const res: Response = await fetch('https://management.azure.com/providers/Microsoft.ResourceGraph/resources?api-version=2021-03-01', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, options }),
    });
    if (!res.ok) return rows; // best effort: the caller just sees an empty list
    const json: any = await res.json();
    rows.push(...(json.data || []));
    skipToken = json.$skipToken || null;
  } while (skipToken);
  return rows;
}

/**
 * Subscriptions below the management groups the principal can read, with their real
 * names. Some tenants answer the ARM subscription list with an empty page for a principal
 * whose Reader role is inherited from a management group; this endpoint still works.
 * The management group listing does not carry the subscription state, so it is read per
 * subscription (best effort; unknown stays "Enabled").
 */
async function listSubscriptionsViaManagementGroups(token: string): Promise<AzSubscription[]> {
  const get = async (url: string): Promise<any | null> => {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    return res.ok ? res.json() : null;
  };
  const groups = await get('https://management.azure.com/providers/Microsoft.Management/managementGroups?api-version=2021-04-01');
  const found = new Map<string, string>();
  for (const g of groups?.value || []) {
    let url: string | null = `https://management.azure.com/providers/Microsoft.Management/managementGroups/${encodeURIComponent(g.name)}/descendants?api-version=2021-04-01`;
    while (url) {
      const page: any = await get(url);
      if (!page) break;
      for (const d of page.value || []) {
        if (/managementGroups\/subscriptions$/i.test(d.type)) found.set(d.name, d.properties?.displayName || d.name);
      }
      url = page.nextLink || null;
    }
  }

  const ids = [...found.keys()];
  const states = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(ids.slice(i, i + 8).map(async id => {
      const sub = await get(`https://management.azure.com/subscriptions/${id}?api-version=2020-01-01`).catch(() => null);
      if (sub?.state) states.set(id, sub.state);
    }));
  }
  return ids.map(id => ({ subscriptionId: id, displayName: found.get(id)!, state: states.get(id) || 'Enabled' }));
}

/**
 * Subscriptions as Resource Graph knows them. A principal that only holds roles on
 * resource groups or resources cannot read the subscription objects themselves; for
 * it the subscriptions are derived from the resources it can see (named by their id).
 */
async function listSubscriptionsViaResourceGraph(token: string): Promise<AzSubscription[]> {
  const subs = await resourceGraphRows(token,
    "resourcecontainers | where type == 'microsoft.resources/subscriptions' | project subscriptionId, displayName = name, state = tostring(properties.state)");
  if (subs.length > 0) {
    return subs.map(r => ({ subscriptionId: r.subscriptionId, displayName: r.displayName, state: r.state || 'Enabled' }));
  }
  const seen = await resourceGraphRows(token, 'resources | distinct subscriptionId');
  return seen.map(r => ({ subscriptionId: r.subscriptionId, displayName: r.subscriptionId, state: 'Enabled' }));
}

/** Lists all subscriptions the Service Principal can see (Azure Management REST). */
export async function listSubscriptions(force = false): Promise<AzSubscription[]> {
  const tenantKey = getCurrentTenant().key;
  const cache = caches.get(tenantKey);
  if (!force && cache && Date.now() - cache.fetchedAt < 5 * 60 * 1000) {
    return cache.list;
  }

  const token = await getAzureManagementToken();
  const out: AzSubscription[] = [];
  let url: string | null =
    'https://management.azure.com/subscriptions?api-version=2020-01-01';

  while (url) {
    const res: Response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let msg = `Failed to list subscriptions (HTTP ${res.status})`;
      try { msg = JSON.parse(text).error?.message || msg; } catch {}
      throw new Error(msg);
    }
    const json: any = await res.json();
    for (const s of json.value || []) {
      out.push({
        subscriptionId: s.subscriptionId,
        displayName: s.displayName,
        state: s.state,
      });
    }
    url = json.nextLink || null;
  }

  // Some tenants answer the ARM list with an empty page (even while reporting a
  // non-zero total) for a principal that nevertheless reads everything through
  // Resource Graph. The management groups, then Resource Graph, can enumerate them too.
  if (out.length === 0) out.push(...await listSubscriptionsViaManagementGroups(token).catch(() => []));
  if (out.length === 0) out.push(...await listSubscriptionsViaResourceGraph(token));

  out.sort((a, b) => a.displayName.localeCompare(b.displayName));
  caches.set(tenantKey, { list: out, fetchedAt: Date.now() });
  return out;
}

// Azure subscription states: Enabled, Warned, PastDue, Disabled, Deleted.
// Warned / PastDue are billing warnings on live subscriptions — resources still
// run and cost money, so they are scanned. Disabled / Deleted subscriptions are
// read-only shells whose leftover resources only add noise to findings.
const SCANNABLE_STATES = new Set(['enabled', 'warned', 'pastdue']);

export function isScannableState(state: string | undefined): boolean {
  return SCANNABLE_STATES.has(String(state || '').toLowerCase());
}

export interface ScanScope {
  subs: Array<{ id: string; name: string }>;
  skipped: Array<{ id: string; name: string; state: string }>;
  /**
   * Every candidate subscription was skipped. Callers MUST scan nothing —
   * an empty `subs` alone would otherwise read as "no restriction" and fall
   * back to a tenant-wide scan.
   */
  nothingToScan: boolean;
}

/**
 * Subscriptions to assess, as {id, name} pairs: the Settings selection, else
 * the default subscriptionId, else every visible subscription. When "skip
 * disabled subscriptions" is on (default), non-scannable ones are dropped.
 */
export async function getScanScope(): Promise<ScanScope> {
  const settings = getSettings();
  const selected = settings.selectedSubscriptions || [];
  const skipDisabled = settings.skipDisabledSubscriptions !== false;

  // Try to resolve names/states from the (cached) full list; tolerate failures.
  let all: AzSubscription[] = [];
  try {
    all = await listSubscriptions();
  } catch { /* offline / not configured — fall back to ids only */ }

  const byId = new Map(all.map(s => [s.subscriptionId, s]));
  const candidates: Array<{ id: string; name: string }> =
    selected.length > 0 ? selected.map(id => ({ id, name: byId.get(id)?.displayName || id }))
    : settings.subscriptionId ? [{ id: settings.subscriptionId, name: byId.get(settings.subscriptionId)?.displayName || settings.subscriptionId }]
    : all.map(s => ({ id: s.subscriptionId, name: s.displayName }));

  return planScanScope(candidates, byId, skipDisabled);
}

/** Pure decision step of getScanScope (separated so it can be tested without Azure). */
export function planScanScope(
  candidates: Array<{ id: string; name: string }>,
  known: Map<string, { state: string }>,
  skipDisabled: boolean,
): ScanScope {
  if (!skipDisabled) return { subs: candidates, skipped: [], nothingToScan: false };

  const subs: ScanScope['subs'] = [];
  const skipped: ScanScope['skipped'] = [];
  for (const c of candidates) {
    const k = known.get(c.id);
    // Unknown state (subscription list unavailable) — can't prove it's disabled, keep it.
    if (!k || isScannableState(k.state)) subs.push(c);
    else skipped.push({ ...c, state: k.state });
  }
  return { subs, skipped, nothingToScan: subs.length === 0 && skipped.length > 0 };
}

/** Removes non-scannable subscriptions from an explicit id list (when skipping is enabled). */
export async function filterScannableIds(ids: string[]): Promise<{ kept: string[]; skipped: Array<{ id: string; name: string; state: string }> }> {
  if (getSettings().skipDisabledSubscriptions === false) return { kept: ids, skipped: [] };
  let all: AzSubscription[] = [];
  try { all = await listSubscriptions(); } catch { return { kept: ids, skipped: [] }; }
  const byId = new Map(all.map(s => [s.subscriptionId, s]));
  const kept: string[] = [];
  const skipped: Array<{ id: string; name: string; state: string }> = [];
  for (const id of ids) {
    const s = byId.get(id);
    if (!s || isScannableState(s.state)) kept.push(id);
    else skipped.push({ id, name: s.displayName, state: s.state });
  }
  return { kept, skipped };
}

export function clearSubscriptionsCache(): void {
  caches.delete(getCurrentTenant().key);
}

/**
 * Ids (lowercase) of subscriptions that must be skipped because they are not
 * active and "Skip disabled subscriptions" is on. Empty when the setting is off
 * or the subscription list cannot be read (a state we can't prove is not skipped).
 */
export async function getDisabledSubscriptionIds(): Promise<Set<string>> {
  if (getSettings().skipDisabledSubscriptions === false) return new Set();
  try {
    const all = await listSubscriptions();
    return new Set(all.filter(s => !isScannableState(s.state)).map(s => s.subscriptionId.toLowerCase()));
  } catch {
    return new Set();
  }
}

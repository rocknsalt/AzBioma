import { getSettings, getCurrentTenant } from './settingsStore';
import { runKqlQuery } from './kqlRunner';

// Resource groups carrying the configured "ignore tag" are excluded from
// Az + KQL scan results. The set of ignored RGs is resolved once via Resource
// Graph and cached briefly, per tenant.

const caches = new Map<string, { key: string; set: Set<string>; at: number }>();

function rgKey(subscriptionId: string, rgName: string): string {
  return `${subscriptionId.toLowerCase()}/${rgName.toLowerCase()}`;
}

/** Set of "subId/rgName" keys for resource groups tagged with the ignore tag. */
export async function getIgnoredRgSet(): Promise<Set<string>> {
  const s = getSettings();
  const name = (s.ignoreTagName || '').trim();
  if (!name) return new Set();
  const value = (s.ignoreTagValue || '').trim();

  const tenantKey = getCurrentTenant().key;
  const cacheKey = `${name}=${value}`;
  const cache = caches.get(tenantKey);
  if (cache && cache.key === cacheKey && Date.now() - cache.at < 5 * 60 * 1000) {
    return cache.set;
  }

  const safeName = name.replace(/'/g, "\\'");
  const safeValue = value.replace(/'/g, "\\'");
  const condition = value
    ? `tostring(tags['${safeName}']) =~ '${safeValue}'`
    : `isnotempty(tags['${safeName}'])`;
  const query = `resourcecontainers
| where type =~ 'microsoft.resources/subscriptions/resourcegroups'
| where ${condition}
| project subscriptionId, name`;

  const set = new Set<string>();
  try {
    const result = await runKqlQuery(query);
    if (result.success) {
      for (const row of result.data) {
        if (row.subscriptionId && row.name) set.add(rgKey(row.subscriptionId, row.name));
      }
    }
  } catch { /* unreachable ARG — treat as no exclusions */ }

  caches.set(tenantKey, { key: cacheKey, set, at: Date.now() });
  return set;
}

export function clearIgnoreCache(): void {
  caches.delete(getCurrentTenant().key);
}

/**
 * Drops rows belonging to ignored resource groups. Matches on the row's
 * resource group column (+ subscription when available); rows without any
 * resource group information are kept.
 */
export async function filterIgnoredRows(rows: any[]): Promise<{ rows: any[]; ignored: number }> {
  const set = await getIgnoredRgSet();
  if (set.size === 0) return { rows, ignored: 0 };

  // Any ignored RG name (across subs) for rows lacking a subscription column.
  const namesOnly = new Set([...set].map(k => k.split('/')[1]));

  const kept = rows.filter(row => {
    if (!row || typeof row !== 'object') return true;
    const rg = row.resourceGroup ?? row.ResourceGroup ?? row.resourceGroupName ?? row.ResourceGroupName;
    if (!rg) return true;
    const sub = row.subscriptionId ?? row.SubscriptionId;
    if (sub) return !set.has(rgKey(String(sub), String(rg)));
    return !namesOnly.has(String(rg).toLowerCase());
  });

  return { rows: kept, ignored: rows.length - kept.length };
}

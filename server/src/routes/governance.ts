import { Router, Request, Response } from 'express';
import { getAzureManagementToken, getGraphToken } from '../services/auth';
import { getSettings } from '../services/settingsStore';
import { listSubscriptions, filterScannableIds } from '../services/subscriptions';
import { saveAssessmentRun, getLatestRuns } from '../services/db';

export const governanceRouter = Router();

const GOVERNANCE_SCRIPT = 'Governance-ResourceGroups';
const ARM = 'https://management.azure.com';

async function armGet(token: string, url: string): Promise<any> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let msg = `ARM GET failed (HTTP ${res.status})`;
    try { msg = JSON.parse(text).error?.message || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

/** All pages of an ARM list response (value + nextLink), capped to avoid runaway. */
async function armGetAll(token: string, url: string, maxPages = 50): Promise<any[]> {
  const out: any[] = [];
  let next: string | null = url;
  let page = 0;
  while (next && page < maxPages) {
    page++;
    const json: any = await armGet(token, next);
    out.push(...(json.value || []));
    next = json.nextLink || json['@odata.nextLink'] || null;
  }
  return out;
}

// ─── Potential-owner extraction (ported from Get-AzureRGOwnership.ps1) ─────────

function claimValue(claims: any, name: string): string | null {
  if (!claims || typeof claims !== 'object') return null;
  for (const key of Object.keys(claims)) {
    if (key.toLowerCase() === name.toLowerCase()) return String(claims[key]);
  }
  return null;
}

function isPotentialHumanCaller(event: any, tenantId: string): boolean {
  const caller = String(event.caller || '').trim();
  if (!caller) return false;
  const claims = event.claims;
  if (!claims) return false;

  const issuer = claimValue(claims, 'iss');
  if (!issuer) return false;
  const expected = `https://sts.windows.net/${tenantId}/`;
  if (issuer.replace(/\/+$/, '').toLowerCase() !== expected.replace(/\/+$/, '').toLowerCase()) return false;

  const idtyp = claimValue(claims, 'idtyp');
  if (idtyp && idtyp.toLowerCase() !== 'user') return false;

  // Human callers appear as UPNs
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(caller);
}

/** Activity Log for a whole subscription, grouped by resource group name. */
async function getOwnersByResourceGroup(
  token: string,
  subscriptionId: string,
  tenantId: string,
  days: number,
): Promise<Map<string, Set<string>>> {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const fmt = (d: Date) => d.toISOString().slice(0, 19) + 'Z';
  const filter = encodeURIComponent(
    `eventTimestamp ge '${fmt(start)}' and eventTimestamp le '${fmt(end)}'`,
  );
  const url = `${ARM}/subscriptions/${subscriptionId}/providers/Microsoft.Insights/eventtypes/management/values?api-version=2015-04-01&$filter=${filter}&$select=caller,claims,resourceGroupName`;

  const owners = new Map<string, Set<string>>();
  try {
    const events = await armGetAll(token, url, 40);
    for (const ev of events) {
      const rg = String(ev.resourceGroupName || '').toLowerCase();
      if (!rg) continue;
      if (!isPotentialHumanCaller(ev, tenantId)) continue;
      if (!owners.has(rg)) owners.set(rg, new Set());
      owners.get(rg)!.add(String(ev.caller).trim());
    }
  } catch { /* activity log unreadable — RGs still exported without owners */ }
  return owners;
}

/** Cost per resource group (actual cost over the window) via Cost Management. */
async function getCostByResourceGroup(
  token: string,
  subscriptionId: string,
  days: number,
): Promise<Map<string, number>> {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const body = {
    type: 'ActualCost',
    timeframe: 'Custom',
    timePeriod: { from: start.toISOString(), to: end.toISOString() },
    dataset: {
      granularity: 'None',
      aggregation: { totalCost: { name: 'Cost', function: 'Sum' } },
      grouping: [{ type: 'Dimension', name: 'ResourceGroupName' }],
    },
  };

  const costs = new Map<string, number>();
  try {
    const res = await fetch(
      `${ARM}/subscriptions/${subscriptionId}/providers/Microsoft.CostManagement/query?api-version=2023-03-01`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error(`[Governance] Cost query failed for sub ${subscriptionId}: HTTP ${res.status} — ${text.slice(0, 300)}`);
      return costs;
    }
    const json: any = await res.json();
    const cols: string[] = (json.properties?.columns || []).map((c: any) => c.name);
    const costIdx = cols.indexOf('Cost');
    const rgIdx = cols.indexOf('ResourceGroupName');
    if (costIdx === -1 || rgIdx === -1) {
      console.error(`[Governance] Cost query for sub ${subscriptionId}: unexpected columns [${cols.join(', ')}]`);
      return costs;
    }
    for (const row of json.properties?.rows || []) {
      const rg = String(row[rgIdx] || '').toLowerCase();
      if (rg) costs.set(rg, Math.round(Number(row[costIdx]) * 100) / 100);
    }
    console.log(`[Governance] Cost query for sub ${subscriptionId}: ${costs.size} resource group(s) with cost`);
  } catch (err: any) {
    console.error(`[Governance] Cost query threw for sub ${subscriptionId}: ${err.message}`);
  }
  return costs;
}

// ─── RBAC role assignments (ported from Get-AzureRGOwnership.ps1 v2) ──────────

// Well-known built-in role definition GUIDs — matching by GUID is resilient to
// display-name overrides or localization.
const OWNER_ROLE_ID = '8e3af657-a8ff-443c-a75c-2fe8c4bcb635';
const CONTRIBUTOR_ROLE_ID = 'b24988ac-6180-42a0-ab88-20f7382dd24c';
const UAA_ROLE_ID = '18d7d88d-d35e-4fb5-a5c3-7773c20a72d9';

interface RoleDef { roleName: string; isCustom: boolean; actions: string[]; notActions: string[] }
interface RoleAssignment { principalId: string; roleDefGuid: string; scope: string }

/** Heuristic: a role grants write access if any action isn't a pure read. */
function roleHasWriteAccess(def: RoleDef): boolean {
  for (const action of def.actions) {
    const a = action.trim();
    if (!a) continue;
    if (def.notActions.some(n => n.trim().toLowerCase() === a.toLowerCase())) continue;
    const isPureRead = /\/read$/i.test(a) || a === '*/read';
    if (!isPureRead) return true;
  }
  return false;
}

/** Role assignments + definitions for a subscription (ARM). */
async function getRbacForSubscription(token: string, subscriptionId: string): Promise<{
  assignments: RoleAssignment[];
  defs: Map<string, RoleDef>;
}> {
  const assignments: RoleAssignment[] = [];
  const defs = new Map<string, RoleDef>();
  try {
    const [assignRaw, defsRaw] = await Promise.all([
      armGetAll(token, `${ARM}/subscriptions/${subscriptionId}/providers/Microsoft.Authorization/roleAssignments?api-version=2022-04-01`),
      armGetAll(token, `${ARM}/subscriptions/${subscriptionId}/providers/Microsoft.Authorization/roleDefinitions?api-version=2022-04-01`),
    ]);
    for (const d of defsRaw) {
      const guid = String(d.name).toLowerCase();
      const perms = (d.properties?.permissions || [])[0] || {};
      defs.set(guid, {
        roleName: d.properties?.roleName || guid,
        isCustom: d.properties?.type === 'CustomRole',
        actions: perms.actions || [],
        notActions: perms.notActions || [],
      });
    }
    for (const a of assignRaw) {
      const p = a.properties || {};
      if (!p.principalId || !p.roleDefinitionId) continue;
      assignments.push({
        principalId: String(p.principalId),
        roleDefGuid: String(p.roleDefinitionId).split('/').pop()!.toLowerCase(),
        scope: String(p.scope || '').toLowerCase(),
      });
    }
  } catch (err: any) {
    console.error(`[Governance] RBAC fetch failed for sub ${subscriptionId}: ${err.message} — role columns will be blank`);
  }
  return { assignments, defs };
}

/**
 * Resolves principal object ids to readable labels via Microsoft Graph
 * (directoryObjects/getByIds). Users show as their UPN; other principal types
 * are suffixed, e.g. "Platform Team (Group)". Falls back to the raw object id
 * when Graph directory read permission is missing.
 */
async function resolvePrincipalLabels(principalIds: string[]): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  const unique = [...new Set(principalIds)];
  if (unique.length === 0) return labels;

  try {
    const token = await getGraphToken();
    for (let i = 0; i < unique.length; i += 1000) {
      const chunk = unique.slice(i, i + 1000);
      const res = await fetch('https://graph.microsoft.com/v1.0/directoryObjects/getByIds', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: chunk }),
      });
      if (!res.ok) {
        console.error(`[Governance] Principal resolution failed (HTTP ${res.status}) — showing object ids. Grant Directory.Read.All to resolve names.`);
        break;
      }
      const json: any = await res.json();
      for (const obj of json.value || []) {
        const type = String(obj['@odata.type'] || '').split('.').pop() || '';
        let label = obj.userPrincipalName || obj.displayName || obj.id;
        if (type && type.toLowerCase() !== 'user') label = `${label} (${type})`;
        labels.set(String(obj.id), label);
      }
    }
  } catch (err: any) {
    console.error(`[Governance] Principal resolution threw: ${err.message} — showing object ids`);
  }
  return labels;
}

/** Categorized RBAC labels for one resource group. */
function rbacForResourceGroup(
  assignments: RoleAssignment[],
  defs: Map<string, RoleDef>,
  labels: Map<string, string>,
  subscriptionId: string,
  rgName: string,
): { owners: string[]; contributors: string[]; userAccessAdmins: string[]; customWriteUsers: string[]; customWriteRoles: string[] } {
  const subScope = `/subscriptions/${subscriptionId}`.toLowerCase();
  const rgScope = `${subScope}/resourcegroups/${rgName}`.toLowerCase();

  const owners = new Set<string>(), contributors = new Set<string>(),
        uaa = new Set<string>(), customUsers = new Set<string>(), customRoles = new Set<string>();

  for (const a of assignments) {
    // Relevant when scoped at the subscription, exactly at this RG, or below it.
    // (Management-group-inherited assignments are not included.)
    if (a.scope !== subScope && a.scope !== rgScope && !a.scope.startsWith(rgScope + '/')) continue;

    const label = labels.get(a.principalId) || a.principalId;

    if (a.roleDefGuid === OWNER_ROLE_ID) { owners.add(label); continue; }
    if (a.roleDefGuid === CONTRIBUTOR_ROLE_ID) { contributors.add(label); continue; }
    if (a.roleDefGuid === UAA_ROLE_ID) { uaa.add(label); continue; }

    const def = defs.get(a.roleDefGuid);
    if (def?.isCustom && roleHasWriteAccess(def)) {
      customUsers.add(label);
      customRoles.add(def.roleName);
    }
  }

  const sorted = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b));
  return {
    owners: sorted(owners),
    contributors: sorted(contributors),
    userAccessAdmins: sorted(uaa),
    customWriteUsers: sorted(customUsers),
    customWriteRoles: sorted(customRoles),
  };
}

// ─── Routes ────────────────────────────────────────────────────────────────────

// Own subscription list (independent of the Settings selection)
governanceRouter.get('/subscriptions', async (req: Request, res: Response) => {
  try {
    const force = String(req.query.refresh || '') === '1';
    res.json(await listSubscriptions(force));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Latest persisted analysis (SQLite hydration)
governanceRouter.get('/latest', (_req: Request, res: Response) => {
  try {
    const runs = getLatestRuns([GOVERNANCE_SCRIPT]);
    res.json(runs[GOVERNANCE_SCRIPT] || null);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Full analysis across the chosen subscriptions
governanceRouter.post('/analyze', async (req: Request, res: Response) => {
  try {
    const requestedIds: string[] = Array.isArray(req.body?.subscriptionIds) ? req.body.subscriptionIds : [];
    const days = Math.min(90, Math.max(1, Number(req.body?.activityLogDays) || 90));
    const includeCost = req.body?.includeCost !== false;
    if (requestedIds.length === 0) {
      res.status(400).json({ error: 'subscriptionIds is required' });
      return;
    }

    // Respect "Skip disabled subscriptions" even when the user ticked them.
    const { kept: subscriptionIds, skipped: skippedSubscriptions } = await filterScannableIds(requestedIds);
    if (subscriptionIds.length === 0) {
      res.json({ success: true, data: [], errors: [], skippedSubscriptions });
      return;
    }

    const settings = getSettings();
    const token = await getAzureManagementToken();
    const allSubs = await listSubscriptions().catch(() => [] as Array<{ subscriptionId: string; displayName: string; state: string }>);
    const subName = (id: string) => allSubs.find(s => s.subscriptionId === id)?.displayName || id;

    const rows: any[] = [];
    const errors: string[] = [];

    for (const subId of subscriptionIds) {
      try {
        const rgs = await armGetAll(token, `${ARM}/subscriptions/${subId}/resourcegroups?api-version=2021-04-01`);
        const [owners, costs, rbac] = await Promise.all([
          getOwnersByResourceGroup(token, subId, settings.tenantId, days),
          includeCost ? getCostByResourceGroup(token, subId, days) : Promise.resolve(new Map<string, number>()),
          getRbacForSubscription(token, subId),
        ]);

        const labels = await resolvePrincipalLabels(rbac.assignments.map(a => a.principalId));

        for (const rg of rgs) {
          const rgLower = String(rg.name).toLowerCase();
          const ownerList = [...(owners.get(rgLower) || [])].sort();
          const tags = rg.tags
            ? Object.entries(rg.tags).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(';')
            : '';
          const roles = rbacForResourceGroup(rbac.assignments, rbac.defs, labels, subId, String(rg.name));

          rows.push({
            SubscriptionName: subName(subId),
            SubscriptionId: subId,
            ResourceGroupName: rg.name,
            Location: rg.location,
            ProvisioningState: rg.properties?.provisioningState || '',
            Tags: tags,
            PotentialOwners: ownerList.join(';'),
            OwnerRoleUsers: roles.owners.join(';'),
            ContributorRoleUsers: roles.contributors.join(';'),
            UserAccessAdministratorRoleUsers: roles.userAccessAdmins.join(';'),
            CustomWriteRoleUsers: roles.customWriteUsers.join(';'),
            CustomWriteRoleNames: roles.customWriteRoles.join(';'),
            MonthlyCost: includeCost ? (costs.get(rgLower) ?? 0) : null,
            ActivityLogDaysAnalysed: days,
          });
        }
      } catch (err: any) {
        errors.push(`${subName(subId)}: ${err.message}`);
      }
    }

    // Persist — INSERT OR REPLACE on (script_name, run_date) keeps one row/day
    saveAssessmentRun(GOVERNANCE_SCRIPT, 'governance', 'governance', rows);

    res.json({ success: true, data: rows, errors, skippedSubscriptions });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Merge or delete tags on the selected resource groups (Tags API at RG scope)
governanceRouter.post('/tags', async (req: Request, res: Response) => {
  try {
    const targets: Array<{ subscriptionId: string; resourceGroupName: string }> =
      Array.isArray(req.body?.targets) ? req.body.targets : [];
    const tags: Record<string, string> = req.body?.tags || {};
    const operation: string = req.body?.operation === 'Delete' ? 'Delete' : 'Merge';

    if (targets.length === 0) { res.status(400).json({ error: 'targets is required' }); return; }
    if (Object.keys(tags).length === 0) { res.status(400).json({ error: 'tags is required' }); return; }

    const token = await getAzureManagementToken();
    const results: Array<{ resourceGroupName: string; success: boolean; error?: string }> = [];

    for (const t of targets) {
      const scope = `${ARM}/subscriptions/${t.subscriptionId}/resourceGroups/${encodeURIComponent(t.resourceGroupName)}/providers/Microsoft.Resources/tags/default?api-version=2022-09-01`;
      try {
        const r = await fetch(scope, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ operation, properties: { tags } }),
        });
        if (r.ok) {
          results.push({ resourceGroupName: t.resourceGroupName, success: true });
        } else {
          const text = await r.text().catch(() => '');
          let msg = `HTTP ${r.status}`;
          try { msg = JSON.parse(text).error?.message || msg; } catch {}
          results.push({ resourceGroupName: t.resourceGroupName, success: false, error: msg });
        }
      } catch (err: any) {
        results.push({ resourceGroupName: t.resourceGroupName, success: false, error: err.message });
      }
    }

    const failed = results.filter(r => !r.success);
    res.json({ success: failed.length === 0, applied: results.length - failed.length, failed: failed.length, results });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

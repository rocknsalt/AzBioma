// Az Governance (policy + RBAC reports) and RG Governance (one row per resource group).

import { Rng, rngFor, addDays } from './rng';
import type { World, Person, Rg } from './world';
import type { Directory } from './directory';
import { findingLife, present, Life } from './azure/common';

const OWNER = '8e3af657-a8ff-443c-a75c-2fe8c4bcb635';
const CONTRIBUTOR = 'b24988ac-6180-42a0-ab88-20f7382dd24c';
const UAA = '18d7d88d-d35e-4fb5-a5c3-7773c20a72d9';
const RBAC_ADMIN = 'f58310d9-a9f6-439a-9e8d-f62e7b41a168';

const isoLong = (d: Date) => d.toISOString().replace('Z', '0000Z').replace(/(\.\d{3})0000Z$/, '$10000Z');
const life = (world: World, key: string, resolved = 0.22, added = 0.15): Life => findingLife(rngFor('gov', key), world.runDates.length, resolved, added);

type Scope = { type: 'Tenant root' | 'Management group' | 'Subscription' | 'Resource group' | 'Resource'; scope: string; subId: string };
const MG = 'mg-azpilot-root';

function scopeOf(world: World, g: Rng, kind: Scope['type'], rg?: Rg): Scope {
  const sub = rg?.sub ?? g.pick(world.subs);
  switch (kind) {
    case 'Tenant root': return { type: kind, scope: '/', subId: '' };
    case 'Management group': return { type: kind, scope: `/providers/Microsoft.Management/managementGroups/${MG}`, subId: '' };
    case 'Subscription': return { type: kind, scope: `/subscriptions/${sub.id}`, subId: sub.id };
    case 'Resource group': { const r = rg ?? g.pick(world.rgs.filter(x => x.sub.id === sub.id)); return { type: kind, scope: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}`, subId: r.sub.id }; }
    default: { const r = rg ?? g.pick(world.rgs); return { type: 'Resource', scope: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}/providers/Microsoft.KeyVault/vaults/kv-${r.app.toLowerCase().replace(/ /g, '')}-prod-weu-01`, subId: r.sub.id }; }
  }
}
const assignmentId = (s: Scope, id: string) => `${s.scope === '/' ? '' : s.scope}/providers/Microsoft.Authorization/roleAssignments/${id}`;

export function azGovRun(world: World, dir: Directory, w: number): Record<string, any[]> {
  const out: Record<string, any[]> = {};
  const runDate = world.runDates[w];
  const keep = (key: string, resolved?: number, added?: number) => present(life(world, key, resolved, added), w);
  const created = (key: string) => addDays(world.latest, -rngFor('gcreated', key).int(30, 1100));

  // ── Policy ──
  const subA = world.subs[0], subB = world.subs[1];
  const defAt = (kind: 'mg' | 'sub', sub = subA) => (kind === 'mg' ? `/providers/microsoft.management/managementgroups/${MG}` : `/subscriptions/${sub.id}`);
  const polDefs = [
    { name: 'azpilot-require-tag-costcenter-audit', display: 'AzPilot: Audit resources without a CostCenter tag', cat: 'Tags', at: 'mg' as const, desc: 'Audits resources that do not carry the CostCenter tag.' },
    { name: 'azpilot-deny-public-ip-legacy', display: 'AzPilot (legacy): Deny public IPs on network interfaces', cat: 'Network', at: 'sub' as const, desc: 'Superseded by the landing-zone initiative.' },
    { name: 'azpilot-allowed-locations-2023', display: 'AzPilot: Allowed locations (2023)', cat: 'General', at: 'mg' as const, desc: 'Restrict deployments to West/North Europe.' },
    { name: 'azpilot-audit-vm-no-backup', display: 'AzPilot: Audit VMs without backup', cat: 'Backup', at: 'sub' as const, desc: '' },
    { name: 'azpilot-keyvault-purge-protection', display: 'AzPilot: Key Vaults must have purge protection', cat: 'Key Vault', at: 'mg' as const, desc: 'Replaced by a built-in definition.' },
  ].filter(d => keep('pd' + d.name, 0.2, 0.1));
  out['Orphaned-Custom-Policy-Definitions.kql'] = polDefs.map(d => ({
    Name: d.name, DisplayName: d.display, Category: d.cat, ScopeType: d.at === 'mg' ? 'Management group' : 'Subscription', DefinedAt: defAt(d.at, d.name.includes('legacy') ? subB : subA),
    SubscriptionId: d.at === 'sub' ? (d.name.includes('legacy') ? subB.id : subA.id) : '', Description: d.desc, DefinitionId: `${defAt(d.at, d.name.includes('legacy') ? subB : subA)}/providers/Microsoft.Authorization/policyDefinitions/${d.name}`,
  })).sort((a, b) => a.ScopeType.localeCompare(b.ScopeType) || a.DisplayName.localeCompare(b.DisplayName));

  const setDefs = [
    { name: 'azpilot-baseline-2022', display: 'AzPilot baseline (2022)', cat: 'Regulatory Compliance', n: 38 },
    { name: 'azpilot-network-hardening-wip', display: 'Network hardening (work in progress)', cat: 'Network', n: 12 },
  ].filter(d => keep('ps' + d.name, 0.3, 0));
  out['Orphaned-Custom-Policy-Set-Definitions.kql'] = setDefs.map(d => ({
    Name: d.name, DisplayName: d.display, Category: d.cat, PolicyCount: d.n, ScopeType: 'Management group', DefinedAt: defAt('mg'), SubscriptionId: '', Description: '', SetDefinitionId: `${defAt('mg')}/providers/Microsoft.Authorization/policySetDefinitions/${d.name}`,
  }));

  const gA = new Rng('assign');
  out['Orphaned-Policy-Assignments.kql'] = [
    { name: 'a1b2c3d4e5f6', display: 'Allowed locations (2023)', rg: 'rg-test-1', defn: 'azpilot-allowed-locations-2023-old' },
    { name: 'b7c8d9e0f1a2', display: 'Require tag Owner on resource groups (retired)', rg: 'rg-temp-migration-test', defn: 'azpilot-require-owner-tag-v1' },
    { name: 'c3d4e5f6a7b8', display: 'Audit VM SKUs (legacy)', rg: '', defn: 'azpilot-vm-sku-audit' },
  ].filter(a => keep('pa' + a.name, 0.25, 0.1)).map(a => {
    const rg = world.rgs.find(r => r.name === a.rg);
    const sc = rg ? scopeOf(world, gA, 'Resource group', rg) : scopeOf(world, gA, 'Subscription');
    return {
      AssignmentName: a.name, DisplayName: a.display, ScopeType: sc.type, Scope: sc.scope, SubscriptionId: sc.subId, EnforcementMode: 'Default',
      MissingDefinitionId: `/subscriptions/${sc.subId}/providers/Microsoft.Authorization/policyDefinitions/${a.defn}`, AssignmentId: `${sc.scope}/providers/Microsoft.Authorization/policyAssignments/${a.name}`,
    };
  }).sort((a, b) => a.ScopeType.localeCompare(b.ScopeType) || a.DisplayName.localeCompare(b.DisplayName));

  // ── RBAC ──
  const upn = (p: Person) => p.upn;
  const enrichUser = (p: Person) => ({ PrincipalId: p.id, PrincipalType: 'User', PrincipalName: p.displayName, PrincipalUPN: upn(p), PrincipalAppId: '', UserType: p.kind === 'guest' ? 'Guest' : 'Member' });
  const enrichSp = (a: Directory['apps'][number]) => ({ PrincipalId: a.spId, PrincipalType: 'ServicePrincipal', PrincipalName: a.displayName, PrincipalUPN: '', PrincipalAppId: a.appId, UserType: '' });
  const rbacRow = (role: string, who: Record<string, any>, sc: Scope, key: string): Record<string, any> => {
    const g = rngFor('ra', key);
    return { RoleName: role, ...who, ScopeType: sc.type, Scope: sc.scope, SubscriptionId: sc.subId, CreatedOn: isoLong(created(key)), AssignmentId: assignmentId(sc, g.guid()) };
  };
  const rg = (name: string) => world.rgs.find(r => r.name === name)!;
  const g1 = new Rng('rbac1');

  // Guests with high permissions
  const guestsHigh = world.guests.filter(g => g.licenses.length > 0 || g.activity === 'weekly').slice(0, 4);
  const guestRoles: Array<[string, Scope['type'], string?]> = [['Contributor', 'Resource group', 'rg-webshop-prod-weu-001'], ['Contributor', 'Resource group', 'rg-integration-test-weu-001'], ['Owner', 'Resource group', 'rg-hackathon-q3-weu-001'], ['Contributor', 'Subscription']];
  out['Guest-Users-With-High-Permissions.kql'] = guestsHigh.map((p, i) => ({ p, role: guestRoles[i] })).filter(x => keep('gh' + x.p.id, 0.2, 0.1))
    .map(({ p, role }) => {
      const sc = role[1] === 'Subscription' ? scopeOf(world, g1, 'Subscription', rg('rg-webshop-prod-weu-001')) : scopeOf(world, g1, role[1], rg(role[2]!));
      return rbacRow(role[0], enrichUser(p), sc, 'gh' + p.id);
    });

  out['Orphaned-Custom-Role-Definitions.kql'] = [
    { name: 'Custom - VM Operator (old)', desc: 'Start/stop VMs. Replaced by built-in VM Contributor.' }, { name: 'Custom - Storage Key Reader', desc: 'List storage account keys.' }, { name: 'Custom - Webshop Deployer', desc: '' },
  ].filter(d => keep('rd' + d.name, 0.25, 0.1)).map(d => {
    const g = rngFor('role', d.name);
    return { RoleName: d.name, RoleGuid: g.guid(), AssignableScopes: `/subscriptions/${subA.id}`, SubscriptionId: subA.id, Description: d.desc, RoleDefinitionId: `/subscriptions/${subA.id}/providers/Microsoft.Authorization/roleDefinitions/${g.guid()}` };
  }).sort((a, b) => a.RoleName.localeCompare(b.RoleName));

  const roleNames: Array<[string, string]> = [['Contributor', CONTRIBUTOR], ['Reader', 'acdd72a7-3385-48ef-bd42-f606fba81ae7'], ['Owner', OWNER], ['Virtual Machine Contributor', '9980e02c-c2be-4d73-94e8-173b1dc7cf3c'], ['Storage Blob Data Reader', '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1']];
  const gOrph = new Rng('orphans');
  const stale = world.members.filter(p => !p.enabled);
  out['Orphaned-Role-Assignments.kql'] = Array.from({ length: 9 }, (_, i) => i).filter(i => keep('or' + i, 0.3, 0.1)).map(i => {
    const [role] = roleNames[i % roleNames.length];
    const kinds: Scope['type'][] = ['Resource group', 'Resource group', 'Subscription', 'Resource', 'Resource group'];
    const rgs = world.rgs.filter(r => r.env !== 'Shared');
    const sc = scopeOf(world, gOrph, kinds[i % kinds.length], rgs[(i * 3) % rgs.length]);
    const type = i % 3 === 0 ? 'ServicePrincipal' : 'User';
    return { RoleName: role, PrincipalId: rngFor('orphan', i).guid(), PrincipalType: type, PrincipalExists: 'No (deleted)', ScopeType: sc.type, Scope: sc.scope, SubscriptionId: sc.subId, CreatedOn: isoLong(created('or' + i)), AssignmentId: assignmentId(sc, rngFor('orphan-a', i).guid()) };
  });
  void stale;

  const ownerHolders: Array<[Person | Directory['apps'][number], Scope['type'], string?]> = [
    [world.admins[0], 'Subscription'], [world.admins[1], 'Subscription'], [world.admins[2], 'Resource group', 'rg-hub-network-prod-weu-001'], [world.members.find(p => p.department === 'Engineering' && p.enabled)!, 'Resource group', 'rg-erp-dev-weu-001'],
    [world.members.filter(p => p.department === 'Engineering' && p.enabled)[1], 'Resource group', 'rg-crm-dev-weu-001'], [world.members.filter(p => p.department === 'Engineering' && p.enabled)[2], 'Resource group', 'rg-data-platform-dev-weu-001'],
    [world.members.find(p => !p.enabled)!, 'Resource group', 'rg-sandbox-' + world.rgs.find(r => r.name.startsWith('rg-sandbox-'))!.name.split('-')[2] + '-001'],
    [dir.apps.find(a => a.displayName === 'azpilot-terraform-sp')!, 'Subscription'], [dir.apps.find(a => a.displayName === 'azpilot-devops-pipeline')!, 'Resource group', 'rg-devops-shared-weu-001'],
    [dir.apps.find(a => a.displayName === 'azpilot-graph-automation')!, 'Resource group', 'rg-monitoring-prod-weu-001'], [dir.apps.find(a => a.displayName === 'azpilot-backup-agent')!, 'Resource group', 'rg-backup-prod-weu-001'],
  ];
  const isApp = (x: any): x is Directory['apps'][number] => 'spId' in x;
  const ownerRows = ownerHolders.filter((h, i) => h[0] && keep('ow' + i, 0.2, 0.12)).map((h, i) => {
    const sc = scopeOf(world, g1, h[1], h[2] ? world.rgs.find(r => r.name === h[2]) ?? world.rgs[0] : undefined);
    return rbacRow('Owner', isApp(h[0]) ? enrichSp(h[0]) : enrichUser(h[0] as Person), sc, 'ow' + i);
  });
  out['Owner-Assignments-To-Non-Groups.kql'] = [...ownerRows].sort((a, b) => a.PrincipalType.localeCompare(b.PrincipalType) || a.ScopeType.localeCompare(b.ScopeType) || a.Scope.localeCompare(b.Scope));
  out['Owner-Assignments-To-Service-Principals.kql'] = ownerRows.filter(r => r.PrincipalType === 'ServicePrincipal').sort((a, b) => a.ScopeType.localeCompare(b.ScopeType) || a.Scope.localeCompare(b.Scope));

  const uaaHolders = [world.admins[0], world.admins[3], dir.apps.find(a => a.displayName === 'azpilot-terraform-sp')!, world.members.find(p => p.department === 'Finance' && p.enabled)!];
  out['UserAccessAdministrator-Assignments-To-Non-Groups.kql'] = uaaHolders.filter((h, i) => h && keep('ua' + i, 0.25, 0.1)).map((h, i) => {
    const sc = scopeOf(world, g1, i === 3 ? 'Resource group' : 'Subscription', i === 3 ? rg('rg-erp-prod-weu-001') : undefined);
    return rbacRow('User Access Administrator', isApp(h) ? enrichSp(h) : enrichUser(h as Person), sc, 'ua' + i);
  }).sort((a, b) => a.PrincipalType.localeCompare(b.PrincipalType) || a.ScopeType.localeCompare(b.ScopeType));

  void runDate; void UAA; void RBAC_ADMIN;
  return out;
}

// ─── RG Governance ────────────────────────────────────────────────────────────

const COST_BASE: Record<string, [number, number]> = { Production: [1900, 9200], Shared: [420, 3100], Staging: [160, 1100], Development: [70, 760], Sandbox: [4, 140] };

export function rgGovernanceRun(world: World, dir: Directory, w: number): any[] {
  const days = 90;
  const labelUser = (p: Person) => p.upn;
  const groupLabel = (n: string) => `${n} (group)`;
  const spLabel = (n: string) => `${n} (servicePrincipal)`;
  const eng = world.members.filter(p => p.department === 'Engineering' && p.enabled);
  const tf = dir.apps.find(a => a.displayName === 'azpilot-terraform-sp')!;
  const pipe = dir.apps.find(a => a.displayName === 'azpilot-devops-pipeline')!;

  return world.rgs.map(rg => {
    const g = rngFor('rggov', rg.name);
    const untagged = Object.keys(rg.tags).length === 0;
    const base = COST_BASE[rg.env] ?? [50, 400];
    const cost = untagged ? g.float(0, 38, 2) : Number((g.float(base[0], base[1], 2) * (1 + (w - world.runDates.length / 2) * 0.004 * g.float(-1, 1, 3))).toFixed(2));

    // Who actually touched the group in the activity log, and who holds write roles on it
    const tagOwner = rg.tags.Owner ? world.people.find(p => p.upn === rg.tags.Owner) : undefined;
    const touchers = new Set<string>();
    if (tagOwner) touchers.add(labelUser(tagOwner));
    if (!untagged || g.chance(0.6)) g.sample(eng, g.int(0, 3)).forEach(p => touchers.add(labelUser(p)));
    if (untagged) touchers.clear();

    const owners = new Set<string>(), contributors = new Set<string>(), uaa = new Set<string>(), customUsers = new Set<string>(), customRoles = new Set<string>();
    world.admins.slice(0, 2).forEach(p => owners.add(labelUser(p)));
    owners.add(groupLabel('sg-azure-platform-owners'));
    if (rg.env === 'Sandbox' && tagOwner) owners.add(labelUser(tagOwner));
    contributors.add(groupLabel(`sg-azure-${rg.sub.short}-contributors`));
    if (rg.env !== 'Sandbox') contributors.add(spLabel(pipe.displayName));
    if (rg.sub.short !== 'sandbox') uaa.add(spLabel(tf.displayName));
    if (rg.app === 'Webshop' || rg.app === 'ERP') { customUsers.add(groupLabel('sg-webshop-deployers')); customRoles.add('Custom - Webshop Deployer'); }
    const sorted = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b)).join(';');

    return {
      SubscriptionName: rg.sub.name, SubscriptionId: rg.sub.id, ResourceGroupName: rg.name, Location: rg.location, ProvisioningState: 'Succeeded',
      Tags: Object.entries(rg.tags).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(';'),
      PotentialOwners: [...touchers].sort().join(';'), OwnerRoleUsers: sorted(owners), ContributorRoleUsers: sorted(contributors), UserAccessAdministratorRoleUsers: sorted(uaa),
      CustomWriteRoleUsers: sorted(customUsers), CustomWriteRoleNames: sorted(customRoles), MonthlyCost: cost, ActivityLogDaysAnalysed: days,
    };
  });
}

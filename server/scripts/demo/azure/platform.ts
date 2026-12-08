// Platform services: Log Analytics, Automation, Backup, Event Grid, Service Bus, SignalR, and resource-group hygiene.

import { rngFor, addDays } from '../rng';
import { Ctx, Domain, empty, azRow, argTags, details, armId, rgNamed, tagsOf, findingLife, present, wobble, round, Life } from './common';

type Act = 'high' | 'low' | 'idle';
const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
const lifeFor = (ctx: Ctx, key: string, resolved: number, added = 0): Life => findingLife(rngFor('life', key), ctx.weeks, resolved, added);

const platform: Domain = (ctx: Ctx, w: number) => {
  const out = empty();
  const runDate = ctx.world.runDates[w];
  const prodSub = ctx.world.subs[0];

  // ── Log Analytics ──
  const WS: Array<[string, string, Act, number]> = [
    ['log-azpilot-prod-weu-01', 'rg-monitoring-prod-weu-001', 'high', 412], ['log-azpilot-nonprod-weu-01', 'rg-monitoring-prod-weu-001', 'low', 38],
    ['log-avd-prod-weu-01', 'rg-avd-prod-weu-001', 'high', 61], [`DefaultWorkspace-${prodSub.id}-WEU`, 'DefaultResourceGroup-WEU', 'low', 0.6], ['log-poc-iot-neu-01', 'rg-poc-iot-neu-001', 'idle', 0],
  ];
  out.az['Az-Report-LogAnalytics.ps1'] = WS.map(([name, rgName, act, gb]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('law', name, w);
    const ing = act === 'idle' ? 0 : round(wobble(gb, 0.08, name, w), 2);
    const hosts = act === 'high' ? g.int(28, 64) : act === 'low' ? g.int(0, 6) : 0;
    return azRow(rg, {
      Name: name, ResourceGroup: rg.name, Sku: 'PerGB2018', IngestedGB: ing, ActiveTables: act === 'high' ? g.int(22, 41) : act === 'low' ? g.int(2, 9) : 0, ConnectedHosts: hosts,
      LastDataAt: act === 'idle' ? null : iso(addDays(runDate, -g.int(0, 1))), Status: ing > 1 ? 'ACTIVE' : ing > 0 || hosts > 0 ? 'LOW ACTIVITY' : 'INACTIVE',
    });
  });

  // ── Automation accounts: account rows, then runbook rows ──
  const AA: Array<[string, string, number, Array<[string, string, string, number, number]>, number]> = [
    ['aa-azpilot-ops-weu-01', 'rg-monitoring-prod-weu-001', 4, [['Stop-NonProd-VMs', 'PowerShell', 'Published', 6, 0], ['Start-NonProd-VMs', 'PowerShell', 'Published', 6, 0], ['Rotate-StorageKeys', 'PowerShell', 'Published', 1, 0], ['Cleanup-OldSnapshots', 'PowerShell72', 'Published', 4, 0], ['Report-Orphaned-Resources', 'PowerShell72', 'Published', 4, 1], ['Sync-DNS-Records', 'PowerShell', 'Published', 24, 2]], 3],
    ['aa-azpilot-patching-weu-01', 'rg-backup-prod-weu-001', 2, [['Patch-Windows-Servers', 'PowerShell', 'Published', 4, 0], ['Patch-Linux-Servers', 'PowerShell', 'Published', 4, 0]], 1],
    ['aa-legacy-patching', 'rg-temp-migration-test', 0, [['Legacy-Patch-Cycle', 'Graph', 'Edit', 0, 0], ['Test-Runbook-1', 'PowerShell', 'New', 0, 0], ['Old-DSC-Compile', 'PowerShell', 'Published', 0, 0]], 0],
  ];
  const acctRows: any[] = [], rbRows: any[] = [];
  for (const [name, rgName, scheds, runbooks] of AA.map(([n, r, s, rb]) => [n, r, s, rb] as const)) {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('aa', name, w);
    const spec = AA.find(a => a[0] === name)!;
    let total = 0;
    for (const [rbName, type, state, runsPerMonth, failedBase] of runbooks) {
      const jobs = state === 'Published' ? Math.round(wobble(runsPerMonth * 1, 0.0, rbName)) + (runsPerMonth > 0 ? g.int(0, 1) : 0) : 0;
      const failed = Math.min(jobs, failedBase + (jobs > 10 && g.chance(0.4) ? 1 : 0));
      total += jobs;
      const rbStatus = jobs > 10 ? 'ACTIVE' : jobs > 0 ? 'LOW ACTIVITY' : 'INACTIVE';
      rbRows.push(azRow(rg, {
        Account: name, Runbook: rbName, Type: type, State: state, Jobs: jobs, Completed: jobs - failed, Failed: failed, LinkedSchedules: jobs > 0 ? 1 : 0,
        LastRun: jobs > 0 ? iso(addDays(runDate, -g.int(0, 6))) : null, LastModified: iso(addDays(ctx.world.latest, -rngFor('rbm', rbName).int(20, 700))), Status: rbStatus,
      }));
    }
    acctRows.push(azRow(rg, { Account: name, ResourceGroup: rg.name, TotalJobs: total, Runbooks: runbooks.length, ActiveSchedules: spec[2], Status: total > 10 ? 'ACTIVE' : total > 0 ? 'LOW ACTIVITY' : 'INACTIVE' }));
  }
  out.az['Az-Report-AutomationAccount.ps1'] = [...acctRows, ...rbRows];

  // ── Backup vaults: vault rows, then protected items ──
  const RSV: Array<[string, string, number, number]> = [['rsv-azpilot-prod-weu-01', 'rg-backup-prod-weu-001', 214, 3], ['rsv-azpilot-nonprod-weu-01', 'rg-backup-prod-weu-001', 31, 1], ['rsv-legacy-neu-01', 'rg-temp-migration-test', 0, 0]];
  const vaultRows: any[] = [], itemRows: any[] = [];
  const protectedVms = ['vm-erp-app-01', 'vm-erp-app-02', 'vm-erp-sql-01', 'vm-crm-web-01', 'vm-crm-web-02', 'vm-crm-db-01', 'vm-dp-etl-01', 'vm-hub-dc-01', 'vm-hub-dc-02', 'vm-int-bridge-01'];
  for (const [name, rgName, jobsBase, failedBase] of RSV) {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('rsv', name, w);
    const jobs = jobsBase === 0 ? 0 : Math.round(wobble(jobsBase, 0.07, name, w));
    const failed = jobs === 0 ? 0 : Math.min(jobs, failedBase + g.int(0, 2));
    vaultRows.push(azRow(rg, { Vault: name, ResourceGroup: rg.name, TotalJobs: jobs, Completed: jobs - failed, Failed: failed, InProgress: jobs ? g.int(0, 1) : 0, LastJobTime: jobs ? iso(addDays(runDate, -g.int(0, 1))) : null, Status: jobs > 10 ? 'ACTIVE' : jobs > 0 ? 'LOW ACTIVITY' : 'INACTIVE' }));
    const items: Array<[string, string]> =
      name === 'rsv-azpilot-prod-weu-01' ? [...protectedVms.map((v): [string, string] => [v, 'VM']), ['stavdprofilesprodweu001;fslogix', 'AzureFileShare'], ['sqldb-erp-main', 'MSSQL']]
      : name === 'rsv-azpilot-nonprod-weu-01' ? [['vm-erp-app-t01', 'VM'], ['vm-devops-agent-01', 'VM']]
      : [];
    items.forEach(([item, type], i) => {
      const ig = rngFor('rsvitem', name, item, w);
      const stopped = item === 'vm-int-bridge-01' && w >= 3;
      const bad = !stopped && ig.chance(0.06);
      itemRows.push(azRow(rg, {
        Vault: name, ItemName: item, WorkloadType: type, ProtectionStatus: stopped ? 'ProtectionStopped' : 'Healthy', ProtectionState: stopped ? 'ProtectionStopped' : 'Protected',
        LastBackup: iso(addDays(runDate, -(stopped ? 22 + (w - 3) * 7 : ig.int(0, 1)))), HealthStatus: bad ? 'ActionRequired' : stopped ? 'Unknown' : 'Passed',
      }));
      void i;
    });
  }
  out.az['Az-Report-BackupVaultsNItems.ps1'] = [...vaultRows, ...itemRows];

  // ── Event Grid, Service Bus, SignalR ──
  const EG: Array<[string, string, Act]> = [['evgt-orders-prod-weu', 'rg-integration-prod-weu-001', 'high'], ['evgt-blob-events-prod-weu', 'rg-data-platform-prod-weu-001', 'high'], ['evgt-crm-changes-prod-weu', 'rg-crm-prod-weu-001', 'low'], ['evgt-iot-poc-neu', 'rg-poc-iot-neu-001', 'idle'], ['evgt-legacy-webhooks', 'rg-integration-test-weu-001', 'idle'], ['evgt-devops-notify', 'rg-devops-shared-weu-001', 'low']];
  out.az['Az-Report-EventGrid.ps1'] = EG.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('eg', name, w);
    const pub = act === 'high' ? Math.round(wobble(g.int(60_000, 900_000), 0.1, name, w)) : act === 'low' ? g.int(4, 80) : 0;
    const failed = act === 'high' ? g.int(0, Math.max(1, Math.round(pub * 0.0005))) : 0;
    return azRow(rg, { Name: name, ResourceGroup: rg.name, Published: pub, Matched: pub, Delivered: pub - failed, DeliveryFailed: failed, AvgLatencyMs: pub ? round(g.float(18, 140)) : null, Status: pub > 100 ? 'ACTIVE' : pub > 0 ? 'LOW ACTIVITY' : 'INACTIVE' });
  });
  const SB: Array<[string, string, Act]> = [['sb-azpilot-prod-weu', 'rg-integration-prod-weu-001', 'high'], ['sb-azpilot-test-weu', 'rg-integration-test-weu-001', 'low'], ['sb-legacy-biztalk-weu', 'rg-integration-prod-weu-001', 'idle']];
  out.az['Az-Report-ServiceBus.ps1'] = SB.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('sb', name, w);
    const inMsg = act === 'high' ? Math.round(wobble(g.int(300_000, 4_000_000), 0.1, name, w)) : act === 'low' ? g.int(2, 90) : 0;
    const outMsg = Math.round(inMsg * g.float(0.97, 1, 3));
    return azRow(rg, { Name: name, ResourceGroup: rg.name, IncomingMsgs: inMsg, OutgoingMsgs: outMsg, AvgConnections: act === 'idle' ? 0 : round(g.float(2, 40)), SuccessfulReqs: inMsg + outMsg, ThrottledReqs: act === 'high' ? g.int(0, 30) : 0, Status: inMsg > 100 || outMsg > 100 ? 'ACTIVE' : inMsg > 0 || outMsg > 0 ? 'LOW ACTIVITY' : 'INACTIVE' });
  });
  const SR: Array<[string, string, Act]> = [['sigr-webshop-chat-prod-weu', 'rg-webshop-prod-weu-001', 'high'], ['sigr-poc-iot-neu', 'rg-poc-iot-neu-001', 'idle']];
  out.az['Az-Report-SignalRActivity.ps1'] = SR.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('sr', name, w);
    const msgs = act === 'high' ? Math.round(wobble(g.int(400_000, 2_000_000), 0.1, name, w)) : 0;
    const peak = act === 'high' ? g.int(80, 420) : 0;
    return azRow(rg, { Name: name, ResourceGroup: rg.name, PeakConnections: peak, ConnectionOpens: Math.round(peak * g.float(8, 30)), Messages: msgs, InboundMB: round(msgs / 4_000, 1), OutboundMB: round(msgs / 900, 1), Status: msgs > 100 || peak > 0 ? 'ACTIVE' : 'INACTIVE' });
  });

  // ── Resource-group hygiene (KQL) ──
  const untagged = ctx.world.rgs.filter(r => Object.keys(r.tags).length === 0).filter(r => present(lifeFor(ctx, 'untag' + r.name, 0.25), w));
  out.kql['RGs-no-TAGs-no-Ownership.kql'] = untagged.map(r => ({ subscriptionId: r.sub.id, resourceGroup: r.name, location: r.location, tags: {} }))
    .sort((a, b) => a.subscriptionId.localeCompare(b.subscriptionId) || a.resourceGroup.localeCompare(b.resourceGroup));

  const expiredSandboxes = ctx.world.rgs.filter(r => r.name.startsWith('rg-sandbox-') && r.tags.Expiration && new Date(r.tags.Expiration).getTime() < ctx.world.latest.getTime()).slice(0, 2);
  const emptyRgs = [ctx.world.rgs.find(r => r.name === 'DefaultResourceGroup-WEU')!, ...expiredSandboxes].filter(r => present(lifeFor(ctx, 'emptyrg' + r.name, 0.3, 0), w));
  out.kql['Resource-Groups.kql'] = emptyRgs.map(r => {
    const tags = tagsOf(r);
    return {
      name: r.name, subscriptionId: r.sub.id, Resource: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}`, resourceGroup: r.name.toLowerCase(), location: r.location, tags: argTags(tags),
      Details: { id: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}`, name: r.name, type: 'microsoft.resources/subscriptions/resourcegroups', tenantId: ctx.world.tenantId, kind: '', location: r.location, resourceGroup: r.name.toLowerCase(), subscriptionId: r.sub.id, managedBy: '', sku: null, plan: null, properties: { provisioningState: 'Succeeded' }, tags: argTags(tags), identity: null, zones: null, extendedLocation: null },
    };
  });

  void armId; void details;
  return out;
};

export default platform;

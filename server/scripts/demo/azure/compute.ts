// Compute: virtual machines, unattached disks, snapshots, availability sets, Azure Virtual Desktop.

import { rngFor, addDays, daysBetween } from '../rng';
import { Ctx, Domain, empty, azRow, argTags, details, armId, rgNamed, tagsOf, findingLife, present, wobble, round, Life } from './common';

export type Profile = 'active' | 'oversized' | 'inactive' | 'dealloc' | 'schedule';
export interface VmDef { name: string; rg: string; size: string; os: 'Windows' | 'Linux'; profile: Profile; then?: { week: number; profile: Profile } }

export const VMS: VmDef[] = [
  { name: 'vm-erp-app-01', rg: 'rg-erp-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-erp-app-02', rg: 'rg-erp-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-erp-app-03', rg: 'rg-erp-prod-weu-001', size: 'Standard_D8s_v5', os: 'Windows', profile: 'oversized' },
  { name: 'vm-erp-sql-01', rg: 'rg-erp-prod-weu-001', size: 'Standard_E8s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-erp-app-t01', rg: 'rg-erp-test-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'schedule' },
  { name: 'vm-erp-sql-t01', rg: 'rg-erp-test-weu-001', size: 'Standard_E4s_v5', os: 'Windows', profile: 'schedule' },
  { name: 'vm-erp-dev-01', rg: 'rg-erp-dev-weu-001', size: 'Standard_D2s_v5', os: 'Windows', profile: 'inactive', then: { week: 5, profile: 'dealloc' } },
  { name: 'vm-crm-web-01', rg: 'rg-crm-prod-weu-001', size: 'Standard_D2s_v5', os: 'Linux', profile: 'active' },
  { name: 'vm-crm-web-02', rg: 'rg-crm-prod-weu-001', size: 'Standard_D2s_v5', os: 'Linux', profile: 'active' },
  { name: 'vm-crm-db-01', rg: 'rg-crm-prod-weu-001', size: 'Standard_E4s_v5', os: 'Linux', profile: 'active' },
  { name: 'vm-crm-dev-01', rg: 'rg-crm-dev-weu-001', size: 'Standard_B2s', os: 'Linux', profile: 'inactive' },
  { name: 'vm-dp-etl-01', rg: 'rg-data-platform-prod-weu-001', size: 'Standard_D8s_v5', os: 'Linux', profile: 'active' },
  { name: 'vm-dp-etl-02', rg: 'rg-data-platform-prod-weu-001', size: 'Standard_D8s_v5', os: 'Linux', profile: 'oversized', then: { week: 4, profile: 'active' } },
  { name: 'vm-dp-dev-01', rg: 'rg-data-platform-dev-weu-001', size: 'Standard_D4s_v5', os: 'Linux', profile: 'dealloc' },
  { name: 'vm-hub-dc-01', rg: 'rg-hub-network-prod-weu-001', size: 'Standard_D2s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-hub-dc-02', rg: 'rg-hub-network-prod-weu-001', size: 'Standard_D2s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-hub-jump-01', rg: 'rg-hub-network-prod-weu-001', size: 'Standard_B2ms', os: 'Windows', profile: 'schedule' },
  { name: 'vm-avd-sh-01', rg: 'rg-avd-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-avd-sh-02', rg: 'rg-avd-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-avd-sh-03', rg: 'rg-avd-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'active' },
  { name: 'vm-avd-sh-04', rg: 'rg-avd-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'schedule' },
  { name: 'vm-avd-sh-05', rg: 'rg-avd-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'oversized' },
  { name: 'vm-avd-sh-06', rg: 'rg-avd-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'dealloc' },
  { name: 'vm-devops-agent-01', rg: 'rg-devops-shared-weu-001', size: 'Standard_D4s_v5', os: 'Linux', profile: 'active' },
  { name: 'vm-devops-agent-02', rg: 'rg-devops-shared-weu-001', size: 'Standard_D4s_v5', os: 'Linux', profile: 'schedule' },
  { name: 'vm-devops-agent-03', rg: 'rg-devops-shared-weu-001', size: 'Standard_D4s_v5', os: 'Linux', profile: 'dealloc' },
  { name: 'vm-mon-01', rg: 'rg-monitoring-prod-weu-001', size: 'Standard_D2s_v5', os: 'Linux', profile: 'active' },
  { name: 'vm-int-sftp-01', rg: 'rg-integration-prod-weu-001', size: 'Standard_B2s', os: 'Linux', profile: 'inactive' },
  { name: 'vm-int-bridge-01', rg: 'rg-integration-prod-weu-001', size: 'Standard_D4s_v5', os: 'Windows', profile: 'oversized' },
  { name: 'vm-mig-test-01', rg: 'rg-temp-migration-test', size: 'Standard_D4s_v5', os: 'Windows', profile: 'inactive' },
];

export const vmProfileAt = (vm: VmDef, w: number): Profile => (vm.then && w >= vm.then.week ? vm.then.profile : vm.profile);

/** Same decision tree as Az-Report-VM.ps1. */
function vmStatus(power: string, avg: number | null, biz: number | null, off: number | null): string {
  if (power === 'deallocated') return 'DEALLOCATED';
  if (avg !== null && avg < 1) return 'INACTIVE';
  if (avg !== null && avg < 4) return 'OVERSIZED';
  if (power === 'running' && biz !== null && off !== null && biz >= 5 && off < 2) return 'SCHEDULE CANDIDATE';
  return 'ACTIVE';
}

function vmMetrics(profile: Profile, name: string, w: number) {
  const g = rngFor('vm', name, w);
  switch (profile) {
    case 'dealloc': return { power: 'deallocated', avg: null, biz: null, off: null };
    case 'inactive': return { power: 'running', avg: round(g.float(0.2, 0.9), 1), biz: round(g.float(0.3, 1.2), 1), off: round(g.float(0.1, 0.7), 1) };
    case 'oversized': { const a = round(g.float(1.6, 3.7), 1); return { power: 'running', avg: a, biz: round(a * 1.6, 1), off: round(a * 0.6, 1) }; }
    case 'schedule': { const biz = round(g.float(14, 32), 1), off = round(g.float(0.4, 1.7), 1); return { power: 'running', avg: round(biz * 0.24 + off * 0.76, 1), biz, off }; }
    default: { const a = round(g.float(11, 58), 1); return { power: 'running', avg: a, biz: round(a * 1.35, 1), off: round(a * 0.55, 1) }; }
  }
}

interface DiskDef { name: string; rg: string; sku: string; sizeGB: number; created: Date; life: Life; tags: Record<string, string> }
interface SnapDef { name: string; rg: string; sizeGB: number; sku: string; incremental: boolean; created: Date; sourceExists: 'Yes' | 'No' | 'Unknown'; life: Life }

const compute: Domain = (ctx: Ctx, w: number) => {
  const out = empty();
  const runDate = ctx.world.runDates[w];
  const g0 = rngFor('compute-inventory');

  // ── Virtual machines ──
  out.az['Az-Report-VM.ps1'] = VMS.map(vm => {
    const rg = rgNamed(ctx, vm.rg);
    const profile = vmProfileAt(vm, w);
    const m = vmMetrics(profile, vm.name, w);
    return azRow(rg, {
      Name: vm.name,
      // Get-AzVM reports resource groups upper-cased
      ResourceGroup: rg.name.toUpperCase(),
      Location: rg.location,
      VmSize: vm.size,
      PowerState: m.power,
      OsType: vm.os,
      AvgCpuPct: m.avg, BusinessHrsCpu: m.biz, OffHoursCpu: m.off,
      Status: vmStatus(m.power, m.avg, m.biz, m.off),
    });
  });

  // ── Unattached managed disks (KQL) ──
  const diskDefs: DiskDef[] = [
    { name: 'vm-erp-app-old-01_OsDisk_1_c41d9e0a2b7f4f1c8d3a6b5e9f0c1d2e', rg: 'rg-erp-prod-weu-001', sku: 'Premium_LRS', sizeGB: 127 },
    { name: 'vm-erp-app-old-01_DataDisk_0', rg: 'rg-erp-prod-weu-001', sku: 'Premium_LRS', sizeGB: 512 },
    { name: 'disk-sql-restore-temp-01', rg: 'rg-erp-test-weu-001', sku: 'StandardSSD_LRS', sizeGB: 1024 },
    { name: 'vm-crm-web-03_OsDisk_1_7a02f1c9e4d84b3a9c5e6d7f8a9b0c1d', rg: 'rg-crm-prod-weu-001', sku: 'StandardSSD_LRS', sizeGB: 64 },
    { name: 'datadisk-dp-staging-old', rg: 'rg-data-platform-prod-weu-001', sku: 'Premium_LRS', sizeGB: 2048 },
    { name: 'vm-dp-poc-01_OsDisk_1_90be1c2d3e4f4a5b8c6d7e8f9a0b1c2d', rg: 'rg-data-platform-dev-weu-001', sku: 'Standard_LRS', sizeGB: 128 },
    { name: 'vm-sbx-old-01_OsDisk_1_1f2e3d4c5b6a47889a0b1c2d3e4f5a6b', rg: ctx.world.rgs.find(r => r.name.startsWith('rg-sandbox-'))!.name, sku: 'StandardSSD_LRS', sizeGB: 128 },
    { name: 'disk-migration-staging-01', rg: 'rg-temp-migration-test', sku: 'Premium_LRS', sizeGB: 256 },
    { name: 'vm-hackathon-gpu-01_OsDisk_1_aa11bb22cc33445566778899aabbccdd', rg: 'rg-hackathon-q3-weu-001', sku: 'Premium_LRS', sizeGB: 256 },
  ].map((d, i) => {
    const g = rngFor('disk', d.name);
    return { ...d, created: addDays(ctx.world.latest, -g.int(35, 620)), life: findingLife(g, ctx.weeks, 0.28, 0.12), tags: {} as Record<string, string> };
  });
  out.kql['Managed-Disks.kql'] = diskDefs.filter(d => present(d.life, w)).map(d => {
    const rg = ctx.world.rgs.find(r => r.name === d.rg) ?? rgNamed(ctx, 'rg-temp-migration-test');
    const tags = argTags(tagsOf(rg, { Environment: rg.env })) ?? {};
    const timeCreated = d.created.toISOString().replace(/\.\d{3}Z$/, '.0000000Z').replace('Z', 'Z');
    return {
      name: d.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Compute', 'disks', d.name),
      resourceGroup: rg.name.toLowerCase(), location: rg.location, diskType: d.sku, diskSizeGB: d.sizeGB, timeCreated, tags,
      Details: details(ctx, rg, 'microsoft.compute/disks', d.name, {
        sku: { name: d.sku, tier: d.sku.startsWith('Premium') ? 'Premium' : 'Standard' },
        properties: { diskSizeGB: d.sizeGB, diskState: 'Unattached', timeCreated, osType: d.name.includes('OsDisk') ? 'Windows' : undefined, encryption: { type: 'EncryptionAtRestWithPlatformKey' }, networkAccessPolicy: 'AllowAll', provisioningState: 'Succeeded' },
        managedBy: '', zones: null,
      }, tags),
    };
  });

  // ── Snapshots ──
  const snapSeeds: Array<[string, string, number, string, boolean, number, SnapDef['sourceExists']]> = [
    ['snap-vm-erp-sql-01-pre-upgrade-2025-09', 'rg-erp-prod-weu-001', 1024, 'Premium_LRS', false, 410, 'Yes'],
    ['snap-vm-erp-app-01-weekly-w43', 'rg-erp-prod-weu-001', 127, 'Standard_LRS', true, 6, 'Yes'],
    ['snap-vm-erp-app-01-weekly-w41', 'rg-erp-prod-weu-001', 127, 'Standard_LRS', true, 20, 'Yes'],
    ['snap-vm-erp-app-01-weekly-w36', 'rg-erp-prod-weu-001', 127, 'Standard_LRS', true, 55, 'Yes'],
    ['snap-vm-crm-db-01-pre-patch', 'rg-crm-prod-weu-001', 256, 'Premium_LRS', false, 131, 'Yes'],
    ['snap-vm-dp-etl-02-baseline', 'rg-data-platform-prod-weu-001', 512, 'Premium_LRS', false, 264, 'Yes'],
    ['snap-vm-old-web-01-final', 'rg-webshop-prod-weu-001', 128, 'Standard_LRS', false, 390, 'No'],
    ['snap-vm-old-web-02-final', 'rg-webshop-prod-weu-001', 128, 'Standard_LRS', false, 390, 'No'],
    ['snap-vm-hub-dc-01-pre-ad-upgrade', 'rg-hub-network-prod-weu-001', 128, 'Standard_LRS', false, 188, 'Yes'],
    ['snap-migration-dump-2025-11', 'rg-temp-migration-test', 2048, 'Standard_LRS', false, 351, 'Unknown'],
    ['snap-vm-devops-agent-01-golden', 'rg-devops-shared-weu-001', 64, 'Standard_LRS', false, 94, 'Yes'],
    ['snap-vm-crm-web-01-daily', 'rg-crm-prod-weu-001', 64, 'Standard_LRS', true, 2, 'Yes'],
    ['snap-vm-erp-sql-01-daily', 'rg-erp-prod-weu-001', 1024, 'Premium_LRS', true, 1, 'Yes'],
    ['snap-sandbox-experiment-03', 'rg-test-1', 64, 'Standard_LRS', false, 71, 'Unknown'],
  ];
  const snaps: SnapDef[] = snapSeeds.map(([name, rg, sizeGB, sku, incremental, ageAtLatest, sourceExists]) => {
    const g = rngFor('snap', name);
    // Created once, in absolute time; "age" is measured against each run date so it grows week over week.
    return { name, rg, sizeGB, sku, incremental, sourceExists, created: addDays(ctx.world.latest, -ageAtLatest), life: ageAtLatest <= 2 ? { from: Math.max(0, ctx.weeks - 1), to: null } : { from: 0, to: null } };
  });
  out.az['Az-Report-Snapshots.ps1'] = snaps.filter(s => s.created.getTime() <= runDate.getTime()).map(s => {
    const rg = rgNamed(ctx, s.rg);
    const age = Math.max(0, daysBetween(runDate, s.created));
    return azRow(rg, {
      Name: s.name, ResourceGroup: rg.name.toUpperCase(), Location: rg.location, SizeGB: s.sizeGB, SkuName: s.sku,
      Incremental: s.incremental, CreatedUtc: s.created.toISOString().slice(0, 16).replace('T', ' '), AgeDays: age,
      SourceExists: s.sourceExists, Status: age > 30 ? 'STALE' : 'RECENT',
    });
  });

  // ── Availability sets with no VMs (KQL) ──
  const avail = [
    { name: 'avset-erp-prod-01', rg: 'rg-erp-prod-weu-001' },
    { name: 'avset-legacy-web', rg: 'rg-webshop-prod-weu-001' },
  ].map(a => ({ ...a, life: findingLife(rngFor('avset', a.name), ctx.weeks, 0.3, 0) }));
  out.kql['Availability-Set.kql'] = avail.filter(a => present(a.life, w)).map(a => {
    const rg = rgNamed(ctx, a.rg);
    const tags = tagsOf(rg);
    return {
      name: a.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Compute', 'availabilitySets', a.name),
      resourceGroup: rg.name.toLowerCase(), location: rg.location, tags: argTags(tags),
      Details: details(ctx, rg, 'microsoft.compute/availabilitysets', a.name, {
        sku: { name: 'Aligned' }, properties: { platformFaultDomainCount: 2, platformUpdateDomainCount: 5, virtualMachines: [] },
      }, tags),
    };
  });

  // ── Azure Virtual Desktop (pools, then hosts, then sessions: one result set after another) ──
  const avdRg = rgNamed(ctx, 'rg-avd-prod-weu-001');
  const pools = [
    { name: 'hp-support-pooled-weu', type: 'Pooled', lb: 'BreadthFirst', max: 12, vm: true, app: 'Desktop', hosts: ['vm-avd-sh-01', 'vm-avd-sh-02', 'vm-avd-sh-03', 'vm-avd-sh-04'] },
    { name: 'hp-finance-pooled-weu', type: 'Pooled', lb: 'DepthFirst', max: 8, vm: true, app: 'Desktop', hosts: ['vm-avd-sh-05', 'vm-avd-sh-06'] },
  ];
  const poolRows = pools.map(p => ({
    HostPool: p.name, ResourceGroup: avdRg.name.toUpperCase(), Type: p.type, LoadBalancing: p.lb, MaxSessionLimit: p.max,
    ValidationEnv: false, StartVMOnConnect: p.vm, PreferredAppType: p.app,
  }));
  const supportStaff = ctx.world.members.filter(m => m.department === 'Customer Support' && m.enabled);
  const hostRows: any[] = [], sessionRows: any[] = [];
  pools.forEach(p => p.hosts.forEach((h, hi) => {
    const def = VMS.find(v => v.name === h)!;
    const profile = def.then && w >= def.then.week ? def.then.profile : def.profile;
    const g = rngFor('avdhost', h, w);
    const power = profile === 'dealloc' ? 'Shutdown' : g.chance(0.06) ? 'Unavailable' : 'Available';
    const sessions = power === 'Available' ? (profile === 'oversized' ? 0 : g.int(profile === 'schedule' ? 0 : 1, 7)) : 0;
    const status = power === 'Available' && sessions > 0 ? 'ACTIVE' : power === 'Available' ? 'AVAILABLE/IDLE' : power === 'Unavailable' ? 'UNAVAILABLE' : power;
    const fqdn = `${h}.ad.${ctx.world.tenantName.toLowerCase()}.local`;
    hostRows.push({
      HostPool: p.name, SessionHost: fqdn, PowerState: power, AllowNewSessions: power === 'Available',
      AssignedUser: null, ActiveSessions: sessions,
      LastHeartbeat: addDays(runDate, 0).toISOString().replace(/T.*/, `T0${g.int(5, 6)}:${String(g.int(10, 58)).padStart(2, '0')}:${String(g.int(10, 58)).padStart(2, '0')}.000Z`),
      UpdateState: 'Succeeded', OSVersion: '10.0.22631', AgentVersion: `1.0.${g.pick(['9103.2400', '9103.2400', '9202.1300'])}`, Status: status,
    });
    for (let s = 0; s < sessions; s++) {
      const user = supportStaff[(hi * 7 + s * 3 + w) % Math.max(1, supportStaff.length)];
      if (!user) continue;
      sessionRows.push({
        HostPool: p.name, SessionHost: fqdn, UserPrincipal: user.upn,
        SessionState: g.chance(0.82) ? 'Active' : 'Disconnected', AppType: 'Desktop',
        CreateTime: new Date(runDate.getTime() + 5 * 3_600_000 + g.int(0, 120) * 60_000).toISOString(),
      });
    }
  }));
  out.az['Az-Report-AVD.ps1'] = [...poolRows, ...hostRows, ...sessionRows].map(r => azRow(avdRg, r));

  void g0; void wobble;
  return out;
};

export default compute;

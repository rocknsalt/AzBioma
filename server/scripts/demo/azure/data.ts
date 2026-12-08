// Storage & data: storage accounts, Key Vaults, SQL, MySQL, Cosmos DB, and the public-network-access governance query.

import { rngFor } from '../rng';
import { Ctx, Domain, empty, azRow, argTags, details, armId, rgNamed, tagsOf, findingLife, present, stable, wobble, round, Life } from './common';

type Act = 'high' | 'low' | 'idle';
const lifeFor = (ctx: Ctx, key: string, resolved: number, added = 0): Life => findingLife(rngFor('life', key), ctx.weeks, resolved, added);

// ── Storage accounts ─────────────────────────────────────────────────────────

interface StDef { name: string; rg: string; sku: string; kind: string; tier: string; act: Act; usedGB: number; env?: string; pna: 'Enabled' | 'Disabled' | 'Not set' }
const STORAGE: StDef[] = [
  { name: 'sterpprodweu001', rg: 'rg-erp-prod-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 842, env: 'Production', pna: 'Disabled' },
  { name: 'sterpbackupprodweu001', rg: 'rg-erp-prod-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Cool', act: 'low', usedGB: 3120, env: 'Production', pna: 'Disabled' },
  { name: 'stwebshopprodweu001', rg: 'rg-webshop-prod-weu-001', sku: 'Standard_RAGRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 1480, env: 'Production', pna: 'Enabled' },
  { name: 'stwebshopcdnprodweu001', rg: 'rg-webshop-prod-weu-001', sku: 'Standard_RAGRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 612, env: 'Production', pna: 'Enabled' },
  { name: 'stcrmprodweu001', rg: 'rg-crm-prod-weu-001', sku: 'Standard_ZRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 214, env: 'Production', pna: 'Disabled' },
  { name: 'stdpdatalakeprodweu001', rg: 'rg-data-platform-prod-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 18400, env: 'Production', pna: 'Disabled' },
  { name: 'stdprawprodweu001', rg: 'rg-data-platform-prod-weu-001', sku: 'Standard_LRS', kind: 'StorageV2', tier: 'Cool', act: 'low', usedGB: 9250, env: 'Production', pna: 'Not set' },
  { name: 'sthrprodweu001', rg: 'rg-hr-portal-prod-weu-001', sku: 'Standard_LRS', kind: 'StorageV2', tier: 'Hot', act: 'low', usedGB: 38, env: 'Production', pna: 'Disabled' },
  { name: 'stmonlogsprodweu001', rg: 'rg-monitoring-prod-weu-001', sku: 'Standard_LRS', kind: 'StorageV2', tier: 'Cool', act: 'high', usedGB: 2260, env: 'Production', pna: 'Not set' },
  { name: 'stdiagprodweu001', rg: 'rg-monitoring-prod-weu-001', sku: 'Standard_LRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 71, env: 'Production', pna: 'Enabled' },
  { name: 'stintegrationprodweu001', rg: 'rg-integration-prod-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 96, env: 'Production', pna: 'Disabled' },
  { name: 'stavdprofilesprodweu001', rg: 'rg-avd-prod-weu-001', sku: 'Premium_LRS', kind: 'FileStorage', tier: 'Premium', act: 'high', usedGB: 740, env: 'Production', pna: 'Disabled' },
  { name: 'stbackupexportprodweu001', rg: 'rg-backup-prod-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Cool', act: 'low', usedGB: 520, env: 'Production', pna: 'Disabled' },
  { name: 'sterptestweu001', rg: 'rg-erp-test-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'low', usedGB: 120, env: 'Staging', pna: 'Enabled' },
  { name: 'stwebshoptestweu001', rg: 'rg-webshop-test-weu-001', sku: 'Standard_RAGRS', kind: 'StorageV2', tier: 'Hot', act: 'low', usedGB: 64, env: 'Staging', pna: 'Enabled' },
  { name: 'stcrmdevweu001', rg: 'rg-crm-dev-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'idle', usedGB: 12, env: 'Development', pna: 'Not set' },
  { name: 'stdpdevweu001', rg: 'rg-data-platform-dev-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'low', usedGB: 410, env: 'Development', pna: 'Enabled' },
  { name: 'stdevopsartifactsweu001', rg: 'rg-devops-shared-weu-001', sku: 'Standard_LRS', kind: 'StorageV2', tier: 'Hot', act: 'high', usedGB: 188, env: 'Shared', pna: 'Enabled' },
  { name: 'stintegrationtestweu001', rg: 'rg-integration-test-weu-001', sku: 'Standard_RAGRS', kind: 'StorageV2', tier: 'Hot', act: 'idle', usedGB: 8, env: 'Staging', pna: 'Not set' },
  { name: 'stiotpocneu001', rg: 'rg-poc-iot-neu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'idle', usedGB: 4, env: 'Development', pna: 'Enabled' },
  { name: 'stmigtestweu001', rg: 'rg-temp-migration-test', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'idle', usedGB: 1950, pna: 'Enabled' },
  { name: 'cs210032002e4f1a7b9', rg: 'cloud-shell-storage-westeurope', sku: 'Standard_LRS', kind: 'StorageV2', tier: 'Hot', act: 'low', usedGB: 6, pna: 'Enabled' },
  { name: 'stlegacyexport001', rg: 'rg-webshop-prod-weu-001', sku: 'Standard_GRS', kind: 'BlobStorage', tier: 'Cool', act: 'idle', usedGB: 310, env: 'Production', pna: 'Enabled' },
  { name: 'sthackathonweu001', rg: 'rg-hackathon-q3-weu-001', sku: 'Standard_GRS', kind: 'StorageV2', tier: 'Hot', act: 'idle', usedGB: 22, env: 'Sandbox', pna: 'Enabled' },
];

const DEV_PATTERNS = ['dev', 'test', 'tst', 'qa', 'sandbox', 'sbx', 'demo', 'poc', 'stage', 'stg', 'nonprod', 'non-prod'];
/** Same rule as Test-IsDev in Az-Report-StorageRedundancy.ps1 (substring match). */
const looksDev = (...hay: Array<string | undefined>) => hay.some(h => h && DEV_PATTERNS.some(p => h.toLowerCase().includes(p)));
const redundancyOf = (sku: string) => ({ Standard_LRS: 'LRS', Premium_LRS: 'LRS', Standard_GRS: 'GRS', Standard_RAGRS: 'RA-GRS', Standard_ZRS: 'ZRS', Standard_GZRS: 'GZRS' } as Record<string, string>)[sku] ?? sku;

// ── Key Vaults ───────────────────────────────────────────────────────────────

const VAULTS: Array<{ name: string; rg: string; act: Act; pna: 'Enabled' | 'Disabled' | 'Not set' }> = [
  { name: 'kv-erp-prod-weu-01', rg: 'rg-erp-prod-weu-001', act: 'high', pna: 'Disabled' },
  { name: 'kv-webshop-prod-weu-01', rg: 'rg-webshop-prod-weu-001', act: 'high', pna: 'Enabled' },
  { name: 'kv-crm-prod-weu-01', rg: 'rg-crm-prod-weu-001', act: 'high', pna: 'Disabled' },
  { name: 'kv-data-prod-weu-01', rg: 'rg-data-platform-prod-weu-001', act: 'high', pna: 'Disabled' },
  { name: 'kv-hr-prod-weu-01', rg: 'rg-hr-portal-prod-weu-001', act: 'low', pna: 'Disabled' },
  { name: 'kv-shared-prod-weu-01', rg: 'rg-security-prod-weu-001', act: 'high', pna: 'Not set' },
  { name: 'kv-erp-test-weu-01', rg: 'rg-erp-test-weu-001', act: 'low', pna: 'Enabled' },
  { name: 'kv-crm-dev-weu-01', rg: 'rg-crm-dev-weu-001', act: 'idle', pna: 'Enabled' },
  { name: 'kv-devops-weu-01', rg: 'rg-devops-shared-weu-001', act: 'low', pna: 'Enabled' },
  { name: 'kv-poc-iot-neu-01', rg: 'rg-poc-iot-neu-001', act: 'idle', pna: 'Not set' },
];

// ── Databases ────────────────────────────────────────────────────────────────

interface DbDef { server: string; db: string; rg: string; edition: string; objective: string; maxGB: number; act: 'busy' | 'normal' | 'quiet' | 'idle' }
const DBS: DbDef[] = [
  { server: 'sql-erp-prod-weu-01', db: 'sqldb-erp-main', rg: 'rg-erp-prod-weu-001', edition: 'GeneralPurpose', objective: 'GP_Gen5_4', maxGB: 512, act: 'busy' },
  { server: 'sql-erp-prod-weu-01', db: 'sqldb-erp-reporting', rg: 'rg-erp-prod-weu-001', edition: 'GeneralPurpose', objective: 'GP_Gen5_2', maxGB: 256, act: 'quiet' },
  { server: 'sql-erp-prod-weu-01', db: 'sqldb-erp-archive', rg: 'rg-erp-prod-weu-001', edition: 'Standard', objective: 'S3', maxGB: 250, act: 'quiet' },
  { server: 'sql-webshop-prod-weu-01', db: 'sqldb-webshop', rg: 'rg-webshop-prod-weu-001', edition: 'Premium', objective: 'P1', maxGB: 500, act: 'busy' },
  { server: 'sql-webshop-prod-weu-01', db: 'sqldb-webshop-catalog', rg: 'rg-webshop-prod-weu-001', edition: 'Standard', objective: 'S3', maxGB: 250, act: 'normal' },
  { server: 'sql-webshop-prod-weu-01', db: 'sqldb-webshop-sessions', rg: 'rg-webshop-prod-weu-001', edition: 'Standard', objective: 'S2', maxGB: 250, act: 'normal' },
  { server: 'sql-crm-prod-weu-01', db: 'sqldb-crm', rg: 'rg-crm-prod-weu-001', edition: 'GeneralPurpose', objective: 'GP_Gen5_2', maxGB: 256, act: 'normal' },
  { server: 'sql-hr-portal-prod-weu-01', db: 'sqldb-hr', rg: 'rg-hr-portal-prod-weu-001', edition: 'Standard', objective: 'S0', maxGB: 250, act: 'normal' },
  { server: 'sql-erp-test-weu-01', db: 'sqldb-erp-test', rg: 'rg-erp-test-weu-001', edition: 'Standard', objective: 'S2', maxGB: 250, act: 'quiet' },
  { server: 'sql-webshop-test-weu-01', db: 'sqldb-webshop-test', rg: 'rg-webshop-test-weu-001', edition: 'Standard', objective: 'S1', maxGB: 250, act: 'quiet' },
  { server: 'sql-crm-dev-weu-01', db: 'sqldb-crm-dev', rg: 'rg-crm-dev-weu-001', edition: 'Basic', objective: 'Basic', maxGB: 2, act: 'idle' },
  { server: 'sql-dp-dev-weu-01', db: 'sqldb-dp-scratch', rg: 'rg-data-platform-dev-weu-001', edition: 'GeneralPurpose', objective: 'GP_Gen5_2', maxGB: 128, act: 'idle' },
];

const dbStatus = (conns: number, dtu: number | null) => (conns === 0 ? 'IDLE' : dtu !== null && dtu < 6 ? 'OVER-PROVISIONED' : 'ACTIVE');

const data: Domain = (ctx: Ctx, w: number) => {
  const out = empty();

  // ── Storage ──
  const accounts = STORAGE.filter(s => present(s.name === 'sthackathonweu001' ? lifeFor(ctx, s.name, 0.4) : stable(), w));
  out.az['Az-Report-StorageAccs.ps1'] = accounts.map(s => {
    const rg = rgNamed(ctx, s.rg);
    const g = rngFor('st', s.name, w);
    const txn = s.act === 'high' ? Math.round(wobble(g.int(400_000, 9_000_000), 0.1, s.name, w)) : s.act === 'low' ? g.int(120, 40_000) : g.chance(0.2) ? g.int(0, 12) : 0;
    const gb = (n: number) => round(n, 2);
    return azRow(rg, {
      Name: s.name, ResourceGroup: rg.name, Transactions: txn,
      IngressGB: s.act === 'high' ? gb(g.float(2, 140, 2)) : gb(g.float(0, 3, 2)), EgressGB: s.act === 'high' ? gb(g.float(4, 380, 2)) : gb(g.float(0, 4, 2)),
      UsedCapacityGB: round(wobble(s.usedGB, 0.015, s.name, w), 2), Status: txn > 1000 ? 'ACTIVE' : txn > 0 ? 'LOW ACTIVITY' : 'INACTIVE',
    });
  });
  out.az['Az-Report-StorageRedundancy.ps1'] = accounts.map(s => {
    const rg = rgNamed(ctx, s.rg);
    const red = redundancyOf(s.sku);
    const geo = ['GRS', 'RA-GRS', 'GZRS'].includes(red);
    const dev = looksDev(s.name, rg.name, s.env);
    return azRow(rg, {
      Name: s.name, ResourceGroup: rg.name, Location: rg.location, SkuName: s.sku, Redundancy: red, Kind: s.kind, AccessTier: s.tier === 'Premium' ? null : s.tier,
      EnvironmentTag: s.env ?? null, LooksDevTest: dev, UsedCapacityGB: round(wobble(s.usedGB, 0.015, s.name, w), 2),
      Status: geo && dev ? 'OVER-REDUNDANT' : geo ? 'GEO-REDUNDANT' : 'OK',
    });
  });

  // ── Key vaults ──
  out.az['Az-Report-KeyVault.ps1'] = VAULTS.map(v => {
    const rg = rgNamed(ctx, v.rg);
    const g = rngFor('kv', v.name, w);
    const hits = v.act === 'high' ? Math.round(wobble(g.int(8_000, 160_000), 0.1, v.name, w)) : v.act === 'low' ? g.int(3, 90) : 0;
    return azRow(rg, {
      Name: v.name, ResourceGroup: rg.name, ApiHits: hits, AvailabilityPct: hits ? 100 : null, CapacityPct: hits ? round(g.float(0.01, 2.2, 2), 2) : null,
      Status: hits > 100 ? 'ACTIVE' : hits > 0 ? 'LOW ACTIVITY' : 'INACTIVE',
    });
  });

  // ── Public network access (KQL, storage + Key Vault) ──
  const exposedLife = (key: string): Life => lifeFor(ctx, 'pna' + key, 0.22, 0.1);
  const pnaRows = [
    ...accounts.map(s => ({ name: s.name, rg: s.rg, type: 'microsoft.storage/storageaccounts', pna: s.pna, sku: s.sku })),
    ...VAULTS.map(v => ({ name: v.name, rg: v.rg, type: 'microsoft.keyvault/vaults', pna: v.pna, sku: 'standard' })),
  ].filter(r => r.pna !== 'Disabled' && present(exposedLife(r.name), w));
  out.kql['Public-Network-Access-Enabled.kql'] = pnaRows
    .sort((a, b) => a.rg.localeCompare(b.rg) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name))
    .map(r => {
      const rg = rgNamed(ctx, r.rg);
      return { subscriptionId: rg.sub.id, resourceGroup: rg.name.toLowerCase(), name: r.name, type: r.type, location: rg.location, pna: r.pna === 'Enabled' ? 'Enabled' : 'Not set / default', sku: r.sku };
    });

  // ── SQL databases ──
  out.az['Az-Report-SQLDatabase.ps1'] = DBS.map(d => {
    const rg = rgNamed(ctx, d.rg);
    const g = rngFor('sql', d.server, d.db, w);
    const conns = d.act === 'idle' ? 0 : d.act === 'busy' ? Math.round(wobble(g.int(1_800_000, 9_000_000), 0.1, d.db, w)) : d.act === 'normal' ? g.int(60_000, 900_000) : g.int(900, 40_000);
    const dtu = d.act === 'idle' ? null : d.act === 'busy' ? round(g.float(38, 71)) : d.act === 'normal' ? round(g.float(14, 40)) : round(g.float(1.2, 5.4));
    return azRow(rg, {
      Server: d.server, Database: d.db, ResourceGroup: rg.name, Location: rg.location, Edition: d.edition, ServiceObjective: d.objective, MaxSizeGB: d.maxGB,
      AvgDtuOrCpuPct: dtu, Connections30d: conns, StoragePct: round(g.float(8, 71)), Status: dbStatus(conns, dtu),
    });
  });

  // ── Elastic pools without databases (KQL): name, Resource, ... are projected after a summarize, so tags/Details are strings ──
  const pools = [
    { name: 'epool-data-dev-01', server: 'sql-dp-dev-weu-01', rg: 'rg-data-platform-dev-weu-001' },
    { name: 'epool-legacy-prod', server: 'sql-erp-prod-weu-01', rg: 'rg-erp-prod-weu-001' },
  ].map(p => ({ ...p, life: lifeFor(ctx, 'pool' + p.name, 0.3) }));
  out.kql['SQL-elastic-pool.kql'] = pools.filter(p => present(p.life, w)).map(p => {
    const rg = rgNamed(ctx, p.rg);
    const tags = tagsOf(rg);
    const id = armId(rg, 'Microsoft.Sql', `servers/${p.server}/elasticPools`, p.name);
    return {
      name: p.name, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, subscriptionId: rg.sub.id,
      tags: JSON.stringify(tags),
      Details: JSON.stringify(details(ctx, rg, 'microsoft.sql/servers/elasticpools', p.name, {
        sku: { name: 'GP_Gen5', tier: 'GeneralPurpose', family: 'Gen5', capacity: 2 }, properties: { state: 'Ready', maxSizeBytes: 274877906944, perDatabaseSettings: { minCapacity: 0, maxCapacity: 2 }, zoneRedundant: false },
      }, tags)),
    };
  });

  // ── MySQL flexible servers ──
  const MYSQL: Array<[string, string, Act]> = [['mysql-webshop-prod-weu-01', 'rg-webshop-prod-weu-001', 'high'], ['mysql-crm-prod-weu-01', 'rg-crm-prod-weu-001', 'low'], ['mysql-wp-intranet-weu-01', 'rg-hr-portal-prod-weu-001', 'idle']];
  out.az['Az-Report-MySQL.ps1'] = MYSQL.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('mysql', name, w);
    const conns = act === 'high' ? g.int(180_000, 900_000) : act === 'low' ? g.int(40, 900) : 0;
    const queries = act === 'high' ? g.int(20_000_000, 90_000_000) : act === 'low' ? g.int(300, 40_000) : 0;
    return azRow(rg, {
      Name: name, ResourceGroup: rg.name, TotalConns: conns, AbortedConns: Math.round(conns * g.float(0.001, 0.02, 4)), Queries: queries,
      AvgCpuPct: act === 'idle' ? 0.4 : round(g.float(act === 'high' ? 14 : 1, act === 'high' ? 48 : 5)), AvgMemPct: round(g.float(22, 61)), StoragePct: round(g.float(9, 54)),
      IngressMB: round(queries / 90_000, 1), EgressMB: round(queries / 18_000, 1),
      Status: queries > 1000 || conns > 100 ? 'ACTIVE' : queries > 0 || conns > 0 ? 'LOW ACTIVITY' : 'INACTIVE',
    });
  });

  // ── Cosmos DB ──
  const COSMOS: Array<[string, string, Act, number]> = [['cosmos-webshop-prod-weu', 'rg-webshop-prod-weu-001', 'high', 84], ['cosmos-iot-poc-neu', 'rg-poc-iot-neu-001', 'idle', 0.3], ['cosmos-crm-events-weu', 'rg-crm-prod-weu-001', 'low', 6], ['cosmos-dp-catalog-weu', 'rg-data-platform-prod-weu-001', 'high', 41]];
  out.az['Az-Report-CosmosDB.ps1'] = COSMOS.map(([name, rgName, act, gb]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor('cosmos', name, w);
    const reqs = act === 'high' ? Math.round(wobble(g.int(2_000_000, 40_000_000), 0.1, name, w)) : act === 'low' ? g.int(40, 900) : 0;
    return azRow(rg, {
      Name: name, ResourceGroup: rg.name, TotalRequests: reqs, TotalRUs: Math.round(reqs * g.float(4.8, 6.2)), Throttled429: act === 'high' ? g.int(0, 220) : 0,
      DocumentCount: Math.round(gb * g.int(900_000, 1_400_000)), DataSizeGB: round(wobble(gb, 0.02, name, w), 2), Status: reqs > 1000 ? 'ACTIVE' : reqs > 0 ? 'LOW ACTIVITY' : 'INACTIVE',
    });
  });

  void argTags;
  return out;
};

export default data;

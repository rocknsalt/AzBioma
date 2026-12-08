// Web & integration: App Service plans, web apps, function apps, Logic Apps, WebJobs, API connections, certificates.

import { rngFor, addDays } from '../rng';
import { Ctx, Domain, empty, azRow, argTags, details, armId, rgNamed, tagsOf, findingLife, present, stable, wobble, round, Life } from './common';

type Activity = 'high' | 'low' | 'idle';
const iso = (d: Date) => d.toISOString();

interface PlanDef { name: string; rg: string; tier: string; sku: string; workers: number; apps: number; cpu: [number, number]; mem: [number, number]; life?: Life }

const PLANS: PlanDef[] = [
  { name: 'asp-erp-prod-weu-01', rg: 'rg-erp-prod-weu-001', tier: 'PremiumV3', sku: 'P2v3', workers: 2, apps: 3, cpu: [18, 42], mem: [44, 68] },
  { name: 'asp-webshop-prod-weu-01', rg: 'rg-webshop-prod-weu-001', tier: 'PremiumV3', sku: 'P1v3', workers: 3, apps: 4, cpu: [22, 55], mem: [48, 72] },
  { name: 'asp-crm-prod-weu-01', rg: 'rg-crm-prod-weu-001', tier: 'Standard', sku: 'S2', workers: 2, apps: 2, cpu: [9, 24], mem: [35, 52] },
  { name: 'asp-hr-portal-prod-weu-01', rg: 'rg-hr-portal-prod-weu-001', tier: 'Standard', sku: 'S1', workers: 1, apps: 1, cpu: [0.4, 1.8], mem: [3, 8] },
  { name: 'asp-integration-prod-weu-01', rg: 'rg-integration-prod-weu-001', tier: 'ElasticPremium', sku: 'EP1', workers: 1, apps: 5, cpu: [6, 22], mem: [20, 44] },
  { name: 'asp-data-prod-weu-01', rg: 'rg-data-platform-prod-weu-001', tier: 'ElasticPremium', sku: 'EP2', workers: 1, apps: 3, cpu: [10, 31], mem: [28, 50] },
  { name: 'asp-erp-test-weu-01', rg: 'rg-erp-test-weu-001', tier: 'Basic', sku: 'B2', workers: 1, apps: 2, cpu: [0.5, 2.4], mem: [8, 19] },
  { name: 'asp-webshop-test-weu-01', rg: 'rg-webshop-test-weu-001', tier: 'Standard', sku: 'S1', workers: 1, apps: 2, cpu: [1.5, 6], mem: [14, 30] },
  { name: 'asp-crm-dev-weu-01', rg: 'rg-crm-dev-weu-001', tier: 'Basic', sku: 'B1', workers: 1, apps: 1, cpu: [0, 0.4], mem: [2, 6] },
  // Plans without any app: the clean-up candidates the KQL query lists
  { name: 'asp-devops-shared-weu-01', rg: 'rg-devops-shared-weu-001', tier: 'Basic', sku: 'B1', workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] },
  { name: 'asp-legacy-intranet-weu-01', rg: 'rg-hr-portal-prod-weu-001', tier: 'Standard', sku: 'S1', workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] },
  { name: 'asp-poc-iot-neu-01', rg: 'rg-poc-iot-neu-001', tier: 'Basic', sku: 'B1', workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] },
  { name: 'asp-hackathon-weu-01', rg: 'rg-hackathon-q3-weu-001', tier: 'PremiumV3', sku: 'P1v3', workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] },
];

interface AppDef { name: string; rg: string; plan: string; kind: string; activity: Activity; state?: 'Running' | 'Stopped' }
const WEBAPPS: AppDef[] = [
  { name: 'app-erp-portal-prod-weu-01', rg: 'rg-erp-prod-weu-001', plan: 'asp-erp-prod-weu-01', kind: 'app', activity: 'high' },
  { name: 'app-erp-api-prod-weu-01', rg: 'rg-erp-prod-weu-001', plan: 'asp-erp-prod-weu-01', kind: 'app', activity: 'high' },
  { name: 'app-erp-reporting-prod-weu-01', rg: 'rg-erp-prod-weu-001', plan: 'asp-erp-prod-weu-01', kind: 'app,linux', activity: 'low' },
  { name: 'app-webshop-front-prod-weu-01', rg: 'rg-webshop-prod-weu-001', plan: 'asp-webshop-prod-weu-01', kind: 'app,linux', activity: 'high' },
  { name: 'app-webshop-admin-prod-weu-01', rg: 'rg-webshop-prod-weu-001', plan: 'asp-webshop-prod-weu-01', kind: 'app,linux', activity: 'low' },
  { name: 'app-webshop-api-prod-weu-01', rg: 'rg-webshop-prod-weu-001', plan: 'asp-webshop-prod-weu-01', kind: 'app,linux', activity: 'high' },
  { name: 'app-webshop-img-prod-weu-01', rg: 'rg-webshop-prod-weu-001', plan: 'asp-webshop-prod-weu-01', kind: 'app,linux', activity: 'high' },
  { name: 'app-crm-portal-prod-weu-01', rg: 'rg-crm-prod-weu-001', plan: 'asp-crm-prod-weu-01', kind: 'app', activity: 'high' },
  { name: 'app-crm-connector-prod-weu-01', rg: 'rg-crm-prod-weu-001', plan: 'asp-crm-prod-weu-01', kind: 'app', activity: 'low' },
  { name: 'app-hr-portal-prod-weu-01', rg: 'rg-hr-portal-prod-weu-001', plan: 'asp-hr-portal-prod-weu-01', kind: 'app', activity: 'low' },
  { name: 'app-erp-portal-test-weu-01', rg: 'rg-erp-test-weu-001', plan: 'asp-erp-test-weu-01', kind: 'app', activity: 'low' },
  { name: 'app-erp-api-test-weu-01', rg: 'rg-erp-test-weu-001', plan: 'asp-erp-test-weu-01', kind: 'app', activity: 'idle', state: 'Stopped' },
  { name: 'app-webshop-front-test-weu-01', rg: 'rg-webshop-test-weu-001', plan: 'asp-webshop-test-weu-01', kind: 'app,linux', activity: 'low' },
  { name: 'app-webshop-canary-test-weu-01', rg: 'rg-webshop-test-weu-001', plan: 'asp-webshop-test-weu-01', kind: 'app,linux', activity: 'idle' },
  { name: 'app-crm-portal-dev-weu-01', rg: 'rg-crm-dev-weu-001', plan: 'asp-crm-dev-weu-01', kind: 'app', activity: 'idle' },
];

const FUNCS: AppDef[] = [
  { name: 'func-int-orders-prod-weu-01', rg: 'rg-integration-prod-weu-001', plan: 'asp-integration-prod-weu-01', kind: 'functionapp,linux', activity: 'high' },
  { name: 'func-int-invoices-prod-weu-01', rg: 'rg-integration-prod-weu-001', plan: 'asp-integration-prod-weu-01', kind: 'functionapp,linux', activity: 'high' },
  { name: 'func-int-stock-prod-weu-01', rg: 'rg-integration-prod-weu-001', plan: 'asp-integration-prod-weu-01', kind: 'functionapp', activity: 'high' },
  { name: 'func-int-notify-prod-weu-01', rg: 'rg-integration-prod-weu-001', plan: 'asp-integration-prod-weu-01', kind: 'functionapp,linux', activity: 'low' },
  { name: 'func-int-legacy-sync-prod-weu-01', rg: 'rg-integration-prod-weu-001', plan: 'asp-integration-prod-weu-01', kind: 'functionapp', activity: 'idle' },
  { name: 'func-dp-ingest-prod-weu-01', rg: 'rg-data-platform-prod-weu-001', plan: 'asp-data-prod-weu-01', kind: 'functionapp,linux', activity: 'high' },
  { name: 'func-dp-transform-prod-weu-01', rg: 'rg-data-platform-prod-weu-001', plan: 'asp-data-prod-weu-01', kind: 'functionapp,linux', activity: 'high' },
  { name: 'func-dp-export-prod-weu-01', rg: 'rg-data-platform-prod-weu-001', plan: 'asp-data-prod-weu-01', kind: 'functionapp,linux', activity: 'low' },
];

interface LogicDef { name: string; rg: string; activity: Activity; state?: 'Enabled' | 'Disabled' }
const LOGIC: LogicDef[] = [
  { name: 'logic-orders-to-erp-prod', rg: 'rg-integration-prod-weu-001', activity: 'high' },
  { name: 'logic-invoice-mailer-prod', rg: 'rg-integration-prod-weu-001', activity: 'high' },
  { name: 'logic-crm-sync-prod', rg: 'rg-crm-prod-weu-001', activity: 'high' },
  { name: 'logic-hr-onboarding-prod', rg: 'rg-hr-portal-prod-weu-001', activity: 'low' },
  { name: 'logic-teams-alerts-prod', rg: 'rg-monitoring-prod-weu-001', activity: 'low' },
  { name: 'logic-sftp-collector-prod', rg: 'rg-integration-prod-weu-001', activity: 'low' },
  { name: 'logic-legacy-ftp-bridge', rg: 'rg-integration-prod-weu-001', activity: 'idle', state: 'Disabled' },
  { name: 'logic-poc-twitter-sentiment', rg: 'rg-test-1', activity: 'idle' },
];

const metricFor = (a: Activity, name: string, w: number, hi: [number, number], lo: [number, number]) => {
  const g = rngFor('act', name, w);
  if (a === 'high') return Math.round(wobble(g.int(hi[0], hi[1]), 0.12, name, w));
  if (a === 'low') return g.int(lo[0], lo[1]);
  return g.chance(0.12) ? g.int(0, 3) : 0;
};

const web: Domain = (ctx: Ctx, w: number) => {
  const out = empty();
  const runDate = ctx.world.runDates[w];
  const lifeOf = (key: string, resolved = 0.3) => findingLife(rngFor('life', key), ctx.weeks, resolved, 0);

  // ── App Service plans ──
  const planLife = (p: PlanDef): Life => (p.apps === 0 ? lifeOf(p.name, 0.3) : stable());
  const plans = PLANS.filter(p => present(planLife(p), w));
  out.az['Az-Report-AppServicePlan.ps1'] = plans.map(p => {
    const rg = rgNamed(ctx, p.rg);
    const g = rngFor('plan', p.name, w);
    const cpu = p.apps === 0 ? 0 : round(wobble(g.float(p.cpu[0], p.cpu[1]), 0.1, p.name, w));
    const mem = p.apps === 0 ? 0 : round(wobble(g.float(p.mem[0], p.mem[1]), 0.06, p.name, w));
    const status = p.apps === 0 ? 'EMPTY' : cpu > 5 || mem > 10 ? 'ACTIVE' : cpu > 0 ? 'LOW ACTIVITY' : 'INACTIVE';
    return azRow(rg, {
      Name: p.name, ResourceGroup: rg.name, Location: rg.location, Sku: `${p.tier} (${p.sku})`, SkuName: p.sku, Workers: p.workers,
      HostedApps: p.apps, AvgCpuPct: cpu, AvgMemPct: mem, AvgDiskQueue: p.apps ? round(g.float(0, 0.6), 2) : 0, AvgHttpQueue: p.apps ? round(g.float(0, 1.4), 2) : 0, Status: status,
    });
  });
  out.kql['App-Service-Plans.kql'] = plans.filter(p => p.apps === 0).map(p => {
    const rg = rgNamed(ctx, p.rg);
    const tags = tagsOf(rg);
    return {
      name: p.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Web', 'serverfarms', p.name), resourceGroup: rg.name.toLowerCase(),
      location: rg.location, Sku: p.sku, Tier: p.tier, tags: argTags(tags),
      Details: details(ctx, rg, 'microsoft.web/serverfarms', p.name, {
        kind: 'app', sku: { name: p.sku, tier: p.tier, size: p.sku, family: p.sku[0], capacity: p.workers },
        properties: { numberOfSites: 0, maximumNumberOfWorkers: 10, status: 'Ready', provisioningState: 'Succeeded', reserved: false, zoneRedundant: false },
      }, tags),
    };
  });

  // ── Web apps ──
  out.az['Az-Report-WebAppServ.ps1'] = WEBAPPS.map(a => {
    const rg = rgNamed(ctx, a.rg);
    const req = metricFor(a.activity, a.name, w, [30_000, 480_000], [120, 4_200]);
    const err = a.activity === 'high' ? Math.round(req * rngFor('e', a.name, w).float(0.0004, 0.004, 4)) : 0;
    const status = req > 100 ? 'ACTIVE' : req > 0 ? 'LOW ACTIVITY' : 'INACTIVE';
    return azRow(rg, {
      Name: a.name, State: a.state ?? 'Running', ResourceGroup: rg.name, Kind: a.kind, Requests: req,
      CpuTimeSec: round(req * rngFor('c', a.name).float(0.004, 0.02, 4), 1), Http5xx: err,
      LastModified: iso(addDays(ctx.world.latest, -rngFor('lm', a.name).int(3, 240))).replace(/\.\d{3}Z$/, '.000Z'), Status: status,
    });
  });

  // ── Function apps ──
  out.az['Az-Report-Functions.ps1'] = FUNCS.map(a => {
    const rg = rgNamed(ctx, a.rg);
    const exec = metricFor(a.activity, a.name, w, [8_000, 260_000], [12, 90]);
    const reqs = a.activity === 'idle' ? 0 : Math.round(exec * 0.3);
    const status = exec > 100 ? 'ACTIVE' : exec > 0 || reqs > 0 ? 'LOW ACTIVITY' : 'INACTIVE';
    return azRow(rg, {
      Name: a.name, State: 'Running', ResourceGroup: rg.name, Kind: a.kind, Executions: exec, ExecUnitsMBms: Math.round(exec * 138),
      HttpRequests: reqs, Http5xx: a.activity === 'high' ? rngFor('f5', a.name, w).int(0, 9) : 0,
      LastModified: iso(addDays(ctx.world.latest, -rngFor('lm', a.name).int(5, 300))).replace(/\.\d{3}Z$/, '.000Z'), Status: status,
    });
  });

  // ── Logic Apps ──
  out.az['Az-Report-LogicApps.ps1'] = LOGIC.map(a => {
    const rg = rgNamed(ctx, a.rg);
    const total = metricFor(a.activity, a.name, w, [900, 9_000], [4, 38]);
    const failed = a.activity === 'high' ? Math.round(total * rngFor('lf', a.name, w).float(0.004, 0.03, 4)) : a.activity === 'low' ? rngFor('lf', a.name, w).int(0, 2) : 0;
    const status = total > 50 ? 'ACTIVE' : total > 0 ? 'LOW ACTIVITY' : 'INACTIVE';
    return azRow(rg, {
      Name: a.name, State: a.state ?? 'Enabled', ResourceGroup: rg.name, RunsSucceeded: total - failed, RunsFailed: failed, TotalRuns: total,
      TriggersFired: total, ActionsFailed: Math.round(failed * 1.4),
      LastModified: iso(addDays(ctx.world.latest, -rngFor('lm', a.name).int(8, 420))).replace(/\.\d{3}Z$/, '.000Z'), Status: status,
    });
  });

  // ── WebJobs ──
  const jobs: Array<[string, string, string, string, string, string, boolean]> = [
    ['app-erp-api-prod-weu-01', 'rg-erp-prod-weu-001', 'ErpQueueProcessor', 'Running', 'Continuous', 'dotnet ErpQueueProcessor.dll', true],
    ['app-erp-api-prod-weu-01', 'rg-erp-prod-weu-001', 'NightlyReconcile', 'Stopped', 'Triggered', 'run.cmd', false],
    ['app-webshop-api-prod-weu-01', 'rg-webshop-prod-weu-001', 'CartAbandonmentMailer', 'Running', 'Continuous', 'dotnet CartMailer.dll', true],
    ['app-webshop-api-prod-weu-01', 'rg-webshop-prod-weu-001', 'SitemapGenerator', 'Stopped', 'Triggered', 'node generate.js', false],
    ['app-crm-connector-prod-weu-01', 'rg-crm-prod-weu-001', 'LegacyContactImport', 'Stopped', 'Triggered', 'run.cmd', false],
    ['app-crm-portal-prod-weu-01', 'rg-crm-prod-weu-001', 'AuditExporter', 'PendingRestart', 'Continuous', 'dotnet AuditExporter.dll', true],
    ['app-hr-portal-prod-weu-01', 'rg-hr-portal-prod-weu-001', 'PayrollFileWatcher', 'Running', 'Continuous', 'dotnet PayrollWatcher.dll', true],
  ];
  out.az['Az-Report-WebJob.ps1'] = jobs.map(([app, rgName, job, st, type, cmd, sdk]) => {
    const rg = rgNamed(ctx, rgName);
    return azRow(rg, {
      AppService: app, ResourceGroup: rg.name, WebJobName: job, JobStatus: st, JobType: type, RunCommand: cmd, UsingSDK: sdk,
      DetailedStatus: st === 'Running' ? 'Running' : '', LogUrl: `https://${app}.scm.azurewebsites.net/vfs/data/jobs/${type.toLowerCase()}/${job}/job_log.txt`,
      Status: st === 'Running' ? 'ACTIVE' : st === 'PendingRestart' ? 'PENDING' : 'STOPPED',
    });
  });

  // ── API connections not used by any Logic App (KQL) ──
  const conns = [
    { name: 'office365-1', display: 'svc-integration@' + ctx.world.domain, api: 'office365', status: 'Connected', rg: 'rg-integration-prod-weu-001' },
    { name: 'sql-3', display: 'sql-erp-prod-weu-01', api: 'sql', status: 'Connected', rg: 'rg-integration-prod-weu-001' },
    { name: 'azureblob-2', display: 'sterpprodweu001', api: 'azureblob', status: 'Connected', rg: 'rg-erp-prod-weu-001' },
    { name: 'servicebus-1', display: 'sb-azpilot-prod-weu', api: 'servicebus', status: 'Error', rg: 'rg-integration-test-weu-001' },
    { name: 'teams', display: 'Microsoft Teams', api: 'teams', status: 'Error', rg: 'rg-monitoring-prod-weu-001' },
    { name: 'twitter', display: 'twitter-sentiment-poc', api: 'twitter', status: 'Error', rg: 'rg-test-1' },
    { name: 'sharepointonline-2', display: 'HR SharePoint site', api: 'sharepointonline', status: 'Connected', rg: 'rg-hr-portal-prod-weu-001' },
  ].map(c => ({ ...c, life: lifeOf('conn' + c.name, 0.25) }));
  out.kql['API-Connections.kql'] = conns.filter(c => present(c.life, w)).map(c => {
    const rg = rgNamed(ctx, c.rg);
    const tags = tagsOf(rg);
    return {
      name: c.name, displayName: c.display, apiType: c.api, status: c.status, subscriptionId: rg.sub.id,
      Resource: armId(rg, 'Microsoft.Web', 'connections', c.name), resourceGroup: rg.name.toLowerCase(), location: rg.location, tags: argTags(tags),
      Details: details(ctx, rg, 'Microsoft.Web/connections', c.name, {
        kind: 'V1', properties: { displayName: c.display, api: { name: c.api, displayName: c.api, type: 'Microsoft.Web/locations/managedApis' }, statuses: [{ status: c.status }], testLinks: [] },
      }, tags),
    };
  });

  // ── Expired App Service certificates (KQL) ──
  const certs = [
    { name: 'cert-webshop-legacy-2024', rg: 'rg-webshop-prod-weu-001', subject: 'shop-old.azpilot-demo.example', expiredDaysAgo: 214 },
    { name: 'cert-intranet-2025', rg: 'rg-hr-portal-prod-weu-001', subject: 'intranet.azpilot-demo.example', expiredDaysAgo: 41 },
    { name: 'cert-crm-sandbox', rg: 'rg-crm-dev-weu-001', subject: 'crm-dev.azpilot-demo.example', expiredDaysAgo: 9 },
  ].map(c => ({ ...c, life: lifeOf('cert' + c.name, 0.34) }));
  out.kql['Certificates.kql'] = certs.filter(c => present(c.life, w)).map(c => {
    const rg = rgNamed(ctx, c.rg);
    const g = rngFor('cert', c.name);
    const expires = addDays(ctx.world.latest, -c.expiredDaysAgo);
    return {
      name: c.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Web', 'certificates', c.name), resourceGroup: rg.name.toLowerCase(), location: rg.location,
      Details: details(ctx, rg, 'microsoft.web/certificates', c.name, {
        properties: {
          subjectName: c.subject, hostNames: [c.subject], issuer: g.pick(["Let's Encrypt R10", 'DigiCert Global G2 TLS RSA SHA256 2020 CA1', 'Sectigo RSA Domain Validation Secure Server CA']),
          thumbprint: g.hex(40).toUpperCase(), issueDate: iso(addDays(expires, -365)), expirationDate: iso(expires), valid: false, provisioningState: 'Succeeded',
        },
      }, tagsOf(rg)),
    };
  });

  void runDate;
  return out;
};

export default web;

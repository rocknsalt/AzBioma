// The fictional "AzPilot" tenant: identity, subscriptions, resource groups and people.
// Everything the report generators emit is derived from this, so names and numbers agree across reports.

import { Rng, rngFor, addDays, daysBetween } from './rng';
import { FIRST_NAMES, LAST_NAMES, DEPARTMENTS, CITIES } from './names';

export type Env = 'Production' | 'Staging' | 'Development' | 'Sandbox' | 'Shared';

export interface Sub { id: string; name: string; short: string }

export interface Rg {
  sub: Sub; name: string; location: string; env: Env; app: string;
  tags: Record<string, string>; createdOn: Date;
}

export type Activity = 'daily' | 'weekly' | 'stale' | 'never';

export interface Person {
  id: string; displayName: string; first: string; last: string;
  upn: string; mail: string; department: string; jobTitle: string; city: string;
  kind: 'member' | 'guest'; enabled: boolean; createdOn: Date; frontline: boolean;
  licenses: string[];                 // SKU part numbers
  activity: Activity;
  staleSince: Date | null;            // fixed last sign-in for 'stale' users
  disabledOn: Date | null;
  copilotInactive: boolean;
  teamsInactive: boolean;
  company?: string;                   // guests
}

export interface World {
  seed: string;
  tenantId: string;
  tenantName: string;
  domain: string;
  runDates: Date[];                   // ascending, one per weekly run
  latest: Date;
  subs: Sub[];
  rgs: Rg[];
  people: Person[];
  members: Person[];
  guests: Person[];
  admins: Person[];                   // IT people used as owners / privileged accounts
  locationOf: (code: 'weu' | 'neu' | 'gwc') => string;
}

export const LOCATIONS = { weu: 'westeurope', neu: 'northeurope', gwc: 'germanywestcentral' } as const;

const GUEST_COMPANIES = ['Brightline Consulting', 'Northwind Logistics Partner', 'Cobalt Analytics', 'Harbor & Finch Legal', 'Lumen Design Studio', 'Verdant Auditors'];
const GUEST_DOMAINS = ['brightline-consulting.example', 'nwlogistics-partner.example', 'cobaltanalytics.example', 'harborfinch-legal.example', 'lumendesign.example', 'verdantaudit.example'];

/** Most recent Monday on or before `from`, then `weeks` runs one week apart (oldest first). */
export function weeklyRunDates(weeks: number, from: Date): Date[] {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() - 1);
  return Array.from({ length: weeks }, (_, i) => addDays(d, -7 * (weeks - 1 - i)));
}

export function buildWorld(opts: { weeks: number; now: Date; seed?: string; tenantName?: string }): World {
  const seed = opts.seed ?? 'azpilot-demo-v1';
  const tenantName = opts.tenantName ?? 'AzPilot';
  const domain = `${tenantName.toLowerCase()}.onmicrosoft.com`;
  const r = new Rng(`${seed}|tenant`);
  const runDates = weeklyRunDates(opts.weeks, opts.now);
  const latest = runDates[runDates.length - 1];

  // ── Subscriptions ──────────────────────────────────────────────────────────
  const subs: Sub[] = [
    { id: r.guid(), name: `${tenantName}-Prod`, short: 'prod' },
    { id: r.guid(), name: `${tenantName}-NonProd`, short: 'nonprod' },
    { id: r.guid(), name: `${tenantName}-Sandbox`, short: 'sandbox' },
  ];
  const sub = (short: string) => subs.find(s => s.short === short)!;

  // ── People ─────────────────────────────────────────────────────────────────
  const pr = new Rng(`${seed}|people`);
  const people: Person[] = [];
  const usedUpn = new Set<string>();
  const memberCount = 118;
  const deptPool: string[] = [];
  for (const d of DEPARTMENTS) for (let i = 0; i < d.weight; i++) deptPool.push(d.name);

  const makeName = () => {
    for (;;) {
      const first = pr.pick(FIRST_NAMES), last = pr.pick(LAST_NAMES);
      const upn = `${first}.${last}@${domain}`.toLowerCase();
      if (!usedUpn.has(upn)) { usedUpn.add(upn); return { first, last, upn }; }
    }
  };

  // Guaranteed IT people first: they become resource owners and privileged accounts.
  const itRoles = ['Cloud Architect', 'Cloud Engineer', 'DevOps Engineer', 'Systems Administrator', 'IT Manager', 'Network Engineer'];

  for (let i = 0; i < memberCount; i++) {
    const { first, last, upn } = makeName();
    const dept = i < itRoles.length ? 'IT Operations' : pr.pick(deptPool);
    const dd = DEPARTMENTS.find(d => d.name === dept)!;
    const title = i < itRoles.length ? itRoles[i] : pr.pick(dd.titles);
    const created = addDays(latest, -pr.int(40, 1500));

    // Sign-in behaviour: most people are active, a tail is stale (the licence-waste story), a few never signed in.
    let activity: Activity = pr.weighted<Activity>([['daily', 62], ['weekly', 17], ['stale', 15], ['never', 3]]);
    if (i < itRoles.length) activity = 'daily';
    if (created.getTime() > addDays(latest, -45).getTime() && activity === 'stale') activity = 'weekly';

    const enabled = !(i >= itRoles.length && pr.chance(0.07));
    const disabledOn = enabled ? null : addDays(latest, -pr.int(20, 200));
    // Leavers worked until shortly before their account was disabled, and never sign in afterwards.
    if (!enabled) activity = pr.chance(0.85) ? 'daily' : 'weekly';
    const stale = activity === 'stale' ? addDays(latest, -pr.int(96, 420)) : disabledOn ? addDays(disabledOn, -pr.int(0, 9)) : null;

    people.push({
      id: pr.guid(), displayName: `${first} ${last}`, first, last, upn, mail: upn, department: dept, jobTitle: title,
      city: pr.pick(CITIES), kind: 'member', enabled, createdOn: created, frontline: !!dd.frontline,
      licenses: [], activity, staleSince: stale,
      disabledOn,
      copilotInactive: false, teamsInactive: false,
    });
  }

  // Guests (external collaborators)
  for (let i = 0; i < 22; i++) {
    const first = pr.pick(FIRST_NAMES), last = pr.pick(LAST_NAMES);
    const gi = pr.int(0, GUEST_DOMAINS.length - 1);
    const mail = `${first}.${last}@${GUEST_DOMAINS[gi]}`.toLowerCase();
    if (usedUpn.has(mail)) continue;
    usedUpn.add(mail);
    const activity: Activity = pr.weighted<Activity>([['weekly', 30], ['stale', 50], ['never', 20]]);
    people.push({
      id: pr.guid(), displayName: `${first} ${last} (${GUEST_COMPANIES[gi].split(' ')[0]})`, first, last,
      upn: `${mail.replace('@', '_')}#EXT#@${domain}`, mail, department: '', jobTitle: '', city: '', kind: 'guest',
      enabled: true, createdOn: addDays(latest, -pr.int(30, 900)), frontline: false, licenses: [],
      activity, staleSince: activity === 'stale' ? addDays(latest, -pr.int(100, 520)) : null, disabledOn: null,
      copilotInactive: false, teamsInactive: false, company: GUEST_COMPANIES[gi],
    });
  }

  const members = people.filter(p => p.kind === 'member');
  const guests = people.filter(p => p.kind === 'guest');

  // ── Licences ───────────────────────────────────────────────────────────────
  const lr = new Rng(`${seed}|licenses`);
  for (const p of members) {
    if (p.frontline) { p.licenses.push('SPE_F1'); continue; }
    const itOrFinance = p.department === 'IT Operations' || p.department === 'Legal' || (p.department === 'Finance' && lr.chance(0.5));
    p.licenses.push(itOrFinance || lr.chance(0.18) ? 'SPE_E5' : 'SPE_E3');
    if (p.department === 'IT Operations' || (p.department === 'Engineering' && lr.chance(0.25))) p.licenses.push('AAD_PREMIUM_P2');
    if ((p.department === 'Finance' || p.department === 'Sales') && lr.chance(0.4)) p.licenses.push('POWER_BI_PRO');
  }
  // Copilot pilot: 15 seats, a third of them effectively unused.
  const copilotCandidates = lr.sample(members.filter(p => !p.frontline && p.enabled), 15);
  copilotCandidates.forEach((p, i) => { p.licenses.push('Microsoft_365_Copilot'); p.copilotInactive = i < 5; });

  // Licence-waste stories the M365 reports are built to find:
  const leavers = members.filter(p => !p.enabled);
  leavers.slice(0, 4).forEach(() => { /* keep their licences: disabled-but-licensed */ });
  leavers.slice(4).forEach(p => { p.licenses = []; });                       // properly offboarded
  const dup = lr.sample(members.filter(p => p.enabled && !p.frontline && p.licenses.includes('SPE_E5')), 4);
  dup.slice(0, 2).forEach(p => p.licenses.push('EMSPREMIUM'));              // covered by E5
  const dup2 = lr.sample(members.filter(p => p.enabled && p.licenses.includes('SPE_E3') && !p.licenses.includes('EMSPREMIUM')), 3);
  dup2.slice(0, 2).forEach(p => p.licenses.push('OFFICESUBSCRIPTION'));     // covered by E3
  dup2.slice(2).forEach(p => p.licenses.push('AAD_PREMIUM'));               // Entra P1 is inside E3
  lr.sample(members.filter(p => p.enabled && p.licenses.length > 0), 8).forEach(p => { p.teamsInactive = true; });
  // A handful of enabled accounts with no licence at all (service-style accounts and new starters).
  lr.sample(members.filter(p => p.enabled && !p.frontline && !p.licenses.includes('SPE_E5')), 5).forEach(p => { p.licenses = []; });
  // A few guests were licensed by mistake.
  lr.sample(guests, 3).forEach(g => g.licenses.push('SPE_E3'));

  // IT people hold the privileged accounts and own resource groups.
  const admins = members.filter(p => p.department === 'IT Operations').slice(0, 6);

  // ── Resource groups ────────────────────────────────────────────────────────
  const rr = new Rng(`${seed}|rgs`);
  const costCentre: Record<string, string> = {};
  const cc = (app: string) => (costCentre[app] ??= `CC-${rr.int(1100, 4900)}`);
  const owner = () => rr.pick(admins).upn;
  const rgs: Rg[] = [];

  const add = (sb: string, name: string, loc: keyof typeof LOCATIONS, env: Env, app: string, extra: Record<string, string> = {}, tagged = true) => {
    const tags: Record<string, string> = tagged
      ? { Environment: env, Application: app, CostCenter: cc(app), Owner: owner(), ...extra }
      : {};
    rgs.push({ sub: sub(sb), name, location: LOCATIONS[loc], env, app, tags, createdOn: addDays(latest, -rr.int(60, 1100)) });
  };

  // Production
  add('prod', 'rg-hub-network-prod-weu-001', 'weu', 'Shared', 'Hub Network');
  add('prod', 'rg-hub-network-prod-neu-001', 'neu', 'Shared', 'Hub Network');
  add('prod', 'rg-erp-prod-weu-001', 'weu', 'Production', 'ERP');
  add('prod', 'rg-webshop-prod-weu-001', 'weu', 'Production', 'Webshop');
  add('prod', 'rg-crm-prod-weu-001', 'weu', 'Production', 'CRM');
  add('prod', 'rg-data-platform-prod-weu-001', 'weu', 'Production', 'Data Platform');
  add('prod', 'rg-hr-portal-prod-weu-001', 'weu', 'Production', 'HR Portal');
  add('prod', 'rg-avd-prod-weu-001', 'weu', 'Production', 'Virtual Desktop');
  add('prod', 'rg-monitoring-prod-weu-001', 'weu', 'Shared', 'Monitoring');
  add('prod', 'rg-backup-prod-weu-001', 'weu', 'Shared', 'Backup');
  add('prod', 'rg-security-prod-weu-001', 'weu', 'Shared', 'Security');
  add('prod', 'rg-integration-prod-weu-001', 'weu', 'Production', 'Integration');
  // Non-production
  add('nonprod', 'rg-erp-test-weu-001', 'weu', 'Staging', 'ERP');
  add('nonprod', 'rg-erp-dev-weu-001', 'weu', 'Development', 'ERP');
  add('nonprod', 'rg-webshop-test-weu-001', 'weu', 'Staging', 'Webshop');
  add('nonprod', 'rg-crm-dev-weu-001', 'weu', 'Development', 'CRM');
  add('nonprod', 'rg-data-platform-dev-weu-001', 'weu', 'Development', 'Data Platform');
  add('nonprod', 'rg-devops-shared-weu-001', 'weu', 'Shared', 'DevOps');
  add('nonprod', 'rg-integration-test-weu-001', 'weu', 'Staging', 'Integration');
  add('nonprod', 'rg-poc-iot-neu-001', 'neu', 'Development', 'IoT Pilot');
  // Sandbox: time-boxed, with the platform's default Expiration / Owner tags
  const sbx = rr.sample(members.filter(p => p.department === 'Engineering' || p.department === 'IT Operations'), 6);
  sbx.forEach((p, i) => {
    const exp = addDays(latest, rr.int(-25, 70)).toISOString().slice(0, 10);
    add('sandbox', `rg-sandbox-${p.first.toLowerCase()}-${String(i + 1).padStart(3, '0')}`, 'weu', 'Sandbox', 'Sandbox',
      { Owner: p.upn, Expiration: exp, CostCenter: 'CC-0000' });
  });
  add('sandbox', 'rg-hackathon-q3-weu-001', 'weu', 'Sandbox', 'Hackathon', { Expiration: addDays(latest, -12).toISOString().slice(0, 10) });
  // Service-created and forgotten groups: untagged, so nobody owns them
  add('prod', 'NetworkWatcherRG', 'weu', 'Shared', 'Network Watcher', {}, false);
  add('prod', 'DefaultResourceGroup-WEU', 'weu', 'Shared', 'Default', {}, false);
  add('prod', 'cloud-shell-storage-westeurope', 'weu', 'Shared', 'Cloud Shell', {}, false);
  add('prod', 'AzureBackupRG_westeurope_1', 'weu', 'Shared', 'Backup', {}, false);
  add('nonprod', 'rg-temp-migration-test', 'weu', 'Development', 'Migration', {}, false);
  add('sandbox', 'rg-test-1', 'weu', 'Sandbox', 'Test', {}, false);

  return {
    seed, tenantId: r.guid(), tenantName, domain, runDates, latest, subs, rgs, people, members, guests, admins,
    locationOf: code => LOCATIONS[code],
  };
}

// ─── Per-person helpers shared by reports ─────────────────────────────────────

/** The person's last interactive sign-in as seen on a given run date (null = never). */
export function lastSignIn(p: Person, runDate: Date): Date | null {
  if (p.activity === 'never') return null;
  if (p.activity === 'stale') return p.staleSince;
  // After the account was disabled the last sign-in is frozen.
  if (p.disabledOn && runDate.getTime() >= p.disabledOn.getTime()) return p.staleSince;
  const g = rngFor(p.id, runDate.toISOString().slice(0, 10), 'signin');
  const ago = p.activity === 'daily' ? g.int(0, 2) : g.int(1, 11);
  const d = addDays(runDate, -ago);
  // A user created after that moment cannot have signed in before being created.
  return d.getTime() < p.createdOn.getTime() ? addDays(p.createdOn, 1) : d;
}

export const daysSince = (d: Date | null, runDate: Date): number | null => (d ? daysBetween(runDate, d) : null);

/** Whether the person exists (was created) on the run date. */
export const existsAt = (p: Person, runDate: Date) => p.createdOn.getTime() <= runDate.getTime();

/** Whether the account is enabled on the run date (leavers are disabled part-way through the history). */
export const enabledAt = (p: Person, runDate: Date) => p.enabled || (p.disabledOn !== null && runDate.getTime() < p.disabledOn.getTime());

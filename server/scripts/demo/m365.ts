// The 25 M365 assessment scripts, generated from the fictional people and directory objects.
// Column names, status wording and formats follow what each M365Scripts/*.ps1 emits.

import { rngFor, addDays, daysBetween, dmy } from './rng';
import { World, Person, lastSignIn, existsAt, enabledAt } from './world';
import { Directory, ROLE_IDS } from './directory';

export const SKU: Record<string, { name: string; price: number }> = {
  SPE_E3: { name: 'Microsoft 365 E3', price: 34.9 }, SPE_E5: { name: 'Microsoft 365 E5', price: 55.22 }, SPE_F1: { name: 'Microsoft 365 F3', price: 10 },
  Microsoft_365_Copilot: { name: 'Microsoft 365 Copilot', price: 26 }, POWER_BI_PRO: { name: 'Power BI Pro', price: 12.1 }, AAD_PREMIUM_P2: { name: 'Microsoft Entra ID P2', price: 7.8 },
  EMSPREMIUM: { name: 'Enterprise Mobility + Security E5', price: 14.2 }, OFFICESUBSCRIPTION: { name: 'Microsoft 365 Apps for Enterprise', price: 13.2 },
  AAD_PREMIUM: { name: 'Microsoft Entra ID P1', price: 5.2 }, EXCHANGESTANDARD: { name: 'Exchange Online Plan 1', price: 4 },
};
const nameOf = (sku: string) => SKU[sku]?.name ?? sku;
const priceOf = (sku: string) => SKU[sku]?.price ?? 0;

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const bytesText = (b: number) => `${(b / 1024 ** 3).toFixed(3)} GB (${b.toLocaleString('en-US')} bytes)`;
const refresh = (runDate: Date) => ymd(addDays(runDate, -2));          // usage reports lag by two days

/** "x days ago" values were authored against the latest run; keep recent activity recent, let old activity age. */
const agoAt = (agoAtLatest: number, latest: Date, runDate: Date) => (agoAtLatest <= 14 ? agoAtLatest : Math.max(0, agoAtLatest - daysBetween(latest, runDate)));

type Rows = Record<string, any[]>;

export function m365Run(world: World, dir: Directory, w: number): Rows {
  const runDate = world.runDates[w];
  const latest = world.latest;
  const exist = world.people.filter(p => existsAt(p, runDate));
  const members = exist.filter(p => p.kind === 'member');
  const guests = exist.filter(p => p.kind === 'guest');
  const active = members.filter(p => enabledAt(p, runDate));
  const last = (p: Person) => lastSignIn(p, runDate);
  const days = (p: Person) => { const d = last(p); return d ? daysBetween(runDate, d) : null; };
  const out: Rows = {};

  // ── exchange ──
  const rooms = ['Room Amsterdam-1', 'Room Warsaw-2', 'Room Berlin-1'];
  out['MailboxReport.ps1'] = [
    ...active.map(p => {
      const g = rngFor('mbx', p.id);
      const l = last(p);
      return { DisplayName: p.displayName, PrimarySmtpAddress: p.mail, RecipientType: 'UserMailbox', ItemCount: g.int(1200, 62000), TotalSize: bytesText(g.int(120_000_000, 28_000_000_000)), LastLogonTime: l ? iso(addDays(l, 0)) : null, WhenCreated: iso(p.createdOn) };
    }),
    ...dir.shared.map(s => ({ DisplayName: s.name, PrimarySmtpAddress: s.smtp, RecipientType: 'SharedMailbox', ItemCount: s.items, TotalSize: bytesText(s.sizeBytes), LastLogonTime: s.lastLogonDaysAgo === null ? null : iso(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate))), WhenCreated: iso(s.createdOn) })),
    ...rooms.map((n, i) => ({ DisplayName: n, PrimarySmtpAddress: `${n.toLowerCase().replace(/ /g, '.')}@${world.domain}`, RecipientType: 'RoomMailbox', ItemCount: 400 + i * 90, TotalSize: bytesText(52_000_000 + i * 9_000_000), LastLogonTime: null, WhenCreated: iso(addDays(latest, -900 - i * 40)) })),
  ];
  out['SharedMailboxes.ps1'] = dir.shared.map(s => ({
    DisplayName: s.name, PrimarySmtpAddress: s.smtp, WhenCreated: iso(s.createdOn), ItemCount: s.items, TotalSize: bytesText(s.sizeBytes), DelegateCount: s.delegates.length,
    Delegates: s.delegates.join('; '), LastLogonTime: s.lastLogonDaysAgo === null ? null : iso(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate))),
  }));

  // ── finops ──
  const waste = (p: Person) => p.licenses.map(nameOf).join('; ');
  out['Disabled-Licensed-Users.ps1'] = members.filter(p => !enabledAt(p, runDate) && p.licenses.length > 0 && daysBetween(runDate, p.createdOn) > 30).map(p => {
    const l = last(p); const d = l ? daysBetween(runDate, l) : null;
    return { DisplayName: p.displayName, UserPrincipalName: p.upn, Department: p.department, LastSignIn: l ? iso(l) : null, DaysSinceLastSignIn: d ?? 'Never', LicenseCount: p.licenses.length, Licenses: waste(p), Status: 'Disabled - License Waste' };
  });

  const dupRows: any[] = [];
  const covers: Record<string, string> = { EMSPREMIUM: 'SPE_E5', OFFICESUBSCRIPTION: 'SPE_E3', AAD_PREMIUM: 'SPE_E3' };
  for (const p of active) for (const red of Object.keys(covers)) {
    if (p.licenses.includes(red) && p.licenses.includes(covers[red])) {
      const g = rngFor('dup', p.id, red);
      const overlap = red === 'OFFICESUBSCRIPTION' ? 100 : g.pick([100, 100, 88]);
      dupRows.push({
        DisplayName: p.displayName, UserPrincipalName: p.upn, AccountEnabled: true, RedundantSku: red, RedundantSkuName: nameOf(red), CoveredBySku: covers[red], CoveredBySkuName: nameOf(covers[red]),
        SharedPlanCount: red === 'EMSPREMIUM' ? 9 : red === 'OFFICESUBSCRIPTION' ? 6 : 3, OverlapPercent: overlap, PriceKnown: true, MonthlyWasteEUR: priceOf(red), AnnualWasteEUR: Number((priceOf(red) * 12).toFixed(2)),
        Note: overlap === 100 ? 'All service plans of the redundant SKU are already included in the covering SKU' : 'Most service plans are already included in the covering SKU', Status: overlap === 100 ? 'OVER-PROVISIONED' : 'REVIEW',
      });
    }
  }
  out['Duplicate-License-Assignments.ps1'] = dupRows;

  out['Guest-Licensed-Users.ps1'] = guests.filter(g => g.licenses.length > 0).map(g => {
    const l = last(g); const d = l ? daysBetween(runDate, l) : null;
    const monthly = g.licenses.reduce((s, k) => s + priceOf(k), 0);
    return {
      DisplayName: g.displayName, UserPrincipalName: g.upn, Mail: g.mail, AccountEnabled: true, InvitationState: l ? 'Accepted' : 'PendingAcceptance', LicenseCount: g.licenses.length,
      Licenses: waste(g), SkuPartNumbers: g.licenses.join('; '), LastSignIn: l ? ymd(l) : 'Never', DaysSinceSignIn: d, CreatedDateTime: ymd(g.createdOn), PriceKnown: true,
      MonthlyCostEUR: Number(monthly.toFixed(2)), AnnualCostEUR: Number((monthly * 12).toFixed(2)), Status: d === null || d >= 90 ? 'INACTIVE' : 'OVER-PROVISIONED',
    };
  }).sort((a, b) => b.MonthlyCostEUR - a.MonthlyCostEUR || a.DisplayName.localeCompare(b.DisplayName));

  out['Inactive-Copilot-Users.ps1'] = active.filter(p => p.licenses.includes('Microsoft_365_Copilot')).map(p => {
    const g = rngFor('copilot', p.id);
    const ago = p.copilotInactive ? 95 + g.int(0, 120) - daysBetween(latest, runDate) : g.int(0, 20);
    return { p, ago };
  }).filter(x => x.ago > 90).map(({ p, ago }) => ({ ReportRefreshDate: refresh(runDate), UserPrincipalName: p.upn, LastActivityDate: ymd(addDays(runDate, -ago)), DaysSinceLastActivity: ago }))
    .sort((a, b) => a.LastActivityDate.localeCompare(b.LastActivityDate) || a.UserPrincipalName.localeCompare(b.UserPrincipalName));

  out['Inactive-Licensed-Users.ps1'] = active.filter(p => p.licenses.length > 0 && (last(p) === null ? daysBetween(runDate, p.createdOn) > 90 : (days(p) ?? 0) >= 90)).map(p => ({
    DisplayName: p.displayName, UserPrincipalName: p.upn, Department: p.department, LastSignIn: last(p) ? iso(last(p)!) : null, DaysSinceSignIn: days(p) ?? 'Never', LicenseCount: p.licenses.length,
    Licenses: p.licenses.join('; '), Status: 'Inactive - License Waste',
  }));

  out['Inactive-Teams-Users.ps1'] = active.filter(p => p.licenses.length > 0 && !p.frontline).map(p => {
    const g = rngFor('teams', p.id, w);
    const d = days(p);
    const inactive = p.teamsInactive || (d !== null && d >= 90) || d === null;
    const idle = !inactive && g.chance(0.05);
    if (!inactive && !idle) return null;
    const lastAct = inactive ? (d === null ? null : addDays(runDate, -Math.max(d, 90 + g.int(0, 40)))) : addDays(runDate, -g.int(10, 60));
    const total = inactive ? 0 : g.int(1, 7);
    return {
      UserPrincipalName: p.upn, LastActivityDate: lastAct ? ymd(lastAct) : 'Never', DaysSinceLastActivity: lastAct ? daysBetween(runDate, lastAct) : null, TeamChatMessages: inactive ? 0 : g.int(0, 3), PrivateChatMessages: inactive ? 0 : g.int(0, 3),
      Calls: 0, Meetings: inactive ? 0 : g.int(0, 2), TotalInteractions: total, ReportPeriod: 'D90', ReportRefreshDate: refresh(runDate), Status: inactive ? 'INACTIVE' : 'IDLE',
    };
  }).filter(Boolean).sort((a: any, b: any) => a.TotalInteractions - b.TotalInteractions || a.UserPrincipalName.localeCompare(b.UserPrincipalName));

  out['Licensed-Shared-Mailboxes.ps1'] = dir.shared.filter(s => s.licensed).map(s => ({
    ReportRefreshDate: refresh(runDate), UserPrincipalName: s.smtp, Storage: s.sizeBytes, LastActivityDate: s.lastLogonDaysAgo === null ? null : ymd(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate))), Enabled: s.signInEnabled, Licenses: s.licensed,
  }));

  out['Licenses-Report.ps1'] = licensesReport(world, w);

  out['Underutilized-Licensed-Users.ps1'] = active.filter(p => !p.frontline && (p.licenses.includes('SPE_E3') || p.licenses.includes('SPE_E5')) && rngFor('under', p.id).chance(0.14)).map(p => {
    const g = rngFor('under', p.id, 'row');
    const lastAct = addDays(runDate, -g.int(2, 40));
    return { ReportRefreshDate: refresh(runDate), UserPrincipalName: p.upn, LastActivationDate: ymd(addDays(p.createdOn, g.int(1, 30))), LastActivityDate: ymd(lastAct), ReportPeriod: 'D180', Licenses: p.licenses.join('; ') };
  });

  // ── governance ──
  out['Empty-Distribution-Groups.ps1'] = dir.dls.filter(d => d.members === 0 || d.owners.length === 0).map(d => ({
    DisplayName: d.name, PrimarySmtpAddress: d.smtp, GroupType: 'Universal', RecipientTypeDetails: 'MailUniversalDistributionGroup', MemberCount: d.members, OwnerCount: d.owners.length, Owners: d.owners.join('; '),
    NoMembers: d.members === 0, NoOwners: d.owners.length === 0, MemberFetchError: null, HiddenFromGAL: d.hidden, WhenCreated: iso(d.created), WhenChanged: iso(d.changed),
  }));

  out['Enterprise-Apps-Audit.ps1'] = dir.entApps.map(a => ({
    'Enterprise App Name': a.name, ObjID: a.id, AppId: a.appId, SSOUrl: a.ssoUrl, LastSignIn: a.lastSignInDaysAgo === null ? null : dmy(addDays(runDate, -agoAt(a.lastSignInDaysAgo, latest, runDate))),
    'Assignment Required': a.assignmentRequired, 'Member Count': a.members, AppOwners: a.owners.join(','), CreatedOn: dmy(a.createdOn),
  }));
  out['Enterprise-Apps-Inactive.ps1'] = dir.entApps.filter(a => a.lastSignInDaysAgo === null || agoAt(a.lastSignInDaysAgo, latest, runDate) >= 90).map(a => ({
    EnterpriseAppName: a.name, ObjID: a.id, AppId: a.appId, SSOUrl: a.ssoUrl, LastSignIn: a.lastSignInDaysAgo === null ? 'Error' : dmy(addDays(runDate, -agoAt(a.lastSignInDaysAgo, latest, runDate))),
    SCIMStatus: a.scim, AssignmentRequired: a.assignmentRequired, MemberCount: a.members, AppOwners: a.owners.join(','), CreatedOn: dmy(a.createdOn),
  }));

  out['Groups-Without-Owner.ps1'] = dir.groups.filter(g => g.owners.length === 0).map(g => ({ DisplayName: g.name, GroupId: g.id, Mail: g.mail, GroupTypes: g.types, CreatedDateTime: iso(g.created), OwnerCount: 0, Risk: 'No owner - governance risk' }));

  out['Guest-User-Audit.ps1'] = guests.map(g => {
    const l = last(g); const stale = l === null || daysBetween(runDate, l) > 180;
    return {
      DisplayName: g.displayName, Email: g.mail, UserPrincipalName: g.upn, CreatedDateTime: iso(g.createdOn), LastSignIn: l ? iso(l) : null, ExternalUserState: l ? 'Accepted' : 'PendingAcceptance',
      DaysSinceCreation: daysBetween(runDate, g.createdOn), IsStale: stale, Recommendation: l === null ? 'Never signed in - consider removing' : stale ? 'Inactive 180+ days - review' : 'Active - no action needed',
    };
  });

  out['Inactive-Shared-Mailboxes.ps1'] = dir.shared.filter(s => s.lastLogonDaysAgo === null || agoAt(s.lastLogonDaysAgo, latest, runDate) >= 90).map(s => {
    const act = s.lastLogonDaysAgo === null ? null : addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate));
    return {
      DisplayName: s.name, UserPrincipalName: s.smtp, CreatedDate: ymd(s.createdOn), LastActivityDate: act ? ymd(act) : null, ItemCount: s.items, StorageUsedMB: Math.round(s.sizeBytes / 1024 ** 2),
      LastMailReceived: s.lastMailInDaysAgo === null ? null : iso(addDays(runDate, -agoAt(s.lastMailInDaysAgo, latest, runDate))), LastMailSent: s.lastMailOutDaysAgo === null ? null : iso(addDays(runDate, -agoAt(s.lastMailOutDaysAgo, latest, runDate))), MailboxType: 'shared',
    };
  });

  out['Inactive-Users.ps1'] = active.filter(p => last(p) === null ? daysBetween(runDate, p.createdOn) > 90 : (days(p) ?? 0) >= 90).map(p => {
    const l = last(p);
    const nonInt = l ? addDays(l, rngFor('ni', p.id).int(0, 20)) : null;
    const any = l && nonInt ? (nonInt > l ? nonInt : l) : null;
    return { DisplayName: p.displayName, UserPrincipalName: p.upn, Department: p.department, LastInteractive: l ? iso(l) : null, LastNonInteractive: nonInt ? iso(nonInt) : null, LastAnyActivity: any ? iso(any) : null, DaysSinceActivity: any ? daysBetween(runDate, any) : 'Never', Status: 'Inactive (>=90 days or never)' };
  });

  out['Non-Admin-Privileged-Users.ps1'] = dir.privileged.filter(x => !/admin/i.test(x.person.displayName) && !world.admins.includes(x.person)).map(x => ({
    DisplayName: x.person.displayName, UserPrincipalName: x.person.upn, AssignedRole: x.role, RoleId: x.roleId, PrincipalId: x.person.id, AssignmentType: x.type,
    PIMScheduleInfo: x.type === 'PIM Eligible' ? (x.expires ? `Expires: ${iso(x.expires)}` : 'No expiry') : 'N/A', Status: 'Non-Admin User with Privileged Role',
  }));

  out['Shared-Mailboxes-Without-Delegates.ps1'] = dir.shared.filter(s => s.delegates.length === 0).map(s => {
    const elsewhere = s.sendAs.length > 0 || s.signInEnabled;
    return {
      DisplayName: s.name, PrimarySmtpAddress: s.smtp, WhenCreated: iso(s.createdOn), FullAccessPermissions: '', SendAsPermissions: s.sendAs.join('; '), SendOnBehalfPermissions: '',
      ForwardingAddress: s.forwarding, InboxRuleCount: s.rules, Status: elsewhere ? 'No direct delegates but access exists elsewhere' : 'No access of any kind - fully abandoned',
    };
  });

  out['Unlicensed-Users.ps1'] = active.filter(p => p.licenses.length === 0 && daysBetween(runDate, p.createdOn) > 0).map(p => ({
    DisplayName: p.displayName, UserPrincipalName: p.upn, Department: p.department, JobTitle: p.jobTitle, CreatedDateTime: iso(p.createdOn), AccountEnabled: true, LicenseCount: 0,
  }));

  // ── security ──
  const auditRows: any[] = [];
  for (const a of dir.apps) {
    const owners = a.owners.join('; ');
    const cred = (type: string, s: { name: string; end: Date }) => {
      const d = daysBetween(s.end, runDate);
      auditRows.push({ DisplayName: a.displayName, AppId: a.appId, CreatedDateTime: dmy(a.createdOn), CredentialType: type, CredentialName: s.name, ExpiryDate: dmy(s.end), DaysUntilExpiry: d, SignInAudience: a.audience, Owners: owners, Status: d < 0 ? 'EXPIRED' : d < 30 ? 'Expiring soon' : 'OK' });
    };
    a.secrets.forEach(s => cred('Secret', s));
    a.certs.forEach(c => cred('Certificate', c));
    if (a.secrets.length + a.certs.length === 0) auditRows.push({ DisplayName: a.displayName, AppId: a.appId, CreatedDateTime: dmy(a.createdOn), CredentialType: null, CredentialName: null, ExpiryDate: null, DaysUntilExpiry: null, SignInAudience: a.audience, Owners: owners, Status: 'No credentials' });
  }
  out['App-Registration-Audit.ps1'] = auditRows.filter(r => existsAt({ createdOn: new Date(r.CreatedDateTime.split('.').reverse().join('-')) } as Person, runDate));

  out['App-Registration-Permissions.ps1'] = dir.apps.map(a => ({
    DisplayName: a.displayName, AppId: a.appId, CreatedOn: dmy(a.createdOn), ApplicationPermissions: a.appPerms.join('; '), DelegatePermissions: a.delegatedPerms.join('; '), CertificateCount: a.certs.length, SecretCount: a.secrets.length,
    ApplicationIdUri: a.idUri, LastSignIn: a.lastSignInDaysAgo === null ? null : dmy(addDays(runDate, -agoAt(a.lastSignInDaysAgo, latest, runDate))),
  }));

  out['Enabled-Shared-Mailboxes.ps1'] = dir.shared.filter(s => s.signInEnabled).map(s => ({
    ReportRefreshDate: refresh(runDate), UserPrincipalName: s.smtp, Storage: s.sizeBytes, LastActivityDate: s.lastLogonDaysAgo === null ? null : ymd(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate))), Enabled: true,
  }));

  out['Exchange-Service-Principals.ps1'] = dir.apps.filter(a => a.appPerms.some(p => p === 'Mail.Send') || /graph|crm|backup/.test(a.displayName)).slice(0, 5).flatMap(a => {
    const roles: Array<[string, string, string | null]> = [['Application Mail.Send', 'Mail Recipients', null], ['Application Mail.Read', 'Mail Recipients', null]];
    return roles.slice(0, a.displayName.includes('graph') ? 2 : 1).map(([role, , scope], i) => ({
      ApplicationDisplayName: a.displayName, AppId: a.appId, ServicePrincipalObjectId: a.spId, AssignmentName: `${role.replace('Application ', '')}-${a.displayName}-${i}`, RoleAssignee: a.spId, Role: role, MatchedRecipients: i === 0 ? `Shared mailbox <${dirShared(dir, 0)}>` : '',
      Enabled: true, RecipientWriteScope: scope ?? 'None', ConfigWriteScope: 'None', CustomRecipientWriteScope: scope ? 'Scoped' : null, CustomConfigWriteScope: null, ScopeRecipientFilter: scope ? "Department -eq 'Sales'" : null, ScopeExclusive: false,
    }));
  });

  out['Risky-Sign-Ins.ps1'] = riskySignIns(world, w);
  return out;
}

const dirShared = (dir: Directory, i: number) => dir.shared[i]?.smtp ?? '';

export function licensesReport(world: World, w: number): any[] {
  const people = world.people.filter(p => existsAt(p, world.runDates[w]));
  const spare: Record<string, number> = { SPE_E3: 8, SPE_E5: 3, SPE_F1: 6, Microsoft_365_Copilot: 0, POWER_BI_PRO: 4, AAD_PREMIUM_P2: 2, EMSPREMIUM: 3, OFFICESUBSCRIPTION: 3, AAD_PREMIUM: 2, EXCHANGESTANDARD: 4 };
  const shared = { EXCHANGESTANDARD: 2, SPE_E3: 1 } as Record<string, number>;
  const rows = Object.keys(SKU).map(sku => {
    const used = people.filter(p => p.licenses.includes(sku)).length + (shared[sku] ?? 0);
    const purchased = used + spare[sku];
    const unit = priceOf(sku);
    const r2 = (n: number) => Number(n.toFixed(2));
    return {
      LicenseName: nameOf(sku), SkuPartNumber: sku, PriceKnown: true, UnitPriceEUR: unit, LicensesPurchased: purchased, LicensesUsed: used, LicensesUnused: purchased - used, UtilizationPercent: purchased ? Number(((used / purchased) * 100).toFixed(1)) : 0,
      MonthlyTotalEUR: r2(unit * purchased), MonthlyUsedCostEUR: r2(unit * used), MonthlyWastedCostEUR: r2(unit * (purchased - used)), AnnualTotalEUR: r2(unit * purchased * 12), AnnualUsedCostEUR: r2(unit * used * 12), AnnualWastedCostEUR: r2(unit * (purchased - used) * 12), CapabilityStatus: 'Enabled',
    };
  }).sort((a, b) => b.MonthlyTotalEUR - a.MonthlyTotalEUR);
  const sum = (k: keyof (typeof rows)[number]) => rows.reduce((s, r) => s + Number(r[k]), 0);
  rows.push({
    LicenseName: '** TOTAL **', SkuPartNumber: '', PriceKnown: true, UnitPriceEUR: null as any, LicensesPurchased: sum('LicensesPurchased'), LicensesUsed: sum('LicensesUsed'), LicensesUnused: sum('LicensesUnused'), UtilizationPercent: null as any,
    MonthlyTotalEUR: Number(sum('MonthlyTotalEUR').toFixed(2)), MonthlyUsedCostEUR: Number(sum('MonthlyUsedCostEUR').toFixed(2)), MonthlyWastedCostEUR: Number(sum('MonthlyWastedCostEUR').toFixed(2)),
    AnnualTotalEUR: Number(sum('AnnualTotalEUR').toFixed(2)), AnnualUsedCostEUR: Number(sum('AnnualUsedCostEUR').toFixed(2)), AnnualWastedCostEUR: Number(sum('AnnualWastedCostEUR').toFixed(2)), CapabilityStatus: '',
  });
  return rows;
}

function riskySignIns(world: World, w: number): any[] {
  // The shipped script is a placeholder that emits a sample row; the demo shows the shape it is meant to return.
  const g = rngFor('risky', w);
  const targets = world.members.filter(p => p.enabled && p.activity === 'daily').slice(10, 10 + g.int(2, 4));
  const places = ['Lagos, Nigeria', 'Moscow, Russia', 'Sao Paulo, Brazil', 'Hanoi, Vietnam', 'Bucharest, Romania'];
  return targets.map(p => ({
    UserDisplayName: p.displayName, UserPrincipalName: p.upn, RiskLevel: g.pick(['high', 'medium', 'medium']), RiskState: 'atRisk', IPAddress: `${g.pick([41, 102, 185, 91, 197])}.${g.int(10, 250)}.${g.int(1, 250)}.${g.int(2, 250)}`,
    Location: g.pick(places), CreatedDateTime: iso(addDays(world.runDates[w], -g.int(0, 6))), Status: 'Needs review',
  }));
}

void ROLE_IDS;

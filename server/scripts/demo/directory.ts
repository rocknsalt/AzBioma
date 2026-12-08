// Identity-side objects shared by the M365 reports, Az Governance and the Entra snapshots:
// app registrations, enterprise apps, shared mailboxes, distribution lists, groups and privileged role holders.

import { Rng, addDays } from './rng';
import type { World, Person } from './world';

export interface Secret { name: string; start: Date; end: Date }
export interface AppReg {
  id: string; appId: string; displayName: string; createdOn: Date; audience: 'AzureADMyOrg' | 'AzureADMultipleOrgs';
  owners: string[]; secrets: Secret[]; certs: Secret[]; appPerms: string[]; delegatedPerms: string[]; idUri: string | null; lastSignInDaysAgo: number | null;
  spId: string;
}
export interface EntApp {
  id: string; appId: string; name: string; ssoUrl: string | null; lastSignInDaysAgo: number | null; scim: string;
  assignmentRequired: boolean; members: number; owners: string[]; createdOn: Date; sso: 'saml' | 'oidc' | 'password' | 'none';
}
export interface SharedMbx {
  name: string; smtp: string; createdOn: Date; items: number; sizeBytes: number; delegates: string[]; sendAs: string[]; licensed: string | null;
  signInEnabled: boolean; lastLogonDaysAgo: number | null; lastMailInDaysAgo: number | null; lastMailOutDaysAgo: number | null; forwarding: string | null; rules: number;
}
export interface DistGroup { name: string; smtp: string; members: number; owners: string[]; hidden: boolean; created: Date; changed: Date }
export interface M365Group { id: string; name: string; mail: string; types: string; created: Date; owners: Person[]; members: number }
export interface Privileged { person: Person; role: string; roleId: string; type: 'Active (Permanent)' | 'PIM Eligible'; expires: Date | null }

export interface Directory {
  apps: AppReg[]; entApps: EntApp[]; shared: SharedMbx[]; dls: DistGroup[]; groups: M365Group[]; privileged: Privileged[];
  roleIds: Record<string, string>;
}

export const ROLE_IDS: Record<string, string> = {
  'Global Administrator': '62e90394-69f5-4237-9190-012177145e10',
  'Privileged Role Administrator': 'e8611ab8-c189-46e8-94e1-60213ab1f814',
  'User Administrator': 'fe930be7-5e62-47db-91af-98c3a49a38b1',
  'Exchange Administrator': '29232cdf-9323-42fd-ade2-1d097af3e4de',
  'SharePoint Administrator': 'f28a1f50-f6e7-4571-818b-6a12f2af6b6c',
  'Security Administrator': '194ae4cb-b126-40b2-bd5b-6091b380977d',
  'Conditional Access Administrator': 'b1be1c3e-b65d-4f19-8427-f6fa0d97feb9',
  'Application Administrator': '9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3',
  'Helpdesk Administrator': '729827e3-9c14-49f7-bb1b-9608f156bbb8',
  'Billing Administrator': 'b0f54661-2d74-4c50-afa3-1ec803f12efe',
  'Global Reader': 'f2ef992c-3afb-46b9-b7cf-a126ee74c451',
  'Teams Administrator': '69091246-20e8-4a56-aa4d-066075b2a7a8',
  'Intune Administrator': '3a2c62db-5318-420d-8d74-23affee5d9d5',
  'Groups Administrator': 'fdd7a751-b60b-444a-984c-02652fe8fa1c',
};

const PERMS_APP = ['User.Read.All', 'Group.Read.All', 'Directory.Read.All', 'Mail.Send', 'Sites.Read.All', 'Application.Read.All', 'AuditLog.Read.All', 'Reports.Read.All', 'Policy.Read.All', 'Files.Read.All'];
const PERMS_DELEGATED = ['User.Read', 'offline_access', 'openid', 'profile', 'email', 'Mail.Read', 'Calendars.Read', 'Files.ReadWrite', 'Sites.ReadWrite.All'];

export function buildDirectory(world: World, seed = world.seed): Directory {
  const r = new Rng(`${seed}|directory`);
  const L = world.latest;
  const T = world.tenantName.toLowerCase();
  const admins = world.admins;
  const members = world.members.filter(p => p.enabled);

  // ── App registrations ──
  const appDefs: Array<[string, 'AzureADMyOrg' | 'AzureADMultipleOrgs', number, number, number, number | null]> = [
    // name, audience, #secrets, #certs, #app perms, last sign-in (days ago)
    ['azpilot-erp-api', 'AzureADMyOrg', 1, 1, 2, 0], ['azpilot-erp-portal', 'AzureADMyOrg', 1, 0, 0, 0], ['azpilot-webshop-frontend', 'AzureADMyOrg', 2, 0, 0, 0],
    ['azpilot-webshop-checkout-api', 'AzureADMyOrg', 1, 1, 1, 0], ['azpilot-crm-connector', 'AzureADMyOrg', 1, 0, 3, 1], ['azpilot-data-ingest', 'AzureADMyOrg', 1, 1, 2, 0],
    ['azpilot-hr-portal-sso', 'AzureADMyOrg', 1, 0, 0, 3], ['azpilot-devops-pipeline', 'AzureADMyOrg', 2, 0, 1, 0], ['azpilot-terraform-sp', 'AzureADMyOrg', 1, 1, 2, 2],
    ['azpilot-backup-agent', 'AzureADMyOrg', 1, 0, 1, 1], ['azpilot-monitoring-exporter', 'AzureADMyOrg', 1, 0, 2, 0], ['azpilot-intranet', 'AzureADMyOrg', 1, 0, 0, 5],
    ['azpilot-powerbi-gateway', 'AzureADMyOrg', 1, 0, 1, 0], ['azpilot-iot-poc', 'AzureADMyOrg', 1, 0, 0, 187], ['azpilot-mobile-app', 'AzureADMultipleOrgs', 0, 0, 0, 2],
    ['azpilot-partner-portal', 'AzureADMultipleOrgs', 1, 0, 0, 1], ['azpilot-graph-automation', 'AzureADMyOrg', 1, 1, 6, 0], ['azpilot-sftp-bridge', 'AzureADMyOrg', 1, 0, 0, 9],
    ['old-poc-app-2023', 'AzureADMyOrg', 1, 0, 0, null], ['test-app-registration', 'AzureADMyOrg', 1, 0, 0, null], ['azpilot-hackathon-demo', 'AzureADMyOrg', 1, 0, 0, 96], ['azpilot-legacy-reporting', 'AzureADMyOrg', 1, 0, 1, 410],
  ];
  const apps: AppReg[] = appDefs.map(([displayName, audience, nSecrets, nCerts, nAppPerms, signIn]) => {
    const created = addDays(L, -r.int(90, 1300));
    const mkSecret = (kind: string): Secret => {
      // Spread of states: expired, expiring soon, healthy. The expiry story the App-Registration-Audit report tells.
      const end = addDays(L, r.weighted<number>([[-r.int(8, 140), 2], [r.int(6, 55), 2], [r.int(70, 700), 5]]));
      return { name: kind === 'cert' ? `${displayName}-cert` : r.pick(['client-secret', 'Pipeline secret', 'prod-secret-2025', 'automation', 'Secret 1']), start: addDays(end, -r.pick([180, 365, 730])), end };
    };
    const owners = r.sample(admins, r.int(0, 2)).map(p => p.upn);
    return {
      id: r.guid(), appId: r.guid(), spId: r.guid(), displayName, createdOn: created, audience, owners,
      secrets: Array.from({ length: nSecrets }, () => mkSecret('secret')), certs: Array.from({ length: nCerts }, () => mkSecret('cert')),
      appPerms: r.sample(PERMS_APP, nAppPerms), delegatedPerms: r.chance(0.7) ? r.sample(PERMS_DELEGATED, r.int(1, 4)) : [],
      idUri: r.chance(0.55) ? `api://${r.guid()}` : null, lastSignInDaysAgo: signIn,
    };
  });

  // ── Enterprise apps (third-party SaaS wired to Entra SSO) ──
  const saas: Array<[string, 'saml' | 'oidc' | 'password', boolean, number | null, string, number]> = [
    ['Salesforce', 'saml', true, 0, 'Active', 38], ['ServiceNow', 'saml', true, 0, 'Active', 22], ['Slack', 'oidc', false, 0, 'Active', 96], ['Zoom', 'saml', false, 1, 'NotConfigured', 104],
    ['DocuSign', 'saml', true, 3, 'NotConfigured', 27], ['Atlassian Cloud', 'saml', true, 0, 'Active', 71], ['Adobe Acrobat Sign', 'oidc', false, 112, 'NotConfigured', 9], ['Miro', 'saml', false, 2, 'NotConfigured', 33],
    ['Notion', 'oidc', false, 8, 'NotConfigured', 41], ['Figma', 'saml', false, 4, 'NotConfigured', 17], ['Asana', 'oidc', false, 267, 'NotConfigured', 6], ['HubSpot', 'oidc', false, 1, 'NotConfigured', 24],
    ['Workday', 'saml', true, 0, 'Active', 118], ['GitHub Enterprise Cloud - azpilot', 'saml', true, 0, 'Active', 34], ['Datadog', 'saml', false, 5, 'NotConfigured', 12], ['PagerDuty', 'saml', true, 6, 'Active', 11],
    ['Dropbox Business', 'oidc', false, 143, 'NotConfigured', 5], ['Lucidchart', 'saml', false, 198, 'NotConfigured', 4], ['Smartsheet', 'saml', false, 12, 'NotConfigured', 15], ['SurveyMonkey', 'password', false, 321, 'NotConfigured', 3],
    ['Canva', 'oidc', false, 14, 'NotConfigured', 19], ['Trello', 'oidc', false, 205, 'NotConfigured', 4], ['Box', 'saml', false, 389, 'NotConfigured', 2], ['Cisco Webex', 'saml', false, 118, 'NotConfigured', 7],
    ['1Password Business', 'saml', true, 0, 'Active', 109], ['Concur', 'saml', true, 7, 'Active', 52], ['Personio', 'saml', true, 1, 'Active', 14], ['Greenhouse', 'saml', false, 36, 'NotConfigured', 6],
    ['Lattice', 'oidc', false, 22, 'NotConfigured', 18], ['Postman', 'oidc', false, 91, 'NotConfigured', 8],
  ];
  const entApps: EntApp[] = saas.map(([name, sso, scimOn, signIn, scim, memberCount]) => ({
    id: r.guid(), appId: r.guid(), name, ssoUrl: sso === 'password' ? null : `https://${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example/sso/${T}`,
    lastSignInDaysAgo: signIn, scim: scimOn ? scim : scim === 'Active' ? 'Active' : 'Disabled', assignmentRequired: r.chance(0.6), members: memberCount,
    owners: r.sample(admins, r.int(0, 2)).map(p => p.upn), createdOn: addDays(L, -r.int(120, 1400)), sso,
  }));

  // ── Shared mailboxes ──
  const sharedDefs: Array<[string, string | null, boolean, number | null, boolean]> = [
    // name, licence, sign-in enabled, last activity days ago, has delegates
    ['Info', null, false, 0, true], ['Support', null, false, 0, true], ['Sales', 'SPE_E3', true, 0, true], ['HR Team', null, false, 4, true], ['Finance', 'EXCHANGESTANDARD', false, 1, true],
    ['Invoices', null, false, 0, true], ['Careers', null, false, 61, true], ['Marketing', 'EXCHANGESTANDARD', true, 18, true], ['Facilities', null, false, 214, false],
    ['Old Webshop Orders', null, true, 402, false], ['Press', null, false, null, false],
  ];
  const shared: SharedMbx[] = sharedDefs.map(([n, lic, signIn, act, deleg]) => {
    const smtp = `${n.toLowerCase().replace(/ /g, '.')}@${world.domain}`;
    const delegatePool = world.members.filter(p => p.enabled && p.department !== 'Warehouse');
    return {
      name: n, smtp, createdOn: addDays(L, -r.int(200, 1600)), items: act === null ? 0 : r.int(120, 48000), sizeBytes: act === null ? 0 : r.int(80_000_000, 18_000_000_000),
      delegates: deleg ? r.sample(delegatePool, r.int(1, 5)).map(p => p.displayName) : [], sendAs: deleg && r.chance(0.6) ? r.sample(delegatePool, r.int(1, 2)).map(p => p.upn) : [],
      licensed: lic, signInEnabled: signIn, lastLogonDaysAgo: act, lastMailInDaysAgo: act === null ? null : act + r.int(0, 3), lastMailOutDaysAgo: act === null || act > 100 ? null : act + r.int(0, 9),
      forwarding: n === 'Old Webshop Orders' ? `archive@${world.domain}` : null, rules: r.int(0, 6),
    };
  });

  // ── Distribution lists ──
  const dlDefs: Array<[string, number, number]> = [['All Staff', 131, 1], ['Engineering', 28, 1], ['Warehouse Shift A', 11, 1], ['Warehouse Shift B', 9, 0], ['Store Managers', 6, 1], ['Project Phoenix', 0, 0], ['Old Intranet Editors', 0, 0], ['Legal Review', 3, 0], ['Event Committee 2024', 0, 1], ['IT Alerts', 7, 2], ['Board Papers', 0, 0], ['Finance Approvers', 5, 1]];
  const dls: DistGroup[] = dlDefs.map(([n, m, o]) => ({
    name: n, smtp: `${n.toLowerCase().replace(/ /g, '-')}@${world.domain}`, members: m, owners: o ? r.sample(world.members.filter(p => p.enabled), o).map(p => p.displayName) : [],
    hidden: r.chance(0.12), created: addDays(L, -r.int(300, 1700)), changed: addDays(L, -r.int(10, 900)),
  }));

  // ── Microsoft 365 groups ──
  const groupDefs = ['Engineering', 'Sales EMEA', 'Marketing Campaigns', 'Customer Support', 'IT Operations', 'Finance', 'HR Announcements', 'Warehouse Planning', 'Project Phoenix', 'Hackathon Q3', 'Webshop Squad', 'ERP Rollout', 'Data Platform Guild', 'Store Operations', 'Legal & Compliance', 'Old Marketing Events', 'Intranet Editors', 'Partner Collaboration'];
  const groups: M365Group[] = groupDefs.map((n, i) => {
    const noOwner = ['Hackathon Q3', 'Old Marketing Events', 'Project Phoenix', 'Intranet Editors', 'Partner Collaboration'].includes(n);
    const owners = noOwner ? [] : r.sample(members, r.int(1, 2));
    return { id: r.guid(), name: n, mail: `${n.toLowerCase().replace(/[^a-z0-9]+/g, '')}@${world.domain}`, types: i % 4 === 3 ? '' : 'Unified', created: addDays(L, -r.int(60, 1300)), owners, members: r.int(3, 60) };
  });

  // ── Privileged roles ──
  const privileged: Privileged[] = [];
  const admin = (p: Person, role: string, type: Privileged['type'] = 'Active (Permanent)', expires: Date | null = null) =>
    privileged.push({ person: p, role, roleId: ROLE_IDS[role], type, expires });
  admins.forEach((p, i) => {
    admin(p, i < 2 ? 'Global Administrator' : 'User Administrator');
    if (i % 2 === 0) admin(p, 'Exchange Administrator', 'PIM Eligible', addDays(L, r.int(40, 320)));
  });
  // Ordinary users holding privileged roles: what the Non-Admin-Privileged-Users report is meant to catch.
  const ordinary = r.sample(members.filter(p => !admins.includes(p) && p.department !== 'IT Operations'), 6);
  admin(ordinary[0], 'Global Administrator'); admin(ordinary[1], 'Helpdesk Administrator'); admin(ordinary[2], 'Billing Administrator');
  admin(ordinary[3], 'Security Administrator', 'PIM Eligible', addDays(L, r.int(20, 200))); admin(ordinary[4], 'SharePoint Administrator'); admin(ordinary[5], 'Teams Administrator', 'PIM Eligible', addDays(L, r.int(60, 365)));

  return { apps, entApps, shared, dls, groups, privileged, roleIds: ROLE_IDS };
}

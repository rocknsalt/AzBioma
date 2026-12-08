// Entra Spector snapshots: Graph-shaped JSON for each exported source, with realistic drift between snapshot dates.

import { Rng, rngFor, addDays } from './rng';
import type { World, Person } from './world';
import { Directory, ROLE_IDS } from './directory';
import { SKU, licensesReport } from './m365';

export interface SchemaEntry { path: string; area: string; heavy?: boolean }
export interface Entry { path: string; area: string; status: 'ok' | 'error'; error: string | null; data: any }
export interface Snapshot { takenAt: Date; week: number; entries: Entry[] }

const SKU_ID: Record<string, string> = {
  SPE_E3: '05e9a617-0261-4cee-bb44-138d3ef5d965', SPE_E5: '06ebc4ee-1bb5-47dd-8120-11324bc54e06', SPE_F1: '66b55226-6b4f-492c-910c-a3b7a3c9d993', Microsoft_365_Copilot: '639dec6b-bb19-468b-871c-c5c441c4b0cb',
  POWER_BI_PRO: 'f8a1db68-be16-40ed-86d5-cb42ce701560', AAD_PREMIUM_P2: '84a661c4-e949-4bd2-a560-ed7766fcaf2b', EMSPREMIUM: 'b05e124f-c7cc-45a0-a6aa-8cf78c946968',
  OFFICESUBSCRIPTION: 'c2273bd0-dff7-4215-9ef5-2c7bcfb06425', AAD_PREMIUM: '078d2b04-f1bd-4111-bbd4-b4b1b354cef4', EXCHANGESTANDARD: '4b9405b0-7788-4568-add1-99614e613b69',
};

/** Sources a typical tenant cannot read (service not licensed / not in use), with the message Graph really returns. */
const UNAVAILABLE: Record<string, string> = {
  'Identity/B2CUserFlows': "Resource not found for the segment 'b2cUserFlows'.",
  'Identity/UserFlows': "Resource not found for the segment 'userFlows'.",
  'IdentityGovernance/AccessReviews': 'Attempted to perform an unauthorized operation.',
  'IdentityGovernance/EntitlementManagement/AccessPackages': 'User is not authorized to perform the operation. Reason: Unauthorized',
  'IdentityGovernance/EntitlementManagement/ConnectedOrganizations': 'HTTP 403',
  'IdentityGovernance/EntitlementManagement/Settings': 'User is not authorized to perform the operation. Reason: The caller is not authorized.',
  'RoleManagement/CloudPC/RoleAssignments': 'Access is denied to the requested resource.',
  'RoleManagement/CloudPC/RoleDefinitions': 'Access is denied to the requested resource.',
  'RoleManagement/DeviceManagement/RoleAssignments': 'Application is not authorized to perform this operation. Application must have one of the following scopes: RoleManagement.Read.All, RoleManagement.Read.DeviceManagement, DeviceManagementRBAC.Read.All',
  'RoleManagement/DeviceManagement/RoleDefinitions': 'Application is not authorized to perform this operation. Application must have one of the following scopes: RoleManagement.Read.All, RoleManagement.Read.DeviceManagement, DeviceManagementRBAC.Read.All',
};

interface Ctx { world: World; dir: Directory; w: number; weeks: number; runDate: Date; key: (k: string) => Rng }
const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
const ref = (p: Person) => ({ id: p.id, userPrincipalName: p.upn, displayName: p.displayName });

/** A change takes effect from this fraction of the history onwards. */
const after = (c: Ctx, fraction: number) => c.w >= Math.max(1, Math.round((c.weeks - 1) * fraction));

export function snapshotWeeks(weeks: number): number[] {
  return [...new Set([0, Math.round((weeks - 1) / 3), Math.round((2 * (weeks - 1)) / 3), weeks - 1])].sort((a, b) => a - b);
}

// ── Builders ────────────────────────────────────────────────────────────────

const builders: Record<string, (c: Ctx) => any> = {
  'Organization/Organization': c => {
    const w = c.world;
    return [{
      id: w.tenantId, deletedDateTime: null, businessPhones: [], city: 'Amsterdam', country: 'Netherlands', countryLetterCode: 'NL', displayName: w.tenantName, isMultipleDataLocationsForServicesEnabled: null,
      marketingNotificationEmails: [], onPremisesLastSyncDateTime: null, onPremisesSyncEnabled: null, postalCode: '1011 AB', preferredLanguage: 'en', securityComplianceNotificationMails: [],
      securityComplianceNotificationPhones: [], state: 'NH', street: 'Keizersgracht 123', technicalNotificationMails: [`it-alerts@${w.domain}`], tenantType: 'AAD', createdDateTime: iso(addDays(w.latest, -1480)),
      directorySizeQuota: { used: 4210 + c.w * 7 + c.key('dq').int(0, 5), total: 50000 },
      assignedPlans: [{ assignedDateTime: iso(addDays(w.latest, -900)), capabilityStatus: 'Enabled', service: 'exchange', servicePlanId: c.key('ap1').guid() }, { assignedDateTime: iso(addDays(w.latest, -900)), capabilityStatus: 'Enabled', service: 'MicrosoftOffice', servicePlanId: c.key('ap2').guid() }],
      provisionedPlans: [{ capabilityStatus: 'Enabled', provisioningStatus: 'Success', service: 'exchange' }, { capabilityStatus: 'Enabled', provisioningStatus: 'Success', service: 'SharePoint' }],
      verifiedDomains: [{ capabilities: 'Email, OfficeCommunicationsOnline', isDefault: false, isInitial: true, name: w.domain, type: 'Managed' }],
    }];
  },
  'Domains': c => {
    const w = c.world;
    const d = (id: string, isDefault: boolean, isInitial = false) => ({ id, authenticationType: 'Managed', availabilityStatus: null, isAdminManaged: true, isDefault, isInitial, isRoot: !id.startsWith('shop.'), isVerified: true, passwordNotificationWindowInDays: 14, passwordValidityPeriodInDays: 2147483647, supportedServices: ['Email', 'OfficeCommunicationsOnline'], state: null });
    return [d(w.domain, false, true), d(`${w.tenantName.toLowerCase()}-demo.example`, true), ...(after(c, 0.7) ? [d(`shop.${w.tenantName.toLowerCase()}-demo.example`, false)] : [])];
  },
  'SubscribedSkus': c => licensesReport(c.world, c.w).filter(r => r.SkuPartNumber).map(r => ({
    id: `${c.world.tenantId}_${SKU_ID[r.SkuPartNumber]}`, capabilityStatus: 'Enabled', consumedUnits: r.LicensesUsed, skuId: SKU_ID[r.SkuPartNumber], skuPartNumber: r.SkuPartNumber, appliesTo: 'User',
    prepaidUnits: { enabled: r.LicensesPurchased, suspended: 0, warning: 0, lockedOut: 0 }, servicePlans: [{ servicePlanId: c.key('sp' + r.SkuPartNumber).guid(), servicePlanName: `${r.SkuPartNumber}_BASE`, provisioningStatus: 'Success', appliesTo: 'User' }],
  })),
  'DirectoryRoles': c => Object.entries(ROLE_IDS).map(([name, tpl]) => {
    const members = c.dir.privileged.filter(p => p.role === name && p.type === 'Active (Permanent)').map(p => ref(p.person));
    // Event: an extra person is given Security Administrator part-way through the history
    if (name === 'Security Administrator' && after(c, 0.6)) members.push(ref(c.world.members.filter(p => p.enabled && p.department === 'Engineering')[3]));
    return { id: c.key('role' + name).guid(), deletedDateTime: null, description: `Can manage ${name.replace(' Administrator', '').toLowerCase()} settings.`, displayName: name, roleTemplateId: tpl, Members: members, ScopedMembers: [] };
  }),
  'Policies/IdentitySecurityDefaultsEnforcementPolicy': c => ({ id: c.key('sd').guid(), displayName: 'Security Defaults', description: 'Security defaults is a set of basic identity security mechanisms recommended by Microsoft.', isEnabled: false }),
  'Policies/AuthorizationPolicy': c => [{
    id: 'authorizationPolicy', displayName: 'Authorization Policy', description: 'Used to manage authorization related settings across the company.', allowInvitesFrom: after(c, 0.4) ? 'adminsAndGuestInviters' : 'everyone',
    allowedToSignUpEmailBasedSubscriptions: true, allowedToUseSSPR: true, allowEmailVerifiedUsersToJoinOrganization: false, allowUserConsentForRiskyApps: null, blockMsolPowerShell: after(c, 0.8), guestUserRoleId: '10dae51f-b6af-4016-8d66-8c2a99b929b3',
    defaultUserRolePermissions: { allowedToCreateApps: !after(c, 0.5), allowedToCreateSecurityGroups: true, allowedToCreateTenants: false, allowedToReadBitlockerKeysForOwnedDevice: true, allowedToReadOtherUsers: true, permissionGrantPoliciesAssigned: after(c, 0.3) ? ['ManagePermissionGrantsForSelf.microsoft-user-default-low'] : ['ManagePermissionGrantsForSelf.microsoft-user-default-legacy'] },
  }],
  'Policies/AdminConsentRequestPolicy': c => ({ id: c.key('acr').guid(), isEnabled: true, notifyReviewers: true, remindersEnabled: true, requestDurationInDays: 30, version: after(c, 0.5) ? 2 : 1, reviewers: [{ query: `/users/${c.world.admins[0].id}`, queryType: 'MicrosoftGraph', queryRoot: null }] }),
  'Policies/PermissionGrantPolicies': () => [
    { id: 'microsoft-all-application-permissions', deletedDateTime: null, displayName: 'All application permissions', description: 'Includes all application permissions (app roles), for all APIs.', excludes: [], includes: [] },
    { id: 'microsoft-user-default-low', deletedDateTime: null, displayName: 'Microsoft User Default Low', description: 'Allows users to consent to low-impact permissions from verified publishers.', excludes: [], includes: [] },
    { id: 'microsoft-user-default-legacy', deletedDateTime: null, displayName: 'Microsoft User Default Legacy', description: 'Allows users to consent to all permissions that do not require admin consent.', excludes: [], includes: [] },
  ],
  'Policies/ExternalIdentitiesPolicy': () => ({ allowDeletedIdentitiesDataRemoval: false, allowExternalIdentitiesToLeave: true }),
  'Policies/CrossTenantAccessPolicy': c => ({ displayName: 'CrossTenantAccessPolicy', allowedCloudEndpoints: [], definition: null, tenantId: c.world.tenantId }),
  'Policies/CrossTenantAccessPolicy/Default': () => ({ isServiceDefault: false, b2bCollaborationInbound: { usersAndGroups: { accessType: 'allowed', targets: [{ target: 'AllUsers', targetType: 'user' }] }, applications: { accessType: 'allowed', targets: [{ target: 'AllApplications', targetType: 'application' }] } }, b2bCollaborationOutbound: { usersAndGroups: { accessType: 'allowed', targets: [{ target: 'AllUsers', targetType: 'user' }] } }, inboundTrust: { isMfaAccepted: false, isCompliantDeviceAccepted: false, isHybridAzureADJoinedDeviceAccepted: false }, tenantRestrictions: null }),
  'Policies/CrossTenantAccessPolicy/Partners': c => [{ tenantId: c.key('partner').guid(), isServiceProvider: false, isInMultiTenantOrganization: false, inboundTrust: { isMfaAccepted: true, isCompliantDeviceAccepted: false, isHybridAzureADJoinedDeviceAccepted: false }, b2bCollaborationInbound: null }],
  'Identity/Conditional/AccessPolicies': c => conditionalAccess(c),
  'Identity/Conditional/NamedLocations': c => [
    { '@odata.type': '#microsoft.graph.ipNamedLocation', id: c.key('nl1').guid(), displayName: 'Corporate offices', createdDateTime: iso(addDays(c.world.latest, -640)), modifiedDateTime: iso(addDays(c.world.latest, after(c, 0.6) ? -14 : -300)), isTrusted: true,
      ipRanges: [{ '@odata.type': '#microsoft.graph.iPv4CidrRange', cidrAddress: '203.0.113.0/27' }, { '@odata.type': '#microsoft.graph.iPv4CidrRange', cidrAddress: '198.51.100.64/28' }, ...(after(c, 0.6) ? [{ '@odata.type': '#microsoft.graph.iPv4CidrRange', cidrAddress: '192.0.2.128/28' }] : [])] },
    { '@odata.type': '#microsoft.graph.countryNamedLocation', id: c.key('nl2').guid(), displayName: 'Allowed countries', createdDateTime: iso(addDays(c.world.latest, -610)), modifiedDateTime: iso(addDays(c.world.latest, -610)), countriesAndRegions: ['NL', 'PL', 'DE', 'BE', 'CZ', 'SE'], includeUnknownCountriesAndRegions: false, countryLookupMethod: 'clientIpAddress' },
    { '@odata.type': '#microsoft.graph.ipNamedLocation', id: c.key('nl3').guid(), displayName: 'Azure DevOps hosted agents', createdDateTime: iso(addDays(c.world.latest, -230)), modifiedDateTime: iso(addDays(c.world.latest, -230)), isTrusted: false, ipRanges: [{ '@odata.type': '#microsoft.graph.iPv4CidrRange', cidrAddress: '20.50.64.0/24' }] },
  ],
  'IdentityGovernance/TermsOfUse/Agreements': c => [{ id: c.key('tou').guid(), displayName: 'AzPilot acceptable use policy', isViewingBeforeAcceptanceRequired: true, isPerDeviceAcceptanceRequired: false, userReacceptRequiredFrequency: 'P180D', termsExpiration: null }],
  'AdministrativeUnits': c => [
    { id: c.key('au1').guid(), displayName: 'Warehouse & Retail', description: 'Frontline staff, managed by regional helpdesk', isMemberManagementRestricted: false, membershipType: 'dynamic', membershipRule: '(user.department -eq "Warehouse") or (user.department -eq "Retail Stores")', Members: c.world.members.filter(p => p.frontline && p.enabled).slice(0, 12).map(p => ({ id: p.id })), ScopedRoleMembers: [{ id: c.key('sr1').guid(), roleId: ROLE_IDS['Helpdesk Administrator'], roleMemberInfo: ref(c.world.members.find(p => p.department === 'Customer Support' && p.enabled)!) }], Extensions: [] },
    { id: c.key('au2').guid(), displayName: 'Engineering', description: '', isMemberManagementRestricted: true, membershipType: null, membershipRule: null, Members: [], ScopedRoleMembers: [], Extensions: [] },
  ],
  'Groups': c => groups(c),
  'GroupSettings': c => [{ id: c.key('gs').guid(), displayName: 'Group.Unified', templateId: '62375ab9-6b52-47ed-826b-58e47e0e304b', values: [{ name: 'EnableGroupCreation', value: 'false' }, { name: 'GroupCreationAllowedGroupId', value: c.key('gcg').guid() }, { name: 'AllowGuestsToBeGroupOwner', value: 'false' }, { name: 'AllowToAddGuests', value: 'true' }] }],
  'Applications': c => applications(c),
  'ServicePrincipals': c => servicePrincipals(c),
  'Admin/Teams/settings': c => ({ id: 'teamwork', isOrganizationalMessagingEnabled: true, region: 'EMEA', workforceIntegrations: [] }),
  'Admin/Sharepoint/settings': () => ({ sharingCapability: 'externalUserSharingOnly', sharingDomainRestrictionMode: 'none', allowedDomainListForSyncApp: [], isSiteCreationEnabled: true, isSyncButtonHiddenOnPersonalSite: false, tenantDefaultTimezone: '(UTC+01:00) Amsterdam, Berlin, Bern, Rome, Stockholm, Vienna', deletedUserPersonalSiteRetentionPeriodInDays: 365, idleSessionSignOut: { isEnabled: true, warnAfterInSeconds: 3300, signOutAfterInSeconds: 3600 } }),
  'RoleManagement/Directory/RoleDefinitions': () => Object.entries(ROLE_IDS).map(([name, id]) => ({
    id, description: `Can manage ${name.replace(' Administrator', '').toLowerCase()} settings.`, displayName: name, isBuiltIn: true, isEnabled: true, resourceScopes: ['/'], templateId: id, version: '1',
    rolePermissions: [{ allowedResourceActions: [`microsoft.directory/${name.split(' ')[0].toLowerCase()}/allProperties/read`, `microsoft.directory/${name.split(' ')[0].toLowerCase()}/basic/update`], condition: null }],
  })),
  'RoleManagement/Directory/RoleAssignments': c => directoryAssignments(c),
  'RoleManagement/Directory/RoleAssignmentScheduleInstances': c => directoryAssignments(c).filter((_, i) => i % 3 !== 2).map(a => ({ id: `${a.principalId}_${a.roleDefinitionId}_${c.key('sched' + a.id).hex(6)}`, principalId: a.principalId, roleDefinitionId: a.roleDefinitionId, directoryScopeId: '/', appScopeId: null, startDateTime: iso(addDays(c.world.latest, -400)), endDateTime: null, memberType: 'Direct', assignmentType: 'Assigned', principal: a.principal })),
  'Reports/AuthenticationMethods/UsersRegisteredByFeature/report': c => {
    const members = c.world.members.filter(p => p.enabled);
    const n = (f: number) => Math.round(members.length * f);
    return { userRegistrationFeatureSummary: { totalUserCount: members.length, userRoles: 'all', userTypes: 'all', userRegistrationFeatureCounts: [{ feature: 'ssprRegistered', userCount: n(0.88) }, { feature: 'ssprEnabled', userCount: n(0.92) }, { feature: 'ssprCapable', userCount: n(0.86) }, { feature: 'passwordlessCapable', userCount: n(0.21 + c.w * 0.012) }, { feature: 'mfaCapable', userCount: n(0.91 + c.w * 0.004) }] } };
  },
};

// Authentication methods: one builder per method, all following the same shape.
const AUTH = 'Policies/AuthenticationMethodsPolicy/AuthenticationMethodConfigurations/';
const authMethod = (id: string, type: string, state: (c: Ctx) => 'enabled' | 'disabled', extra: Record<string, any> = {}) => (c: Ctx) => ({
  '@odata.type': `#microsoft.graph.${type}`, id, state: state(c), includeTargets: [{ targetType: 'group', id: 'all_users', isRegistrationRequired: false }], excludeTargets: [], ...extra,
});
builders[AUTH + 'Email'] = authMethod('Email', 'emailAuthenticationMethodConfiguration', () => 'enabled', { allowExternalIdLogin: true });
builders[AUTH + 'FIDO2'] = authMethod('Fido2', 'fido2AuthenticationMethodConfiguration', c => (after(c, 0.5) ? 'enabled' : 'disabled'), { isSelfServiceRegistrationAllowed: true, isAttestationEnforced: true, keyRestrictions: { isEnforced: false, enforcementType: 'block', aaGuids: [] } });
builders[AUTH + 'MicrosoftAuthenticator'] = authMethod('MicrosoftAuthenticator', 'microsoftAuthenticatorAuthenticationMethodConfiguration', () => 'enabled', { isSoftwareOathEnabled: false, featureSettings: { displayAppInformationRequiredState: { state: 'enabled' }, displayLocationInformationRequiredState: { state: 'enabled' }, numberMatchingRequiredState: { state: 'enabled' } } });
builders[AUTH + 'SMS'] = authMethod('Sms', 'smsAuthenticationMethodConfiguration', c => (after(c, 0.75) ? 'disabled' : 'enabled'));
builders[AUTH + 'TemporaryAccessPass'] = authMethod('TemporaryAccessPass', 'temporaryAccessPassAuthenticationMethodConfiguration', () => 'enabled', { defaultLifetimeInMinutes: 60, defaultLength: 8, minimumLifetimeInMinutes: 60, maximumLifetimeInMinutes: 480, isUsableOnce: true });
builders[AUTH + 'SoftwareOath'] = authMethod('SoftwareOath', 'softwareOathAuthenticationMethodConfiguration', () => 'enabled');
builders[AUTH + 'Voice'] = authMethod('Voice', 'voiceAuthenticationMethodConfiguration', () => 'disabled', { isOfficePhoneAllowed: false });
builders[AUTH + 'X509Certificate'] = authMethod('X509Certificate', 'x509CertificateAuthenticationMethodConfiguration', () => 'disabled', { certificateUserBindings: [], authenticationModeConfiguration: { x509CertificateAuthenticationDefaultMode: 'x509CertificateSingleFactor', rules: [] } });

function conditionalAccess(c: Ctx): any[] {
  const w = c.world;
  const bg = c.key('breakglass').guid();
  const mk = (n: number, name: string, state: string, created: number, modified: number, conditions: any, grant: any, session: any = null) => ({
    id: c.key('ca' + n).guid(), displayName: name, createdDateTime: iso(addDays(w.latest, -created)), modifiedDateTime: modified ? iso(addDays(w.latest, -modified)) : null, state, sessionControls: session,
    conditions: { applications: { includeApplications: ['All'], excludeApplications: [], includeUserActions: [], includeAuthenticationContextClassReferences: [] }, clientAppTypes: ['all'], signInRiskLevels: [], userRiskLevels: [], platforms: null, locations: null, devices: null, ...conditions },
    grantControls: grant,
  });
  const allUsers = { users: { includeUsers: ['All'], excludeUsers: [], includeGroups: [], excludeGroups: [bg], includeRoles: [], excludeRoles: [], includeGuestsOrExternalUsers: null } };
  const list = [
    ...(after(c, 0.3) ? [mk(1, 'CA001-Block-Legacy-Authentication', 'enabled', 21, 0, { ...allUsers, clientAppTypes: ['exchangeActiveSync', 'other'] }, { operator: 'OR', builtInControls: ['block'], customAuthenticationFactors: [], termsOfUse: [] })] : []),
    mk(2, 'CA002-Require-MFA-All-Users', 'enabled', 540, 95, allUsers, { operator: 'OR', builtInControls: ['mfa'], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(3, 'CA003-Require-MFA-Admins', after(c, 0.4) ? 'enabled' : 'enabledForReportingButNotEnforced', 300, after(c, 0.4) ? 12 : 60,
      { users: { includeUsers: [], excludeUsers: [], includeGroups: [], excludeGroups: [bg], includeRoles: Object.entries(ROLE_IDS).slice(0, 8).map(([, id]) => id), excludeRoles: [], includeGuestsOrExternalUsers: null } }, { operator: 'OR', builtInControls: ['mfa'], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(4, 'CA004-Block-High-Risk-SignIns', 'enabled', 410, 150, { ...allUsers, signInRiskLevels: ['high'] }, { operator: 'OR', builtInControls: ['block'], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(5, 'CA005-Require-Compliant-Device-Office-Apps', 'enabledForReportingButNotEnforced', 180, 40, { ...allUsers, applications: { includeApplications: ['Office365'], excludeApplications: [], includeUserActions: [], includeAuthenticationContextClassReferences: [] } }, { operator: 'AND', builtInControls: ['mfa', 'compliantDevice'], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(6, 'CA006-Block-Access-From-Untrusted-Countries', 'enabled', 520, 200, { ...allUsers, locations: { includeLocations: ['All'], excludeLocations: [c.key('nl2').guid(), 'AllTrusted'] } }, { operator: 'OR', builtInControls: ['block'], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(7, 'CA007-Guests-Require-MFA', 'enabled', 330, 0, { users: { includeUsers: ['GuestsOrExternalUsers'], excludeUsers: [], includeGroups: [], excludeGroups: [], includeRoles: [], excludeRoles: [], includeGuestsOrExternalUsers: { guestOrExternalUserTypes: 'b2bCollaborationGuest,b2bCollaborationMember', externalTenants: { '@odata.type': '#microsoft.graph.conditionalAccessAllExternalTenants', membershipKind: 'all' } } } }, { operator: 'OR', builtInControls: ['mfa'], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(8, 'CA008-Require-ToU-For-Guests', 'disabled', 260, 140, { users: { includeUsers: ['GuestsOrExternalUsers'], excludeUsers: [], includeGroups: [], excludeGroups: [], includeRoles: [], excludeRoles: [], includeGuestsOrExternalUsers: null } }, { operator: 'OR', builtInControls: [], customAuthenticationFactors: [], termsOfUse: [c.key('tou').guid()] }),
    mk(9, 'CA009-Admin-Portals-From-Trusted-Network', 'enabled', 250, 75, { users: { includeUsers: [], excludeUsers: [], includeGroups: [], excludeGroups: [bg], includeRoles: [ROLE_IDS['Global Administrator']], excludeRoles: [], includeGuestsOrExternalUsers: null }, applications: { includeApplications: ['797f4846-ba00-4fd7-ba43-dac1f8f63013'], excludeApplications: [], includeUserActions: [], includeAuthenticationContextClassReferences: [] }, locations: { includeLocations: ['All'], excludeLocations: ['AllTrusted'] } }, { operator: 'OR', builtInControls: ['block'], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(10, 'CA010-Sign-In-Frequency-Unmanaged-Devices', 'enabled', 205, 0, { ...allUsers, devices: { deviceFilter: { mode: 'exclude', rule: 'device.isCompliant -eq True' } } }, null, { signInFrequency: { value: 8, type: 'hours', isEnabled: true, authenticationType: 'primaryAndSecondaryAuthentication', frequencyInterval: 'timeBased' }, persistentBrowser: { isEnabled: true, mode: 'never' } }),
    ...(after(c, 0.8) ? [mk(11, 'CA011-Block-Device-Code-Flow', 'enabled', 6, 0, { ...allUsers, authenticationFlows: { transferMethods: 'deviceCodeFlow' } }, { operator: 'OR', builtInControls: ['block'], customAuthenticationFactors: [], termsOfUse: [] })] : []),
  ];
  return list;
}

function groups(c: Ctx): any[] {
  const w = c.world;
  const sec = ['sg-azure-platform-owners', 'sg-azure-prod-contributors', 'sg-azure-nonprod-contributors', 'sg-webshop-deployers', 'sg-breakglass-excluded', 'sg-mfa-exempt-service-accounts', 'sg-finance-reporting', 'sg-copilot-pilot', 'sg-avd-support-users', 'sg-privileged-access-reviewers'];
  const eng = w.members.filter(p => p.enabled && p.department === 'Engineering');
  const base = (id: string, name: string, extra: any, owners: Person[], members: Person[]) => ({
    id, deletedDateTime: null, classification: null, createdDateTime: iso(addDays(w.latest, -c.key('gc' + name).int(60, 1200))), description: null, displayName: name, expirationDateTime: null, groupTypes: [], isAssignableToRole: false, mail: null, mailEnabled: false, mailNickname: name.toLowerCase().replace(/[^a-z0-9]/g, ''),
    membershipRule: null, membershipRuleProcessingState: null, securityEnabled: true, visibility: null, ...extra, Owners: owners.map(ref), Members: members.map(ref),
  });
  const out = sec.map((n, i) => {
    let members = c.key('gm' + n).sample(w.members.filter(p => p.enabled), n.includes('breakglass') ? 2 : n.includes('copilot') ? 15 : c.key('gml' + n).int(3, 14));
    // Event: a leaver is removed from a group between snapshots
    if (n === 'sg-azure-prod-contributors' && after(c, 0.5)) members = members.slice(1);
    return base(c.key('g' + n).guid(), n, { isAssignableToRole: n.includes('privileged') || n.includes('platform') }, w.admins.slice(0, 2), members);
  });
  c.dir.groups.forEach(g => out.push(base(g.id, g.name, { mailEnabled: true, securityEnabled: false, groupTypes: g.types ? ['Unified'] : [], mail: g.mail, visibility: 'Private', mailNickname: g.mail.split('@')[0] }, g.owners, c.key('gmem' + g.id).sample(w.members.filter(p => p.enabled), Math.min(g.members, 10)))));
  out.push(base(c.key('dyn').guid(), 'dyn-all-engineers', { groupTypes: ['DynamicMembership'], membershipRule: '(user.department -eq "Engineering") and (user.accountEnabled -eq true)', membershipRuleProcessingState: 'On' }, [], []));
  void eng;
  return out;
}

function applications(c: Ctx): any[] {
  const own = (a: Directory['apps'][number]) => a.owners.map(u => c.world.members.find(p => p.upn === u)).filter(Boolean).map(p => ref(p as Person));
  return c.dir.apps.filter(a => a.createdOn.getTime() <= c.runDate.getTime()).map(a => ({
    id: a.id, deletedDateTime: null, appId: a.appId, applicationTemplateId: null, createdDateTime: iso(a.createdOn), description: null, displayName: a.displayName, groupMembershipClaims: null, identifierUris: a.idUri ? [a.idUri] : [], isFallbackPublicClient: false,
    signInAudience: a.audience, publisherDomain: c.world.domain, requiredResourceAccess: a.appPerms.length ? [{ resourceAppId: '00000003-0000-0000-c000-000000000000', resourceAccess: a.appPerms.map(p => ({ id: c.key('perm' + p).guid(), type: 'Role' })) }] : [],
    web: { homePageUrl: null, redirectUris: a.idUri ? [] : [`https://${a.displayName}.${c.world.tenantName.toLowerCase()}-demo.example/signin-oidc`], implicitGrantSettings: { enableAccessTokenIssuance: false, enableIdTokenIssuance: false } },
    // Credential metadata only: Graph never returns a secret's value after creation
    passwordCredentials: a.secrets.map(s => ({ customKeyIdentifier: null, displayName: s.name, endDateTime: iso(rotated(c, a, s.end)), hint: c.key('hint' + a.id + s.name).hex(3), keyId: c.key('kid' + a.id + s.name).guid(), secretText: null, startDateTime: iso(s.start) })),
    keyCredentials: a.certs.map(k => ({ customKeyIdentifier: c.key('cki' + a.id).hex(40).toUpperCase(), displayName: k.name, endDateTime: iso(k.end), key: null, keyId: c.key('kcid' + a.id).guid(), startDateTime: iso(k.start), type: 'AsymmetricX509Cert', usage: 'Verify' })),
    ExtensionProperties: [], Owners: own(a), TokenIssuancePolicies: [], TokenLifetimePolicies: [], AppManagementPolicies: [],
  }));
}
/** Event: one secret that was about to expire gets rotated between snapshots. */
const rotated = (c: Ctx, a: Directory['apps'][number], end: Date) => (a.displayName === 'azpilot-crm-connector' && after(c, 0.55) ? addDays(c.world.latest, 380) : end);

function servicePrincipals(c: Ctx): any[] {
  const w = c.world;
  const ms: Array<[string, string, string]> = [
    ['Microsoft Graph', '00000003-0000-0000-c000-000000000000', 'graph.microsoft.com'], ['Office 365 Exchange Online', '00000002-0000-0ff1-ce00-000000000000', 'outlook.office365.com'], ['Office 365 SharePoint Online', '00000003-0000-0ff1-ce00-000000000000', 'sharepoint.com'],
    ['Microsoft Teams', 'cc15fd57-2c6c-4117-a88c-83b1d56b4bbe', 'teams.microsoft.com'], ['Azure Portal', 'c44b4083-3bb0-49c1-b47d-974e53cbdf3c', 'portal.azure.com'], ['Windows Azure Active Directory', '00000002-0000-0000-c000-000000000000', 'graph.windows.net'],
    ['Azure Resource Manager', '797f4846-ba00-4fd7-ba43-dac1f8f63013', 'management.azure.com'], ['Microsoft Intune', '0000000a-0000-0000-c000-000000000000', 'intune.microsoft.com'], ['Azure Virtual Desktop', '9cdead84-a844-4324-93f2-b2e6bb768d07', 'wvd.microsoft.com'],
    ['Microsoft Office 365 Portal', '00000006-0000-0ff1-ce00-000000000000', 'portal.office.com'], ['Power BI Service', '00000009-0000-0000-c000-000000000000', 'analysis.windows.net'], ['Microsoft Defender for Cloud', '8ba0c6a7-8a4f-4f69-9b8a-1f6d2d9a1b0e', 'security.microsoft.com'],
  ];
  const sp = (id: string, appId: string, name: string, type: string, tags: string[], children: Record<string, any> = {}) => ({
    id, deletedDateTime: null, accountEnabled: true, appId, appDisplayName: name, appDescription: null, appOwnerOrganizationId: type === 'Application' && name.startsWith('azpilot') ? w.tenantId : 'f8cdef31-a31e-4b4a-93e4-5f571e91255a', appRoleAssignmentRequired: false,
    displayName: name, servicePrincipalNames: [appId], servicePrincipalType: type, signInAudience: 'AzureADMultipleOrgs', tags, replyUrls: [], loginUrl: null, logoutUrl: null, notificationEmailAddresses: [], preferredSingleSignOnMode: null,
    AppRoleAssignments: [], AppRoleAssignedTo: [], Oauth2PermissionGrants: [], DelegatedPermissionClassifications: [], Owners: [], ClaimsMappingPolicies: [], HomeRealmDiscoveryPolicies: [], TokenIssuancePolicies: [], TokenLifetimePolicies: [], AppManagementPolicies: [], ...children,
  });
  const out: any[] = [];
  ms.forEach(([name, appId], i) => out.push(sp(c.key('msp' + name).guid(), appId, name, 'Application', [], i === 0 ? { AppRoleAssignedTo: c.dir.apps.filter(a => a.appPerms.length).map(a => ({ id: c.key('ara' + a.id).hex(24), principalDisplayName: a.displayName, principalId: a.spId, principalType: 'ServicePrincipal', resourceDisplayName: 'Microsoft Graph', appRoleId: c.key('perm' + a.appPerms[0]).guid() })) } : i === 3 || i === 9 ? { DelegatedPermissionClassifications: { _error: "Resource does not exist or one of its queried reference-property objects are not present." } } : {})));
  c.dir.apps.filter(a => a.createdOn.getTime() <= c.runDate.getTime()).forEach(a => out.push(sp(a.spId, a.appId, a.displayName, 'Application', ['WindowsAzureActiveDirectoryIntegratedApp'], {
    AppRoleAssignments: a.appPerms.map(p => ({ id: c.key('aa' + a.id + p).hex(24), appRoleId: c.key('perm' + p).guid(), principalDisplayName: a.displayName, principalId: a.spId, principalType: 'ServicePrincipal', resourceDisplayName: 'Microsoft Graph', resourceId: out[0].id })),
    Owners: a.owners.map(u => w.members.find(p => p.upn === u)).filter(Boolean).map(p => ref(p as Person)),
  })));
  c.dir.entApps.forEach(a => out.push({ ...sp(a.id, a.appId, a.name, 'Application', ['WindowsAzureActiveDirectoryIntegratedApp'], { Owners: a.owners.map(u => w.members.find(p => p.upn === u)).filter(Boolean).map(p => ref(p as Person)) }), appRoleAssignmentRequired: a.assignmentRequired, loginUrl: a.ssoUrl, preferredSingleSignOnMode: a.sso === 'none' ? null : a.sso === 'password' ? 'password' : a.sso, notificationEmailAddresses: [`it-alerts@${w.domain}`], appOwnerOrganizationId: c.key('org' + a.name).guid() }));
  VM_MI.forEach(n => out.push(sp(c.key('mi' + n).guid(), c.key('miapp' + n).guid(), n, 'ManagedIdentity', ['WindowsAzureActiveDirectoryIntegratedApp'])));
  return out;
}
const VM_MI = ['vm-erp-app-01', 'vm-crm-web-01', 'func-int-orders-prod-weu-01', 'app-webshop-api-prod-weu-01', 'logic-orders-to-erp-prod', 'aa-azpilot-ops-weu-01'];

function directoryAssignments(c: Ctx): any[] {
  const list = c.dir.privileged.filter(p => p.type === 'Active (Permanent)').map(p => ({ person: p.person, roleId: p.roleId }));
  if (after(c, 0.6)) list.push({ person: c.world.members.filter(p => p.enabled && p.department === 'Engineering')[3], roleId: ROLE_IDS['Security Administrator'] });
  return list.map(x => ({
    id: c.key('rasg' + x.person.id + x.roleId).hex(32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5'), principalId: x.person.id, roleDefinitionId: x.roleId, directoryScopeId: '/', appScopeId: null,
    principal: { '@odata.type': '#microsoft.graph.user', id: x.person.id, displayName: x.person.displayName, userPrincipalName: x.person.upn, accountEnabled: x.person.enabled },
  }));
}

// ── Public ──────────────────────────────────────────────────────────────────

export function entraSnapshots(world: World, dir: Directory, schema: SchemaEntry[], weeks: number): Snapshot[] {
  const selected = schema.filter(e => !e.heavy);
  return Array.from({ length: weeks }, (_, week) => week).map(week => {
    const runDate = world.runDates[week];
    const c: Ctx = { world, dir, w: week, weeks, runDate, key: k => rngFor(world.seed, 'entra', k) };
    const entries: Entry[] = selected.map(s => {
      if (UNAVAILABLE[s.path]) return { path: s.path, area: s.area, status: 'error', error: UNAVAILABLE[s.path], data: null };
      const b = builders[s.path];
      // Sources with no specific builder come back empty, as they do for tenants that do not use the feature.
      return { path: s.path, area: s.area, status: 'ok', error: null, data: b ? b(c) : [] };
    });
    // Snapshots are taken by the Monday 06:00 automation, a few minutes in
    return { takenAt: new Date(runDate.getTime() + 6 * 3_600_000 + rngFor('entra-ts', week).int(300, 900) * 1000), week, entries };
  });
}

void SKU;

/**
 * Export schema modelled on microsoft/EntraExporter (src/Get-EEDefaultSchema.ps1).
 * Each entry maps an output "path" to a Microsoft Graph URI; children are fetched per parent
 * object and embedded in it under the child's name.
 *
 * Not ported: entries backed by EntraExporter PowerShell helpers rather than a plain Graph
 * call (PIM/*, IAM, AccessPolicies, AccessPackage assignment policies/assignments/resource scopes).
 */

export interface EntraChild {
  name: string;
  /** Relative to the parent's Graph URI; `{id}` is replaced with the parent object's id. */
  uri: string;
  beta?: boolean;
  select?: string[];
  expand?: string;
  when?: (parent: any) => boolean;
}

export interface EntraEntry {
  path: string;
  area: string;
  uri: string;
  beta?: boolean;
  select?: string[];
  expand?: string;
  filter?: string;
  /** Large, high-churn object sets (users, devices). Only exported when explicitly requested. */
  heavy?: boolean;
  children?: EntraChild[];
}

export const UNSUPPORTED_ENTRIES: Array<{ path: string; reason: string }> = [
  { path: 'PIM/DirectoryRoles', reason: 'Needs EntraExporter PowerShell helper (Get-AzurePIMDirectoryRoles)' },
  { path: 'PIM/Groups', reason: 'Needs EntraExporter PowerShell helper (Get-AzurePIMGroups)' },
  { path: 'PIM/Resources', reason: 'Needs Azure Resource Manager PIM calls' },
  { path: 'IAM', reason: 'Needs EntraExporter PowerShell helper (Get-AzureResourceIAMData)' },
  { path: 'AccessPolicies', reason: 'Needs EntraExporter PowerShell helper (Get-AzureResourceAccessPolicies)' },
];

const AUTH_METHODS = 'policies/authenticationMethodsPolicy/authenticationMethodConfigurations';

const authMethod = (file: string, id: string): EntraEntry => ({
  path: `Policies/AuthenticationMethodsPolicy/AuthenticationMethodConfigurations/${file}`,
  area: 'Policies',
  uri: `${AUTH_METHODS}/${id}`,
});

const policy = (name: string, uri: string, beta = false): EntraEntry => ({
  path: `Policies/${name}`,
  area: 'Policies',
  uri: `policies/${uri}`,
  beta,
});

const roleMgmt = (provider: string, kind: 'RoleDefinitions' | 'RoleAssignments', extra: Partial<EntraEntry> = {}): EntraEntry => ({
  path: `RoleManagement/${provider}/${kind}`,
  area: 'RoleManagement',
  uri: `roleManagement/${provider.charAt(0).toLowerCase()}${provider.slice(1)}/${kind.charAt(0).toLowerCase()}${kind.slice(1)}`,
  beta: true,
  ...extra,
});

const isDynamicGroup = (g: any) => Array.isArray(g?.groupTypes) && g.groupTypes.includes('DynamicMembership');

export const ENTRA_SCHEMA: EntraEntry[] = [
  // Organization
  { path: 'Organization/Organization', area: 'Organization', uri: 'organization' },
  { path: 'Organization/Branding/Localizations', area: 'Organization', uri: 'organization/{TenantID}/branding/localizations' },
  { path: 'Organization/CertificateBasedAuthConfiguration', area: 'Organization', uri: 'organization/{TenantID}/certificateBasedAuthConfiguration' },
  { path: 'Directory/OnPremisesSynchronization', area: 'Organization', uri: 'directory/onPremisesSynchronization/{TenantID}' },
  { path: 'Domains', area: 'Organization', uri: 'domains' },
  { path: 'Identity/APIConnectors', area: 'Organization', uri: 'identity/apiConnectors', beta: true },
  { path: 'IdentityProviders', area: 'Organization', uri: 'identityProviders' },
  { path: 'SubscribedSkus', area: 'Organization', uri: 'subscribedSkus' },
  {
    path: 'DirectoryRoles', area: 'Organization', uri: 'directoryRoles',
    children: [
      { name: 'Members', uri: 'directoryRoles/{id}/members', select: ['id', 'userPrincipalName', 'displayName'] },
      { name: 'ScopedMembers', uri: 'directoryRoles/{id}/scopedMembers' },
    ],
  },

  // B2C / B2B
  {
    path: 'Identity/B2CUserFlows', area: 'B2C', uri: 'identity/b2cUserFlows',
    children: [
      { name: 'IdentityProviders', uri: 'identity/b2cUserFlows/{id}/identityProviders' },
      { name: 'UserAttributeAssignments', uri: 'identity/b2cUserFlows/{id}/userAttributeAssignments', expand: 'userAttribute' },
      { name: 'ApiConnectorConfiguration', uri: 'identity/b2cUserFlows/{id}/apiConnectorConfiguration' },
      { name: 'Languages', uri: 'identity/b2cUserFlows/{id}/languages' },
    ],
  },
  { path: 'Identity/UserFlows', area: 'B2C', uri: 'identity/userFlows' },
  { path: 'Identity/UserFlowAttributes', area: 'B2B', uri: 'identity/userFlowAttributes', beta: true },
  {
    path: 'Identity/B2XUserFlows', area: 'B2B', uri: 'identity/b2xUserFlows', beta: true,
    children: [
      { name: 'IdentityProviders', uri: 'identity/b2xUserFlows/{id}/identityProviders', beta: true },
      { name: 'AttributeAssignments', uri: 'identity/b2xUserFlows/{id}/userAttributeAssignments', expand: 'userAttribute', beta: true },
      { name: 'Languages', uri: 'identity/b2xUserFlows/{id}/languages', beta: true },
    ],
  },

  // Policies
  policy('IdentitySecurityDefaultsEnforcementPolicy', 'identitySecurityDefaultsEnforcementPolicy'),
  policy('AuthorizationPolicy', 'authorizationPolicy'),
  policy('FeatureRolloutPolicies', 'featureRolloutPolicies'),
  policy('ActivityBasedTimeoutPolicy', 'activityBasedTimeoutPolicies'),
  policy('HomeRealmDiscoveryPolicy', 'homeRealmDiscoveryPolicies'),
  policy('ClaimsMappingPolicy', 'claimsMappingPolicies'),
  policy('TokenIssuancePolicy', 'tokenIssuancePolicies'),
  policy('TokenLifetimePolicy', 'tokenLifetimePolicies'),
  policy('DefaultAppManagementPolicy', 'defaultAppManagementPolicy', true),
  policy('AppManagementPolicies', 'appManagementPolicies', true),
  authMethod('Email', 'email'),
  authMethod('FIDO2', 'fido2'),
  authMethod('MicrosoftAuthenticator', 'microsoftAuthenticator'),
  authMethod('SMS', 'sms'),
  authMethod('TemporaryAccessPass', 'temporaryAccessPass'),
  authMethod('SoftwareOath', 'softwareOath'),
  authMethod('Voice', 'voice'),
  authMethod('X509Certificate', 'x509Certificate'),
  policy('AdminConsentRequestPolicy', 'adminConsentRequestPolicy'),
  policy('PermissionGrantPolicies', 'permissionGrantPolicies'),
  policy('ExternalIdentitiesPolicy', 'externalIdentitiesPolicy', true),
  policy('CrossTenantAccessPolicy', 'crossTenantAccessPolicy', true),
  policy('CrossTenantAccessPolicy/Default', 'crossTenantAccessPolicy/default', true),
  policy('CrossTenantAccessPolicy/Partners', 'crossTenantAccessPolicy/partners', true),
  { path: 'Identity/CustomAuthenticationExtensions', area: 'Policies', uri: 'identity/customAuthenticationExtensions', beta: true },

  // Conditional Access
  { path: 'Identity/Conditional/AccessPolicies', area: 'Conditional Access', uri: 'identity/conditionalAccess/policies', beta: true },
  { path: 'Identity/Conditional/NamedLocations', area: 'Conditional Access', uri: 'identity/conditionalAccess/namedLocations' },
  { path: 'Identity/Conditional/AuthenticationContexts', area: 'Conditional Access', uri: 'identity/conditionalAccess/authenticationContextClassReferences', beta: true },

  // Identity Governance
  {
    path: 'IdentityGovernance/EntitlementManagement/AccessPackages', area: 'Identity Governance',
    uri: 'identityGovernance/entitlementManagement/accessPackages', beta: true,
  },
  {
    path: 'IdentityGovernance/AccessReviews', area: 'Identity Governance',
    uri: 'identityGovernance/accessReviews/definitions', beta: true,
    children: [
      { name: 'Instances', uri: 'identityGovernance/accessReviews/definitions/{id}/instances', beta: true },
    ],
  },
  { path: 'IdentityGovernance/TermsOfUse/Agreements', area: 'Identity Governance', uri: 'identityGovernance/termsOfUse/agreements' },
  {
    path: 'IdentityGovernance/EntitlementManagement/ConnectedOrganizations', area: 'Identity Governance',
    uri: 'identityGovernance/entitlementManagement/connectedOrganizations', beta: true,
    children: [
      { name: 'ExternalSponsors', uri: 'identityGovernance/entitlementManagement/connectedOrganizations/{id}/externalSponsors', beta: true },
      { name: 'InternalSponsors', uri: 'identityGovernance/entitlementManagement/connectedOrganizations/{id}/internalSponsors', beta: true },
    ],
  },
  { path: 'IdentityGovernance/EntitlementManagement/Settings', area: 'Identity Governance', uri: 'identityGovernance/entitlementManagement/settings', beta: true },
  {
    path: 'AdministrativeUnits', area: 'Identity Governance', uri: 'administrativeUnits', beta: true,
    children: [
      { name: 'Members', uri: 'administrativeUnits/{id}/members', select: ['id'], beta: true },
      { name: 'ScopedRoleMembers', uri: 'administrativeUnits/{id}/scopedRoleMembers', beta: true },
      { name: 'Extensions', uri: 'administrativeUnits/{id}/extensions', beta: true },
    ],
  },

  // Application Proxy
  { path: 'OnPremisesPublishingProfiles/Provisioning', area: 'Application Proxy', uri: 'onPremisesPublishingProfiles/provisioning', beta: true, expand: 'publishedResources,agents,agentGroups' },
  { path: 'OnPremisesPublishingProfiles/Provisioning/PublishedResources', area: 'Application Proxy', uri: 'onPremisesPublishingProfiles/provisioning/publishedResources', beta: true, expand: 'agentGroups' },
  { path: 'OnPremisesPublishingProfiles/Provisioning/AgentGroups', area: 'Application Proxy', uri: 'onPremisesPublishingProfiles/provisioning/agentGroups', beta: true, expand: 'agents,publishedResources' },
  { path: 'OnPremisesPublishingProfiles/Provisioning/Agents', area: 'Application Proxy', uri: 'onPremisesPublishingProfiles/provisioning/agents', beta: true, expand: 'agentGroups' },
  { path: 'OnPremisesPublishingProfiles/ApplicationProxy/Connectors', area: 'Application Proxy', uri: 'onPremisesPublishingProfiles/applicationProxy/connectors', beta: true },
  {
    path: 'OnPremisesPublishingProfiles/ApplicationProxy/ConnectorGroups', area: 'Application Proxy',
    uri: 'onPremisesPublishingProfiles/applicationProxy/connectorGroups', beta: true,
    children: [
      { name: 'Applications', uri: 'onPremisesPublishingProfiles/applicationProxy/connectorGroups/{id}/applications', beta: true },
      { name: 'Members', uri: 'onPremisesPublishingProfiles/applicationProxy/connectorGroups/{id}/members', beta: true },
    ],
  },

  // Groups
  {
    path: 'Groups', area: 'Groups', uri: 'groups', beta: true,
    children: [
      { name: 'Owners', uri: 'groups/{id}/owners', select: ['id', 'userPrincipalName', 'displayName'], beta: true },
      { name: 'Members', uri: 'groups/{id}/members', select: ['id', 'userPrincipalName', 'displayName'], beta: true, when: g => !isDynamicGroup(g) },
    ],
  },
  { path: 'GroupSettings', area: 'Groups', uri: 'groupSettings' },

  // Applications & service principals
  {
    path: 'Applications', area: 'Applications', uri: 'applications',
    children: [
      { name: 'ExtensionProperties', uri: 'applications/{id}/extensionProperties' },
      { name: 'Owners', uri: 'applications/{id}/owners', select: ['id', 'userPrincipalName', 'displayName'] },
      { name: 'TokenIssuancePolicies', uri: 'applications/{id}/tokenIssuancePolicies', select: ['id', 'displayName'] },
      { name: 'TokenLifetimePolicies', uri: 'applications/{id}/tokenLifetimePolicies', select: ['id', 'displayName'] },
      { name: 'AppManagementPolicies', uri: 'applications/{id}/appManagementPolicies', select: ['id', 'displayName'], beta: true },
    ],
  },
  {
    path: 'ServicePrincipals', area: 'Service Principals', uri: 'servicePrincipals',
    children: [
      { name: 'AppRoleAssignments', uri: 'servicePrincipals/{id}/appRoleAssignments' },
      { name: 'AppRoleAssignedTo', uri: 'servicePrincipals/{id}/appRoleAssignedTo' },
      { name: 'Oauth2PermissionGrants', uri: 'servicePrincipals/{id}/oauth2PermissionGrants' },
      { name: 'DelegatedPermissionClassifications', uri: 'servicePrincipals/{id}/delegatedPermissionClassifications' },
      { name: 'Owners', uri: 'servicePrincipals/{id}/owners', select: ['id', 'userPrincipalName', 'displayName'] },
      { name: 'ClaimsMappingPolicies', uri: 'servicePrincipals/{id}/claimsMappingPolicies', select: ['id', 'displayName'] },
      { name: 'HomeRealmDiscoveryPolicies', uri: 'servicePrincipals/{id}/homeRealmDiscoveryPolicies', select: ['id', 'displayName'] },
      { name: 'TokenIssuancePolicies', uri: 'servicePrincipals/{id}/tokenIssuancePolicies', select: ['id', 'displayName'] },
      { name: 'TokenLifetimePolicies', uri: 'servicePrincipals/{id}/tokenLifetimePolicies', select: ['id', 'displayName'] },
      { name: 'AppManagementPolicies', uri: 'servicePrincipals/{id}/appManagementPolicies', select: ['id', 'displayName'], beta: true },
    ],
  },

  // Users & devices
  { path: 'Users', area: 'Users and Devices', uri: 'users', beta: true, heavy: true },
  { path: 'Devices', area: 'Users and Devices', uri: 'devices', beta: true, heavy: true },

  // Teams / SharePoint
  { path: 'Admin/Teams/settings', area: 'Teams and SharePoint', uri: 'teamwork', beta: true },
  { path: 'Admin/Sharepoint/settings', area: 'Teams and SharePoint', uri: 'admin/sharepoint/settings', beta: true },

  // Role management
  roleMgmt('Directory', 'RoleDefinitions'),
  roleMgmt('Directory', 'RoleAssignments', { expand: 'principal' }),
  roleMgmt('Exchange', 'RoleDefinitions'),
  roleMgmt('Exchange', 'RoleAssignments'),
  roleMgmt('DeviceManagement', 'RoleDefinitions'),
  roleMgmt('DeviceManagement', 'RoleAssignments', { expand: 'principals' }),
  roleMgmt('CloudPC', 'RoleDefinitions'),
  roleMgmt('CloudPC', 'RoleAssignments', { expand: 'principals' }),
  roleMgmt('EntitlementManagement', 'RoleDefinitions'),
  roleMgmt('EntitlementManagement', 'RoleAssignments', { expand: 'principal' }),
  {
    path: 'RoleManagement/Directory/RoleAssignmentScheduleInstances', area: 'RoleManagement',
    uri: 'roleManagement/directory/roleAssignmentScheduleInstances', beta: true,
    expand: 'principal', filter: "assignmentType eq 'Assigned'",
  },

  // Reports
  {
    path: 'Reports/AuthenticationMethods/UsersRegisteredByFeature/report', area: 'Reports',
    uri: 'reports/authenticationMethods/microsoft.graph.usersRegisteredByFeature()', beta: true,
  },
];

/** What is exported until a tenant saves its own selection: everything except the large user/device sets. */
export const DEFAULT_SELECTION: string[] = ENTRA_SCHEMA.filter(e => !e.heavy).map(e => e.path);

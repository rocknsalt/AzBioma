# AzBioma setup and permissions guide

This guide explains what each part of AzBioma needs: which permissions to grant, how to grant them, and what the network must allow.

Every tenant you add in **Settings → Tenants** uses its own app registration, so repeat the permission steps for each tenant.

## Quick checklist

| Grant | Where | Needed for |
|---|---|---|
| Reader | Azure RBAC, on a management group or each subscription | KQL, Az, RG Governance, Az Governance, subscription list |
| Cost Management Reader | Azure RBAC, same scope | RG Governance cost column |
| Tag Contributor | Azure RBAC, on subscriptions you tag | RG Governance: Apply tag / Remove tag |
| Contributor | Azure RBAC, on subscriptions under the Expiration Policy | Expiration Policy: tagging expired groups and moving their resources |
| Graph application permissions | Entra ID → App registration → API permissions | M365 Assessment, Governance names, email |
| Exchange.ManageAsApp | API permissions → Office 365 Exchange Online | M365 mailbox and Exchange scripts |
| Global Reader (or Exchange Administrator) | Entra ID → Roles and administrators | Exchange Online cmdlets |
| Certificate | App registration → Certificates and secrets | Exchange Online (client secrets are not accepted) |

> **Note:** Grant only what you use. A tenant that never runs M365 Assessment needs no Graph permissions except `Mail.Send` (email) and `Directory.Read.All` (names in RG Governance and Az Governance).

## 1. Create the app registration

Do this once per tenant.

1. In the Entra admin center go to **Identity → Applications → App registrations → New registration**. Name it `AzBioma` and choose single tenant.
2. Copy the **Directory (tenant) ID** and the **Application (client) ID** into **Settings → Azure Entra ID / Tenant**.
3. Under **Certificates and secrets**, upload a certificate (required for Exchange Online). Optionally add a client secret as well.
4. Add the permissions described in the sections below, then click **Grant admin consent**.

### Create a certificate

Run this as the Windows account that runs the AzBioma server:

```powershell
$cert = New-SelfSignedCertificate -Subject "CN=AzBioma" `
    -CertStoreLocation Cert:\CurrentUser\My -KeyExportPolicy Exportable `
    -KeySpec Signature -KeyLength 2048 -NotAfter (Get-Date).AddYears(2)

# Upload this file to the app registration
Export-Certificate -Cert $cert -FilePath .\AzBioma.cer

# Paste this into Settings → Certificate Thumbprint
$cert.Thumbprint
```

> **Warning:** The certificate must be in `Cert:\CurrentUser\My` of the Windows account that runs the AzBioma server. If that is a service account on a VM, create the certificate as that account, not as yourself.

### Which credential each part uses

| Part | Tries first | Then |
|---|---|---|
| KQL, Az Governance, RG Governance, email | Client secret | Certificate file (a `.pem` containing the private key). A thumbprint alone cannot be used here. |
| Az Assessment | Client secret | Certificate file, then thumbprint |
| M365 Assessment | Certificate (file, then thumbprint) | Client secret. This works for Graph only, because Exchange Online requires a certificate. |

> **Warning:** Because of this split, an expired or rotated client secret breaks KQL, Az and Governance while M365 keeps working on the certificate. If those three fail together with `AADSTS7000215` (invalid secret) or `AADSTS7000222` (expired secret), create a new secret and paste its **value** (not the secret ID) into Settings.

## 2. KQL Assessment

KQL queries run against Azure Resource Graph and need Azure RBAC only.

| Permission | Scope | Why |
|---|---|---|
| Reader | Management group (recommended) or each subscription | Resource Graph returns only the resources the Service Principal can read |

To grant it in the portal:

1. Open **Management groups** (or **Subscriptions**), select the scope, then **Access control (IAM)**.
2. Choose **Add → Add role assignment**, select the role **Reader**, then **User, group, or service principal**, pick the AzBioma app, and click **Review + assign**.

Or from the command line:

```bash
# Azure CLI: a management group scope covers all current and future subscriptions under it
az role assignment create --assignee <client-id> --role "Reader" \
  --scope "/providers/Microsoft.Management/managementGroups/<management-group-id>"
```

```powershell
# Az PowerShell: a single subscription
New-AzRoleAssignment -ApplicationId <client-id> -RoleDefinitionName "Reader" -Scope "/subscriptions/<subscription-id>"
```

> **Note:** Role assignments can take a few minutes to take effect. Disabled subscriptions are skipped by default (see **Settings → Subscriptions**).

## 3. M365 Assessment

M365 scripts use Microsoft Graph, and a few also use Exchange Online.

### Microsoft Graph permissions

Add these as **Application permissions** under **API permissions → Add a permission → Microsoft Graph**, then grant admin consent.

| Permission | Used for |
|---|---|
| `User.Read.All` | Users and licenses (most M365 scripts) |
| `Directory.Read.All` | Groups, owners, guests; names in the RG Governance RBAC columns and in the Az Governance reports |
| `Organization.Read.All` | License inventory (subscribed SKUs) |
| `AuditLog.Read.All` | Last sign-in and sign-in logs (inactive users, guests and apps) |
| `Reports.Read.All` | Usage reports (mailbox, Teams and Copilot activity) |
| `Application.Read.All` | App registrations and enterprise apps (owners, credentials, permissions) |
| `Synchronization.Read.All` | SCIM provisioning status in the Enterprise Apps report |
| `RoleManagement.Read.Directory` | Directory role assignments and PIM eligibility |
| `IdentityRiskyUser.Read.All` | Risky users (requires Entra ID P2) |
| `MailboxSettings.Read` | Shared mailbox reports |
| `Mail.ReadBasic.All` | Last message date of shared mailboxes. Metadata only, never message bodies or attachments. |

> **Warning:** Usage reports return hashed user names while this setting is on: **Microsoft 365 admin center → Settings → Org settings → Reports → Display concealed user, group, and site names**. Turn it off to see real names.

### Exchange Online

Five scripts need a real Exchange Online session: MailboxReport, SharedMailboxes, Empty Distribution Groups, Shared Mailboxes Without Delegates and Exchange Service Principals.

1. Under **API permissions → Add a permission → APIs my organization uses**, choose **Office 365 Exchange Online → Application permissions → Exchange.ManageAsApp**, then grant admin consent.
2. In the Entra admin center go to **Roles and administrators → Global Reader → Add assignments** and select the AzBioma app. If *Exchange Service Principals* reports a missing cmdlet, assign **Exchange Administrator** instead.
3. Upload the certificate to the app registration. Client secrets are not accepted for Exchange Online.
4. In **Settings → Microsoft 365**, set **Exchange Online organization** to the tenant's `<name>.onmicrosoft.com` domain.

## 4. Az Assessment

Az scripts run in PowerShell across the subscriptions you selected in Settings.

| Permission | Scope | Why |
|---|---|---|
| Reader | Each assessed subscription (or a management group) | Resource configuration, metrics, backup items, automation jobs, Log Analytics queries |

Reader covers every Az script. If a Log Analytics workspace uses table-level access control and returns "access denied", also assign **Log Analytics Reader** on that workspace.

The Az modules are not bundled. Install them for the Windows account that runs AzBioma:

```powershell
Install-Module Az -Scope CurrentUser -Repository PSGallery
```

The scripts use these modules: Az.Accounts, Az.Resources, Az.Compute, Az.Monitor, Az.Network, Az.Storage, Az.Sql, Az.Websites, Az.RecoveryServices, Az.Automation, Az.OperationalInsights and Az.LogicApp.

## 5. RG Governance

| Permission | Type | Why |
|---|---|---|
| Reader | Azure RBAC | Resource groups, role assignments and definitions, Activity Log (potential owners) |
| Cost Management Reader | Azure RBAC | Cost column. Reader alone cannot query Cost Management. |
| Tag Contributor | Azure RBAC | Apply tag / Remove tag on selected resource groups |
| `Directory.Read.All` | Graph application | Shows names instead of object IDs in the RBAC columns |

```bash
az role assignment create --assignee <client-id> --role "Cost Management Reader" --scope "/subscriptions/<subscription-id>"
az role assignment create --assignee <client-id> --role "Tag Contributor"        --scope "/subscriptions/<subscription-id>"
```

> **Warning:** Cost data is not available for some subscription offer types (for example Visual Studio / MSDN and some CSP offers). The cost column then shows 0 and the server log records the reason.

## 6. Az Governance (Policy and RBAC)

Nine reports that look for leftovers and risky permissions across the **whole tenant**: every subscription the Service Principal can read, plus management-group and tenant-root scopes. They ignore the subscription selection in Settings.

| Report | What it finds |
|---|---|
| Orphaned Custom Policy Definitions | Custom policy definitions that are not assigned and not part of any custom policy set |
| Orphaned Custom Policy Set Definitions | Custom policy sets (initiatives) that are not assigned |
| Orphaned Policy Assignments | Assignments whose policy or policy set definition no longer exists |
| Orphaned Custom Role Definitions | Custom roles that have no role assignment |
| Orphaned Role Assignments | Role assignments whose user, group or service principal was deleted ("Identity not found") |
| Owner Assignments To Service Principals | Owner role held by a service principal or managed identity |
| Owner Assignments To Non Groups | Owner role assigned directly to anything other than a group |
| UserAccessAdministrator Assignments To Non Groups | User Access Administrator assigned directly to anything other than a group |
| Guest Users With High Permissions | Guest users holding Owner, Contributor, User Access Administrator or Role Based Access Control Administrator |

| Permission | Type | Why |
|---|---|---|
| Reader on the **tenant root management group** | Azure RBAC | Without it the Service Principal sees only part of the tenant. Definitions and assignments at management-group level stay invisible, so a definition can look unused when it is assigned at a scope the Service Principal cannot see. |
| `Directory.Read.All` | Graph application | Orphaned Role Assignments and Guest Users With High Permissions look principals up in Entra ID. The other RBAC reports use it only to show names. |

```bash
# The root management group has the same id as the tenant
az role assignment create --assignee <client-id> --role "Reader"   --scope "/providers/Microsoft.Management/managementGroups/<tenant-id>"
```

> **Note:** If the Entra ID lookup fails (for example `Directory.Read.All` is missing), the two reports that depend on it show an error instead of a result. They never report "nothing found" or "everything orphaned" on a failed lookup. For the other RBAC reports a failed lookup only leaves the name columns empty, with a warning.

### How the reports decide

- **Orphaned definitions and sets:** a custom definition counts as used if an assignment points at it directly, or if a custom policy set contains it.
- **Orphaned Policy Assignments:** only assignments of custom definitions are checked (built-in definitions always exist). Each candidate is then confirmed with Azure, so a definition that exists but lives where the Service Principal has no access is not reported.
- **Orphaned Role Assignments:** a principal counts as deleted when Entra ID cannot find it. Cross-tenant (B2B) groups cannot be looked up in this tenant and are skipped.
- **Guest users:** only direct assignments are checked. A guest who gets access through a group is not listed.
- **Non groups:** users, service principals and managed identities all count as "not a group".
- **Disabled subscriptions:** findings inside Disabled or Deleted subscriptions are skipped while **Settings → Skip disabled subscriptions** is on.

### Adding or changing a report

Each report is a Resource Graph (KQL) file in `AzGovScripts/<Category>/`. Add a file, or edit one, and press **Reload** on the page. A new folder becomes a new category.

```kql
# Description: One line shown in the report list
# Post: resolve-principals
authorizationresources
| where type =~ 'microsoft.authorization/roleassignments'
| project PrincipalId = tostring(properties.principalId), PrincipalType = tostring(properties.principalType)
```

The optional `# Post:` line names extra steps that run after the query (several can be separated by commas):

| Step | What it does |
|---|---|
| `resolve-principals` | Adds principal name, user principal name, app id and user type. Needs a `PrincipalId` column. |
| `orphaned-principals` | Keeps only rows whose `PrincipalId` no longer exists in Entra ID |
| `guest-users` | Keeps only rows whose `PrincipalId` is a guest user |
| `verify-definition-missing` | Keeps only rows whose `MissingDefinitionId` is confirmed missing in Azure |

> **Note:** Resource Graph supports only part of KQL. Notably there is no `leftanti` join and no tabular `let`. To find rows without a match, use a `leftouter` join followed by `| where isnull(column)`. Keep the joined side small (for example only custom policy definitions, not all ~4,000 built-in ones), because large joined sides can be cut off.

## 7. Automations and email

| Permission | Type | Why |
|---|---|---|
| (same as the assessments) | | Scheduled Assessments need the same grants as the assessments they run |
| Contributor | Azure RBAC | The Expiration Policy tags expired resource groups and, if enabled, moves their resources. Needed on every subscription it scans and on the target subscription. |
| `Mail.Send` | Graph application | Email reports and expiration warnings, sent as the From address in Settings |

> **Note:** The Expiration Policy never deletes anything. It sets the expiration tag to `EXPIRED` and, if moving is enabled, moves the group's resources to a same-named resource group in the target subscription. Some resource types cannot be moved; Azure validates each move first and a group that fails validation keeps its resources.

### Limit Mail.Send to one mailbox

The Graph `Mail.Send` permission allows sending as **any** mailbox in the tenant. To limit it to your From mailbox, use Exchange Online RBAC for Applications. Run this in Exchange Online PowerShell as an Exchange administrator:

```powershell
New-ServicePrincipal -AppId <client-id> -ObjectId <enterprise-app-object-id> -DisplayName "AzBioma"
New-ManagementScope -Name "AzBioma sender" -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'reports@contoso.com'"
New-ManagementRoleAssignment -App <client-id> -Role "Application Mail.Send" -CustomResourceScope "AzBioma sender"
```

> **Note:** Remove the tenant-wide Graph `Mail.Send` consent when you do this, because permissions add up. The **Validate Mail.Send** button only checks the Graph consent, so it will then report "not granted". Use **Send test email** on the Automations page to confirm sending works.

## 8. Network and firewall

### Outbound (HTTPS, TCP 443)

| Host | Purpose | Needed by |
|---|---|---|
| `login.microsoftonline.com` | Sign-in and access tokens | Everything |
| `management.azure.com` | Resource Graph, ARM, Activity Log, Cost Management, tags, resource group deletion | KQL, Az, Governance, Automations |
| `graph.microsoft.com` | Microsoft Graph and email sending | M365, Governance names, email |
| `outlook.office365.com` | Exchange Online PowerShell | M365 Exchange scripts |
| `www.powershellgallery.com` | Installing or updating Az modules | Setup only |
| `registry.npmjs.org` | `npm install` | Setup only |

AzBioma needs no inbound access to work. Every connection it makes is outbound. If your traffic goes through a proxy, allow the hosts above.

### Inbound (only to open the web UI from another machine)

| Port | What | Listens on |
|---|---|---|
| TCP 5174 | Web UI in development mode (`npm run dev`) | localhost only |
| TCP 3001 | API in development mode, or UI and API in a production build | All network interfaces |

> **Danger:** AzBioma has no sign-in page. Anyone who can reach port 3001 can read every tenant's reports, change settings, run scripts and trigger the Expiration Policy. Keep the port closed to the network and reach the UI through RDP, Azure Bastion or a VPN, or put it behind a reverse proxy that authenticates users.

To block remote access to the API on the AzBioma host (local access keeps working):

```powershell
New-NetFirewallRule -DisplayName "AzBioma API - block remote" -Direction Inbound `
    -Protocol TCP -LocalPort 3001 -Action Block
```

## 9. Host requirements

| Component | Notes |
|---|---|
| Windows | Windows 10/11 or Windows Server. Certificates are read from the Windows certificate store. |
| Node.js 20 or newer | Runs the server and builds the web UI |
| PowerShell 7 | `pwsh` must be on the PATH. Az and M365 scripts run in PowerShell 7. |
| Az modules | Install for the account that runs AzBioma (see section 4) |
| Graph and Exchange modules | Bundled in `server/modules`, no install needed |

> **Note:** `SETTINGS_KEY` encrypts all stored credentials. If you do not set it, a built-in default key is used. For a new installation, set your own long random value **before the first start** and keep it safe. Never change it on an existing installation: AzBioma will then refuse to start, because it can no longer read the saved settings (it will not overwrite them).

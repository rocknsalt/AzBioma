<div align="center">

# AzBioma

**Find the waste in your Azure and Microsoft 365 estate, prove the governance gaps, and keep watching.**

Self-hosted FinOps, governance and security assessment for Azure and M365 — read-only, multi-tenant, with history and scheduled email reports.

[Website](https://azbioma.com) · [Live demo](https://azbioma.com/demo/) · [Setup guide](docs/setup-guide.md)

</div>

![AzBioma dashboard](docs/images/dashboard.png)

AzBioma runs **85 ready-made reports** against your tenant — Azure Resource Graph (KQL) queries, Az and Microsoft 365 PowerShell scripts, and tenant-wide governance reports — stores every result in a local database, and shows you what changed over time. It only reads. Nothing is deleted or reconfigured unless you explicitly turn on the optional tagging features.

The [live demo](https://azbioma.com/demo/) is a read-only copy filled with a fictional tenant (*AzPilot*), so you can click through every page before installing anything.

## Quick start

Download the latest zip from [Releases](https://github.com/rocknsalt/AzBioma/releases/latest), extract it (for example to `C:\AzBioma`) and choose one of the two ways to run it. **Windows 10/11 or Windows Server, x64.**

**Run it right away**

1. Run `install_modules.bat` (installs PowerShell 7 and Az modules).
2. Run `start.bat` (opens <http://localhost:3001> may need refresh after the first start).
3. Add your tenant under **Settings → Tenants**.

It runs in a console window and stops when you close it or sign out.

**Run it as a Windows service**

1. Run `install_modules.bat` (installs PowerShell 7 and Az modules).
2. Run `install_service.bat` as administrator (registers and runs AzBioma as a service).
3. Open <http://localhost:3001>. It starts automatically at boot.
4. Add your tenant under **Settings → Tenants**.

The installer prints a `SETTINGS_KEY`. Save it, because it encrypts the stored credentials and is needed to restore a backup.

> The Az and Microsoft 365 reports also need the `Az` PowerShell module. `install.ps1` installs PowerShell 7 and `Az` for you. See [Installation](#installation) for the app registration, permissions and certificate steps.
>
> AzBioma has no sign-in page. Do not expose port 3001 to untrusted networks.

## What it finds

### FinOps first

| Area | Examples |
|---|---|
| **Compute** | Oversized, inactive and schedule-candidate VMs, stale snapshots, empty App Service plans |
| **Orphaned resources** | Unattached managed disks, NICs, public IPs and NSGs that still cost money or widen the attack surface |
| **Storage and data** | Over-redundant storage accounts, idle SQL, Cosmos DB, Service Bus and Event Grid |
| **Microsoft 365 licences** | Licences on inactive, disabled or guest accounts, duplicate licences, unused Copilot seats, licensed shared mailboxes — with a Licences report priced in EUR |

![M365 licence waste](docs/images/finops-licenses.png)

### Governance and security

- Resource groups without tags or owners, with cost per group
- Resources exposed to the internet, public network access, open ports
- Azure Policy and RBAC reports across the whole tenant (orphaned policy definitions and assignments, guests and owners with access, orphaned role assignments)
- App registration secrets and certificates about to expire, inactive enterprise apps, guests and directory role assignments

![Az Governance](docs/images/az-governance.png)

### Entra Spector (beta)

Snapshots your Entra ID configuration (Conditional Access, authentication methods, roles, applications, cross-tenant access and more), modelled on [microsoft/EntraExporter](https://github.com/microsoft/EntraExporter). Pick a date, search by setting, object or value, **compare two dates** (added / changed / removed) and see the value history of any setting. You can also import an EntraExporter output folder.

![Entra Spector](docs/images/entra-spector.png)

## Modules

| Module | What it does |
|---|---|
| **Dashboard** | KPI cards, charts and totals across all assessments; fills as runs complete |
| **KQL Assessment** | 27 Resource Graph queries in collapsible categories (Compute, Networking, Storage, Database, Governance, Others); run one or all |
| **Az Assessment** | 23 Az PowerShell scripts with live progress, drill-down grids, Run Selected / Stop |
| **M365 Assessment** | 26 Graph / Exchange Online scripts for licences, users, guests, apps, mailboxes |
| **RG Governance** | Resource group tag and cost analysis; apply or remove tags from the UI |
| **Az Governance** | 9 tenant-wide Policy and RBAC reports |
| **Entra Spector** | Entra ID configuration snapshots, search, compare, history |
| **Automations** | Cron scheduler (presets or custom), emailed reports, Run now, activity log, Expiration Policy |
| **Settings** | Tenants, credentials, snapshot scope — encrypted at rest (AES-256) |

Results can be exported to XLSX or CSV from every grid.

### Automations

- Schedule any assessment with a preset or a cron expression; every run is logged.
- Reports are emailed through Microsoft Graph (`Mail.Send`) — no SMTP server needed.
- **Expiration Policy**: warns owners 7, 3 and 1 day before a resource group expires, then tags it `EXPIRED` and optionally moves its resources to a holding subscription. It **never deletes anything**.

### Highlights

- **Self-hosted** — your data stays on your machine
- **Multi-tenant** — one installation, many tenants, a separate database per tenant
- **History** — see trends and what changed since the last run
- **Extensible** — drop in your own `.kql` or `.ps1` file and it appears in the UI
- **Read-only by design** — the bundled reports only read

## How it works

```mermaid
flowchart LR
    UI[Web UI<br/>React] --> API[Server<br/>Node.js + Express]
    API --> DB[(SQLite<br/>per tenant)]
    API -->|Resource Graph| AZ[Azure]
    API -->|PowerShell 7 + Az| AZ
    API -->|Graph + Exchange Online| M365[Microsoft 365 / Entra ID]
    API -->|Mail.Send| MAIL[Email reports]
```

Stack: Node.js, Express, SQLite (better-sqlite3), React, Vite, Tailwind, AG Grid, PowerShell 7.

## Requirements

- Windows 10/11 or Windows Server, **x64**. The package contains a native module (`better-sqlite3`), so a package built for ARM64 does not run on x64 and the other way round.
- Outbound access to `login.microsoftonline.com`, `management.azure.com`, `graph.microsoft.com`, `outlook.office365.com` (and `www.powershellgallery.com` during setup).
- An account that can create an app registration, grant admin consent and assign roles (Application Administrator or Global Administrator, plus Owner or User Access Administrator on the Azure scopes).

Prefer to build it yourself? See [Run from source](#run-from-source).

## Installation

The steps below use the Windows release package. Do each step in order.

### 1. Service Principal

Do this once per tenant you want to assess.

1. **Entra admin center → App registrations → New registration.** Name as you like, e.g. `<prefix>-AzBioma-<postfix>`, single tenant. Copy the **Directory (tenant) ID** and **Application (client) ID**.
2. Add the permissions below, then click **Grant admin consent**.
3. Create the credentials (next section).

#### Microsoft Graph application permissions

Add them under **API permissions → Add a permission → Microsoft Graph → Application permissions**.

**M365 Assessment**

| Permission | Used for |
|---|---|
| `User.Read.All` | Users and licenses |
| `Directory.Read.All` | Groups, owners, guests, and names in the governance reports |
| `Organization.Read.All` | License inventory |
| `AuditLog.Read.All` | Sign-in activity (inactive users, guests, apps) |
| `Reports.Read.All` | Usage reports (mailbox, Teams, Copilot) |
| `Application.Read.All` | App registrations and enterprise apps |
| `Synchronization.Read.All` | Provisioning status of enterprise apps |
| `RoleManagement.Read.Directory` | Directory role assignments and PIM eligibility |
| `MailboxSettings.Read` | Shared mailbox reports |
| `Mail.ReadBasic.All` | Last message date of shared mailboxes (metadata only) |

**Email reports and expiration warnings (optional)**

| Permission | Used for |
|---|---|
| `Mail.Send` | Sends reports as the From address set in AzBioma |

#### Entra Spector (optional)

Entra Spector takes read-only snapshots of the Entra ID configuration. Grant only the permissions for the areas you want. A source whose permission is missing is shown as unavailable and does not stop the snapshot, so you can add permissions later and run it again.

| Permission | Snapshot content |
|---|---|
| `Directory.Read.All` | Organization, domains, licenses, directory roles, administrative units, groups, on-premises publishing (application proxy, provisioning) |
| `Policy.Read.All` | Authorization, authentication methods, consent, cross-tenant access, token and claims policies, Conditional Access policies, named locations, authentication contexts |
| `Application.Read.All` | Applications, service principals and their owners, app role assignments, permission grants |
| `RoleManagement.Read.All` | Role definitions and assignments for Directory, Exchange and Entitlement Management |
| `DeviceManagementRBAC.Read.All` | Intune role definitions and assignments |
| `CloudPC.Read.All` | Windows 365 role definitions and assignments |
| `Reports.Read.All` | Authentication methods registration report |
| `IdentityUserFlow.Read.All` | B2B and B2C user flows, user flow attributes, API connectors |
| `IdentityProvider.Read.All` | Identity providers |
| `CustomAuthenticationExtension.Read.All` | Custom authentication extensions |
| `AccessReview.Read.All` | Access reviews |
| `EntitlementManagement.Read.All` | Access packages, connected organizations, settings |
| `Agreement.Read.All` | Terms of use |
| `OnPremDirectorySynchronization.Read.All` | On-premises directory synchronization settings |
| `SharePointTenantSettings.Read.All` | SharePoint tenant settings |

> The list comes from the Graph endpoints Entra Spector calls and Microsoft's permission documentation. It has not been verified endpoint by endpoint. Open the Entra Spector page after a run: sources that still report an error name the permission that is missing.

#### Exchange Online

Five M365 scripts (mailbox report, shared mailboxes, empty distribution groups, shared mailboxes without delegates, Exchange service principals) need a real Exchange Online session.

1. **API permissions → Add a permission → APIs my organization uses → Office 365 Exchange Online → Application permissions → `Exchange.ManageAsApp`**, then grant admin consent.
2. **Entra admin center → Roles & admins → Exchange Administrator → Add assignments** → select the `AzBioma` application.
   - Make the assignment **active and permanent**, not eligible through PIM. An application cannot activate an eligible role, so an eligible assignment is rejected with *"The role assigned to application … isn't supported in this scenario"*.
   - Global Reader is enough for some of the scripts, but *Exchange Service Principals* needs Exchange Administrator.
   - Role assignments can take up to 15 to 30 minutes to reach Exchange.
3. A **certificate** is required (client secrets are not accepted for Exchange Online). See the next section.

#### Azure RBAC

| Role | Scope | Used for |
|---|---|---|
| **Reader** | Tenant root management group (recommended) or each subscription | KQL, Az scripts, Az Governance, subscription list |
| Cost Management Reader | Same scope | Cost column in RG Governance |
| Tag Contributor | Subscriptions you tag from the UI | RG Governance: apply or remove tags |
| Contributor | Subscriptions covered by the Expiration Policy and the target subscription | Expiration Policy: tag as `EXPIRED` and move resources |
| Log Analytics Reader | A workspace, only if a query reports access denied | Log Analytics scripts |

The Az Governance reports look at the whole tenant, so Reader on the **tenant root management group** is needed to see definitions and assignments above the subscriptions.

```bash
az role assignment create --assignee <client-id> --role "Reader" \
  --scope "/providers/Microsoft.Management/managementGroups/<tenant-id>"
```

### 2. Credentials

**Client secret.** App registration → Certificates & secrets → New client secret. Copy the **value**, not the secret ID. KQL, Az and the governance reports use the secret first.

**Certificate.** Needed for Exchange Online. Create one on any Windows PC (the example below is valid for 2 years), export the public part and a PFX with a password, and upload the `.cer` to the app registration.

```powershell
$name = "AzBioma"
$cert = New-SelfSignedCertificate -Subject "CN=$name" -CertStoreLocation "Cert:\CurrentUser\My" `
    -KeyExportPolicy Exportable -KeySpec Signature -KeyLength 4096 -KeyAlgorithm RSA `
    -HashAlgorithm SHA256 -NotAfter (Get-Date).AddYears(2)

New-Item -ItemType Directory -Force C:\temp\certs | Out-Null

# 1. Upload this file: App registration -> Certificates & secrets -> Certificates -> Upload certificate
Export-Certificate -Cert $cert -FilePath "C:\temp\certs\$name.cer"

# 2. This file goes into the AzBioma folder (see Installation). Use a real password, an empty one is not accepted.
$pfxPass = Read-Host "PFX password" -AsSecureString
Export-PfxCertificate -Cert $cert -FilePath "C:\temp\certs\$name.pfx" -Password $pfxPass

# 3. Paste this into AzBioma: Settings -> Certificate Thumbprint
$cert.Thumbprint
```

The `.pfx` contains the private key. Keep it safe and remove it from the AzBioma folder once the certificate is installed.

### 3. Install and start

Run everything as an administrator, on the PC that will host AzBioma.

1. **Extract** the package, for example to `C:\AzBioma`.
2. **Place the `.pfx`** in the root of that folder (next to `start.bat`). It must be the only `.pfx` there.
3. **Run `install_certificate.bat`** (right-click → Run as administrator). Enter the PFX password when asked. The certificate is installed for the account the service runs as (SYSTEM). It prints the **thumbprint**, so copy it.
4. **Run `install.ps1`**. It installs PowerShell 7 (through winget if it is missing) and the `Az` module for all users. This needs internet access.

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```
5. **Run `install_service.bat`** (as administrator). It registers AzBioma as the Windows service `AzBioma` through NSSM, starts it automatically at boot and starts it now. For a new installation it generates a `SETTINGS_KEY` and prints it. **Save it**: it encrypts all stored credentials, and a backup cannot be restored without it.
6. **Open `http://localhost:3001`**, go to **Settings → Tenants**, and enter the tenant ID, client ID, client secret, certificate thumbprint and, for Exchange, the organization (`<name>.onmicrosoft.com`).

To try AzBioma without installing the service, run `start.bat`. It runs in a console window and stops when you close it or log off.

#### Service notes

- The service runs as **SYSTEM**. A certificate lives in a per-account store, so it must be installed for SYSTEM (step 3 does that). If you change the service account, run the certificate import again as that account:

  ```bat
  tools\nssm.exe set AzBioma ObjectName .\account password
  tools\nssm.exe restart AzBioma
  ```
- Service output is in `server\logs\service.log`.
- AzBioma has **no sign-in page**. Anyone who can reach port 3001 can read all reports and change settings. Keep the port closed in the firewall and open the UI locally, over RDP, VPN or Bastion.

#### Where data is kept

| Path | Contents |
|---|---|
| `server\.tenants.enc.json` | Tenants and settings, credentials encrypted with `SETTINGS_KEY` |
| `server\data\` | One SQLite database per tenant: results, history, Entra Spector snapshots |
| `server\logs\` | PowerShell and service logs |

To reset an installation, stop the service and move those three items away. To back up, copy them together with the `SETTINGS_KEY`.

#### Remove the service

```bat
tools\nssm.exe stop AzBioma
tools\nssm.exe remove AzBioma confirm
```

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `better_sqlite3.node is not a valid Win32 application` | The package was built for a different CPU architecture than the PC. Build the package on x64 for x64 targets. |
| *Exchange Service Principals*: "The role assigned to application … isn't supported" | The app has no active Exchange Administrator (or Global Reader) role. Assign it permanently, not through PIM, and wait up to 30 minutes. |
| Exchange scripts fail with "certificate not found" as a service | The certificate is not in the store of the service account. Run `install_certificate.bat` again, or switch the setting to a certificate file path. |
| KQL, Az and governance fail together with `AADSTS7000215` or `AADSTS7000222` | The client secret is invalid or expired. Create a new one and paste its value. |
| Az assessment runs for hours | Every Az script starts one PowerShell process per subscription, which is slow with many subscriptions. Test with one or two subscriptions first, run the full assessment on a schedule and exclude PowerShell folders from antivirus scanning. |
| Governance shows HTTP 429 errors | Azure is throttling cost queries. AzBioma retries up to 5 times. Run the analysis again later if some still fail. |
| A scheduled run did not start | **Enable** was off or was not saved. Open Automations and press Save. |

## Adding your own reports

Drop a file into the matching folder and it shows up in the UI on the next page load:

| Folder | File type | Appears in |
|---|---|---|
| `KQLScripts/<Category>/` | `.kql` | KQL Assessment |
| `AzScripts/` | `.ps1` | Az Assessment |
| `M365Scripts/` | `.ps1` | M365 Assessment |
| `AzGovScripts/<Policy or RBAC>/` | `.kql` / `.ps1` | Az Governance |

Start the file with a description line; it becomes the title shown in the UI:

```
# Description: Managed disks that are not attached to any VM
```

The `.kql` and `.ps1` files use the same `# Description:` header. Folder locations can be overridden in **Settings**.

## Run from source

Requires Node.js 20+ and PowerShell 7 (for the Az and M365 scripts).

```bash
git clone https://github.com/rocknsalt/azbioma.git
cd azbioma
npm run install:all
npm run dev
```

`npm run dev` starts the API on `http://localhost:3001` and the UI on **`http://localhost:5174`** (the UI proxies `/api` to the server). Open the UI, then **Settings → Tenants** to add your tenant.

To run it as one process on one port:

```bash
npm run build
NODE_ENV=production npm --prefix server start      # serves the UI and API on :3001
```

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | HTTP port |
| `SETTINGS_KEY` | generated on first start | Key that encrypts stored credentials. Set it explicitly in production and keep it safe |
| `AZBIOMA_DATA_DIR` | `server/` | Where the tenant registry, databases and logs are stored |
| `NODE_ENV` | — | `production` makes the server serve the built UI |

```
client/        React UI (Vite, Tailwind, AG Grid)
server/        Express API, SQLite storage, PowerShell/KQL runners, schedulers
KQLScripts/    Resource Graph queries
AzScripts/     Az PowerShell reports
M365Scripts/   Microsoft 365 reports
AzGovScripts/  Tenant-wide Policy and RBAC reports
docs/          Setup guide, demo-site guide, screenshots
demo-data/     Fictional AzPilot tenant data
```

## Demo and sample data

No tenant handy? Load the fictional **AzPilot** tenant — weeks of history across every report, Entra Spector snapshots and an automation log, no credentials needed:

```bash
npm --prefix server run seed:demo
```

To build the static, read-only demo site (upload it to any static host):

```bash
npm run build:demo        # output: client/dist-demo/
```

Details in [docs/demo-site.md](docs/demo-site.md). A JSON copy of the latest demo run is in [demo-data/azpilot/](demo-data/azpilot/).

## Documentation

- [Setup and permissions guide](docs/setup-guide.md) — every permission, network rule and host requirement
- [Demo site guide](docs/demo-site.md)

## Contact
[Contact form](https://azbioma.com/#contact) 


## License
AzBioma is source-available under the [PolyForm Internal Use License 1.0.0](PolyForm%20Internal%20Use%201.0.0.txt).
Free for personal, educational and internal use. For commercial use, contact us via https://azbioma.com.


Questions, ideas or want a walkthrough? Get in touch via [azbioma.com](https://azbioma.com).

## License

AzBioma is source-available under the [PolyForm Internal Use License 1.0.0](LICENSE).

- You may use it freely for the internal business operations of your own organisation, commercial or not, and modify it for that purpose.
- You may not distribute it, sell or resell it, host it as a service for others, or use it to provide services to other companies (for example, as a managed service provider for client tenants).

For any other use, including MSP and consulting use, contact us via [azbioma.com](https://azbioma.com).

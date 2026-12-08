# Demo tenant seeding ("AzPilot")

Generates a **fictional** Azure / Microsoft 365 tenant and loads it into AzBioma, so every page has realistic data
without connecting to anything. Nothing here is real: no tenant, person, subscription or credential. IDs are random
GUIDs, the domain is `<name>.onmicrosoft.com`, and the "SaaS" apps are just names.

## Run it

Stop AzBioma first (the tenant registry is one file that the running app also writes), then from the `server` folder:

```
npm run seed:demo
```

Then start AzBioma and pick **AzPilot** in the tenant switcher (it is activated automatically).

### Built / archived install (no Git, no TypeScript)

`server/scripts/seed-demo-tenant.standalone.js` is the same tool compiled to one plain JavaScript file. Copy it into
`<install>\server\scripts\` (create the folder if needed) and run it with Node from the `server` folder:

```
cd C:\Tools\AzBioma\server
node scripts\seed-demo-tenant.standalone.js
```

It finds the app's compiled code in `server\dist` and `better-sqlite3` in `server\node_modules`, so those must exist
(they do in any install that has been started once). Rebuild the file after editing the generators with `npm run build:seed`.
All options below work the same way, e.g. `node scripts\seed-demo-tenant.standalone.js --name "AzPilot Demo" --weeks 12`.

| Option | Meaning |
|---|---|
| `--name "AzPilot"` | Tenant name (default `AzPilot`). Also names the database file. |
| `--weeks 8` | Weekly runs of history, 2–26. Runs land on Mondays 06:00 UTC, like the default automation. |
| `--seed text` | Same seed → identical data every time. A different seed gives a different but equally consistent tenant. |
| `--export <dir>` | Also write the latest data as JSON (see `demo-data/azpilot/`). |
| `--dry-run` | Generate and report, write nothing to AzBioma (combine with `--export`). |
| `--no-activate` | Register the tenant but keep the current one active. |
| `--force` | Overwrite an existing tenant of that name. Without it the seed refuses if the tenant already holds data or has credentials. |

## What you get

- **85 report histories**, one run per week: 27 KQL queries, 23 Az scripts, 26 M365 scripts and 9 Az Governance reports,
  using the real report names and column names. Plus **RG Governance** (one row per resource group).
- **Entra Spector snapshots**, one per weekly run (skipped automatically if the install has no Entra Spector): ~60 sources
  with Graph-shaped JSON and ~10 that fail the way they do in real tenants (B2C not found, no Governance licence, …).
- An **automation log** that matches the data (each weekly entry reports that week's totals and Entra result).
- The tenant has **no client id / secret**, so it shows "not configured" and cannot reach a real tenant. The *Run*
  buttons will fail; browsing, search, history, comparison and export all work on the seeded data.

## One tenant, consistent across reports

A single fictional world feeds everything: 3 subscriptions, 33 resource groups (including the untagged, service-created
ones nobody owns), ~118 employees + 22 guests with licences and sign-in habits, app registrations with expiring
secrets, shared mailboxes, and so on. So a VM flagged `OVERSIZED` has a NIC, an NSG and a backup item; an empty
App Service plan shows up both in the Az report and the KQL clean-up query; a leaver's licence shows up as waste.

History moves like a real tenant: clean-up removes some findings, new ones appear, "days since last sign-in" grows week
by week, a secret gets rotated, a Conditional Access policy goes from report-only to enforced, and so on.

## Layout

| File | Content |
|---|---|
| `world.ts` | Tenant, subscriptions, resource groups, people, licences |
| `directory.ts` | App registrations, enterprise apps, shared mailboxes, groups, privileged roles |
| `azure/*.ts` | Compute, web, data, network and platform resources → Az + KQL reports |
| `m365.ts`, `governance.ts`, `entra.ts` | M365 reports, Az/RG Governance, Entra snapshots |
| `rng.ts`, `names.ts` | Seeded random generator, name bank |

If a script or query is added to the repo later, the seed prints a warning saying it has no demo generator.

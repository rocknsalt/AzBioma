# Public demo site

A read-only copy of AzBioma that anyone can open in a browser, filled with the fictional **AzPilot** tenant. It is a
**static site**: plain files, no server, no database, no credentials, nothing that can run a script. Reports, history,
Entra Spector search / compare / history, the setup guide and the automation pages all work; Run, Save, Import and
Export are switched off with a one-line explanation.

## Build it

From the repository root (after `npm run install:all`):

```
npm run build:demo
```

Output: `client/dist-demo/` (about 4 MB, under 1 MB over the wire). What the command does:

1. **Seeds a throw-away AzPilot database** in a temporary folder (`AZBIOMA_DATA_DIR`), so real data is never touched.
2. **Starts the real server on it** and saves every response the web app reads, plus the flattened Entra rows, as JSON
   (`client/public-demo/demo-data/`). Refuses to write anything that looks like a credential.
3. **Builds the web app in demo mode** (`vite build --mode demo`). In this mode its API layer reads those files instead of
   calling a server, and the Entra search / compare / history run in the browser using the *same* code as the server.

Preview locally: `npm --prefix client run preview:demo` (opening `index.html` straight from disk will not work: browsers
block a page from reading local data files).

Different or longer history: `npm --prefix server run export:demo -- --weeks 12 --seed other` then
`npm --prefix client run build:demo`.

## Host it

Upload the **contents** of `dist-demo` to any static host. It uses relative URLs and hash routing (`…/#/entra`), so it
works from the root or from a sub-folder and needs no rewrite rules.

| Host | How |
|---|---|
| Netlify | Drag the folder onto <https://app.netlify.com/drop> (instant URL, free) |
| Cloudflare Pages | Create a project → *Direct upload* → the folder |
| Azure Storage | Storage account → *Static website* → enable, then upload the files to the `$web` container (Storage Explorer or `az storage blob upload-batch -s client/dist-demo -d '$web'`) |
| Azure Static Web Apps | `npx @azure/static-web-apps-cli deploy ./client/dist-demo --env production` (needs a deployment token); `staticwebapp.config.json` is already included |
| GitHub Pages | Publish the folder to a `gh-pages` branch (public repos, or a plan that allows private Pages) |

Custom domain and HTTPS are provided by the host. To refresh the sample dates, run `npm run build:demo` again and
re-upload (weekly runs end on the most recent Monday before the build).

## What is disabled

Anything that writes or executes: running reports, saving settings, creating/switching/deleting tenants, importing or
deleting Entra snapshots, saving the Entra scope, saving KQL queries, XLSX/CSV export, the email test. The app shows
*"Disabled in the demo: this is a read-only sample with fictional data."* once and leaves the data as it was.

## Safety

- No server, so nothing to patch, scan or abuse; no credentials exist anywhere in the build.
- All data is generated (see `server/scripts/demo/README.md`): no real tenant, person or secret.
- Search engines are told to ignore it (`robots.txt`, a `noindex` meta tag, an `X-Robots-Tag` header on hosts that read
  `staticwebapp.config.json`). To allow indexing, remove those lines in `demoSite()` in `client/vite.config.ts`.

## Maintaining it

| Piece | Where |
|---|---|
| Export (seeds + crawls) | `server/scripts/export-demo-site.ts` |
| Demo API layer, read-only guard | `client/src/demo/demoApi.ts`, `demoMode.ts` |
| Shared Entra search/compare code | `server/src/services/entraView.ts` (used by the real API and the demo) |
| Build configuration | `client/vite.config.ts` (`--mode demo`), `client/.env.demo` |

If you add a **new GET endpoint** the web app uses, add it to the export and to `demoApi.ts`; otherwise that page shows
"Not available in the demo: /path". If you add a **new action button**, call `blockedInDemo()` at the top of its handler
so it explains itself once instead of failing.

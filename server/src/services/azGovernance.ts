import fs from 'fs';
import path from 'path';
import { runKqlQuery } from './kqlRunner';
import { getGraphToken, getAzureManagementToken } from './auth';
import { getDisabledSubscriptionIds } from './subscriptions';

// Az Governance reports: Azure Policy and RBAC findings across the whole tenant.
//
// Each report is a Resource Graph (KQL) file at AzGovScripts/<Category>/<Name>.kql:
//
//     # Description: one line shown in the UI
//     # Post: resolve-principals        (optional, comma separated)
//     authorizationresources | where ...
//
// Resource Graph cannot answer a few questions (is this principal a guest? was it
// deleted?), so a report can name post-processing steps, implemented below.

const GOV_DIR = path.join(__dirname, '../../../AzGovScripts');

export interface GovReport {
  category: string;
  filename: string;
  name: string;
  description: string;
  query: string;
  post: string[];
}

export interface GovCategory {
  category: string;
  reports: Array<Pick<GovReport, 'category' | 'filename' | 'name' | 'description'>>;
}

export interface GovRunResult {
  success: boolean;
  data: any[];
  /** Things the reader should be warned about (e.g. names could not be resolved). */
  warnings: string[];
  /** Neutral information (e.g. rows skipped because their subscription is disabled). */
  notes: string[];
  errorOutput: string;
}

function parseReport(category: string, filename: string, content: string): GovReport {
  const description = /^#\s*Description\s*:\s*(.+)$/im.exec(content)?.[1]?.trim()
    || filename.replace(/\.kql$/i, '').replace(/-/g, ' ');
  const post = (/^#\s*Post\s*:\s*(.+)$/im.exec(content)?.[1] || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const query = content.split(/\r?\n/).filter(l => !/^#\s*(Description|Post)\s*:/i.test(l)).join('\n').trim();
  return {
    category,
    filename,
    name: filename.replace(/\.kql$/i, '').replace(/-/g, ' '),
    description,
    query,
    post,
  };
}

function loadReports(): GovReport[] {
  if (!fs.existsSync(GOV_DIR)) return [];
  const out: GovReport[] = [];
  const cats = fs.readdirSync(GOV_DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  for (const category of cats) {
    const dir = path.join(GOV_DIR, category);
    for (const file of fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.kql')).sort()) {
      out.push(parseReport(category, file, fs.readFileSync(path.join(dir, file), 'utf-8')));
    }
  }
  return out;
}

export function listGovReports(): GovCategory[] {
  const byCat = new Map<string, GovCategory>();
  for (const r of loadReports()) {
    if (!byCat.has(r.category)) byCat.set(r.category, { category: r.category, reports: [] });
    byCat.get(r.category)!.reports.push({ category: r.category, filename: r.filename, name: r.name, description: r.description });
  }
  return [...byCat.values()];
}

// ─── Microsoft Graph: resolve principals ───────────────────────────────────────

interface ResolvedPrincipal {
  type: string;           // user | servicePrincipal | group | ...
  displayName: string;
  upn: string;
  appId: string;
  userType: string;       // Member | Guest (users only)
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Looks principals up by object id. Ids that no longer exist are simply absent
 * from the result. `userType` is only returned when it is explicitly selected,
 * so it must be part of $select — without it every guest would look like a member.
 */
async function resolvePrincipals(ids: string[]): Promise<Map<string, ResolvedPrincipal>> {
  const result = new Map<string, ResolvedPrincipal>();
  const unique = [...new Set(ids.filter(id => GUID.test(id)).map(id => id.toLowerCase()))];
  if (unique.length === 0) return result;

  const token = await getGraphToken();
  const url = 'https://graph.microsoft.com/v1.0/directoryObjects/getByIds?$select=id,displayName,userPrincipalName,userType,appId';

  for (let i = 0; i < unique.length; i += 1000) { // getByIds accepts at most 1000 ids per call
    const chunk = unique.slice(i, i + 1000);
    let res: Response | null = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: chunk }),
      });
      if (res.status !== 429 && res.status !== 503 && res.status !== 504) break;
      await sleep((Number(res.headers.get('retry-after')) || 2 * attempt) * 1000);
    }
    if (!res || !res.ok) {
      const body: any = await res?.json().catch(() => ({}));
      const detail = body?.error?.message || `HTTP ${res?.status}`;
      const hint = res?.status === 403 ? ' Grant the Microsoft Graph application permission Directory.Read.All (with admin consent) to the app registration.' : '';
      throw new Error(`Microsoft Graph principal lookup failed: ${detail}.${hint}`);
    }
    const json: any = await res.json();
    for (const o of json.value || []) {
      result.set(String(o.id).toLowerCase(), {
        type: String(o['@odata.type'] || '').split('.').pop() || '',
        displayName: o.displayName || '',
        upn: o.userPrincipalName || '',
        appId: o.appId || '',
        userType: o.userType || '',
      });
    }
  }
  return result;
}

/** Inserts extra columns right after `afterKey`, so names appear next to the principal id. */
function withColumnsAfter(row: Record<string, any>, afterKey: string, extra: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  let placed = false;
  for (const [k, v] of Object.entries(row)) {
    out[k] = v;
    if (k === afterKey) { Object.assign(out, extra); placed = true; }
  }
  if (!placed) Object.assign(out, extra);
  return out;
}

function enrich(row: Record<string, any>, p: ResolvedPrincipal | undefined): Record<string, any> {
  return withColumnsAfter(row, 'PrincipalType', {
    PrincipalName: p?.displayName ?? '',
    PrincipalUPN: p?.upn ?? '',
    PrincipalAppId: p?.appId ?? '',
    UserType: p?.userType ?? '',
  });
}

// ─── Post-processing steps ─────────────────────────────────────────────────────

type PostStep = (rows: any[], ctx: { warnings: string[]; notes: string[] }) => Promise<any[]>;

const POST_STEPS: Record<string, PostStep> = {
  /** Adds names. Best effort: without them the rows are still correct, just less readable. */
  'resolve-principals': async (rows, ctx) => {
    try {
      const resolved = await resolvePrincipals(rows.map(r => r.PrincipalId));
      return rows.map(r => enrich(r, resolved.get(String(r.PrincipalId).toLowerCase())));
    } catch (err: any) {
      ctx.warnings.push(`Principal names unavailable (${err.message}) — showing object ids only.`);
      return rows;
    }
  },

  /**
   * Keeps only assignments whose principal can no longer be found. If the lookup
   * itself fails this throws: reporting "nothing found" — or everything as
   * orphaned — on a failed lookup would be wrong.
   */
  'orphaned-principals': async rows => {
    const resolved = await resolvePrincipals(rows.map(r => r.PrincipalId));
    return rows
      .filter(r => GUID.test(String(r.PrincipalId)) && !resolved.has(String(r.PrincipalId).toLowerCase()))
      .map(r => withColumnsAfter(r, 'PrincipalType', { PrincipalExists: 'No (deleted)' }));
  },

  /** Keeps only assignments held by guest users. Throws if the lookup fails (see above). */
  'guest-users': async rows => {
    const resolved = await resolvePrincipals(rows.map(r => r.PrincipalId));
    return rows
      .filter(r => {
        const p = resolved.get(String(r.PrincipalId).toLowerCase());
        return p?.type === 'user' && p.userType.toLowerCase() === 'guest';
      })
      .map(r => enrich(r, resolved.get(String(r.PrincipalId).toLowerCase())));
  },

  /**
   * Resource Graph only lists definitions the Service Principal can see, so an
   * assignment can look orphaned when its definition simply lives somewhere the
   * Service Principal has no Reader access. Ask Azure directly: only a 404 proves
   * the definition is gone.
   */
  'verify-definition-missing': async (rows, ctx) => {
    const token = await getAzureManagementToken();
    const kept: any[] = [];
    let existing = 0, unverified = 0;

    const queue = [...rows];
    await Promise.all(Array.from({ length: Math.min(5, queue.length) }, async () => {
      for (let row = queue.shift(); row; row = queue.shift()) {
        const id = String(row.MissingDefinitionId || '');
        let status = 0;
        try {
          const res = await fetch(`https://management.azure.com${encodeURI(id)}?api-version=2021-06-01`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          status = res.status;
        } catch { status = 0; }

        if (status === 404) kept.push(row);
        else if (status === 200) existing++;
        else { unverified++; kept.push({ ...row, Note: `Could not verify the definition is missing (HTTP ${status || 'no response'})` }); }
      }
    }));

    if (existing > 0) ctx.notes.push(`${existing} assignment(s) looked orphaned in Resource Graph but their definition exists — excluded.`);
    if (unverified > 0) ctx.warnings.push(`${unverified} assignment(s) could not be verified (access denied?) — see the Note column.`);
    return kept;
  },
};

// ─── Run ───────────────────────────────────────────────────────────────────────

export async function runGovReport(category: string, filename: string): Promise<GovRunResult> {
  // Resolve against the discovered list — never build a path from request input.
  const report = loadReports().find(r => r.category === category && r.filename === filename);
  if (!report) return { success: false, data: [], warnings: [], notes: [], errorOutput: `Unknown report: ${category}/${filename}` };

  const warnings: string[] = [];
  const notes: string[] = [];

  const result = await runKqlQuery(report.query, { tenantWide: true });
  if (!result.success) return { success: false, data: [], warnings, notes, errorOutput: result.errorOutput };

  let rows = result.data;

  // Honour "Skip disabled subscriptions": findings inside disabled subscriptions are noise.
  const disabled = await getDisabledSubscriptionIds();
  if (disabled.size > 0) {
    const before = rows.length;
    rows = rows.filter(r => !disabled.has(String(r.SubscriptionId || '').toLowerCase()));
    if (rows.length < before) notes.push(`${before - rows.length} row(s) in disabled subscriptions skipped (Settings → Skip disabled subscriptions).`);
  }

  try {
    for (const step of report.post) {
      const fn = POST_STEPS[step];
      if (!fn) { warnings.push(`Unknown post-processing step "${step}" ignored.`); continue; }
      rows = await fn(rows, { warnings, notes });
    }
  } catch (err: any) {
    return { success: false, data: [], warnings, notes, errorOutput: err.message };
  }

  return { success: true, data: rows, warnings, notes, errorOutput: '' };
}

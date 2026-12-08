import fs from 'fs';
import path from 'path';
import { getAzureManagementToken } from './auth';
import { getScanScope } from './subscriptions';
import { getSettings } from './settingsStore';

export interface KqlQueryDef {
  name: string;
  description: string;
  query: string;
  filename: string;
}

export interface KqlCategoryDef {
  category: string;
  queries: KqlQueryDef[];
}

export function getKqlDir(): string {
  const settings = getSettings();
  if (settings.customKqlScriptsPath && fs.existsSync(settings.customKqlScriptsPath)) {
    return settings.customKqlScriptsPath;
  }
  return path.join(__dirname, '../../../KQLScripts');
}

/** Reads every .kql query grouped by category subfolder. */
export function getAllKqlQueries(): KqlCategoryDef[] {
  const dir = getKqlDir();
  if (!fs.existsSync(dir)) return [];

  const categories: KqlCategoryDef[] = [];
  const dirs = fs.readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .sort();

  for (const cat of dirs) {
    const catPath = path.join(dir, cat);
    const files = fs.readdirSync(catPath).filter(f => f.endsWith('.kql')).sort();
    const queries: KqlQueryDef[] = [];

    for (const file of files) {
      const content = fs.readFileSync(path.join(catPath, file), 'utf-8');
      const descMatch = content.match(/^#\s*Description:\s*(.+)/m);
      let description = file.replace('.kql', '').replace(/-/g, ' ');
      let query = content;
      if (descMatch) {
        description = descMatch[1].trim();
        query = content.replace(/^#\s*Description:.*\n?/m, '').trim();
      }
      queries.push({ name: file.replace('.kql', '').replace(/-/g, ' '), description, query, filename: file });
    }
    categories.push({ category: cat, queries });
  }
  return categories;
}

export interface KqlRunResult {
  success: boolean;
  data: any[];
  errorOutput: string;
  status: number;
}

/**
 * Runs a single KQL query against Azure Resource Graph, paginated via $skipToken.
 *
 * By default the query is scoped to the subscriptions selected in Settings. With
 * `tenantWide` it is not scoped at all, so it sees everything the Service
 * Principal can read, including management-group and tenant-root scopes. Policy
 * and RBAC governance reports need that: definitions, assignments and role
 * assignments often live above the subscriptions.
 */
export async function runKqlQuery(query: string, opts: { tenantWide?: boolean } = {}): Promise<KqlRunResult> {
  let token: string;
  try {
    token = await getAzureManagementToken();
  } catch (err: any) {
    return { success: false, data: [], errorOutput: `Token error: ${err.message}`, status: -1 };
  }

  let subscriptionIds: string[] = [];
  if (!opts.tenantWide) {
    try {
      const scope = await getScanScope();
      // Every candidate was a disabled subscription — return nothing rather than
      // letting an empty list fall through to a tenant-wide query.
      if (scope.nothingToScan) return { success: true, data: [], errorOutput: '', status: 0 };
      subscriptionIds = scope.subs.map(s => s.id).filter(Boolean);
    } catch { /* tenant-wide fallback */ }
  }

  const allResults: any[] = [];
  let skipToken: string | null = null;

  do {
    const body: any = {
      query: query.trim(),
      options: { '$top': 1000, resultFormat: 'objectArray' },
    };
    if (subscriptionIds.length > 0) body.subscriptions = subscriptionIds;
    if (skipToken) body.options['$skipToken'] = skipToken;

    const apiRes = await fetch(
      'https://management.azure.com/providers/Microsoft.ResourceGraph/resources?api-version=2021-03-01',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );

    if (!apiRes.ok) {
      const errBody = await apiRes.text();
      let errMsg = `Azure Resource Graph returned HTTP ${apiRes.status}`;
      try {
        // Resource Graph puts the useful part (the query error) in error.details;
        // error.message alone is often just a generic support boilerplate.
        const e = JSON.parse(errBody).error;
        const details = Array.isArray(e?.details)
          ? e.details.map((d: any) => d?.message).filter(Boolean).join(' | ')
          : '';
        errMsg = [e?.message, details].filter(Boolean).join(' — ') || errMsg;
      } catch {}
      return { success: false, data: allResults, errorOutput: errMsg, status: apiRes.status };
    }

    const json: any = await apiRes.json();
    allResults.push(...(json.data || []));
    skipToken = json['$skipToken'] || null;
  } while (skipToken);

  return { success: true, data: allResults, errorOutput: '', status: 0 };
}

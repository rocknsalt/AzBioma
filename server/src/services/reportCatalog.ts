import { getAllKqlQueries } from './kqlRunner';
import { listM365Scripts, listScripts } from './powershellRunner';
import { listGovReports } from './azGovernance';
import { getScriptsDir as getM365ScriptsDir } from '../routes/m365';
import { getScriptsDir as getAzScriptsDir } from '../routes/azscripts';

export type ReportType = 'kql' | 'm365' | 'az' | 'azgov';

export interface CatalogReport {
  type: ReportType;
  /** Script / query file name as stored in the run history. */
  name: string;
  category: string;
}

export const REPORT_SECTIONS: Array<{ type: ReportType; label: string }> = [
  { type: 'kql',   label: 'KQL Assessment' },
  { type: 'm365',  label: 'M365 Assessment' },
  { type: 'az',    label: 'Az Assessment' },
  { type: 'azgov', label: 'Az Governance' },
];

/** Identifies one report in the email selection, e.g. "kql:Public-Network-Access.kql". */
export const reportKey = (type: string, name: string) => `${type}:${name}`;

/** Every report that currently exists on disk, in display order. */
export function listAllReports(): CatalogReport[] {
  const out: CatalogReport[] = [];
  for (const c of getAllKqlQueries()) for (const q of c.queries) out.push({ type: 'kql', name: q.filename, category: c.category });
  for (const c of listM365Scripts(getM365ScriptsDir())) for (const s of c.scripts) out.push({ type: 'm365', name: s.name, category: c.category });
  for (const s of listScripts(getAzScriptsDir())) out.push({ type: 'az', name: s.name, category: 'Az' });
  for (const c of listGovReports()) for (const r of c.reports) out.push({ type: 'azgov', name: r.filename, category: c.category });
  return out;
}

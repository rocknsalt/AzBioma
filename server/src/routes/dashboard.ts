import { Router, Request, Response } from 'express';
import { getReportHistory, ReportHistory } from '../services/db';
import { getAllKqlQueries } from '../services/kqlRunner';
import { listM365Scripts, listScripts } from '../services/powershellRunner';
import { listGovReports } from '../services/azGovernance';
import { getScriptsDir as getM365ScriptsDir } from './m365';
import { getScriptsDir as getAzScriptsDir } from './azscripts';

export const dashboardRouter = Router();

/**
 * Per-report history for the dashboard charts, one list per assessment type.
 * Only reports that still exist on disk are returned — the database also holds
 * history for scripts that have since been removed or renamed, and offering those
 * in a selector would only confuse.
 */
dashboardRouter.get('/report-history', (_req: Request, res: Response) => {
  try {
    const existing = {
      kql:   new Set(getAllKqlQueries().flatMap(c => c.queries.map(q => q.filename))),
      m365:  new Set(listM365Scripts(getM365ScriptsDir()).flatMap(c => c.scripts.map(s => s.name))),
      az:    new Set(listScripts(getAzScriptsDir()).map(s => s.name)),
      azgov: new Set(listGovReports().flatMap(c => c.reports.map(r => r.filename))),
    };
    const out: Record<string, ReportHistory[]> = {};
    for (const [type, names] of Object.entries(existing)) {
      out[type] = getReportHistory(type).filter(r => names.has(r.name));
    }
    res.json(out);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

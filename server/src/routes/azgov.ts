import { Router, Request, Response } from 'express';
import { listGovReports, runGovReport } from '../services/azGovernance';
import { saveAssessmentRun, getLatestRuns } from '../services/db';

export const azGovRouter = Router();

azGovRouter.get('/reports', (_req: Request, res: Response) => {
  try {
    res.json(listGovReports());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azGovRouter.get('/latest-runs', (req: Request, res: Response) => {
  try {
    const names = String(req.query.scripts || '').split(',').map(s => s.trim()).filter(Boolean);
    if (names.length === 0) { res.status(400).json({ error: 'scripts parameter required' }); return; }
    res.json(getLatestRuns(names));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azGovRouter.post('/run', async (req: Request, res: Response) => {
  try {
    const { category, filename } = req.body || {};
    if (!category || !filename) { res.status(400).json({ error: 'category and filename are required' }); return; }

    const result = await runGovReport(String(category), String(filename));
    // Only a report that actually ran is stored — a failed lookup must not overwrite
    // the last good result with an empty one.
    if (result.success) saveAssessmentRun(String(filename), 'azgov', String(category), result.data);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

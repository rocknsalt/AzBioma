import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { executeScriptAcrossSubs, listScripts, getAllProgress, cancelByKey } from '../services/powershellRunner';
import { saveAssessmentRun, getLatestRuns, getRunHistory, getDashboardBars } from '../services/db';
import { getSettings } from '../services/settingsStore';
import { getScanScope } from '../services/subscriptions';
import { getCostEstimates, clearEstimateCache } from '../services/pricing';
import { filterIgnoredRows } from '../services/ignoreFilter';
import { getRunTotalsHistory } from '../services/db';

export const azscriptsRouter = Router();

const BUILTIN_SCRIPTS_DIR = path.join(__dirname, '../../../AzScripts');

export function getScriptsDir(): string {
  const settings = getSettings();
  if (settings.customAzScriptsPath && fs.existsSync(settings.customAzScriptsPath)) {
    return settings.customAzScriptsPath;
  }
  return BUILTIN_SCRIPTS_DIR;
}

azscriptsRouter.get('/scripts', (_req: Request, res: Response) => {
  try {
    const scripts = listScripts(getScriptsDir());
    res.json(scripts);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azscriptsRouter.get('/progress', (req: Request, res: Response) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const interval = setInterval(() => {
    const progress = getAllProgress();
    res.write(`data: ${JSON.stringify(progress)}\n\n`);
  }, 1000);

  req.on('close', () => clearInterval(interval));
});

azscriptsRouter.post('/cancel', (req: Request, res: Response) => {
  const { key } = req.body;
  if (!key) { res.status(400).json({ error: 'key is required' }); return; }
  const cancelled = cancelByKey(key);
  res.json({ cancelled });
});

azscriptsRouter.get('/latest-runs', (req: Request, res: Response) => {
  try {
    const scriptsParam = String(req.query.scripts || '').trim();
    if (!scriptsParam) { res.status(400).json({ error: 'scripts parameter required' }); return; }
    const scriptNames = scriptsParam.split(',').map(s => s.trim()).filter(Boolean);
    res.json(getLatestRuns(scriptNames));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azscriptsRouter.get('/run-history', (req: Request, res: Response) => {
  try {
    const script = String(req.query.script || '').trim();
    if (!script) { res.status(400).json({ error: 'script parameter required' }); return; }
    res.json(getRunHistory(script));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azscriptsRouter.get('/dashboard-bars', (_req: Request, res: Response) => {
  try {
    res.json(getDashboardBars());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azscriptsRouter.get('/run-totals', (_req: Request, res: Response) => {
  try {
    res.json(getRunTotalsHistory(20));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azscriptsRouter.get('/cost-estimates', async (req: Request, res: Response) => {
  try {
    const force = String(req.query.refresh || '') === '1';
    res.json({ currency: 'USD', estimates: await getCostEstimates(force) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

azscriptsRouter.post('/run', async (req: Request, res: Response) => {
  try {
    const { scriptName, parameters } = req.body;
    if (!scriptName) { res.status(400).json({ error: 'scriptName is required' }); return; }

    const scriptsDir = getScriptsDir();
    const scope = await getScanScope();

    // All candidate subscriptions are disabled. Don't fall back to the default
    // context (which could itself be a disabled subscription) — report it.
    if (scope.nothingToScan) {
      res.json({
        success: false, data: [], rawOutput: '', exitCode: 0,
        errorOutput: `Nothing to scan: all ${scope.skipped.length} candidate subscription(s) are disabled ` +
          `(${scope.skipped.map(s => `${s.name} [${s.state}]`).join(', ')}). ` +
          `Select active subscriptions in Settings, or turn off "Skip disabled subscriptions".`,
      });
      return;
    }

    const result = await executeScriptAcrossSubs(scriptName, 'az', scriptsDir, scope.subs, parameters);

    if (result.success) {
      const { rows } = await filterIgnoredRows(result.data);
      result.data = rows;
      saveAssessmentRun(scriptName, 'az', 'az', rows);
      clearEstimateCache();
    }

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

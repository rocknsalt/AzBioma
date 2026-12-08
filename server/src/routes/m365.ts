import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { listM365Scripts, executeM365Script, getAllProgress, cancelByKey } from '../services/powershellRunner';
import { saveAssessmentRun, getLatestRuns, getRunHistory, getDashboardBars } from '../services/db';
import { getSettings } from '../services/settingsStore';

export const m365Router = Router();

const BUILTIN_M365_DIR = path.join(__dirname, '../../../M365Scripts');

export function getScriptsDir(): string {
  const settings = getSettings();
  if (settings.customM365ScriptsPath && fs.existsSync(settings.customM365ScriptsPath)) {
    return settings.customM365ScriptsPath;
  }
  return BUILTIN_M365_DIR;
}

m365Router.get('/scripts', (_req: Request, res: Response) => {
  try {
    res.json(listM365Scripts(getScriptsDir()));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

m365Router.get('/progress', (req: Request, res: Response) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  const interval = setInterval(() => {
    res.write(`data: ${JSON.stringify(getAllProgress())}\n\n`);
  }, 1000);
  req.on('close', () => clearInterval(interval));
});

m365Router.post('/cancel', (req: Request, res: Response) => {
  const { key } = req.body;
  if (!key) { res.status(400).json({ error: 'key is required' }); return; }
  res.json({ cancelled: cancelByKey(key) });
});

m365Router.get('/latest-runs', (req: Request, res: Response) => {
  try {
    const scriptsParam = String(req.query.scripts || '').trim();
    if (!scriptsParam) { res.status(400).json({ error: 'scripts parameter required' }); return; }
    const names = scriptsParam.split(',').map(s => s.trim()).filter(Boolean);
    res.json(getLatestRuns(names));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

m365Router.get('/run-history', (req: Request, res: Response) => {
  try {
    const script = String(req.query.script || '').trim();
    if (!script) { res.status(400).json({ error: 'script parameter required' }); return; }
    res.json(getRunHistory(script));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

m365Router.get('/dashboard-bars', (_req: Request, res: Response) => {
  try {
    res.json(getDashboardBars().filter(b => b.scriptType === 'm365'));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

m365Router.post('/run', async (req: Request, res: Response) => {
  try {
    const { scriptName, category, parameters } = req.body;
    if (!scriptName || !category) {
      res.status(400).json({ error: 'scriptName and category are required' });
      return;
    }

    const result = await executeM365Script(scriptName, category, getScriptsDir(), parameters);

    if (result.success) {
      saveAssessmentRun(scriptName, 'm365', category, result.data);
    }

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

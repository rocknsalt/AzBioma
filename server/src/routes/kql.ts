import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { saveAssessmentRun } from '../services/db';
import { getSettings } from '../services/settingsStore';
import { runKqlQuery } from '../services/kqlRunner';
import { filterIgnoredRows } from '../services/ignoreFilter';

export const kqlRouter = Router();

function getKqlDir(): string {
  const settings = getSettings();
  if (settings.customKqlScriptsPath && fs.existsSync(settings.customKqlScriptsPath)) {
    return settings.customKqlScriptsPath;
  }
  return path.join(__dirname, '../../../KQLScripts');
}

interface KqlQuery {
  name: string;
  description: string;
  query: string;
  filename: string;
}

interface KqlCategory {
  category: string;
  queries: KqlQuery[];
}

function ensureKqlDirs(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function getAllKqlQueries(): KqlCategory[] {
  const KQL_DIR = getKqlDir();
  ensureKqlDirs(KQL_DIR);
  if (!fs.existsSync(KQL_DIR)) return [];

  const categories: KqlCategory[] = [];
  const dirs = fs.readdirSync(KQL_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .sort();

  for (const dir of dirs) {
    const catPath = path.join(KQL_DIR, dir);
    const files   = fs.readdirSync(catPath).filter(f => f.endsWith('.kql')).sort();
    const queries: KqlQuery[] = [];

    for (const file of files) {
      const content   = fs.readFileSync(path.join(catPath, file), 'utf-8');
      const descMatch = content.match(/^#\s*Description:\s*(.+)/m);
      let description = file.replace('.kql', '').replace(/-/g, ' ');
      let query = content;
      if (descMatch) {
        description = descMatch[1].trim();
        query = content.replace(/^#\s*Description:.*\n?/m, '').trim();
      }
      queries.push({ name: file.replace('.kql', '').replace(/-/g, ' '), description, query, filename: file });
    }

    categories.push({ category: dir, queries });
  }

  return categories;
}

kqlRouter.get('/all', (_req: Request, res: Response) => {
  try { res.json(getAllKqlQueries()); }
  catch (err: any) { res.status(500).json({ error: err.message }); }
});

kqlRouter.post('/save', (req: Request, res: Response) => {
  try {
    const { category, filename, description, query } = req.body;
    if (!category || !filename || !query) {
      res.status(400).json({ error: 'category, filename, and query are required' });
      return;
    }
    const KQL_DIR = getKqlDir();
    ensureKqlDirs(KQL_DIR);
    const catDir  = path.join(KQL_DIR, category);
    if (!fs.existsSync(catDir)) fs.mkdirSync(catDir, { recursive: true });
    const safeName = filename.endsWith('.kql') ? filename : `${filename}.kql`;
    const content  = `# Description: ${description || safeName.replace('.kql', '')}\n${query}`;
    fs.writeFileSync(path.join(catDir, safeName), content, 'utf-8');
    res.json({ success: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

kqlRouter.delete('/delete', (req: Request, res: Response) => {
  try {
    const { category, filename } = req.body;
    if (!category || !filename) { res.status(400).json({ error: 'category and filename required' }); return; }
    const filePath = path.join(getKqlDir(), category, filename);
    if (fs.existsSync(filePath)) { fs.unlinkSync(filePath); res.json({ success: true }); }
    else res.status(404).json({ error: 'File not found' });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

kqlRouter.post('/add-category', (req: Request, res: Response) => {
  try {
    const { category } = req.body;
    if (!category) { res.status(400).json({ error: 'category required' }); return; }
    const KQL_DIR = getKqlDir();
    ensureKqlDirs(KQL_DIR);
    const catDir = path.join(KQL_DIR, category);
    if (!fs.existsSync(catDir)) fs.mkdirSync(catDir, { recursive: true });
    res.json({ success: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

kqlRouter.post('/run', async (req: Request, res: Response) => {
  try {
    const { query, filename, category } = req.body;
    if (!query?.trim()) { res.status(400).json({ error: 'query is required' }); return; }

    const result = await runKqlQuery(query);

    if (!result.success) {
      res.json({ success: false, data: result.data, rawOutput: '', errorOutput: result.errorOutput, exitCode: result.status });
      return;
    }

    // Drop rows from resource groups carrying the configured ignore tag
    const { rows, ignored } = await filterIgnoredRows(result.data);

    // Persist to SQLite
    if (filename && category) {
      saveAssessmentRun(filename, 'kql', category, rows);
    }

    res.json({
      success: true,
      data: rows,
      rawOutput: `${rows.length} resources${ignored > 0 ? ` (${ignored} ignored by tag)` : ''}`,
      errorOutput: '',
      exitCode: 0,
    });
  } catch (err: any) {
    res.json({ success: false, data: [], rawOutput: '', errorOutput: `Unexpected error: ${err.message}`, exitCode: -1 });
  }
});

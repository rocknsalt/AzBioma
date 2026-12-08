import { Router, Request, Response } from 'express';
import { ENTRA_SCHEMA, UNSUPPORTED_ENTRIES } from '../services/entraSchema';
import { getJob, startEntraExport, resolveSelection, sanitizeSelection, EntraExportError } from '../services/entraJob';
import { flattenEntry, SettingRow } from '../services/entraFlatten';
import { buildView, settingValue, SearchField } from '../services/entraView';
import {
  saveEntraSnapshot, listEntraSnapshots, getEntraSnapshot, deleteEntraSnapshot,
  getEntraEntries, getEntraEntrySummaries, saveEntraSelection, EntraEntryRecord,
} from '../services/db';
import { getCurrentTenant } from '../services/settingsStore';

export const entraRouter = Router();

const ROW_CACHE_SIZE = 4;

// ─── Flattened-row cache ──────────────────────────────────────────────────────

// Snapshot ids are only unique within a tenant's database, so the cache is keyed by tenant too.
const rowCache = new Map<string, SettingRow[]>();
const cacheKey = (snapshotId: number) => `${getCurrentTenant().key}:${snapshotId}`;

function snapshotRows(snapshotId: number): SettingRow[] {
  const key = cacheKey(snapshotId);
  const hit = rowCache.get(key);
  if (hit) {
    rowCache.delete(key);
    rowCache.set(key, hit);
    return hit;
  }
  const rows = getEntraEntries(snapshotId)
    .filter(e => e.status === 'ok')
    .flatMap(e => flattenEntry(e.area, e.path, e.data));
  rowCache.set(key, rows);
  if (rowCache.size > ROW_CACHE_SIZE) rowCache.delete(rowCache.keys().next().value as string);
  return rows;
}

// ─── Export job ───────────────────────────────────────────────────────────────
// The job itself lives in services/entraJob so Automations run exactly the same export.

entraRouter.post('/run', (_req: Request, res: Response) => {
  try {
    startEntraExport().catch(() => { /* outcome is reported through /run/status */ });
    res.status(202).json({ started: true });
  } catch (err: any) {
    res.status(err instanceof EntraExportError ? err.status : 500).json({ error: err.message });
  }
});

entraRouter.post('/run/stop', (_req: Request, res: Response) => {
  const job = getJob();
  job.stopRequested = true;
  res.json({ stopping: job.running });
});

entraRouter.get('/run/status', (_req: Request, res: Response) => {
  res.json(getJob());
});

// ─── Schema ───────────────────────────────────────────────────────────────────

entraRouter.get('/schema', (_req: Request, res: Response) => {
  res.json({
    entries: ENTRA_SCHEMA.map(e => ({
      path: e.path, area: e.area, uri: e.uri, beta: !!e.beta, heavy: !!e.heavy,
      children: (e.children ?? []).map(c => c.name),
    })),
    unsupported: UNSUPPORTED_ENTRIES,
  });
});

// What the tenant has chosen to snapshot (used by the page's Run export and by Automations).
entraRouter.get('/config', (_req: Request, res: Response) => {
  res.json({ ...resolveSelection() });
});

entraRouter.put('/config', (req: Request, res: Response) => {
  if (!Array.isArray(req.body?.selected)) { res.status(400).json({ error: 'selected must be an array of source paths' }); return; }
  const selected = sanitizeSelection(req.body.selected.map(String));
  saveEntraSelection(selected);
  res.json({ selected, isDefault: false });
});

// ─── Import of an existing EntraExporter output folder ────────────────────────

function normalisePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\.json$/i, '');
}

/**
 * Maps saved EntraExporter files onto entries. A file whose path is a schema path is taken whole;
 * a file sitting in a folder that is a schema path (one file per object) is appended to that entry.
 */
function groupImportedFiles(files: Array<{ path: string; content: string }>): { entries: EntraEntryRecord[]; skipped: string[] } {
  const byPath = new Map(ENTRA_SCHEMA.map(e => [e.path.toLowerCase(), e]));
  const grouped = new Map<string, EntraEntryRecord>();
  const skipped: string[] = [];

  for (const f of files) {
    const path = normalisePath(f.path);
    let data: any;
    try { data = JSON.parse(f.content.replace(/^﻿/, '')); } catch { skipped.push(f.path); continue; }

    let target = path;
    let isObjectFile = false;
    if (!byPath.has(path.toLowerCase())) {
      const parent = path.split('/').slice(0, -1).join('/');
      if (byPath.has(parent.toLowerCase())) { target = byPath.get(parent.toLowerCase())!.path; isObjectFile = true; }
    } else {
      target = byPath.get(path.toLowerCase())!.path;
    }

    const area = byPath.get(target.toLowerCase())?.area ?? target.split('/')[0];
    const existing = grouped.get(target);
    if (!existing) {
      grouped.set(target, { path: target, area, status: 'ok', error: null, data: isObjectFile ? [data] : data });
    } else if (Array.isArray(existing.data)) {
      existing.data.push(...(Array.isArray(data) ? data : [data]));
    } else {
      existing.data = [existing.data, data];
    }
  }
  return { entries: [...grouped.values()], skipped };
}

entraRouter.post('/import', (req: Request, res: Response) => {
  try {
    const { files, takenAt, label } = req.body ?? {};
    if (!Array.isArray(files) || files.length === 0) { res.status(400).json({ error: 'files is required' }); return; }
    const when = takenAt ? new Date(takenAt) : new Date();
    if (Number.isNaN(when.getTime())) { res.status(400).json({ error: 'takenAt is not a valid date' }); return; }

    const { entries, skipped } = groupImportedFiles(files);
    if (entries.length === 0) { res.status(400).json({ error: 'None of the files contained valid JSON', skipped }); return; }

    const id = saveEntraSnapshot('import', when.toISOString(), label || null, entries);
    res.json({ snapshotId: id, entries: entries.length, skipped });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── Snapshots ────────────────────────────────────────────────────────────────

entraRouter.get('/snapshots', (_req: Request, res: Response) => {
  res.json(listEntraSnapshots());
});

entraRouter.delete('/snapshots/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  rowCache.delete(cacheKey(id));
  res.json({ deleted: deleteEntraSnapshot(id) });
});

entraRouter.get('/snapshots/:id/entries', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!getEntraSnapshot(id)) { res.status(404).json({ error: 'Snapshot not found' }); return; }
  res.json(getEntraEntrySummaries(id));
});

// ─── Settings view (flattened rows, search, compare) ──────────────────────────
// The query logic lives in services/entraView so the static demo build runs exactly the same code.

entraRouter.get('/snapshots/:id/settings', (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!getEntraSnapshot(id)) { res.status(404).json({ error: 'Snapshot not found' }); return; }

    const compareTo = req.query.compareTo ? Number(req.query.compareTo) : null;
    if (compareTo !== null && !getEntraSnapshot(compareTo)) { res.status(404).json({ error: 'Comparison snapshot not found' }); return; }

    const field = (['all', 'setting', 'object', 'value'].includes(String(req.query.field)) ? req.query.field : 'all') as SearchField;
    res.json(buildView(snapshotRows(id), compareTo !== null ? snapshotRows(compareTo) : null, {
      q: String(req.query.q ?? ''),
      field,
      area: req.query.area ? String(req.query.area) : '',
      source: req.query.source ? String(req.query.source) : '',
      onlyChanges: req.query.onlyChanges === 'true',
      hideEmpty: req.query.hideEmpty === 'true',
    }));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── Value history of one setting across snapshots ────────────────────────────

entraRouter.get('/history', (req: Request, res: Response) => {
  try {
    const source = String(req.query.source ?? '');
    const objectId = String(req.query.objectId ?? '');
    const setting = String(req.query.setting ?? '');
    if (!source || !setting) { res.status(400).json({ error: 'source and setting are required' }); return; }

    const points = listEntraSnapshots()
      .sort((a, b) => a.takenAt.localeCompare(b.takenAt) || a.id - b.id)
      .map(snap => {
        const [entry] = getEntraEntries(snap.id, source);
        const value = entry?.status === 'ok' ? settingValue(flattenEntry(entry.area, entry.path, entry.data), source, objectId, setting) : null;
        return { snapshotId: snap.id, takenAt: snap.takenAt, value };
      });
    res.json(points);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

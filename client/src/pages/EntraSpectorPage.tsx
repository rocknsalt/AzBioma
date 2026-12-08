import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Fingerprint, SlidersHorizontal, Save, Play, Square, RefreshCw, Loader2, FolderInput, Search, Trash2,
  AlertTriangle, X, History, GitCompare,
} from 'lucide-react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import toast from 'react-hot-toast';
import { entraApi } from '../services/api';
import EntraSpectorName from '../components/EntraSpectorName';
import type {
  EntraSnapshot, EntraSettingRow, EntraSettingsResult, EntraRunStatus,
  EntraEntrySummary, EntraHistoryPoint, EntraRowStatus, EntraSchemaEntry,
} from '../types';
import { blockedInDemo } from '../demo/demoMode';

const STATUS_STYLES: Record<EntraRowStatus, string> = {
  unchanged: 'text-gray-400',
  changed:   'bg-amber-100 text-amber-700',
  added:     'bg-az-100 text-az-700',
  removed:   'bg-red-100 text-red-700',
};

const ROW_BG: Partial<Record<EntraRowStatus, string>> = {
  changed: '#fffbeb',
  added:   '#f0f9f8',
  removed: '#fef2f2',
};

const SEARCH_FIELDS = [
  { value: 'all',     label: 'Everything' },
  { value: 'setting', label: 'Setting name' },
  { value: 'object',  label: 'Object name' },
  { value: 'value',   label: 'Value' },
];

const fmtDate = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const snapshotLabel = (s: EntraSnapshot) =>
  `${fmtDate(s.takenAt)} · ${s.source === 'graph' ? 'Graph export' : 'Imported'}${s.label ? ` · ${s.label}` : ''}`;

const toLocalInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

// ─── Import dialog ────────────────────────────────────────────────────────────

function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: (id: number) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [takenAt, setTakenAt] = useState(toLocalInput(new Date()));
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);

  const pick = (list: FileList | null) => {
    const json = Array.from(list ?? []).filter(f => f.name.toLowerCase().endsWith('.json'));
    setFiles(json);
    if (json.length) setTakenAt(toLocalInput(new Date(Math.max(...json.map(f => f.lastModified)))));
  };

  const submit = async () => {
    setBusy(true);
    try {
      const payload = await Promise.all(files.map(async f => {
        // webkitRelativePath is "<picked folder>/<path inside export>"; drop the picked folder name.
        const rel = (f as any).webkitRelativePath as string | undefined;
        const path = rel ? rel.split('/').slice(1).join('/') : f.name;
        return { path, content: await f.text() };
      }));
      const res = await entraApi.import(payload, new Date(takenAt).toISOString(), label.trim() || undefined);
      toast.success(`Imported ${res.entries} configuration source(s)`);
      if (res.skipped.length) toast(`${res.skipped.length} file(s) skipped (invalid JSON)`, { icon: '⚠️' });
      onImported(res.snapshotId);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4" onMouseDown={onClose}>
      <div className="az-card w-full max-w-md p-6 space-y-4" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-gray-900">Import EntraExporter folder</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
        </div>
        <p className="text-xs text-gray-400">
          Pick the output folder of <code className="bg-gray-100 px-1 rounded">Export-Entra</code>. JSON files are read in the browser and stored as one snapshot.
        </p>
        <input
          type="file" multiple
          {...({ webkitdirectory: '' } as any)}
          onChange={e => pick(e.target.files)}
          className="block w-full text-sm text-gray-500 file:mr-3 file:px-3 file:py-2 file:rounded-xl file:border-0 file:bg-az-50 file:text-az-700 file:font-medium"
        />
        {files.length > 0 && <p className="text-xs text-gray-500">{files.length} JSON file(s) found</p>}
        <div>
          <label className="text-xs font-medium text-gray-500">Snapshot date</label>
          <input type="datetime-local" value={takenAt} onChange={e => setTakenAt(e.target.value)} className="az-input mt-1" />
          <p className="text-[11px] text-gray-400 mt-1">Defaults to the newest file's modified time.</p>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500">Label (optional)</label>
          <input value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. before CA rollout" className="az-input mt-1" />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="az-btn-outline">Cancel</button>
          <button onClick={submit} disabled={!files.length || !takenAt || busy} className="az-btn-primary">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <FolderInput size={14} />} Import
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── History side panel ───────────────────────────────────────────────────────

function HistoryPanel({ row, onClose }: { row: EntraSettingRow; onClose: () => void }) {
  const [points, setPoints] = useState<EntraHistoryPoint[] | null>(null);

  useEffect(() => {
    setPoints(null);
    entraApi.history(row.source, row.objectId, row.setting).then(setPoints).catch(err => toast.error(err.message));
  }, [row.source, row.objectId, row.setting]);

  return (
    <aside className="w-96 flex-shrink-0 border-l border-gray-100 bg-white overflow-auto">
      <div className="px-5 py-4 border-b border-gray-100 flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-az-500 font-semibold flex items-center gap-1"><History size={11} /> Value history</p>
          <p className="text-sm font-semibold text-gray-900 mt-1 break-all">{row.setting}</p>
          <p className="text-xs text-gray-500 mt-0.5 break-all">{row.object}</p>
          <p className="text-[11px] text-gray-400 mt-0.5 break-all">{row.source}</p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
      </div>
      {!points ? (
        <div className="p-8 flex justify-center"><Loader2 size={18} className="animate-spin text-az-500" /></div>
      ) : (
        <ol className="p-5 space-y-3">
          {[...points].reverse().map((p, i, arr) => {
            const older = arr[i + 1];
            const changed = older !== undefined && older.value !== p.value;
            return (
              <li key={p.snapshotId} className="relative pl-5">
                <span className={`absolute left-0 top-1.5 w-2.5 h-2.5 rounded-full ${changed ? 'bg-amber-400' : 'bg-gray-200'}`} />
                <p className="text-xs text-gray-400">{fmtDate(p.takenAt)}{changed && <span className="ml-2 text-amber-600 font-medium">changed</span>}</p>
                <p className={`text-sm mt-0.5 break-words ${p.value === null ? 'text-gray-300 italic' : 'text-gray-800 font-mono'}`}>
                  {p.value === null ? 'not present' : p.value === '' ? '(empty)' : p.value}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function EntraSpectorPage() {
  const [snapshots, setSnapshots] = useState<EntraSnapshot[]>([]);
  const [snapshotId, setSnapshotId] = useState<number | null>(null);
  const [compareId, setCompareId] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [field, setField] = useState('all');
  const [area, setArea] = useState('');
  const [source, setSource] = useState('');
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [result, setResult] = useState<EntraSettingsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<EntraSettingRow | null>(null);
  const [run, setRun] = useState<EntraRunStatus | null>(null);
  const [schema, setSchema] = useState<EntraSchemaEntry[]>([]);
  const [savedSel, setSavedSel] = useState<Set<string>>(new Set());
  const [draftSel, setDraftSel] = useState<Set<string>>(new Set());
  const [scopeDefault, setScopeDefault] = useState(true);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [savingScope, setSavingScope] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [entries, setEntries] = useState<EntraEntrySummary[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const wasRunning = useRef(false);

  const loadSnapshots = useCallback(async (selectId?: number) => {
    const list = await entraApi.snapshots();
    setSnapshots(list);
    setSnapshotId(cur => selectId ?? (cur !== null && list.some(s => s.id === cur) ? cur : list[0]?.id ?? null));
    return list;
  }, []);

  useEffect(() => {
    loadSnapshots().catch(err => toast.error(err.message));
    entraApi.runStatus().then(setRun).catch(() => {});
    Promise.all([entraApi.schema(), entraApi.config()]).then(([sch, cfg]) => {
      setSchema(sch.entries);
      setSavedSel(new Set(cfg.selected));
      setDraftSel(new Set(cfg.selected));
      setScopeDefault(cfg.isDefault);
    }).catch(err => toast.error(err.message));
  }, [loadSnapshots]);

  // Poll while an export is running; pick up the new snapshot when it finishes.
  useEffect(() => {
    if (!run?.running) {
      if (wasRunning.current) {
        wasRunning.current = false;
        if (run?.error) toast.error(run.error);
        else if (run?.snapshotId) { toast.success('Entra export completed'); loadSnapshots(run.snapshotId); setCompareId(null); }
      }
      return;
    }
    wasRunning.current = true;
    const t = setInterval(() => entraApi.runStatus().then(setRun).catch(() => {}), 2000);
    return () => clearInterval(t);
  }, [run, loadSnapshots]);

  useEffect(() => {
    const t = setTimeout(() => setQ(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (snapshotId === null) { setResult(null); setEntries([]); return; }
    let cancelled = false;
    setLoading(true);
    entraApi.settings(snapshotId, { q, field, area, source, compareTo: compareId, onlyChanges: onlyChanges && compareId !== null, hideEmpty })
      .then(r => { if (!cancelled) setResult(r); })
      .catch(err => { if (!cancelled) toast.error(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [snapshotId, compareId, q, field, area, source, onlyChanges, hideEmpty]);

  useEffect(() => {
    if (snapshotId === null) return;
    entraApi.entries(snapshotId).then(setEntries).catch(() => setEntries([]));
  }, [snapshotId]);

  const failed = useMemo(() => entries.filter(e => e.status === 'error'), [entries]);
  const current = snapshots.find(s => s.id === snapshotId);

  const startRun = async () => {
    if (blockedInDemo()) return;
    try {
      await entraApi.run();
      setRun(await entraApi.runStatus());
    } catch (err: any) { toast.error(err.message); }
  };

  const scopeDirty = draftSel.size !== savedSel.size || [...draftSel].some(p => !savedSel.has(p));

  const saveScope = async () => {
    setSavingScope(true);
    try {
      const cfg = await entraApi.saveConfig([...draftSel]);
      setSavedSel(new Set(cfg.selected));
      setDraftSel(new Set(cfg.selected));
      setScopeDefault(false);
      toast.success(`Saved — ${cfg.selected.length} source(s) will be snapshotted`);
    } catch (err: any) { toast.error(err.message); }
    finally { setSavingScope(false); }
  };

  const removeSnapshot = async () => {
    if (!current || !window.confirm(`Delete snapshot from ${fmtDate(current.takenAt)}?`)) return;
    await entraApi.deleteSnapshot(current.id);
    if (compareId === current.id) setCompareId(null);
    setSelected(null);
    await loadSnapshots();
  };

  const comparing = compareId !== null;

  const colDefs = useMemo<ColDef<EntraSettingRow>[]>(() => [
    { field: 'area', headerName: 'Area', width: 130 },
    { field: 'source', headerName: 'Source', width: 170, tooltipField: 'source' },
    { field: 'object', headerName: 'Object', width: 170, tooltipField: 'object' },
    { field: 'setting', headerName: 'Setting', width: 230, tooltipField: 'setting' },
    {
      field: 'value', headerName: comparing ? 'Value (selected date)' : 'Value', flex: 1, minWidth: 180, tooltipField: 'value',
      cellClass: 'font-mono text-xs',
    },
    ...(comparing ? [
      { field: 'previousValue', headerName: 'Value (compared date)', flex: 1, minWidth: 180, tooltipField: 'previousValue', cellClass: 'font-mono text-xs' } as ColDef<EntraSettingRow>,
      {
        field: 'status', headerName: 'Change', width: 110,
        cellRenderer: (p: { value: EntraRowStatus }) => (
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_STYLES[p.value]}`}>{p.value}</span>
        ),
      } as ColDef<EntraSettingRow>,
    ] : []),
  ], [comparing]);

  const top = (
    <>
      <Header
        onRun={startRun} onStop={() => entraApi.stop()} onImport={() => setImportOpen(true)}
        onToggleScope={() => setScopeOpen(v => !v)} scopeOpen={scopeOpen}
        selectedCount={savedSel.size} totalCount={schema.length} scopeDirty={scopeDirty} run={run}
      />
      {scopeOpen && (
        <ScopePanel
          entries={schema} draft={draftSel} onChange={setDraftSel} dirty={scopeDirty} saving={savingScope}
          isDefault={scopeDefault} locked={!!run?.running}
          onSave={saveScope} onDiscard={() => setDraftSel(new Set(savedSel))}
        />
      )}
    </>
  );

  if (snapshots.length === 0 && !run?.running) {
    return (
      <div className="flex flex-col h-full overflow-auto">
        {top}
        <div className="p-8">
          <div className="az-card p-10 text-center max-w-xl mx-auto">
            <Fingerprint size={32} className="text-az-300 mx-auto mb-3" />
            <p className="text-gray-600 text-sm font-medium">No Entra ID snapshots yet</p>
            <p className="text-gray-400 text-xs mt-1">
              Choose what to snapshot under <b>Snapshot scope</b>, then run an export with the tenant in Settings (needs Microsoft Graph application permissions), or import a folder produced by EntraExporter.
            </p>
          </div>
        </div>
        {importOpen && <ImportDialog onClose={() => setImportOpen(false)} onImported={id => { setImportOpen(false); loadSnapshots(id); }} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {top}

      <div className="px-8 py-4 bg-white border-b border-gray-100 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px]">
            <label className="text-[11px] font-medium text-gray-500">Snapshot date</label>
            <select value={snapshotId ?? ''} onChange={e => { setSnapshotId(Number(e.target.value)); setSelected(null); }} className="az-input mt-1">
              {snapshots.map(s => <option key={s.id} value={s.id}>{snapshotLabel(s)}</option>)}
            </select>
          </div>
          <div className="min-w-[260px]">
            <label className="text-[11px] font-medium text-gray-500 flex items-center gap-1"><GitCompare size={11} /> Compare with</label>
            <select value={compareId ?? ''} onChange={e => setCompareId(e.target.value ? Number(e.target.value) : null)} className="az-input mt-1">
              <option value="">— none —</option>
              {snapshots.filter(s => s.id !== snapshotId).map(s => <option key={s.id} value={s.id}>{snapshotLabel(s)}</option>)}
            </select>
          </div>
          <button onClick={removeSnapshot} className="az-btn-outline" title="Delete this snapshot"><Trash2 size={14} /></button>
          <button onClick={() => loadSnapshots()} className="az-btn-outline" title="Reload snapshots"><RefreshCw size={14} /></button>
          {failed.length > 0 && (
            <button onClick={() => setShowErrors(v => !v)} className="az-btn-outline text-amber-600 border-amber-200">
              <AlertTriangle size={14} /> {failed.length} source{failed.length !== 1 ? 's' : ''} failed
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[260px] max-w-xl">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={searchInput} onChange={e => setSearchInput(e.target.value)}
              placeholder="Search configuration… (all words must match)"
              className="az-input pl-9"
            />
          </div>
          <select value={field} onChange={e => setField(e.target.value)} className="az-input w-40" title="Search in">
            {SEARCH_FIELDS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <select value={area} onChange={e => { setArea(e.target.value); setSource(''); }} className="az-input w-48">
            <option value="">All areas</option>
            {(result?.areas ?? []).map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select value={source} onChange={e => setSource(e.target.value)} className="az-input w-64">
            <option value="">All sources</option>
            {(result?.sources ?? []).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <label className={`flex items-center gap-2 text-sm ${comparing ? 'text-gray-600' : 'text-gray-300'}`}>
            <input type="checkbox" checked={onlyChanges && comparing} disabled={!comparing} onChange={e => setOnlyChanges(e.target.checked)} className="accent-az-600" />
            Only changes
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-600"
            title="Hides settings whose value is [], {}, null or blank. When comparing dates, a value that became empty (or stopped being empty) is still shown as a change.">
            <input type="checkbox" checked={hideEmpty} onChange={e => setHideEmpty(e.target.checked)} className="accent-az-600" />
            Hide empty values
          </label>
        </div>

        <div className="flex items-center gap-3 text-xs text-gray-500">
          {loading && <Loader2 size={13} className="animate-spin text-az-500" />}
          <span>{result ? `${result.total.toLocaleString()} setting${result.total !== 1 ? 's' : ''}` : '…'}</span>
          {result?.truncated && <span className="text-amber-600">showing first {result.rows.length.toLocaleString()} — refine the search to narrow down</span>}
          {result?.summary && (
            <>
              <span className="px-2 py-0.5 rounded-full bg-az-100 text-az-700 font-semibold">{result.summary.added} added</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">{result.summary.changed} changed</span>
              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">{result.summary.removed} removed</span>
            </>
          )}
        </div>

        {showErrors && failed.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 max-h-40 overflow-auto space-y-1">
            {failed.map(f => <p key={f.path}><span className="font-semibold">{f.path}</span> — {f.error}</p>)}
          </div>
        )}
      </div>

      <div className="flex flex-1 min-h-0">
        <div className="flex-1 min-w-0 p-6">
          <div className="ag-theme-alpine h-full w-full">
            <AgGridReact<EntraSettingRow>
              theme="legacy"
              rowData={result?.rows ?? []}
              columnDefs={colDefs}
              defaultColDef={{ sortable: true, resizable: true }}
              getRowStyle={p => {
                const background = p.data ? ROW_BG[p.data.status] : undefined;
                return background ? { background } : undefined;
              }}
              onRowClicked={e => e.data && setSelected(e.data)}
              pagination paginationPageSize={100}
              enableCellTextSelection animateRows={false}
            />
          </div>
        </div>
        {selected && <HistoryPanel row={selected} onClose={() => setSelected(null)} />}
      </div>

      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} onImported={id => { setImportOpen(false); setCompareId(null); loadSnapshots(id); }} />}
    </div>
  );
}

// ─── Scope panel: what to snapshot ───────────────────────────────────────────

const shortName = (path: string) => {
  const parts = path.split('/');
  return parts.length > 3 ? `…/${parts.slice(-2).join('/')}` : path;
};

function AreaCheckbox({ state, onChange, disabled }: { state: 'all' | 'some' | 'none'; onChange: () => void; disabled: boolean }) {
  return (
    <input
      type="checkbox" checked={state === 'all'} disabled={disabled} onChange={onChange}
      ref={el => { if (el) el.indeterminate = state === 'some'; }}
      className="rounded accent-az-600"
    />
  );
}

function ScopePanel(props: {
  entries: EntraSchemaEntry[]; draft: Set<string>; onChange: (s: Set<string>) => void;
  dirty: boolean; saving: boolean; isDefault: boolean; locked: boolean;
  onSave: () => void; onDiscard: () => void;
}) {
  const { entries, draft, onChange, locked } = props;

  const areas = useMemo(() => {
    const m = new Map<string, EntraSchemaEntry[]>();
    for (const e of entries) { if (!m.has(e.area)) m.set(e.area, []); m.get(e.area)!.push(e); }
    return [...m];
  }, [entries]);

  const toggle = (paths: string[], on: boolean) => {
    const next = new Set(draft);
    for (const p of paths) on ? next.add(p) : next.delete(p);
    onChange(next);
  };

  const defaults = entries.filter(e => !e.heavy).map(e => e.path);
  const heavySelected = entries.some(e => e.heavy && draft.has(e.path));

  return (
    <div className="px-8 py-4 bg-slate-50 border-b border-gray-100 space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className="font-medium text-gray-700">{draft.size} of {entries.length} sources selected</span>
        {props.isDefault && !props.dirty && <span className="text-gray-400">(default — never saved for this tenant)</span>}
        <button disabled={locked} onClick={() => onChange(new Set(entries.map(e => e.path)))} className="text-az-600 hover:underline disabled:opacity-50">Select all</button>
        <button disabled={locked} onClick={() => onChange(new Set())} className="text-az-600 hover:underline disabled:opacity-50">Select none</button>
        <button disabled={locked} onClick={() => onChange(new Set(defaults))} className="text-az-600 hover:underline disabled:opacity-50" title="Everything except users and devices">Reset to default</button>
        <div className="ml-auto flex items-center gap-2">
          {props.dirty && <span className="text-amber-600 font-medium">Unsaved changes</span>}
          {props.dirty && <button onClick={props.onDiscard} className="az-btn-outline !py-1.5">Discard</button>}
          <button onClick={props.onSave} disabled={!props.dirty || props.saving || locked} className="az-btn-primary !py-1.5">
            {props.saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save selection
          </button>
        </div>
      </div>
      <p className="text-[11px] text-gray-400">
        Saved per tenant. <b>Run export</b> and the <b>Entra Spector</b> option under Automations both snapshot exactly this selection.
        Sources a tenant can't provide (missing permission, service not in use) are skipped and listed as failed.
      </p>
      {heavySelected && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Users and Devices can be very large and change constantly — expect a long export and a noisy comparison.
        </p>
      )}

      <div className="max-h-[340px] overflow-auto rounded-xl border border-gray-100 bg-white p-4 columns-1 lg:columns-2 xl:columns-3 gap-6">
        {areas.map(([area, list]) => {
          const picked = list.filter(e => draft.has(e.path)).length;
          const state = picked === 0 ? 'none' : picked === list.length ? 'all' : 'some';
          return (
            <div key={area} className="break-inside-avoid mb-4">
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-800 cursor-pointer">
                <AreaCheckbox state={state} disabled={locked} onChange={() => toggle(list.map(e => e.path), state !== 'all')} />
                {area}
                <span className="text-[11px] font-normal text-gray-400">{picked}/{list.length}</span>
              </label>
              <ul className="mt-1 ml-6 space-y-0.5">
                {list.map(e => (
                  <li key={e.path}>
                    <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer"
                      title={`${e.path}${e.children.length ? `\n+ ${e.children.join(', ')}` : ''}`}>
                      <input type="checkbox" checked={draft.has(e.path)} disabled={locked} onChange={ev => toggle([e.path], ev.target.checked)} className="rounded accent-az-600" />
                      <span className="truncate">{shortName(e.path)}</span>
                      {e.beta && <span className="px-1 rounded bg-gray-100 text-[9px] text-gray-500 uppercase">beta api</span>}
                      {e.heavy && <span className="px-1 rounded bg-amber-100 text-[9px] text-amber-700 uppercase">large</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────

function Header(props: {
  onRun: () => void; onStop: () => void; onImport: () => void; onToggleScope: () => void;
  scopeOpen: boolean; selectedCount: number; totalCount: number; scopeDirty: boolean;
  run: EntraRunStatus | null;
}) {
  const { run } = props;
  const pct = run && run.progress.total ? Math.round((run.progress.done / run.progress.total) * 100) : 0;

  return (
    <div className="px-8 py-6 border-b bg-white flex-shrink-0">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Fingerprint size={22} className="text-az-600" /> <EntraSpectorName />
          </h2>
          <p className="text-gray-400 text-sm mt-1">
            Browse Entra ID configuration by snapshot date, search settings by name, and see what changed between dates.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0 whitespace-nowrap">
          <button onClick={props.onToggleScope} className={`az-btn-outline ${props.scopeOpen ? '!border-az-300 !text-az-700' : ''}`}
            title="Choose which configuration sources are snapshotted">
            <SlidersHorizontal size={14} /> Snapshot scope
            {props.totalCount > 0 && <span className="text-[11px] text-gray-400">{props.selectedCount}/{props.totalCount}</span>}
            {props.scopeDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
          </button>
          {run?.running ? (
            <button onClick={props.onStop} className="az-btn-primary bg-red-600 hover:bg-red-700"><Square size={14} fill="currentColor" /> Stop</button>
          ) : (
            <button onClick={props.onRun} disabled={props.scopeDirty} className="az-btn-primary"
              title={props.scopeDirty ? 'Save the selection first' : undefined}><Play size={14} /> Run export</button>
          )}
          <button onClick={props.onImport} disabled={!!run?.running} className="az-btn-outline"><FolderInput size={14} /> Import folder</button>
        </div>
      </div>
      {run?.running && (
        <div className="mt-4">
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span className="truncate">
              {run.progress.current || 'Starting…'}
              {run.progress.detail && <span className="text-gray-400"> — {run.progress.detail}</span>}
            </span>
            <span className="flex-shrink-0 pl-3">source {Math.min(run.progress.done + 1, run.progress.total)} of {run.progress.total}</span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-az-500 progress-animated transition-all" style={{ width: `${Math.max(pct, 3)}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}

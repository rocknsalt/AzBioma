import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users, Play, Square, RefreshCw, Loader2, ChevronRight,
  AlertTriangle, Download, Search, ArrowLeft, FolderOpen,
} from 'lucide-react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import { m365Api, exportApi } from '../services/api';
import { useM365Store } from '../stores/useStore';
import TriStateCheckbox from '../components/TriStateCheckbox';
import toast from 'react-hot-toast';
import type { M365Script } from '../types';
import { IS_DEMO, blockedInDemo } from '../demo/demoMode';

const CATEGORY_COLORS: Record<string, string> = {
  finops:     'bg-emerald-100 text-emerald-700',
  security:   'bg-red-100 text-red-700',
  governance: 'bg-az-100 text-az-700',
  compliance: 'bg-indigo-100 text-indigo-700',
  exchange:   'bg-blue-100 text-blue-700',
  bulk:       'bg-orange-100 text-orange-700',
};

function categoryColor(cat: string): string {
  return CATEGORY_COLORS[cat.toLowerCase()] || 'bg-gray-100 text-gray-600';
}

function friendlyName(name: string): string {
  return name.replace('.ps1', '').replace(/-/g, ' ');
}

function getDataColumns(data: any[]): string[] {
  if (!data.length) return [];
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const row of data) {
    if (row && typeof row === 'object') {
      for (const k of Object.keys(row)) {
        if (k.startsWith('@') || k === '_rawOutput' || seen.has(k)) continue;
        seen.add(k);
        ordered.push(k);
      }
    }
  }
  return ordered;
}

export default function M365AssessmentPage() {
  const gridRef = useRef<AgGridReact>(null);
  const [filterText, setFilterText] = useState('');
  const [drillDown, setDrillDown] = useState<{ category: string; script: M365Script; data: any[]; columns: string[] } | null>(null);
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const [lastRuns, setLastRuns] = useState<Record<string, string>>({});

  const {
    categories, results, checkedScripts, isRunningAll,
    setCategories, updateResult, getResult, toggleCheck, setAllChecked, setCategoryChecked,
    setIsRunningAll, setStopRequested,
  } = useM365Store();

  // SSE progress
  useEffect(() => {
    if (IS_DEMO) return;          // nothing runs in the static demo, so there is no progress stream to open
    const es = new EventSource('/api/m365/progress');
    es.onmessage = (e) => {
      try {
        const progress: Record<string, { percent: number; status: string }> = JSON.parse(e.data);
        for (const [key, info] of Object.entries(progress)) {
          updateResult(key, { progress: { percent: info.percent, status: info.status } });
        }
      } catch { /* ignore malformed frames */ }
    };
    return () => es.close();
  }, [updateResult]);

  useEffect(() => {
    if (categories.length === 0) {
      m365Api.scripts().then(cats => {
        setCategories(cats);
        setExpandedCats(new Set(cats.map((c: any) => c.category)));
      }).catch(() => {});
    } else if (expandedCats.size === 0) {
      setExpandedCats(new Set(categories.map(c => c.category)));
    }
  }, [categories, setCategories, expandedCats.size]);

  // Hydrate from the latest persisted runs (SQLite) so the page isn't empty on open
  useEffect(() => {
    if (categories.length === 0) return;
    const names = categories.flatMap(c => c.scripts.map((s: M365Script) => s.name));
    m365Api.latestRuns(names)
      .then(runs => {
        const state = useM365Store.getState();
        const dates: Record<string, string> = {};
        for (const cat of categories) {
          for (const sc of cat.scripts as M365Script[]) {
            const run = runs[sc.name];
            if (!run) continue;
            const key = `${cat.category}/${sc.name}`;
            dates[key] = run.runDate;
            const existing = state.results[key];
            if (existing?.data?.length || existing?.isRunning) continue;
            updateResult(key, { isRunning: false, success: true, data: run.data, count: run.recordCount, error: null });
          }
        }
        setLastRuns(dates);
      })
      .catch(() => {});
  }, [categories, updateResult]);

  const toggleCat = (cat: string) =>
    setExpandedCats(prev => { const s = new Set(prev); s.has(cat) ? s.delete(cat) : s.add(cat); return s; });

  const runScript = useCallback(async (category: string, script: M365Script) => {

    if (blockedInDemo()) return;
    const key = `${category}/${script.name}`;
    updateResult(key, { isRunning: true, success: null, data: [], count: null, error: null, progress: null });
    try {
      const result = await m365Api.run(script.name, category);
      if (result.success) {
        const data = (result.data || []).filter((d: any) => !d._rawOutput);
        updateResult(key, { isRunning: false, success: true, data, count: data.length, error: null, progress: null });
        setLastRuns(prev => ({ ...prev, [key]: new Date().toISOString().slice(0, 10) }));
        toast.success(`${friendlyName(script.name)}: ${data.length} record(s)`);
      } else {
        const errorMsg = result.errorOutput || result.rawOutput || 'Script failed';
        updateResult(key, { isRunning: false, success: false, data: [], count: null, error: errorMsg, progress: null });
        toast.error(`${friendlyName(script.name)} failed`);
      }
    } catch (err: any) {
      updateResult(key, { isRunning: false, success: false, count: null, error: err.message, progress: null });
      toast.error(`Failed: ${err.message}`);
    }
  }, [updateResult]);

  const cancelScript = useCallback(async (category: string, script: M365Script) => {
    const key = `${category}/${script.name}`;
    try {
      await m365Api.cancel(key);
      updateResult(key, { isRunning: false, error: 'Cancelled', progress: null });
      toast(`${friendlyName(script.name)} cancelled`, { icon: '⛔' });
    } catch {
      toast.error('Failed to cancel');
    }
  }, [updateResult]);

  const runAll = useCallback(async () => {

    if (blockedInDemo()) return;
    const toRun: Array<{ category: string; script: M365Script }> = [];
    for (const cat of categories) {
      for (const sc of cat.scripts as M365Script[]) {
        if (checkedScripts[`${cat.category}/${sc.name}`] !== false) toRun.push({ category: cat.category, script: sc });
      }
    }
    if (!toRun.length) { toast.error('No scripts selected'); return; }
    setStopRequested(false);
    setIsRunningAll(true);
    toast(`Running ${toRun.length} script(s)...`);
    try {
      for (const item of toRun) {
        if (useM365Store.getState().stopRequested) break;
        await runScript(item.category, item.script);
      }
    } finally {
      setIsRunningAll(false);
      if (useM365Store.getState().stopRequested) toast('Stopped', { icon: '🛑' });
      else toast.success('All selected scripts completed');
      setStopRequested(false);
    }
  }, [categories, checkedScripts, runScript, setIsRunningAll, setStopRequested]);

  const stopAll = useCallback(async () => {
    setStopRequested(true);
    const running: string[] = [];
    for (const cat of categories) {
      for (const sc of cat.scripts as M365Script[]) {
        const key = `${cat.category}/${sc.name}`;
        if (getResult(key)?.isRunning) running.push(key);
      }
    }
    await Promise.all(running.map(k => m365Api.cancel(k).catch(() => {})));
    toast('Stopping...', { icon: '🛑' });
  }, [categories, getResult, setStopRequested]);

  const exportAllXlsx = useCallback(async () => {
    const sheets: Array<{ name: string; columns: string[]; data: any[] }> = [];
    for (const cat of categories) {
      for (const sc of cat.scripts as M365Script[]) {
        const r = getResult(`${cat.category}/${sc.name}`);
        if (r?.data?.length) {
          sheets.push({ name: friendlyName(sc.name).slice(0, 31), columns: getDataColumns(r.data), data: r.data });
        }
      }
    }
    if (!sheets.length) { toast.error('No data to export — run scripts first'); return; }
    try {
      const blob = await exportApi.xlsx(sheets, `azbioma-m365-${Date.now()}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `azbioma-m365-${Date.now()}.xlsx`; a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${sheets.length} sheet(s)`);
    } catch (err: any) { toast.error('Export failed: ' + err.message); }
  }, [categories, getResult]);

  // ─── Drill-down ───
  if (drillDown) {
    const colDefs: ColDef[] = drillDown.columns.map(col => ({
      field: col, headerName: col, sortable: true, filter: true, resizable: true, minWidth: 120,
      cellRenderer: (params: any) => {
        const v = params.value;
        if (v === null || v === undefined) return '';
        if (typeof v === 'boolean') return v ? 'Yes' : 'No';
        if (typeof v === 'object') return JSON.stringify(v);
        return String(v);
      },
    }));

    return (
      <div className="flex flex-col h-full">
        <div className="p-6 border-b bg-white">
          <button onClick={() => setDrillDown(null)} className="flex items-center gap-1 text-sm text-gray-500 hover:text-az-600 mb-3">
            <ArrowLeft size={15} /> Back to scripts
          </button>
          <div className="flex items-center gap-2 mb-1">
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${categoryColor(drillDown.category)}`}>{drillDown.category}</span>
            <h2 className="text-xl font-bold text-gray-900">{friendlyName(drillDown.script.name)}</h2>
          </div>
          <p className="text-sm text-gray-400">{drillDown.data.length} records · {drillDown.script.description}</p>
          <div className="flex items-center gap-3 mt-3">
            <div className="flex items-center gap-2 flex-1 border rounded-xl px-3 py-1.5">
              <Search size={13} className="text-gray-400" />
              <input
                placeholder="Filter..."
                value={filterText}
                onChange={e => { setFilterText(e.target.value); gridRef.current?.api?.setGridOption('quickFilterText', e.target.value); }}
                className="flex-1 text-sm outline-none"
              />
            </div>
            <button
              onClick={async () => {
                const blob = await exportApi.csv(drillDown.columns, drillDown.data, `azbioma-m365-${drillDown.script.name}`);
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a'); a.href = url; a.download = `azbioma-m365-${drillDown.script.name}.csv`; a.click();
                URL.revokeObjectURL(url);
              }}
              className="az-btn-outline"
            >
              <Download size={13} /> CSV
            </button>
          </div>
        </div>
        <div className="flex-1 p-6">
          <div className="ag-theme-alpine w-full h-full rounded-xl overflow-hidden border">
            <AgGridReact
              ref={gridRef}
              theme="legacy"
              rowData={drillDown.data}
              columnDefs={colDefs}
              defaultColDef={{ sortable: true, filter: true, resizable: true, floatingFilter: true }}
              pagination paginationPageSize={100}
              animateRows enableCellTextSelection
            />
          </div>
        </div>
      </div>
    );
  }

  const anyRunning = isRunningAll || Object.values(results).some(r => r.isRunning);
  const totalScripts = categories.reduce((s, c) => s + c.scripts.length, 0);
  const selectedCount = categories.reduce((sum, c) =>
    sum + (c.scripts as M365Script[]).filter(sc => checkedScripts[`${c.category}/${sc.name}`] !== false).length, 0);
  const allChecked = totalScripts > 0 && selectedCount === totalScripts;

  return (
    <div className="flex flex-col h-full overflow-auto">
      {/* Header */}
      <div className="px-8 py-6 border-b bg-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Users size={22} className="text-az-600" /> M365 Assessment
            </h2>
            <p className="text-gray-400 text-sm mt-1">
              Microsoft 365 reports via Graph &amp; Exchange Online. Results persist to SQLite.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {anyRunning ? (
              <button onClick={stopAll} className="az-btn-primary bg-red-600 hover:bg-red-700">
                <Square size={14} fill="currentColor" /> Stop
              </button>
            ) : (
              <button onClick={runAll} className="az-btn-primary">
                <Play size={14} /> Run Selected
              </button>
            )}
            <button onClick={exportAllXlsx} className="az-btn-outline">
              <Download size={14} /> Export XLSX
            </button>
            <button onClick={() => m365Api.scripts().then(setCategories)} className="az-btn-outline">
              <RefreshCw size={14} /> Reload
            </button>
          </div>
        </div>

        {totalScripts > 0 && (
          <div className="flex items-center gap-3 mt-4">
            <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
              <TriStateCheckbox
                checked={allChecked}
                indeterminate={selectedCount > 0}
                onChange={setAllChecked}
              />
              Select all ({totalScripts} scripts)
            </label>
            <span className="text-xs text-gray-400">{selectedCount} selected</span>
          </div>
        )}
      </div>

      {/* Categories */}
      <div className="p-8 space-y-4">
        {categories.length === 0 ? (
          <div className="az-card p-8 text-center">
            <FolderOpen size={32} className="text-az-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">No M365 scripts found.</p>
            <p className="text-gray-400 text-xs mt-1">
              Add <code className="bg-gray-100 px-1 rounded">.ps1</code> files to category subfolders in <code className="bg-gray-100 px-1 rounded">M365Scripts/</code>.
            </p>
          </div>
        ) : (
          categories.map(cat => {
            const isExpanded = expandedCats.has(cat.category);
            const catFindings = (cat.scripts as M365Script[])
              .reduce((s, sc) => s + (getResult(`${cat.category}/${sc.name}`)?.count || 0), 0);

            const catKeys       = (cat.scripts as M365Script[]).map(sc => `${cat.category}/${sc.name}`);
            const catCheckCount = catKeys.filter(k => checkedScripts[k] !== false).length;
            const catAllChecked = catCheckCount === catKeys.length;

            return (
              <div key={cat.category} className="az-card overflow-hidden">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleCat(cat.category)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleCat(cat.category); } }}
                  className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gray-50 transition-colors cursor-pointer select-none"
                >
                  <TriStateCheckbox
                    checked={catAllChecked}
                    indeterminate={catCheckCount > 0}
                    onChange={checked => setCategoryChecked(cat.category, checked)}
                    title={`Select all ${cat.category} scripts`}
                  />
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${categoryColor(cat.category)}`}>
                    {cat.category}
                  </span>
                  <span className="text-sm font-medium text-gray-700 flex-1 text-left">
                    {catCheckCount}/{cat.scripts.length} selected
                  </span>
                  {catFindings > 0 && (
                    <span className="text-xs text-az-600 font-medium">{catFindings} finding{catFindings !== 1 ? 's' : ''}</span>
                  )}
                  <ChevronRight size={16} className={`text-gray-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                </div>

                {isExpanded && (
                  <div className="border-t border-gray-100 divide-y divide-gray-50">
                    {(cat.scripts as M365Script[]).map(script => {
                      const key = `${cat.category}/${script.name}`;
                      const result = getResult(key);
                      const isRunning = result?.isRunning || false;
                      const count = result?.count;
                      const hasData = !!(result?.data?.length);
                      const hasError = result?.success === false && !!result?.error;
                      const progress = result?.progress;
                      const pct = progress?.percent ?? 0;
                      const checked = checkedScripts[key] !== false;

                      return (
                        <div key={key} className={`flex flex-col ${hasData && !hasError ? 'cursor-pointer hover:bg-az-50' : ''}`}
                          onClick={() => hasData && !hasError && setDrillDown({
                            category: cat.category, script, data: result!.data, columns: getDataColumns(result!.data),
                          })}>
                          <div className="flex items-center gap-3 px-5 py-3">
                            <input type="checkbox" checked={checked}
                              onChange={() => toggleCheck(key)} onClick={e => e.stopPropagation()}
                              className="w-4 h-4 rounded accent-az-600 flex-shrink-0" />

                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{friendlyName(script.name)}</p>
                              <p className="text-xs text-gray-400 truncate">{script.description}</p>
                            </div>

                            <div className="flex items-center gap-4 flex-shrink-0">
                              <div className="text-right w-20 hidden sm:block">
                                <p className="text-[9px] uppercase tracking-wider text-gray-300 leading-none mb-1">Last run</p>
                                <p className="text-xs text-gray-500 leading-none">{lastRuns[key] || '—'}</p>
                              </div>
                              {count !== null && count !== undefined && !hasError && (
                                <span className={`inline-flex items-center justify-center min-w-[76px] px-2 py-0.5 rounded-full text-xs font-medium ${
                                  count > 0 ? 'bg-az-100 text-az-700' : 'bg-gray-100 text-gray-500'
                                }`}>
                                  {count} record{count !== 1 ? 's' : ''}
                                </span>
                              )}
                              {hasError && (
                                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-600">
                                  <AlertTriangle size={10} /> Failed
                                </span>
                              )}
                              {hasData && !hasError && <ChevronRight size={13} className="text-az-400" />}
                            </div>

                            <button
                              onClick={e => { e.stopPropagation(); isRunning ? cancelScript(cat.category, script) : runScript(cat.category, script); }}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors flex-shrink-0 ${
                                isRunning ? 'bg-red-100 hover:bg-red-200 text-red-600' : 'bg-gray-100 hover:bg-az-100 text-gray-500 hover:text-az-600'
                              }`}
                              title={isRunning ? 'Stop' : 'Run script'}
                            >
                              {isRunning ? <Square size={13} fill="currentColor" /> : <Play size={13} />}
                            </button>
                          </div>

                          {/* Progress bar */}
                          {isRunning && (
                            <div className="px-5 pb-3">
                              <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                                <span className="flex items-center gap-1">
                                  <Loader2 size={11} className="animate-spin" />
                                  {progress?.status || 'Running...'}
                                </span>
                                <span>{pct}%</span>
                              </div>
                              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                <div className={`h-full bg-az-500 rounded-full transition-all duration-300 ${pct < 100 ? 'progress-animated' : ''}`}
                                  style={{ width: `${Math.max(pct, 5)}%` }} />
                              </div>
                            </div>
                          )}

                          {hasError && (
                            <div className="px-5 pb-3">
                              <p className="text-xs text-red-600 font-mono bg-red-50 rounded-lg px-3 py-2 line-clamp-3">{result!.error}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

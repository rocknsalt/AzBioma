import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Code2, Play, Square, RefreshCw, Loader2, ChevronRight,
  AlertTriangle, Download, Search, ArrowLeft, FolderOpen,
} from 'lucide-react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import { kqlApi, exportApi, azscriptsApi } from '../services/api';
import { useKqlStore } from '../stores/useStore';
import IgnoreTagInput from '../components/IgnoreTagInput';
import TriStateCheckbox from '../components/TriStateCheckbox';
import toast from 'react-hot-toast';
import type { KqlQuery } from '../types';
import { blockedInDemo } from '../demo/demoMode';

const CATEGORY_COLORS: Record<string, string> = {
  Compute:    'bg-orange-100 text-orange-700',
  Networking: 'bg-blue-100 text-blue-700',
  Storage:    'bg-purple-100 text-purple-700',
  Database:   'bg-indigo-100 text-indigo-700',
  Governance: 'bg-az-100 text-az-700',
  Security:   'bg-red-100 text-red-700',
  Others:     'bg-gray-100 text-gray-600',
};

function categoryColor(cat: string): string {
  return CATEGORY_COLORS[cat] || 'bg-gray-100 text-gray-600';
}

function getDataColumns(data: any[]): string[] {
  if (!data.length) return [];
  // Union keys across all rows so datasets with heterogeneous rows show every
  // column. Surface subscription columns first when present.
  const preferred = ['SubscriptionName', 'SubscriptionId', 'RecordType'];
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
  const pref = preferred.filter(k => seen.has(k));
  const rest = ordered.filter(k => !preferred.includes(k));
  return [...pref, ...rest];
}

export default function KqlAssessmentPage() {
  const gridRef = useRef<AgGridReact>(null);
  const [filterText, setFilterText] = useState('');
  const [drillDown, setDrillDown]   = useState<{ category: string; query: KqlQuery; data: any[]; columns: string[] } | null>(null);
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());

  const {
    categories, results, checkedQueries, isRunningAll,
    setCategories, updateResult, getResult, toggleCheck, setAllChecked, setCategoryChecked,
    setIsRunningAll, setStopRequested,
  } = useKqlStore();

  const [lastRuns, setLastRuns]   = useState<Record<string, string>>({});

  useEffect(() => {
    if (categories.length === 0) {
      kqlApi.all().then(cats => {
        setCategories(cats);
        setExpandedCats(new Set(cats.map((c: any) => c.category)));
      }).catch(() => {});
    } else if (expandedCats.size === 0) {
      setExpandedCats(new Set(categories.map(c => c.category)));
    }
  }, [categories, setCategories, expandedCats.size]);

  // Hydrate query results from the latest persisted runs (SQLite) so the page
  // shows counts and drill-down data on open; also load cost estimates.
  useEffect(() => {
    if (categories.length === 0) return;
    const filenames = categories.flatMap(c => c.queries.map(q => q.filename));
    azscriptsApi.latestRuns(filenames)
      .then(runs => {
        const state = useKqlStore.getState();
        const dates: Record<string, string> = {};
        for (const cat of categories) {
          for (const q of cat.queries) {
            const run = runs[q.filename];
            if (!run) continue;
            const key = `${cat.category}/${q.filename}`;
            dates[key] = run.runDate;
            const existing = state.results[key];
            if (existing?.data?.length || existing?.isRunning) continue; // keep live session data
            updateResult(key, { isRunning: false, success: true, data: run.data, count: run.recordCount, error: null });
          }
        }
        setLastRuns(dates);
      })
      .catch(() => {});
  }, [categories, updateResult]);

  const toggleCat = (cat: string) =>
    setExpandedCats(prev => { const s = new Set(prev); s.has(cat) ? s.delete(cat) : s.add(cat); return s; });

  const runQuery = useCallback(async (category: string, query: KqlQuery) => {

    if (blockedInDemo()) return;
    const key = `${category}/${query.filename}`;
    updateResult(key, { isRunning: true, success: null, data: [], count: null, error: null });
    try {
      const result = await kqlApi.run(query.query, query.filename, category);
      if (result.success) {
        const data = (result.data || []).filter((d: any) => !d._rawOutput);
        updateResult(key, { isRunning: false, success: true, data, count: data.length, error: null });
        setLastRuns(prev => ({ ...prev, [key]: new Date().toISOString().slice(0, 10) }));
        toast.success(`${query.name}: ${data.length} resource(s)`);
      } else {
        updateResult(key, { isRunning: false, success: false, data: [], count: null, error: result.errorOutput || 'Failed' });
        toast.error(`${query.name} failed`);
      }
    } catch (err: any) {
      updateResult(key, { isRunning: false, success: false, data: [], count: null, error: err.message });
      toast.error(`Failed: ${err.message}`);
    }
  }, [updateResult]);

  const runAll = useCallback(async () => {

    if (blockedInDemo()) return;
    const toRun: Array<{ category: string; query: KqlQuery }> = [];
    for (const cat of categories) {
      for (const q of cat.queries) {
        if (checkedQueries[`${cat.category}/${q.filename}`] !== false) toRun.push({ category: cat.category, query: q });
      }
    }
    if (!toRun.length) { toast.error('No queries selected'); return; }
    setStopRequested(false);
    setIsRunningAll(true);
    toast(`Running ${toRun.length} KQL quer${toRun.length !== 1 ? 'ies' : 'y'}...`);
    try {
      for (const item of toRun) {
        if (useKqlStore.getState().stopRequested) break;
        await runQuery(item.category, item.query);
      }
    } finally {
      setIsRunningAll(false);
      if (useKqlStore.getState().stopRequested) toast('Stopped', { icon: '🛑' });
      else toast.success('All selected queries completed');
      setStopRequested(false);
    }
  }, [categories, checkedQueries, runQuery, setIsRunningAll, setStopRequested]);

  const stopAll = useCallback(() => {
    setStopRequested(true);
    toast('Stopping...', { icon: '🛑' });
  }, [setStopRequested]);

  const exportAllXlsx = useCallback(async () => {
    const sheets: Array<{ name: string; columns: string[]; data: any[] }> = [];
    for (const cat of categories) {
      for (const q of cat.queries) {
        const r = getResult(`${cat.category}/${q.filename}`);
        if (r?.data?.length) {
          sheets.push({ name: `${cat.category}-${q.name}`.slice(0, 31), columns: getDataColumns(r.data), data: r.data });
        }
      }
    }
    if (!sheets.length) { toast.error('No data to export'); return; }
    try {
      const blob = await exportApi.xlsx(sheets, `azbioma-kql-${Date.now()}`);
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a'); a.href = url; a.download = `azbioma-kql-${Date.now()}.xlsx`; a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${sheets.length} sheet(s)`);
    } catch (err: any) { toast.error('Export failed: ' + err.message); }
  }, [categories, getResult]);

  // Drill-down
  if (drillDown) {
    const colDefs: ColDef[] = drillDown.columns.map(col => ({
      field: col, headerName: col, sortable: true, filter: true, resizable: true, minWidth: 100,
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
            <ArrowLeft size={15} /> Back to queries
          </button>
          <div className="flex items-center gap-2 mb-1">
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${categoryColor(drillDown.category)}`}>{drillDown.category}</span>
            <h2 className="text-xl font-bold text-gray-900">{drillDown.query.name}</h2>
          </div>
          <p className="text-sm text-gray-400">{drillDown.data.length} resources · {drillDown.query.description}</p>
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
                const blob = await exportApi.csv(drillDown.columns, drillDown.data, `azbioma-kql-${drillDown.query.filename}`);
                const url  = URL.createObjectURL(blob);
                const a    = document.createElement('a'); a.href = url; a.download = `azbioma-kql-${drillDown.query.filename}.csv`; a.click();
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
  const totalQueries  = categories.reduce((s, c) => s + c.queries.length, 0);
  const selectedCount = categories.reduce((sum, c) =>
    sum + c.queries.filter(q => checkedQueries[`${c.category}/${q.filename}`] !== false).length, 0);
  const allChecked = totalQueries > 0 && selectedCount === totalQueries;

  return (
    <div className="flex flex-col h-full overflow-auto">
      <div className="px-8 py-6 border-b bg-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Code2 size={22} className="text-az-600" /> KQL Assessment
            </h2>
            <p className="text-gray-400 text-sm mt-1">
              Query Azure Resource Graph using KQL. Results persist to SQLite.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <IgnoreTagInput />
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
            <button onClick={() => kqlApi.all().then(setCategories)} className="az-btn-outline">
              <RefreshCw size={14} /> Reload
            </button>
          </div>
        </div>

        {totalQueries > 0 && (
          <div className="flex items-center gap-3 mt-4">
            <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
              <TriStateCheckbox
                checked={allChecked}
                indeterminate={selectedCount > 0}
                onChange={setAllChecked}
              />
              Select all ({totalQueries} quer{totalQueries !== 1 ? 'ies' : 'y'})
            </label>
            <span className="text-xs text-gray-400">{selectedCount} selected</span>
          </div>
        )}
      </div>

      <div className="p-8 space-y-4">
        {categories.length === 0 ? (
          <div className="az-card p-8 text-center">
            <FolderOpen size={32} className="text-az-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">No KQL scripts found.</p>
            <p className="text-gray-400 text-xs mt-1">
              Add <code className="bg-gray-100 px-1 rounded">.kql</code> files to category subfolders in the KQL scripts directory.
            </p>
          </div>
        ) : (
          categories.map(cat => {
            const isExpanded = expandedCats.has(cat.category);
            const catFindings = cat.queries.reduce((s, q) => s + (getResult(`${cat.category}/${q.filename}`)?.count || 0), 0);

            const catKeys       = cat.queries.map(q => `${cat.category}/${q.filename}`);
            const catCheckCount = catKeys.filter(k => checkedQueries[k] !== false).length;
            const catAllChecked = catCheckCount === catKeys.length;

            return (
              <div key={cat.category} className="az-card overflow-hidden">
                {/* Category header */}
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
                    title={`Select all ${cat.category} queries`}
                  />
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${categoryColor(cat.category)}`}>
                    {cat.category}
                  </span>
                  <span className="text-sm font-medium text-gray-700 flex-1 text-left">
                    {catCheckCount}/{cat.queries.length} selected
                  </span>
                  {catFindings > 0 && (
                    <span className="text-xs text-az-600 font-medium">{catFindings} finding{catFindings !== 1 ? 's' : ''}</span>
                  )}
                  <ChevronRight size={16} className={`text-gray-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                </div>

                {isExpanded && (
                  <div className="border-t border-gray-100 divide-y divide-gray-50">
                    {cat.queries.map(query => {
                      const key    = `${cat.category}/${query.filename}`;
                      const result = getResult(key);
                      const isRunning = result?.isRunning || false;
                      const count     = result?.count;
                      const hasData   = !!(result?.data?.length);
                      const hasError  = result?.success === false && !!result?.error;
                      const pct       = 0;

                      return (
                        <div
                          key={key}
                          className={`flex flex-col ${hasData && !hasError ? 'cursor-pointer hover:bg-az-50' : ''}`}
                          onClick={() => hasData && !hasError && setDrillDown({ category: cat.category, query, data: result!.data, columns: getDataColumns(result!.data) })}
                        >
                          <div className="flex items-center gap-3 px-5 py-3">
                            <input
                              type="checkbox"
                              checked={checkedQueries[key] !== false}
                              onChange={() => toggleCheck(key)}
                              onClick={e => e.stopPropagation()}
                              className="w-4 h-4 rounded accent-az-600 flex-shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{query.name}</p>
                              <p className="text-xs text-gray-400 truncate">{query.description}</p>
                            </div>

                            <div className="flex items-center gap-4 flex-shrink-0">
                              <div className="text-right w-20 hidden sm:block">
                                <p className="text-[9px] uppercase tracking-wider text-gray-300 leading-none mb-1">Last run</p>
                                <p className="text-xs text-gray-500 leading-none" title="Last run date (from local database)">
                                  {lastRuns[key] || '—'}
                                </p>
                              </div>
                              {count !== null && count !== undefined && !hasError && (
                                <span className={`inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded-full text-xs font-medium ${
                                  count > 0 ? 'bg-az-100 text-az-700' : 'bg-gray-100 text-gray-500'
                                }`}>{count}</span>
                              )}
                              {hasError && (
                                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-600">
                                  <AlertTriangle size={10} /> Error
                                </span>
                              )}
                              {hasData && !hasError && <ChevronRight size={13} className="text-az-400" />}
                            </div>

                            <button
                              onClick={e => { e.stopPropagation(); runQuery(cat.category, query); }}
                              disabled={isRunning}
                              className="w-7 h-7 rounded-lg flex items-center justify-center bg-gray-100 hover:bg-az-100 text-gray-400 hover:text-az-600 transition-colors disabled:opacity-50"
                            >
                              {isRunning ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                            </button>
                          </div>

                          {/* Progress bar row */}
                          {isRunning && (
                            <div className="px-5 pb-3">
                              <div className="h-1 bg-gray-100 rounded-full overflow-hidden">
                                <div className="h-full bg-az-500 rounded-full progress-animated w-full" style={{ width: `${Math.max(pct, 100)}%` }} />
                              </div>
                            </div>
                          )}

                          {hasError && (
                            <div className="px-5 pb-3">
                              <p className="text-xs text-red-600 font-mono bg-red-50 rounded-lg px-3 py-2 line-clamp-2">{result!.error}</p>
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

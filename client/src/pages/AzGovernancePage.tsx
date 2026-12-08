import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Scale, Play, Square, RefreshCw, Loader2, ChevronRight,
  AlertTriangle, Download, Search, ArrowLeft, FolderOpen, Info,
} from 'lucide-react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import { azGovApi, exportApi } from '../services/api';
import { useAzGovStore } from '../stores/useStore';
import TriStateCheckbox from '../components/TriStateCheckbox';
import toast from 'react-hot-toast';
import type { AzGovReport } from '../types';
import { blockedInDemo } from '../demo/demoMode';

const CATEGORY_COLORS: Record<string, string> = {
  Policy: 'bg-indigo-100 text-indigo-700',
  RBAC:   'bg-orange-100 text-orange-700',
};

function categoryColor(cat: string): string {
  return CATEGORY_COLORS[cat] || 'bg-gray-100 text-gray-600';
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

export default function AzGovernancePage() {
  const gridRef = useRef<AgGridReact>(null);
  const [filterText, setFilterText] = useState('');
  const [drillDown, setDrillDown] = useState<{ category: string; report: AzGovReport; data: any[]; columns: string[] } | null>(null);
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const [lastRuns, setLastRuns] = useState<Record<string, string>>({});

  const {
    categories, results, checkedReports, isRunningAll,
    setCategories, updateResult, getResult, toggleCheck, setAllChecked, setCategoryChecked,
    setIsRunningAll, setStopRequested,
  } = useAzGovStore();

  useEffect(() => {
    if (categories.length === 0) {
      azGovApi.reports().then(cats => {
        setCategories(cats);
        setExpandedCats(new Set(cats.map(c => c.category)));
      }).catch(() => {});
    } else if (expandedCats.size === 0) {
      setExpandedCats(new Set(categories.map(c => c.category)));
    }
  }, [categories, setCategories, expandedCats.size]);

  // Show the last persisted results straight away (SQLite) instead of an empty page.
  useEffect(() => {
    if (categories.length === 0) return;
    const names = categories.flatMap(c => c.reports.map((r: AzGovReport) => r.filename));
    azGovApi.latestRuns(names)
      .then(runs => {
        const state = useAzGovStore.getState();
        const dates: Record<string, string> = {};
        for (const cat of categories) {
          for (const r of cat.reports as AzGovReport[]) {
            const run = runs[r.filename];
            if (!run) continue;
            const key = `${cat.category}/${r.filename}`;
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

  const runReport = useCallback(async (category: string, report: AzGovReport) => {

    if (blockedInDemo()) return;
    const key = `${category}/${report.filename}`;
    updateResult(key, { isRunning: true, success: null, data: [], count: null, error: null, warnings: [], notes: [] });
    try {
      const result = await azGovApi.run(category, report.filename);
      if (result.success) {
        updateResult(key, {
          isRunning: false, success: true, data: result.data, count: result.data.length, error: null,
          warnings: result.warnings || [], notes: result.notes || [],
        });
        setLastRuns(prev => ({ ...prev, [key]: new Date().toISOString().slice(0, 10) }));
        toast.success(`${report.name}: ${result.data.length} finding(s)`);
      } else {
        // A failed run keeps the previous result in the database; the page just shows the error.
        updateResult(key, { isRunning: false, success: false, data: [], count: null, error: result.errorOutput || 'Report failed', warnings: result.warnings || [], notes: [] });
        toast.error(`${report.name} failed`);
      }
    } catch (err: any) {
      updateResult(key, { isRunning: false, success: false, data: [], count: null, error: err.message });
      toast.error(`Failed: ${err.message}`);
    }
  }, [updateResult]);

  const runAll = useCallback(async () => {

    if (blockedInDemo()) return;
    const toRun: Array<{ category: string; report: AzGovReport }> = [];
    for (const cat of categories) {
      for (const r of cat.reports as AzGovReport[]) {
        if (checkedReports[`${cat.category}/${r.filename}`] !== false) toRun.push({ category: cat.category, report: r });
      }
    }
    if (!toRun.length) { toast.error('No reports selected'); return; }
    setStopRequested(false);
    setIsRunningAll(true);
    toast(`Running ${toRun.length} report(s)...`);
    try {
      for (const item of toRun) {
        if (useAzGovStore.getState().stopRequested) break;
        await runReport(item.category, item.report);
      }
    } finally {
      setIsRunningAll(false);
      if (useAzGovStore.getState().stopRequested) toast('Stopped', { icon: '🛑' });
      else toast.success('All selected reports completed');
      setStopRequested(false);
    }
  }, [categories, checkedReports, runReport, setIsRunningAll, setStopRequested]);

  const stopAll = useCallback(() => {
    setStopRequested(true);
    toast('Stopping after the current report...', { icon: '🛑' });
  }, [setStopRequested]);

  const exportAllXlsx = useCallback(async () => {
    const sheets: Array<{ name: string; columns: string[]; data: any[] }> = [];
    for (const cat of categories) {
      for (const r of cat.reports as AzGovReport[]) {
        const res = getResult(`${cat.category}/${r.filename}`);
        if (res?.data?.length) {
          sheets.push({ name: `${cat.category}-${r.name}`.slice(0, 31), columns: getDataColumns(res.data), data: res.data });
        }
      }
    }
    if (!sheets.length) { toast.error('No findings to export — run reports first'); return; }
    try {
      const blob = await exportApi.xlsx(sheets, `azbioma-azgov-${Date.now()}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `azbioma-azgov-${Date.now()}.xlsx`; a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${sheets.length} sheet(s)`);
    } catch (err: any) { toast.error('Export failed: ' + err.message); }
  }, [categories, getResult]);

  // ─── Drill-down ───
  if (drillDown) {
    const colDefs: ColDef[] = drillDown.columns.map(col => ({
      field: col, headerName: col, sortable: true, filter: true, resizable: true, minWidth: 110,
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
            <ArrowLeft size={15} /> Back to reports
          </button>
          <div className="flex items-center gap-2 mb-1">
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${categoryColor(drillDown.category)}`}>{drillDown.category}</span>
            <h2 className="text-xl font-bold text-gray-900">{drillDown.report.name}</h2>
          </div>
          <p className="text-sm text-gray-400">{drillDown.data.length} finding(s) · {drillDown.report.description}</p>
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
                const blob = await exportApi.csv(drillDown.columns, drillDown.data, `azbioma-azgov-${drillDown.report.filename}`);
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a'); a.href = url; a.download = `azbioma-azgov-${drillDown.report.filename}.csv`; a.click();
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
  const totalReports = categories.reduce((s, c) => s + c.reports.length, 0);
  const selectedCount = categories.reduce((sum, c) =>
    sum + (c.reports as AzGovReport[]).filter(r => checkedReports[`${c.category}/${r.filename}`] !== false).length, 0);
  const allChecked = totalReports > 0 && selectedCount === totalReports;

  return (
    <div className="flex flex-col h-full overflow-auto">
      <div className="px-8 py-6 border-b bg-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Scale size={22} className="text-az-600" /> Az Governance
            </h2>
            <p className="text-gray-400 text-sm mt-1">
              Azure Policy and RBAC findings across the whole tenant. Results persist to SQLite.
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
            <button onClick={() => azGovApi.reports().then(setCategories)} className="az-btn-outline">
              <RefreshCw size={14} /> Reload
            </button>
          </div>
        </div>

        {totalReports > 0 && (
          <div className="flex items-center gap-3 mt-4">
            <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
              <TriStateCheckbox checked={allChecked} indeterminate={selectedCount > 0} onChange={setAllChecked} />
              Select all ({totalReports} reports)
            </label>
            <span className="text-xs text-gray-400">{selectedCount} selected</span>
          </div>
        )}

        <div className="flex items-start gap-2 mt-4 text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
          <Info size={13} className="mt-0.5 flex-shrink-0 text-gray-400" />
          <p>
            These reports query the whole tenant — every subscription the Service Principal can read plus management-group
            scopes — and ignore the subscription selection in Settings. Complete results need <strong>Reader</strong> on the
            tenant root management group. Disabled subscriptions are skipped unless turned off in Settings.
          </p>
        </div>
      </div>

      <div className="p-8 space-y-4">
        {categories.length === 0 ? (
          <div className="az-card p-8 text-center">
            <FolderOpen size={32} className="text-az-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">No Az Governance reports found.</p>
            <p className="text-gray-400 text-xs mt-1">
              Add <code className="bg-gray-100 px-1 rounded">.kql</code> files to category folders in <code className="bg-gray-100 px-1 rounded">AzGovScripts/</code>.
            </p>
          </div>
        ) : (
          categories.map(cat => {
            const isExpanded = expandedCats.has(cat.category);
            const reports = cat.reports as AzGovReport[];
            const catFindings = reports.reduce((s, r) => s + (getResult(`${cat.category}/${r.filename}`)?.count || 0), 0);
            const catKeys = reports.map(r => `${cat.category}/${r.filename}`);
            const catCheckCount = catKeys.filter(k => checkedReports[k] !== false).length;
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
                    title={`Select all ${cat.category} reports`}
                  />
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${categoryColor(cat.category)}`}>
                    {cat.category}
                  </span>
                  <span className="text-sm font-medium text-gray-700 flex-1 text-left">
                    {catCheckCount}/{reports.length} selected
                  </span>
                  {catFindings > 0 && (
                    <span className="text-xs text-az-600 font-medium">{catFindings} finding{catFindings !== 1 ? 's' : ''}</span>
                  )}
                  <ChevronRight size={16} className={`text-gray-400 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                </div>

                {isExpanded && (
                  <div className="border-t border-gray-100 divide-y divide-gray-50">
                    {reports.map(report => {
                      const key = `${cat.category}/${report.filename}`;
                      const result = getResult(key);
                      const isRunning = result?.isRunning || false;
                      const count = result?.count;
                      const hasData = !!(result?.data?.length);
                      const hasError = result?.success === false && !!result?.error;
                      const checked = checkedReports[key] !== false;

                      return (
                        <div key={key} className={`flex flex-col ${hasData && !hasError ? 'cursor-pointer hover:bg-az-50' : ''}`}
                          onClick={() => hasData && !hasError && setDrillDown({
                            category: cat.category, report, data: result!.data, columns: getDataColumns(result!.data),
                          })}>
                          <div className="flex items-center gap-3 px-5 py-3">
                            <input type="checkbox" checked={checked}
                              onChange={() => toggleCheck(key)} onClick={e => e.stopPropagation()}
                              className="w-4 h-4 rounded accent-az-600 flex-shrink-0" />

                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{report.name}</p>
                              <p className="text-xs text-gray-400 truncate" title={report.description}>{report.description}</p>
                            </div>

                            <div className="flex items-center gap-4 flex-shrink-0">
                              <div className="text-right w-20 hidden sm:block">
                                <p className="text-[9px] uppercase tracking-wider text-gray-300 leading-none mb-1">Last run</p>
                                <p className="text-xs text-gray-500 leading-none">{lastRuns[key] || '—'}</p>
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
                              onClick={e => { e.stopPropagation(); runReport(cat.category, report); }}
                              disabled={isRunning}
                              className="w-7 h-7 rounded-lg flex items-center justify-center bg-gray-100 hover:bg-az-100 text-gray-400 hover:text-az-600 transition-colors disabled:opacity-50"
                              title="Run report"
                            >
                              {isRunning ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                            </button>
                          </div>

                          {isRunning && (
                            <div className="px-5 pb-3">
                              <div className="h-1 bg-gray-100 rounded-full overflow-hidden">
                                <div className="h-full bg-az-500 rounded-full progress-animated w-full" />
                              </div>
                            </div>
                          )}

                          {hasError && (
                            <div className="px-5 pb-3">
                              <p className="text-xs text-red-600 font-mono bg-red-50 rounded-lg px-3 py-2 line-clamp-3">{result!.error}</p>
                            </div>
                          )}

                          {!isRunning && !hasError && (result?.warnings?.length || result?.notes?.length) ? (
                            <div className="px-5 pb-3 space-y-0.5">
                              {result!.warnings.map((w, i) => (
                                <p key={`w${i}`} className="text-xs text-orange-600 flex items-start gap-1">
                                  <AlertTriangle size={11} className="mt-0.5 flex-shrink-0" /> {w}
                                </p>
                              ))}
                              {result!.notes.map((n, i) => <p key={`n${i}`} className="text-xs text-gray-400">{n}</p>)}
                            </div>
                          ) : null}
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

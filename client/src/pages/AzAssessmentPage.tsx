import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Terminal, Play, Square, RefreshCw, Loader2,
  ChevronRight, AlertTriangle, Download, Search, ArrowLeft,
} from 'lucide-react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import { azscriptsApi, exportApi } from '../services/api';
import { useAzScriptsStore } from '../stores/useStore';
import IgnoreTagInput from '../components/IgnoreTagInput';
import TriStateCheckbox from '../components/TriStateCheckbox';
import toast from 'react-hot-toast';
import type { ScriptInfo } from '../types';
import { IS_DEMO, blockedInDemo } from '../demo/demoMode';

function friendlyName(name: string): string {
  return name.replace(/^Az-Report-/i, '').replace('.ps1', '').replace(/-/g, ' ');
}

function getDataColumns(data: any[]): string[] {
  if (!data.length) return [];
  // Union keys across all rows so flattened, multi-RecordType datasets show every
  // column (not just the first row's). Surface subscription + record type first.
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

export default function AzAssessmentPage() {
  const gridRef = useRef<AgGridReact>(null);
  const [filterText, setFilterText] = useState('');
  const [drillDown, setDrillDown]   = useState<{ scriptName: string; data: any[]; columns: string[] } | null>(null);

  const {
    scripts, checkedScripts, isRunningAll,
    setScripts, updateRow, getRow, toggleCheck, setAllChecked,
    setIsRunningAll, setStopRequested,
  } = useAzScriptsStore();

  // SSE progress
  useEffect(() => {
    if (IS_DEMO) return;          // nothing runs in the static demo, so there is no progress stream to open
    const es = new EventSource('/api/azscripts/progress');
    es.onmessage = (e) => {
      try {
        const progress: Record<string, { percent: number; status: string }> = JSON.parse(e.data);
        for (const [key, info] of Object.entries(progress)) {
          updateRow(key, { progress: { percent: info.percent, status: info.status } });
        }
      } catch {}
    };
    return () => es.close();
  }, [updateRow]);

  const [lastRuns, setLastRuns]   = useState<Record<string, string>>({});

  useEffect(() => {
    if (scripts.length === 0) {
      azscriptsApi.scripts().then(setScripts).catch(() => {});
    }
  }, [scripts.length, setScripts]);

  // Hydrate rows from the latest persisted runs (SQLite) so the section shows
  // data on open instead of starting empty.
  useEffect(() => {
    if (scripts.length === 0) return;
    const names = scripts.map(s => s.name);
    azscriptsApi.latestRuns(names)
      .then(runs => {
        const state = useAzScriptsStore.getState();
        const dates: Record<string, string> = {};
        for (const [name, run] of Object.entries(runs)) {
          dates[name] = run.runDate;
          const existing = state.rowStates[name];
          if (existing?.result || existing?.isRunning) continue; // don't clobber live session data
          updateRow(name, {
            scriptName: name,
            isRunning: false,
            result: { success: true, data: run.data },
            count: run.recordCount,
            error: null,
          });
        }
        setLastRuns(dates);
      })
      .catch(() => {});
  }, [scripts, updateRow]);

  const runScript = useCallback(async (script: ScriptInfo) => {

    if (blockedInDemo()) return;
    const key = script.name;
    updateRow(key, { scriptName: script.name, isRunning: true, result: null, count: null, error: null, progress: null });
    try {
      const result = await azscriptsApi.run(script.name);
      if (result.success) {
        updateRow(key, { isRunning: false, result, count: result.data?.length || 0, error: null });
        toast.success(`${friendlyName(script.name)}: ${result.data?.length || 0} record(s)`);
        setLastRuns(prev => ({ ...prev, [key]: new Date().toISOString().slice(0, 10) }));
      } else {
        const errorMsg = result.errorOutput || result.rawOutput || 'Script failed';
        updateRow(key, { isRunning: false, result, count: null, error: errorMsg });
        toast.error(`${friendlyName(script.name)} failed`);
      }
    } catch (err: any) {
      updateRow(key, { isRunning: false, count: null, error: err.message });
      toast.error(`Failed: ${err.message}`);
    }
  }, [updateRow]);

  const cancelScript = useCallback(async (script: ScriptInfo) => {
    try {
      await azscriptsApi.cancel(script.name);
      updateRow(script.name, { isRunning: false, error: 'Cancelled', progress: null });
      toast(`${friendlyName(script.name)} cancelled`, { icon: '⛔' });
    } catch {
      toast.error('Failed to cancel');
    }
  }, [updateRow]);

  const runAll = useCallback(async () => {

    if (blockedInDemo()) return;
    const toRun = scripts.filter(s => checkedScripts[s.name] !== false);
    if (!toRun.length) { toast.error('No scripts selected'); return; }
    setStopRequested(false);
    setIsRunningAll(true);
    toast(`Running ${toRun.length} script(s)...`);
    try {
      for (const script of toRun) {
        if (useAzScriptsStore.getState().stopRequested) break;
        await runScript(script);
      }
    } finally {
      setIsRunningAll(false);
      if (useAzScriptsStore.getState().stopRequested) {
        toast('Stopped', { icon: '🛑' });
      } else {
        toast.success('All selected scripts completed');
      }
      setStopRequested(false);
    }
  }, [scripts, checkedScripts, runScript, setIsRunningAll, setStopRequested]);

  const stopAll = useCallback(async () => {
    setStopRequested(true);
    const running = scripts.filter(s => getRow(s.name)?.isRunning);
    await Promise.all(running.map(s => azscriptsApi.cancel(s.name).catch(() => {})));
    toast('Stopping...', { icon: '🛑' });
  }, [scripts, getRow, setStopRequested]);

  const exportAllXlsx = useCallback(async () => {
    const sheets: Array<{ name: string; columns: string[]; data: any[] }> = [];
    for (const script of scripts) {
      const row = getRow(script.name);
      if (row?.result?.data?.length) {
        sheets.push({ name: friendlyName(script.name).slice(0, 31), columns: getDataColumns(row.result.data), data: row.result.data });
      }
    }
    if (!sheets.length) { toast.error('No data to export — run scripts first'); return; }
    try {
      const blob = await exportApi.xlsx(sheets, `azbioma-az-${Date.now()}`);
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = `azbioma-az-${Date.now()}.xlsx`; a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${sheets.length} sheet(s)`);
    } catch (err: any) { toast.error('Export failed: ' + err.message); }
  }, [scripts, getRow]);

  // Drill-down view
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
          <h2 className="text-xl font-bold text-gray-900">{friendlyName(drillDown.scriptName)}</h2>
          <p className="text-sm text-gray-400">{drillDown.data.length} records</p>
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
                const cols = drillDown.columns;
                const blob = await exportApi.csv(cols, drillDown.data, `azbioma-${drillDown.scriptName}`);
                const url  = URL.createObjectURL(blob);
                const a    = document.createElement('a'); a.href = url; a.download = `azbioma-${drillDown.scriptName}.csv`; a.click();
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

  const anyRunning = isRunningAll || scripts.some(s => getRow(s.name)?.isRunning);
  const selectedCount = scripts.filter(s => checkedScripts[s.name] !== false).length;
  const allChecked = scripts.length > 0 && selectedCount === scripts.length;

  return (
    <div className="flex flex-col h-full overflow-auto">
      {/* Header */}
      <div className="px-8 py-6 border-b bg-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Terminal size={22} className="text-az-600" /> Az PowerShell Assessment
            </h2>
            <p className="text-gray-400 text-sm mt-1">
              Execute Az module scripts against your Azure environment. Results persist to SQLite.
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
            <button onClick={() => azscriptsApi.scripts().then(setScripts)} className="az-btn-outline">
              <RefreshCw size={14} /> Reload
            </button>
          </div>
        </div>

        {/* Select all / count + ignore tag */}
        {scripts.length > 0 && (
          <div className="flex items-center gap-3 mt-4">
            <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
              <TriStateCheckbox
                checked={allChecked}
                indeterminate={selectedCount > 0}
                onChange={setAllChecked}
              />
              Select all ({scripts.length} scripts)
            </label>
            <span className="text-xs text-gray-400">{selectedCount} selected</span>
            <div className="ml-auto">
              <IgnoreTagInput />
            </div>
          </div>
        )}
      </div>

      {/* Script rows */}
      <div className="p-8 space-y-2">
        {scripts.length === 0 ? (
          <div className="az-card p-8 text-center">
            <Terminal size={32} className="text-az-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">No Az scripts found.</p>
            <p className="text-gray-400 text-xs mt-1">
              Add <code className="bg-gray-100 px-1 rounded">.ps1</code> files to <code className="bg-gray-100 px-1 rounded">server/scripts/az/</code> or configure a custom path in Settings.
            </p>
          </div>
        ) : (
          scripts.map(script => (
            <ScriptRow
              key={script.name}
              script={script}
              state={getRow(script.name)}
              lastRun={lastRuns[script.name]}
              checked={checkedScripts[script.name] !== false}
              onToggle={() => toggleCheck(script.name)}
              onRun={() => runScript(script)}
              onCancel={() => cancelScript(script)}
              onDrillDown={() => {
                const row = getRow(script.name);
                if (row?.result?.data?.length) {
                  setDrillDown({ scriptName: script.name, data: row.result.data, columns: getDataColumns(row.result.data) });
                }
              }}
            />
          ))
        )}
      </div>
    </div>
  );
}

interface ScriptRowProps {
  script: ScriptInfo;
  state: any;
  lastRun?: string;
  checked: boolean;
  onToggle: () => void;
  onRun: () => void;
  onCancel: () => void;
  onDrillDown: () => void;
}

function ScriptRow({ script, state, lastRun, checked, onToggle, onRun, onCancel, onDrillDown }: ScriptRowProps) {
  const isRunning = state?.isRunning || false;
  const count     = state?.count;
  const hasData   = !!(state?.result?.data?.length);
  const hasError  = !!state?.error;
  const progress  = state?.progress;
  const pct       = progress?.percent ?? 0;

  return (
    <div className={`az-card overflow-hidden transition-all ${hasData && !hasError ? 'cursor-pointer hover:border-az-300' : ''} ${hasError ? 'border-red-200' : ''}`}>
      <div className="flex items-center gap-3 px-4 py-3" onClick={() => hasData && !hasError && onDrillDown()}>
        {/* Checkbox */}
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          onClick={e => e.stopPropagation()}
          className="w-4 h-4 rounded accent-az-600 flex-shrink-0"
        />

        {/* Icon */}
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
          hasError ? 'bg-red-100' : hasData ? 'bg-az-100' : 'bg-gray-100'
        }`}>
          <Terminal size={14} className={hasError ? 'text-red-500' : hasData ? 'text-az-600' : 'text-gray-400'} />
        </div>

        {/* Name + description */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 truncate">{friendlyName(script.name)}</p>
          <p className="text-xs text-gray-400 truncate">{script.description}</p>
        </div>

        {/* Data columns: last run · est. savings · records */}
        <div className="flex items-center gap-5 flex-shrink-0">
          <div className="text-right w-20 hidden sm:block">
            <p className="text-[9px] uppercase tracking-wider text-gray-300 leading-none mb-1">Last run</p>
            <p className="text-xs text-gray-500 leading-none" title="Last run date (from local database)">
              {lastRun || '—'}
            </p>
          </div>
          {count !== null && count !== undefined && !hasError && (
            <span className={`inline-flex items-center justify-center min-w-[76px] px-2 py-0.5 rounded-full text-xs font-medium ${
              count > 0 ? 'bg-az-100 text-az-700' : 'bg-gray-100 text-gray-500'
            }`}>
              {count} record{count !== 1 ? 's' : ''}
            </span>
          )}
          {hasError && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-600">
              <AlertTriangle size={10} /> Failed
            </span>
          )}
          {hasData && !hasError && (
            <ChevronRight size={14} className="text-az-400" />
          )}
        </div>

        {/* Run / Stop button */}
        <button
          onClick={e => { e.stopPropagation(); isRunning ? onCancel() : onRun(); }}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors flex-shrink-0 ${
            isRunning ? 'bg-red-100 hover:bg-red-200 text-red-600' : 'bg-gray-100 hover:bg-az-100 text-gray-500 hover:text-az-600'
          }`}
          title={isRunning ? 'Stop' : 'Run script'}
        >
          {isRunning
            ? <Square size={13} fill="currentColor" />
            : <Play size={13} />
          }
        </button>
      </div>

      {/* Progress bar */}
      {isRunning && (
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
            <span className="flex items-center gap-1">
              <Loader2 size={11} className="animate-spin" />
              {progress?.status || 'Running...'}
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={`h-full bg-az-500 rounded-full transition-all duration-300 ${pct < 100 ? 'progress-animated' : ''}`}
              style={{ width: `${Math.max(pct, 5)}%` }}
            />
          </div>
        </div>
      )}

      {/* Error message */}
      {hasError && (
        <div className="px-4 pb-3">
          <p className="text-xs text-red-600 font-mono bg-red-50 rounded-lg px-3 py-2 line-clamp-3">
            {state.error}
          </p>
        </div>
      )}
    </div>
  );
}

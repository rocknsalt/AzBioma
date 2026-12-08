import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ShieldCheck, Play, Loader2, RefreshCw, Search, Tag, Trash2, ChevronDown, BookOpen, X,
} from 'lucide-react';
import { AgGridReact } from 'ag-grid-react';
import { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import { governanceApi } from '../services/api';
import toast from 'react-hot-toast';
import type { AzSubscription } from '../types';
import { isScannableState, subscriptionStateClass } from '../utils/subscriptions';
import { blockedInDemo } from '../demo/demoMode';

const COLUMNS: ColDef[] = [
  { field: 'SubscriptionName',    headerName: 'Subscription',    minWidth: 150 },
  { field: 'ResourceGroupName',   headerName: 'Resource Group',  minWidth: 180 },
  { field: 'Location',            headerName: 'Location',        minWidth: 110 },
  { field: 'ProvisioningState',   headerName: 'State',           minWidth: 100 },
  { field: 'Tags',                headerName: 'Tags',            minWidth: 200 },
  { field: 'PotentialOwners',     headerName: 'Potential Owners', minWidth: 200 },
  { field: 'OwnerRoleUsers',      headerName: 'Owner Role',      minWidth: 170 },
  { field: 'ContributorRoleUsers', headerName: 'Contributors',   minWidth: 170 },
  { field: 'UserAccessAdministratorRoleUsers', headerName: 'User Access Admins', minWidth: 160 },
  { field: 'CustomWriteRoleUsers', headerName: 'Custom Write Users', minWidth: 160 },
  { field: 'CustomWriteRoleNames', headerName: 'Custom Write Roles', minWidth: 150 },
  {
    field: 'MonthlyCost', headerName: 'Cost (period)', minWidth: 110, type: 'numericColumn',
    valueFormatter: p => (p.value === null || p.value === undefined) ? '—' : `$${Number(p.value).toFixed(2)}`,
  },
];

const BEST_PRACTICES = [
  {
    title: 'Owner tag: assign teams, not individuals',
    intro: 'Assigning an Owner tag to a team or distribution group (email) is significantly better than assigning it to a single person.',
    points: [
      ['No Single Point of Failure', 'If an individual leaves the company, goes on vacation, or changes roles, your automation warnings will bounce or go unread.'],
      ['Shared Accountability', 'Cloud costs and lifecycle management belong to the engineering or business unit, not just one developer.'],
      ['Easier Maintenance', 'You update the email distribution list or Microsoft Entra ID group when people change jobs, rather than updating hundreds of individual Azure tags.'],
    ],
  },
  {
    title: 'Expiration tags: automate cleanup',
    intro: 'Why an automated expiration tag is important and why it prevails over manual cleanup:',
    points: [
      ['Eliminates Human Forgetfulness', 'Engineers rarely delete temporary environments when a project ends. Automated tags guarantee resources are cleaned up without relying on human memory.'],
      ['Prevents Budget Bleed', 'Idle development, test, and sandbox environments generate silent, compounding cloud costs. Expiration tags force a hard financial boundary on short-term projects.'],
      ['Enforces Lifecycle Hygiene', 'Forcing teams to define an end date at creation stops "cloud sprawl." It ensures your Azure portal only contains active, necessary, and accounted-for infrastructure.'],
    ],
  },
];

export default function GovernancePage() {
  const gridRef = useRef<AgGridReact>(null);

  const [subs, setSubs] = useState<AzSubscription[]>([]);
  const [checkedSubs, setCheckedSubs] = useState<Record<string, boolean>>({});
  const [subsLoading, setSubsLoading] = useState(false);
  const [subsOpen, setSubsOpen] = useState(false);
  const [subSearch, setSubSearch] = useState('');
  const [showPractices, setShowPractices] = useState(false);

  const [days, setDays] = useState(90);
  const [includeCost, setIncludeCost] = useState(true);

  const [rows, setRows] = useState<any[]>([]);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [filterText, setFilterText] = useState('');

  const [selected, setSelected] = useState<any[]>([]);
  const [tagName, setTagName] = useState('');
  const [tagValue, setTagValue] = useState('');
  const [isTagging, setIsTagging] = useState(false);

  // Hydrate latest persisted analysis on open
  useEffect(() => {
    governanceApi.latest()
      .then(run => {
        if (run) { setRows(run.data); setLastRun(run.runDate); }
      })
      .catch(() => {});
  }, []);

  const loadSubscriptions = useCallback(async (refresh?: boolean) => {
    setSubsLoading(true);
    try {
      const list = await governanceApi.subscriptions(refresh);
      setSubs(list);
      setSubsOpen(true);
      // default: everything checked
      setCheckedSubs(prev => {
        const next = { ...prev };
        // Default to active subscriptions only; disabled ones can still be ticked manually.
        for (const s of list) if (!(s.subscriptionId in next)) next[s.subscriptionId] = isScannableState(s.state);
        return next;
      });
      if (list.length === 0) toast.error('No subscriptions visible to this Service Principal');
    } catch (err: any) {
      toast.error('Could not load subscriptions: ' + err.message);
    } finally {
      setSubsLoading(false);
    }
  }, []);

  const analyze = useCallback(async () => {
    if (blockedInDemo()) return;
    const ids = subs.filter(s => checkedSubs[s.subscriptionId]).map(s => s.subscriptionId);
    if (ids.length === 0) { toast.error('Load and select at least one subscription first'); return; }
    setIsAnalyzing(true);
    try {
      const res = await governanceApi.analyze({ subscriptionIds: ids, activityLogDays: days, includeCost });
      const skipped = res.skippedSubscriptions || [];
      const scanned = ids.length - skipped.length;
      if (scanned === 0) {
        // Keep the previous results on screen rather than replacing them with nothing.
        toast.error(`Nothing analyzed — all ${skipped.length} selected subscription(s) are disabled. ` +
          `Select active subscriptions, or turn off "Skip disabled subscriptions" in Settings.`);
        return;
      }
      setRows(res.data);
      setLastRun(new Date().toISOString().slice(0, 10));
      setSelected([]);
      const skippedNote = skipped.length ? ` (${skipped.length} disabled subscription(s) skipped)` : '';
      if (res.errors?.length) {
        toast.error(`Completed with ${res.errors.length} error(s): ${res.errors[0]}`);
      } else {
        toast.success(`Analyzed ${res.data.length} resource group(s) across ${scanned} subscription(s)${skippedNote}`);
      }
    } catch (err: any) {
      toast.error('Analysis failed: ' + err.message);
    } finally {
      setIsAnalyzing(false);
    }
  }, [subs, checkedSubs, days, includeCost]);

  const applyTags = useCallback(async (operation: 'Merge' | 'Delete') => {
    if (selected.length === 0) { toast.error('Select resource groups in the table first'); return; }
    if (!tagName.trim()) { toast.error('Enter a tag name'); return; }
    if (operation === 'Merge' && !tagValue.trim()) { toast.error('Enter a tag value'); return; }

    setIsTagging(true);
    try {
      const res = await governanceApi.tags({
        targets: selected.map(r => ({ subscriptionId: r.SubscriptionId, resourceGroupName: r.ResourceGroupName })),
        tags: { [tagName.trim()]: tagValue.trim() },
        operation,
      });
      if (res.success) {
        toast.success(`${operation === 'Merge' ? 'Tagged' : 'Tag removed from'} ${res.applied} resource group(s)`);
      } else {
        toast.error(`${res.applied} succeeded, ${res.failed} failed — ${res.results.find((r: any) => !r.success)?.error || ''}`);
      }
      // reflect the change locally without a full re-analysis
      setRows(prev => prev.map(row => {
        if (!selected.some(s => s.SubscriptionId === row.SubscriptionId && s.ResourceGroupName === row.ResourceGroupName)) return row;
        const tags = new Map<string, string>(
          String(row.Tags || '').split(';').filter(Boolean).map((t: string) => {
            const i = t.indexOf('=');
            return [t.slice(0, i), t.slice(i + 1)] as [string, string];
          }),
        );
        if (operation === 'Merge') tags.set(tagName.trim(), tagValue.trim());
        else tags.delete(tagName.trim());
        return { ...row, Tags: [...tags.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(';') };
      }));
    } catch (err: any) {
      toast.error('Tag operation failed: ' + err.message);
    } finally {
      setIsTagging(false);
    }
  }, [selected, tagName, tagValue]);

  const checkedCount = useMemo(() => subs.filter(s => checkedSubs[s.subscriptionId]).length, [subs, checkedSubs]);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-8 py-6 border-b bg-white space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <ShieldCheck size={22} className="text-az-600" /> RG Governance
            </h2>
            <p className="text-gray-400 text-sm mt-1">
              Resource group inventory with potential owners (Activity Log) and cost — plus bulk tagging.
              {lastRun && <span className="ml-2 text-gray-300">Last analysis: {lastRun}</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowPractices(v => !v)} className="az-btn-outline">
              <BookOpen size={14} /> Best Practices
            </button>
            <button
              onClick={analyze}
              disabled={isAnalyzing}
              className="az-btn-primary px-5 py-2.5"
            >
              {isAnalyzing ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
              {isAnalyzing ? 'Analyzing…' : 'Analyze'}
            </button>
          </div>
        </div>

        {/* Best practices panel */}
        {showPractices && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {BEST_PRACTICES.map(bp => (
              <div key={bp.title} className="az-card p-5 border-l-4 border-az-400 bg-az-50">
                <h4 className="font-semibold text-az-900 text-sm mb-1.5">{bp.title}</h4>
                <p className="text-xs text-az-800 mb-2">{bp.intro}</p>
                <ul className="space-y-1.5">
                  {bp.points.map(([head, body]) => (
                    <li key={head} className="text-xs text-az-700 leading-relaxed">
                      <strong className="text-az-900">{head}:</strong> {body}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {/* Parameters row */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            <button onClick={() => subs.length ? setSubsOpen(v => !v) : loadSubscriptions()} className="az-btn-outline">
              {subsLoading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
              {subs.length ? `Subscriptions: ${checkedCount}/${subs.length}` : 'Load subscriptions'}
              {subs.length > 0 && <ChevronDown size={13} className={subsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />}
            </button>
            {subsOpen && subs.length > 0 && (
              <div className="absolute left-0 top-10 w-80 bg-white rounded-xl shadow-xl border border-gray-100 z-40">
                <div className="px-3 py-2 border-b border-gray-50">
                  <div className="flex items-center gap-2 border rounded-lg px-2 py-1.5 mb-2">
                    <Search size={12} className="text-gray-400" />
                    <input
                      className="flex-1 text-xs outline-none"
                      placeholder="Search subscriptions…"
                      value={subSearch}
                      onChange={e => setSubSearch(e.target.value)}
                      autoFocus
                    />
                    {subSearch && (
                      <button onClick={() => setSubSearch('')} className="text-gray-300 hover:text-gray-500"><X size={12} /></button>
                    )}
                  </div>
                  <div className="flex gap-3 text-xs">
                    <button className="text-az-600 hover:underline" onClick={() => setCheckedSubs(Object.fromEntries(subs.map(s => [s.subscriptionId, true])))}>Select all</button>
                    <button className="text-gray-400 hover:underline" onClick={() => setCheckedSubs({})}>Clear</button>
                    <button className="ml-auto text-gray-400 hover:underline" onClick={() => loadSubscriptions(true)}>Refresh</button>
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {subs
                    .filter(s => {
                      const q = subSearch.toLowerCase();
                      return !q || s.displayName.toLowerCase().includes(q) || s.subscriptionId.includes(q);
                    })
                    .map(s => (
                      <label key={s.subscriptionId} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                        <input type="checkbox" className="rounded accent-az-600"
                          checked={!!checkedSubs[s.subscriptionId]}
                          onChange={() => setCheckedSubs(prev => ({ ...prev, [s.subscriptionId]: !prev[s.subscriptionId] }))} />
                        <span className={`text-xs truncate flex-1 ${isScannableState(s.state) ? "text-gray-700" : "text-gray-400 line-through"}`}>{s.displayName}</span>
                        <span className={`text-[9px] px-1.5 rounded-full ${subscriptionStateClass(s.state)}`}>{s.state}</span>
                      </label>
                    ))}
                </div>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-600">
            Activity log days
            <input type="number" min={1} max={90} value={days}
              onChange={e => setDays(Math.min(90, Math.max(1, Number(e.target.value) || 90)))}
              className="az-input w-20 py-1.5" />
          </label>

          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" checked={includeCost} onChange={e => setIncludeCost(e.target.checked)} className="rounded accent-az-600" />
            Include cost
          </label>

          <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-sm border rounded-xl px-3 py-1.5 ml-auto">
            <Search size={13} className="text-gray-400" />
            <input
              placeholder="Filter table…"
              value={filterText}
              onChange={e => { setFilterText(e.target.value); gridRef.current?.api?.setGridOption('quickFilterText', e.target.value); }}
              className="flex-1 text-sm outline-none"
            />
          </div>
        </div>

        {/* Tagging toolbar */}
        <div className="flex flex-wrap items-center gap-3 bg-az-50 border border-az-100 rounded-xl px-4 py-3">
          <Tag size={15} className="text-az-600" />
          <span className="text-sm text-az-800 font-medium">
            {selected.length > 0 ? `${selected.length} selected` : 'Select rows to tag'}
          </span>
          <input className="az-input w-40 py-1.5" type="text" placeholder="Tag name"
            value={tagName} onChange={e => setTagName(e.target.value)} />
          <input className="az-input w-40 py-1.5" type="text" placeholder="Tag value"
            value={tagValue} onChange={e => setTagValue(e.target.value)} />
          <button onClick={() => applyTags('Merge')} disabled={isTagging || selected.length === 0} className="az-btn-primary py-1.5">
            {isTagging ? <Loader2 size={13} className="animate-spin" /> : <Tag size={13} />}
            Apply tag
          </button>
          <button onClick={() => applyTags('Delete')} disabled={isTagging || selected.length === 0}
            className="az-btn-outline py-1.5 text-red-600 border-red-200 hover:border-red-400">
            <Trash2 size={13} />
            Remove tag
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 p-6 min-h-0">
        {rows.length === 0 ? (
          <div className="az-card p-10 text-center">
            <ShieldCheck size={32} className="text-az-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">No analysis data yet.</p>
            <p className="text-gray-400 text-xs mt-1">Load subscriptions, choose parameters and press Analyze.</p>
          </div>
        ) : (
          <div className="ag-theme-alpine w-full h-full rounded-xl overflow-hidden border">
            <AgGridReact
              ref={gridRef}
              theme="legacy"
              rowData={rows}
              columnDefs={COLUMNS}
              defaultColDef={{ sortable: true, filter: true, resizable: true, floatingFilter: true }}
              rowSelection={{ mode: 'multiRow' }}
              onSelectionChanged={e => setSelected(e.api.getSelectedRows())}
              pagination paginationPageSize={100}
              animateRows enableCellTextSelection
            />
          </div>
        )}
      </div>
    </div>
  );
}

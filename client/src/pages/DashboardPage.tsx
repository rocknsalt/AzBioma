import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle, XCircle, RefreshCw, CloudCog,
  TrendingUp, AlertTriangle, Database, Users,
} from 'lucide-react';
import { healthApi, settingsApi, azscriptsApi, kqlApi, dashboardApi } from '../services/api';
import { useKqlStore } from '../stores/useStore';
import PieChart, { type PieSlice } from '../components/PieChart';
import TrendChart, { type TrendPoint, type TrendSeries } from '../components/TrendChart';
import ReportHistoryChart, { type ReportHistory } from '../components/ReportHistoryChart';
import type { DashboardBar } from '../types';

/** True while the viewport is at least `px` wide (Tailwind's xl is 1280). */
function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

const TOTAL_SERIES: TrendSeries[] = [
  { key: 'az',   label: 'Az',   color: '#238c87' },
  { key: 'kql',  label: 'KQL',  color: '#fb923c' },
  { key: 'm365', label: 'M365', color: '#818cf8' },
];

export default function DashboardPage() {
  const navigate = useNavigate();
  const isXl = useMinWidth(1280);
  const [serverStatus, setServerStatus]         = useState<'checking' | 'online' | 'offline'>('checking');
  const [connStatus, setConnStatus]             = useState<'checking' | 'configured' | 'not_configured'>('checking');
  const [dashBars, setDashBars]                 = useState<DashboardBar[]>([]);
  const [barsLoading, setBarsLoading]           = useState(false);
  const [pieSummary, setPieSummary]             = useState<PieSlice[]>([]);
  const [runTotals, setRunTotals]               = useState<Array<{ runDate: string; azTotal: number; kqlTotal: number; m365Total: number }>>([]);
  const [reportHistory, setReportHistory]       = useState<Record<'kql' | 'm365' | 'az' | 'azgov', ReportHistory[]>>({ kql: [], m365: [], az: [], azgov: [] });

  const { setCategories } = useKqlStore();

  const loadDashboardData = useCallback(() => {
    setBarsLoading(true);
    azscriptsApi.dashboardBars()
      .then(bars => {
        setDashBars(bars);
        // Build pie from aggregated data: distribution by inactive count per script
        const slices: PieSlice[] = bars
          .filter(b => b.inactive > 0)
          .sort((a, b) => b.inactive - a.inactive)
          .slice(0, 8)
          .map(b => ({
            label: b.scriptName.replace(/^Az-Report-/i, '').replace('.ps1', '').replace(/-/g, ' '),
            value: b.inactive,
          }));
        setPieSummary(slices);
      })
      .catch(() => {})
      .finally(() => setBarsLoading(false));

    azscriptsApi.runTotals()
      .then(setRunTotals)
      .catch(() => {});

    dashboardApi.reportHistory()
      .then(setReportHistory)
      .catch(() => {});
  }, []);

  useEffect(() => {
    healthApi.check()
      .then(() => setServerStatus('online'))
      .catch(() => setServerStatus('offline'));

    settingsApi.get()
      // Same rule as the tenant switcher: IDs plus at least one usable credential.
      .then(s => setConnStatus(
        s.tenantId && s.clientId && (s.clientSecret || s.certificatePath || s.certificateThumbprint)
          ? 'configured' : 'not_configured'))
      .catch(() => setConnStatus('not_configured'));

    kqlApi.all().then(setCategories).catch(() => {});

    loadDashboardData();
  }, [loadDashboardData, setCategories]);

  // KQL pie chart: findings per category, from the latest persisted runs
  const kqlSlices: PieSlice[] = Object.entries(
    dashBars
      .filter(b => b.scriptType === 'kql' && b.total > 0)
      .reduce<Record<string, number>>((acc, b) => {
        acc[b.category] = (acc[b.category] || 0) + b.total;
        return acc;
      }, {}),
  ).map(([label, value]) => ({ label, value }));

  // M365 pie chart: findings per category, from the latest persisted runs
  const m365Slices: PieSlice[] = Object.entries(
    dashBars
      .filter(b => b.scriptType === 'm365' && b.total > 0)
      .reduce<Record<string, number>>((acc, b) => {
        acc[b.category] = (acc[b.category] || 0) + b.total;
        return acc;
      }, {}),
  ).map(([label, value]) => ({ label, value }));

  // History charts
  const totalsPoints: TrendPoint[] = runTotals.map(r => ({
    runDate: r.runDate,
    values: { az: r.azTotal, kql: r.kqlTotal, m365: r.m365Total },
  }));

  // Stats
  const totalResources = dashBars.reduce((s, b) => s + b.total, 0);
  const totalInactive  = dashBars.reduce((s, b) => s + b.inactive, 0);
  const scriptsWithData = dashBars.length;
  const m365Findings = dashBars.filter(b => b.scriptType === 'm365').reduce((s, b) => s + b.total, 0);

  return (
    <div className="p-8 space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <CloudCog size={26} className="text-az-600" />
            Dashboard
          </h1>
          <p className="text-gray-400 text-sm mt-1">Azure FinOps overview based on latest assessment data</p>
        </div>
        <button
          onClick={loadDashboardData}
          disabled={barsLoading}
          className="az-btn-outline"
        >
          <RefreshCw size={14} className={barsLoading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Status pills */}
      <div className="flex flex-wrap gap-3">
        <StatusPill
          icon={serverStatus === 'online' ? CheckCircle : serverStatus === 'offline' ? XCircle : null}
          status={serverStatus}
          label="Server"
          ok={serverStatus === 'online'}
        />
        <StatusPill
          icon={connStatus === 'configured' ? CheckCircle : XCircle}
          status={connStatus === 'configured' ? 'configured' : connStatus === 'not_configured' ? 'not_configured' : 'checking'}
          label="Service Principal"
          ok={connStatus === 'configured'}
          onFix={() => navigate('/settings')}
        />
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard icon={Database} label="Resources Discovered" value={totalResources} color="az" />
        <KpiCard icon={AlertTriangle} label="Inactive / Flagged" value={totalInactive} color="red" />
        <KpiCard icon={Users} label="M365 Findings" value={m365Findings} color="az" />
        <KpiCard icon={TrendingUp} label="Scripts with Data" value={scriptsWithData} color="az" />
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        <PieChart
          title="Inactive Resources by Script"
          subtitle="Based on latest Az assessment runs"
          slices={pieSummary}
          emptyMessage="Run Az PowerShell assessments to see data"
        />

        <PieChart
          title="KQL Findings by Category"
          subtitle="Based on latest persisted KQL runs"
          slices={kqlSlices}
          emptyMessage="Run KQL assessments to see data"
        />

        <PieChart
          title="M365 Findings by Category"
          subtitle="Based on latest persisted M365 runs"
          slices={m365Slices}
          emptyMessage="Run M365 assessments to see data"
        />
      </div>

      {/* History */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="xl:col-span-2">
          <TrendChart
            title="Total Items History"
            subtitle="Items per assessment type and run date (last 20 runs)"
            series={TOTAL_SERIES}
            points={totalsPoints}
            wide={isXl}
            emptyMessage="Run assessments to build up history"
          />
        </div>

        <ReportHistoryChart
          title="KQL Assessment History"
          subtitle="Pick up to three queries — items found per run"
          storageKey="azbioma.history.kql"
          reports={reportHistory.kql}
          labelOf={n => n.replace(/\.kql$/i, '').replace(/-/g, ' ')}
          emptyMessage="Run KQL assessments to build up history"
        />
        <ReportHistoryChart
          title="M365 Assessment History"
          subtitle="Pick up to three reports — items found per run"
          storageKey="azbioma.history.m365"
          reports={reportHistory.m365}
          labelOf={n => n.replace(/\.ps1$/i, '').replace(/-/g, ' ')}
          emptyMessage="Run M365 assessments to build up history"
        />
        <ReportHistoryChart
          title="Az Assessment History"
          subtitle="Pick up to three scripts — items found per run"
          storageKey="azbioma.history.az"
          reports={reportHistory.az}
          labelOf={n => n.replace(/^Az-Report-/i, '').replace(/\.ps1$/i, '').replace(/-/g, ' ')}
          emptyMessage="Run Az assessments to build up history"
        />
        <ReportHistoryChart
          title="Az Governance History"
          subtitle="Pick up to three reports — findings per run"
          storageKey="azbioma.history.azgov"
          reports={reportHistory.azgov}
          labelOf={n => n.replace(/\.kql$/i, '').replace(/-/g, ' ')}
          emptyMessage="Run Az Governance reports to build up history"
        />
      </div>

    </div>
  );
}

function StatusPill({
  icon: Icon,
  status,
  label,
  ok,
  onFix,
}: {
  icon: any;
  status: string;
  label: string;
  ok: boolean;
  onFix?: () => void;
}) {
  const isChecking = status === 'checking';
  return (
    <div className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm ${
      isChecking ? 'bg-white border-gray-200' :
      ok ? 'bg-az-50 border-az-200' : 'bg-red-50 border-red-200'
    }`}>
      {isChecking ? (
        <div className="w-4 h-4 border-2 border-gray-300 border-t-az-500 rounded-full animate-spin" />
      ) : Icon ? (
        <Icon size={16} className={ok ? 'text-az-600' : 'text-red-500'} />
      ) : null}
      <span className={isChecking ? 'text-gray-500' : ok ? 'text-az-700' : 'text-red-700'}>
        {label}: <strong>{isChecking ? '...' : ok ? 'OK' : 'Not configured'}</strong>
      </span>
      {!ok && !isChecking && onFix && (
        <button onClick={onFix} className="text-az-600 underline text-xs ml-1">Configure</button>
      )}
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, color }: { icon: any; label: string; value: number; color: 'az' | 'red' }) {
  return (
    <div className="az-card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-gray-500 mb-1">{label}</p>
          <p className="text-3xl font-bold text-gray-900">{value.toLocaleString()}</p>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
          color === 'az' ? 'bg-az-100' : 'bg-red-100'
        }`}>
          <Icon size={20} className={color === 'az' ? 'text-az-600' : 'text-red-500'} />
        </div>
      </div>
    </div>
  );
}

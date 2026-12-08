import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import TrendChart, { type TrendPoint, type TrendSeries } from './TrendChart';

export interface ReportHistory {
  name: string;
  category: string;
  /** Items found by the latest run. */
  current: number;
  lastRunDate: string;
  history: Array<{ runDate: string; count: number }>;
}

const SLOT_COLORS = ['#238c87', '#fb923c', '#818cf8'];
const SLOTS = SLOT_COLORS.length;

// The choice is remembered in the browser, per chart. Names that no longer exist
// (a script was removed or renamed) are simply ignored.
function loadChoice(key: string): string[] | null {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.map(String).slice(0, SLOTS) : null;
  } catch { return null; }
}

function saveChoice(key: string, choice: string[]) {
  try { localStorage.setItem(key, JSON.stringify(choice)); } catch { /* storage unavailable */ }
}

/**
 * History chart for up to three reports of one assessment type. Each slot is a
 * drop-down listing every report with the number of items its latest run found,
 * e.g. "Public Network Access Enabled (11)".
 */
export default function ReportHistoryChart({
  title, subtitle, storageKey, reports, labelOf, emptyMessage,
}: {
  title: string;
  subtitle?: string;
  storageKey: string;
  reports: ReportHistory[];
  labelOf: (name: string) => string;
  emptyMessage: string;
}) {
  const [choice, setChoice] = useState<string[] | null>(() => loadChoice(storageKey));

  const byName = useMemo(() => new Map(reports.map(r => [r.name, r])), [reports]);

  // Until the user picks something: the three reports with the most findings now.
  const selected: string[] = useMemo(() => {
    if (choice) return Array.from({ length: SLOTS }, (_, i) => (choice[i] && byName.has(choice[i]) ? choice[i] : ''));
    const top = [...reports].sort((a, b) => b.current - a.current || a.name.localeCompare(b.name)).slice(0, SLOTS).map(r => r.name);
    return Array.from({ length: SLOTS }, (_, i) => top[i] || '');
  }, [choice, reports, byName]);

  const pick = (slot: number, name: string) => {
    const next = [...selected];
    next[slot] = name;
    setChoice(next);
    saveChoice(storageKey, next);
  };

  const chosen = selected.map((name, slot) => ({ name, slot })).filter(s => s.name);

  const series: TrendSeries[] = chosen.map(({ name, slot }) => ({ key: name, label: labelOf(name), color: SLOT_COLORS[slot] }));

  const points: TrendPoint[] = useMemo(() => {
    const picked = chosen.map(c => byName.get(c.name)!).filter(Boolean);
    const dates = [...new Set(picked.flatMap(r => r.history.map(h => h.runDate)))].sort();
    return dates.map(d => ({
      runDate: d,
      values: Object.fromEntries(picked.map(r => [r.name, r.history.find(h => h.runDate === d)?.count])),
    }));
  }, [chosen.map(c => c.name).join('|'), byName]);

  // Group the options by category when there is more than one.
  const categories = [...new Set(reports.map(r => r.category))].sort();
  const sorted = (list: ReportHistory[]) => [...list].sort((a, b) => labelOf(a.name).localeCompare(labelOf(b.name)));
  const optionFor = (r: ReportHistory, slot: number) => (
    <option key={r.name} value={r.name} disabled={selected.some((s, i) => i !== slot && s === r.name)}>
      {labelOf(r.name)} ({r.current})
    </option>
  );

  const controls = reports.length === 0 ? null : (
    <div className="space-y-1.5">
      {selected.map((value, slot) => (
        <div key={slot} className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: SLOT_COLORS[slot] }} />
          <div className="relative flex-1 min-w-0">
            <select
              value={value}
              onChange={e => pick(slot, e.target.value)}
              aria-label={`${title}, report ${slot + 1}`}
              className="appearance-none w-full border border-gray-200 rounded-lg pl-2.5 pr-7 py-1 text-xs text-gray-700 bg-white hover:border-az-300 focus:outline-none focus:border-az-400 cursor-pointer truncate"
            >
              <option value="">— none —</option>
              {categories.length > 1
                ? categories.map(cat => (
                    <optgroup key={cat} label={cat}>
                      {sorted(reports.filter(r => r.category === cat)).map(r => optionFor(r, slot))}
                    </optgroup>
                  ))
                : sorted(reports).map(r => optionFor(r, slot))}
            </select>
            <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <TrendChart
      title={title}
      subtitle={subtitle}
      series={series}
      points={points}
      controls={controls}
      showLegend={false}
      emptyMessage={reports.length === 0 ? emptyMessage : 'Select a report above to see its history'}
    />
  );
}

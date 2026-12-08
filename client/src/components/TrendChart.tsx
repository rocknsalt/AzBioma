import type { ReactNode } from 'react';

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
}

export interface TrendPoint {
  runDate: string;
  /** Value per series key. A missing key means "not measured on this date" (no point, line skips it). */
  values: Record<string, number | undefined>;
}

/**
 * Multi-line SVG trend chart over run dates. Dependency-free, like the app's
 * other charts.
 */
export default function TrendChart({
  title,
  subtitle,
  series,
  points,
  emptyMessage,
  controls,
  wide = false,
  showLegend = true,
}: {
  title: string;
  subtitle?: string;
  series: TrendSeries[];
  points: TrendPoint[];
  emptyMessage?: string;
  /** Rendered between the header and the plot (e.g. report selectors). */
  controls?: ReactNode;
  /** Plot drawn for a full-width card instead of a half-width one. */
  wide?: boolean;
  /** Hide when the controls already identify each line (colored dots next to selectors). */
  showLegend?: boolean;
}) {
  const W = wide ? 1100 : 520, H = 180, PAD_L = 40, PAD_R = 12, PAD_T = 12, PAD_B = 28;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;

  const allValues = points.flatMap(p => series.map(s => p.values[s.key]).filter((v): v is number => typeof v === 'number'));
  const max = Math.max(1, ...allValues);
  const x = (i: number) => PAD_L + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD_T + innerH - (v / max) * innerH;

  // One path per series through the dates it was actually measured on. Runs are
  // often partial (only some sections run on a given day), so dates without a
  // value are skipped over rather than drawn as zero or as a break in the line.
  const pathFor = (key: string) => {
    let d = '';
    points.forEach((p, i) => {
      const v = p.values[key];
      if (typeof v !== 'number') return;
      d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
    });
    return d.trim();
  };

  const gridLines = [0, 0.5, 1].map(f => ({ y: PAD_T + innerH - f * innerH, v: Math.round(f * max) }));
  const hasData = points.length > 0 && series.length > 0 && allValues.length > 0;

  return (
    <div className="az-card p-5">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h3 className="font-semibold text-gray-900 text-sm">{title}</h3>
          {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
        </div>
        {showLegend && <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs">
          {series.map(s => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block rounded" style={{ backgroundColor: s.color }} /> {s.label}
            </span>
          ))}
        </div>}
      </div>

      {controls && <div className="mt-3 mb-1">{controls}</div>}

      {!hasData ? (
        <div className="h-40 flex items-center justify-center text-sm text-gray-400">
          {emptyMessage || 'No run history yet'}
        </div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full mt-2">
          {gridLines.map(g => (
            <g key={g.y}>
              <line x1={PAD_L} y1={g.y} x2={W - PAD_R} y2={g.y} stroke="#f1f5f9" strokeWidth={1} />
              <text x={PAD_L - 6} y={g.y + 3.5} textAnchor="end" fontSize={9} fill="#9ca3af">{g.v}</text>
            </g>
          ))}

          {series.map(s => (
            <path key={s.key} d={pathFor(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
          ))}

          {points.map((p, i) => (
            <g key={p.runDate}>
              {series.map(s => {
                const v = p.values[s.key];
                if (typeof v !== 'number') return null;
                return (
                  <circle key={s.key} cx={x(i)} cy={y(v)} r={2.5} fill={s.color}>
                    <title>{`${p.runDate} — ${s.label}: ${v}`}</title>
                  </circle>
                );
              })}
            </g>
          ))}

          {points.map((p, i) => {
            // label first, last, and roughly every fifth date to avoid crowding
            const show = i === 0 || i === points.length - 1 || i % Math.max(1, Math.ceil(points.length / 5)) === 0;
            if (!show) return null;
            return (
              <text key={`t-${p.runDate}`} x={x(i)} y={H - 8} textAnchor="middle" fontSize={8.5} fill="#9ca3af">
                {p.runDate.slice(5)}
              </text>
            );
          })}
        </svg>
      )}
    </div>
  );
}

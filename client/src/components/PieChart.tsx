import { useMemo } from 'react';

export interface PieSlice {
  label: string;
  value: number;
}

interface Props {
  title: string;
  subtitle?: string;
  slices: PieSlice[];
  valueFormatter?: (v: number) => string;
  emptyMessage?: string;
}

const PALETTE = [
  '#0d9488', '#14b8a6', '#2dd4bf', '#5eead4',
  '#0f766e', '#115e59', '#99f6e4', '#ccfbf1',
];

export default function PieChart({ title, subtitle, slices, valueFormatter, emptyMessage }: Props) {
  const total = useMemo(() => slices.reduce((s, p) => s + p.value, 0), [slices]);

  const segments = useMemo(() => {
    if (!total) return [];
    let cumulAngle = -90;
    return slices.map((s, i) => {
      const fraction = s.value / total;
      const startAngle = cumulAngle;
      cumulAngle += fraction * 360;
      return { ...s, fraction, startAngle, endAngle: cumulAngle, color: PALETTE[i % PALETTE.length] };
    });
  }, [slices, total]);

  function polarToXY(angle: number, r: number) {
    const rad = (angle * Math.PI) / 180;
    return { x: 50 + r * Math.cos(rad), y: 50 + r * Math.sin(rad) };
  }

  function arcPath(start: number, end: number, outerR: number, innerR: number) {
    if (end - start >= 360) {
      return [
        `M ${50 + outerR} 50`,
        `A ${outerR} ${outerR} 0 1 1 ${50 - outerR} 50`,
        `A ${outerR} ${outerR} 0 1 1 ${50 + outerR} 50`,
        `M ${50 + innerR} 50`,
        `A ${innerR} ${innerR} 0 1 0 ${50 - innerR} 50`,
        `A ${innerR} ${innerR} 0 1 0 ${50 + innerR} 50`,
        'Z',
      ].join(' ');
    }
    const large = end - start > 180 ? 1 : 0;
    const s1 = polarToXY(start, outerR);
    const e1 = polarToXY(end, outerR);
    const s2 = polarToXY(end, innerR);
    const e2 = polarToXY(start, innerR);
    return [
      `M ${s1.x} ${s1.y}`,
      `A ${outerR} ${outerR} 0 ${large} 1 ${e1.x} ${e1.y}`,
      `L ${s2.x} ${s2.y}`,
      `A ${innerR} ${innerR} 0 ${large} 0 ${e2.x} ${e2.y}`,
      'Z',
    ].join(' ');
  }

  const fmt = valueFormatter || ((v: number) => v.toLocaleString());

  return (
    <div className="az-card p-5 flex flex-col gap-3">
      <div>
        <h3 className="font-semibold text-gray-800 text-sm">{title}</h3>
        {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
      </div>

      {slices.length === 0 ? (
        <div className="flex items-center justify-center h-40 text-center">
          <p className="text-sm text-gray-400 px-4">{emptyMessage || 'No data'}</p>
        </div>
      ) : (
        <div className="flex gap-4 items-start">
          <svg viewBox="0 0 100 100" className="w-28 h-28 flex-shrink-0">
            {segments.map((seg, i) => (
              <path
                key={i}
                d={arcPath(seg.startAngle, seg.endAngle, 46, 28)}
                fill={seg.color}
                stroke="#fff"
                strokeWidth="0.8"
              />
            ))}
            <text x="50" y="47" textAnchor="middle" fontSize="8" fill="#374151" fontWeight="600">
              {slices.length}
            </text>
            <text x="50" y="56" textAnchor="middle" fontSize="5" fill="#9ca3af">
              items
            </text>
          </svg>

          <div className="flex-1 min-w-0 space-y-1.5">
            {segments.map((seg, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: seg.color }} />
                <span className="text-xs text-gray-600 truncate flex-1">{seg.label}</span>
                <span className="text-xs font-medium text-gray-800 flex-shrink-0">{fmt(seg.value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

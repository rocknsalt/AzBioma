// Friendly schedule <-> cron conversion for the Autorun scheduler.
// Supports the common cases; anything else falls back to "custom".

export type Frequency = 'hourly' | 'daily' | 'weekly' | 'monthly' | 'custom';

export interface FriendlySchedule {
  frequency: Frequency;
  minute: number;       // 0-59
  hour: number;         // 0-23
  weekday: number;      // 0-6 (0 = Sunday)
  dayOfMonth: number;   // 1-31
  everyHours: number;   // for hourly: run every N hours
}

export const WEEKDAYS = [
  { value: 0, label: 'Sun', long: 'Sunday' },
  { value: 1, label: 'Mon', long: 'Monday' },
  { value: 2, label: 'Tue', long: 'Tuesday' },
  { value: 3, label: 'Wed', long: 'Wednesday' },
  { value: 4, label: 'Thu', long: 'Thursday' },
  { value: 5, label: 'Fri', long: 'Friday' },
  { value: 6, label: 'Sat', long: 'Saturday' },
];

export const defaultFriendly: FriendlySchedule = {
  frequency: 'weekly',
  minute: 0,
  hour: 6,
  weekday: 1,
  dayOfMonth: 1,
  everyHours: 6,
};

export function friendlyToCron(s: FriendlySchedule): string {
  const m = clamp(s.minute, 0, 59);
  const h = clamp(s.hour, 0, 23);
  switch (s.frequency) {
    case 'hourly':
      return `${m} */${clamp(s.everyHours, 1, 23)} * * *`;
    case 'daily':
      return `${m} ${h} * * *`;
    case 'weekly':
      return `${m} ${h} * * ${clamp(s.weekday, 0, 6)}`;
    case 'monthly':
      return `${m} ${h} ${clamp(s.dayOfMonth, 1, 31)} * *`;
    default:
      return `${m} ${h} * * *`;
  }
}

// Best-effort parse of a cron string back into a friendly schedule.
// Returns frequency 'custom' if it doesn't match a known simple shape.
export function cronToFriendly(cron: string): FriendlySchedule {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return { ...defaultFriendly, frequency: 'custom' };

  const [min, hr, dom, mon, dow] = parts;
  const m = parseInt(min, 10);
  const base = { ...defaultFriendly };

  if (mon !== '*') return { ...base, frequency: 'custom' };

  // hourly: "M */N * * *"
  if (/^\*\/\d+$/.test(hr) && dom === '*' && dow === '*' && !isNaN(m)) {
    return { ...base, frequency: 'hourly', minute: m, everyHours: parseInt(hr.slice(2), 10) };
  }

  const h = parseInt(hr, 10);
  if (isNaN(m) || isNaN(h)) return { ...base, frequency: 'custom' };

  // weekly: "M H * * W"
  if (dom === '*' && dow !== '*' && /^\d+$/.test(dow)) {
    return { ...base, frequency: 'weekly', minute: m, hour: h, weekday: parseInt(dow, 10) };
  }
  // monthly: "M H D * *"
  if (dow === '*' && dom !== '*' && /^\d+$/.test(dom)) {
    return { ...base, frequency: 'monthly', minute: m, hour: h, dayOfMonth: parseInt(dom, 10) };
  }
  // daily: "M H * * *"
  if (dom === '*' && dow === '*') {
    return { ...base, frequency: 'daily', minute: m, hour: h };
  }

  return { ...base, frequency: 'custom' };
}

// Human-readable summary of a friendly schedule.
export function describeSchedule(s: FriendlySchedule, cron: string): string {
  const t = `${pad(s.hour)}:${pad(s.minute)}`;
  switch (s.frequency) {
    case 'hourly':
      return `Every ${s.everyHours} hour${s.everyHours > 1 ? 's' : ''} (at minute ${s.minute})`;
    case 'daily':
      return `Every day at ${t}`;
    case 'weekly':
      return `Every ${WEEKDAYS[s.weekday]?.long ?? '—'} at ${t}`;
    case 'monthly':
      return `On day ${s.dayOfMonth} of every month at ${t}`;
    default:
      return `Custom cron: ${cron}`;
  }
}

function clamp(n: number, lo: number, hi: number): number {
  if (isNaN(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

// Deterministic randomness: the same seed always produces the same tenant, so re-seeding gives identical data.

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export class Rng {
  private a: number;
  constructor(seed: number | string) { this.a = typeof seed === 'string' ? hashString(seed) : seed >>> 0; }

  /** mulberry32 */
  next(): number {
    this.a = (this.a + 0x6D2B79F5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(min: number, max: number): number { return Math.floor(this.next() * (max - min + 1)) + min; }
  float(min: number, max: number, dp = 1): number { return Number((min + this.next() * (max - min)).toFixed(dp)); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }

  weighted<T>(items: ReadonlyArray<readonly [T, number]>): T {
    const total = items.reduce((s, [, w]) => s + w, 0);
    let r = this.next() * total;
    for (const [v, w] of items) { r -= w; if (r <= 0) return v; }
    return items[items.length - 1][0];
  }

  shuffle<T>(arr: readonly T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  sample<T>(arr: readonly T[], n: number): T[] { return this.shuffle(arr).slice(0, n); }

  hex(len: number): string { let s = ''; while (s.length < len) s += Math.floor(this.next() * 16).toString(16); return s; }

  /** Random version-4 shaped GUID. */
  guid(): string {
    const h = this.hex(32);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[Math.floor(this.next() * 4)]}${h.slice(17, 20)}-${h.slice(20, 32)}`;
  }
}

/** A generator whose output depends only on the given key parts (stable per entity and per week). */
export const rngFor = (...parts: Array<string | number>) => new Rng(parts.join('|'));

// ─── Dates ────────────────────────────────────────────────────────────────────

export const DAY = 86_400_000;
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const daysBetween = (later: Date, earlier: Date) => Math.floor((later.getTime() - earlier.getTime()) / DAY);

/** dd.MM.yyyy, the format several M365 scripts emit. */
export const dmy = (d: Date) => `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;

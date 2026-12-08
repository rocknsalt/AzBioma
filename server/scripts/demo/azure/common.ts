import { Rng, rngFor, addDays } from '../rng';
import type { Rg, World } from '../world';

export interface Ctx { world: World; weeks: number }

/** Existence window in run-week indices: present when from <= week < to (to = null: still there). */
export interface Life { from: number; to: number | null }
export const present = (l: Life, w: number) => l.from <= w && (l.to === null || w < l.to);

/**
 * Lifecycle for a finding. Most findings are long-standing; some get cleaned up during the window and some
 * appear during it, so the dashboard trends move the way a real clean-up programme would.
 */
export function findingLife(g: Rng, weeks: number, resolvedBias = 0.22, newBias = 0.2): Life {
  const x = g.next();
  if (x < resolvedBias) return { from: 0, to: g.int(2, Math.max(2, weeks - 1)) };
  if (x < resolvedBias + newBias) return { from: g.int(1, Math.max(1, weeks - 1)), to: null };
  return { from: 0, to: null };
}
export const stable = (): Life => ({ from: 0, to: null });

export type Tags = Record<string, string>;
export const tagsOf = (rg: Rg, extra: Tags = {}): Tags => ({ ...rg.tags, ...extra });

export const armId = (rg: Rg, provider: string, type: string, name: string) =>
  `/subscriptions/${rg.sub.id}/resourceGroups/${rg.name}/providers/${provider}/${type}/${name}`;

/** Az-script rows are tagged with their subscription by the runner. */
export const azRow = (rg: Rg, row: Record<string, any>) => ({ SubscriptionName: rg.sub.name, SubscriptionId: rg.sub.id, ...row });

/** ARG returns tags as an object, or null when the resource has none. */
export const argTags = (t: Tags): Tags | null => (Object.keys(t).length ? t : null);

/** What Resource Graph's pack_all() puts in the Details column. */
export function details(ctx: Ctx, rg: Rg, type: string, name: string, extra: Record<string, any>, tags: Tags): Record<string, any> {
  const [provider, ...rest] = type.split('/');
  return {
    id: armId(rg, provider, rest.join('/'), name),
    name,
    type: type.toLowerCase(),
    tenantId: ctx.world.tenantId,
    kind: '',
    location: rg.location,
    resourceGroup: rg.name,
    subscriptionId: rg.sub.id,
    managedBy: '',
    sku: null,
    plan: null,
    properties: {},
    tags: argTags(tags),
    identity: null,
    zones: null,
    extendedLocation: null,
    ...extra,
  };
}

export function rgNamed(ctx: Ctx, name: string): Rg {
  const rg = ctx.world.rgs.find(r => r.name === name);
  if (!rg) throw new Error(`demo world has no resource group ${name}`);
  return rg;
}

/** Stable small wobble around a base value, different per entity and week. */
export function wobble(base: number, pct: number, ...key: Array<string | number>): number {
  const g = rngFor('wobble', ...key);
  return base * (1 + (g.next() * 2 - 1) * pct);
}

export const round = (n: number, dp = 1) => Number(n.toFixed(dp));
export const hexSuffix = (g: Rng, n = 8) => g.hex(n);
export const created = (ctx: Ctx, g: Rng, minDays = 40, maxDays = 900) => addDays(ctx.world.latest, -g.int(minDays, maxDays));

export interface DomainOutput { az: Record<string, any[]>; kql: Record<string, any[]> }
export type Domain = (ctx: Ctx, w: number) => DomainOutput;
export const empty = (): DomainOutput => ({ az: {}, kql: {} });

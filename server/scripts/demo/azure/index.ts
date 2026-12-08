import type { Ctx, DomainOutput } from './common';
import compute from './compute';
import web from './web';
import data from './data';
import network from './network';
import platform from './platform';

const DOMAINS = [compute, web, data, network, platform];

/** Everything the Az and KQL assessments would have produced on week `w`, keyed by script / query file name. */
export function azureRun(ctx: Ctx, w: number): DomainOutput {
  const merged: DomainOutput = { az: {}, kql: {} };
  for (const d of DOMAINS) {
    const o = d(ctx, w);
    Object.assign(merged.az, o.az);
    Object.assign(merged.kql, o.kql);
  }
  return merged;
}

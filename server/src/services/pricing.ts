import { getLatestAzRuns } from './db';
import { getCurrentTenant } from './settingsStore';

// ─── Azure Retail Prices API (https://prices.azure.com/api/retail/prices) ──────
//
// Public, unauthenticated API. We query with narrow $filter expressions, cache
// results in memory, and fall back to a static price table when a lookup fails
// (network offline, SKU naming mismatch, etc.). All prices are USD retail.

const PRICES_API = 'https://prices.azure.com/api/retail/prices';
const DEFAULT_REGION = 'westeurope';
const HOURS_PER_MONTH = 730;

const priceCache = new Map<string, number | null>(); // filter -> monthly USD (null = lookup failed)

interface RetailItem {
  retailPrice: number;
  unitOfMeasure: string;
  type: string;          // 'Consumption' | 'Reservation' | ...
  skuName: string;
  productName: string;
  meterName: string;
  isPrimaryMeterRegion?: boolean;
}

function toMonthly(item: RetailItem): number {
  const u = item.unitOfMeasure.toLowerCase();
  if (u.includes('hour')) return item.retailPrice * HOURS_PER_MONTH;
  if (u.includes('/day') || u.includes('1 day')) return item.retailPrice * 30.44;
  if (u.includes('month')) return item.retailPrice;
  return item.retailPrice; // GB-month and unknown units: treat as monthly
}

function normalizeRegion(location?: string): string {
  if (!location) return DEFAULT_REGION;
  return location.toLowerCase().replace(/\s+/g, '');
}

/**
 * Queries the retail API with the given OData $filter and returns the monthly
 * USD price of the best-matching Consumption item (cheapest non-Spot,
 * non-Low-Priority, non-Windows unless the filter itself targets Windows).
 */
async function lookupMonthlyPrice(filter: string): Promise<number | null> {
  if (priceCache.has(filter)) return priceCache.get(filter)!;

  let result: number | null = null;
  try {
    const res = await fetch(`${PRICES_API}?$filter=${encodeURIComponent(filter)}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const json: any = await res.json();
      const items: RetailItem[] = (json.Items || []).filter((i: RetailItem) =>
        i.type === 'Consumption' &&
        !/spot|low priority/i.test(i.skuName) &&
        !/windows/i.test(i.productName),
      );
      if (items.length > 0) {
        const monthlies = items.map(toMonthly).filter(v => v > 0);
        if (monthlies.length > 0) result = Math.min(...monthlies);
      }
    }
  } catch { /* offline or API error — fall through to null */ }

  priceCache.set(filter, result);
  return result;
}

// Static fallbacks (USD/month, retail, order-of-magnitude) used when the API
// lookup fails. Estimates are directional, not billing-accurate.
const FALLBACK: Record<string, number> = {
  // App Service plans
  'asp:B1': 55, 'asp:B2': 110, 'asp:B3': 220,
  'asp:S1': 73, 'asp:S2': 146, 'asp:S3': 292,
  'asp:P1v2': 85, 'asp:P2v2': 170, 'asp:P3v2': 340,
  'asp:P1v3': 124, 'asp:P2v3': 248, 'asp:P3v3': 496,
  // SQL single database DTU tiers
  'sql:Basic': 5, 'sql:S0': 15, 'sql:S1': 30, 'sql:S2': 75, 'sql:S3': 150,
  'sql:S4': 300, 'sql:P1': 465, 'sql:P2': 930, 'sql:P4': 1860,
  // VPN gateways
  'vpn:Basic': 27, 'vpn:VpnGw1': 140, 'vpn:VpnGw2': 361, 'vpn:VpnGw3': 913,
  'vpn:VpnGw1AZ': 361, 'vpn:VpnGw2AZ': 913,
  // Generic VM guess if API fails entirely (per vCPU-ish)
  'vm:default': 70,
};

const SNAPSHOT_PER_GB = 0.05;      // Standard HDD snapshot USD/GB-month
const GRS_LRS_DELTA_PER_GB = 0.02; // approx GRS minus LRS USD/GB-month
const PUBLIC_IP_MONTHLY = 3.65;    // standard static public IP

// Savings factor per Status — what fraction of monthly cost is recoverable.
const SAVINGS_FACTOR: Record<string, number> = {
  'INACTIVE': 1, 'EMPTY': 1, 'IDLE': 1, 'STALE': 1,
  'ORPHANED': 1, 'UNASSIGNED': 1,
  'OVERSIZED': 0.5, 'OVER-PROVISIONED': 0.5,
  'SCHEDULE CANDIDATE': 0.7, // 24/7 -> ~45h/week
};

async function estimateRow(row: any): Promise<{ monthly: number; savings: number } | null> {
  const status = String(row.Status ?? '').toUpperCase();
  const factor = SAVINGS_FACTOR[status] ?? 0;
  const region = normalizeRegion(row.Location);
  const type = String(row.RecordType ?? '');

  let monthly: number | null = null;

  switch (type) {
    case 'AppServicePlan': {
      const skuName: string = row.SkuName || (String(row.Sku || '').match(/\(([^)]+)\)/)?.[1] ?? '');
      if (!skuName || /^F/i.test(skuName) || /free|shared/i.test(String(row.Sku))) return null;
      monthly = await lookupMonthlyPrice(
        `serviceName eq 'Azure App Service' and armRegionName eq '${region}' and armSkuName eq '${skuName}'`,
      );
      if (monthly === null) monthly = FALLBACK[`asp:${skuName}`] ?? null;
      const workers = Number(row.Workers) || 1;
      if (monthly !== null) monthly *= workers;
      break;
    }
    case 'VirtualMachine': {
      const size = String(row.VmSize || '');
      if (!size) return null;
      if (status === 'DEALLOCATED') return { monthly: 0, savings: 0 }; // compute not billed
      monthly = await lookupMonthlyPrice(
        `serviceName eq 'Virtual Machines' and armRegionName eq '${region}' and armSkuName eq '${size}'`,
      );
      if (monthly === null) monthly = FALLBACK['vm:default'];
      break;
    }
    case 'SqlDatabase': {
      const objective = String(row.ServiceObjective || '');
      if (!objective) return null;
      monthly = await lookupMonthlyPrice(
        `serviceName eq 'SQL Database' and armRegionName eq '${region}' and skuName eq '${objective}'`,
      );
      if (monthly === null) monthly = FALLBACK[`sql:${objective}`] ?? null;
      break;
    }
    case 'VpnGateway': {
      const sku = String(row.Sku || '');
      if (!sku) return null;
      monthly = await lookupMonthlyPrice(
        `serviceName eq 'VPN Gateway' and armRegionName eq '${region}' and skuName eq '${sku}'`,
      );
      if (monthly === null) monthly = FALLBACK[`vpn:${sku}`] ?? null;
      break;
    }
    case 'Snapshot': {
      const sizeGB = Number(row.SizeGB) || 0;
      if (sizeGB <= 0) return null;
      monthly = sizeGB * SNAPSHOT_PER_GB;
      break;
    }
    case 'StorageRedundancy': {
      // Savings = redundancy delta on used capacity, only when over-redundant.
      const usedGB = Number(row.UsedCapacityGB) || 0;
      if (status !== 'OVER-REDUNDANT' || usedGB <= 0) return null;
      const delta = usedGB * GRS_LRS_DELTA_PER_GB;
      return { monthly: delta, savings: delta };
    }
    case 'PublicIP': {
      monthly = PUBLIC_IP_MONTHLY;
      break;
    }
    default:
      return null;
  }

  if (monthly === null || monthly <= 0) return null;
  return { monthly, savings: monthly * factor };
}

export interface ScriptCostEstimate {
  scriptName: string;
  monthlyCost: number;
  monthlySavings: number;
  pricedRows: number;
}

const estimateCaches = new Map<string, { data: ScriptCostEstimate[]; at: number }>();

/**
 * Walks the latest Az assessment runs in SQLite and estimates monthly retail
 * cost + recoverable savings per script. Cached for 10 minutes (row data only
 * changes when assessments run).
 */
export async function getCostEstimates(force = false): Promise<ScriptCostEstimate[]> {
  const estimateCache = estimateCaches.get(getCurrentTenant().key);
  if (!force && estimateCache && Date.now() - estimateCache.at < 10 * 60 * 1000) {
    return estimateCache.data;
  }

  const runs = getLatestAzRuns();
  const out: ScriptCostEstimate[] = [];

  for (const run of runs) {
    let cost = 0, savings = 0, priced = 0;
    for (const row of run.data) {
      try {
        const est = await estimateRow(row);
        if (est) { cost += est.monthly; savings += est.savings; priced++; }
      } catch { /* skip row */ }
    }
    out.push({
      scriptName: run.scriptName,
      monthlyCost: Math.round(cost * 100) / 100,
      monthlySavings: Math.round(savings * 100) / 100,
      pricedRows: priced,
    });
  }

  estimateCaches.set(getCurrentTenant().key, { data: out, at: Date.now() });
  return out;
}

export function clearEstimateCache(): void {
  estimateCaches.delete(getCurrentTenant().key);
}

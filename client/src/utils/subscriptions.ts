// Mirrors the server's rule (server/src/services/subscriptions.ts):
// Enabled / Warned / PastDue are live and scanned; Disabled / Deleted are skipped
// when "Skip disabled subscriptions" is on.
const SCANNABLE_STATES = new Set(['enabled', 'warned', 'pastdue']);

export function isScannableState(state: string | undefined): boolean {
  return SCANNABLE_STATES.has(String(state || '').toLowerCase());
}

export function subscriptionStateClass(state: string | undefined): string {
  const s = String(state || '').toLowerCase();
  if (s === 'enabled') return 'bg-az-50 text-az-700';
  if (s === 'warned' || s === 'pastdue') return 'bg-orange-50 text-orange-700';
  return 'bg-gray-100 text-gray-500';
}

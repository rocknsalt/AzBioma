import { AsyncLocalStorage } from 'async_hooks';

// Which tenant the current unit of work belongs to.
//
// Every HTTP request is bound to the tenant that was active when it arrived,
// and every scheduled job to the tenant it was scheduled for. Because the
// binding follows the async call chain, a long-running script started for
// tenant A keeps using A's credentials, caches and database even if the user
// switches the UI to tenant B while it runs.
//
// Deliberately import-free so settingsStore (and everything else) can depend
// on it without creating a cycle.
const storage = new AsyncLocalStorage<string>();

export function runWithTenant<T>(tenantKey: string, fn: () => T): T {
  return storage.run(tenantKey, fn);
}

/** Tenant bound to the current async context, or undefined outside any binding. */
export function getContextTenantKey(): string | undefined {
  return storage.getStore();
}

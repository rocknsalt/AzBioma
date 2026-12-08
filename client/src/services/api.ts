import type { ReportHistory } from '../components/ReportHistoryChart';
import type {
  EntraSnapshot, EntraSettingsResult, EntraRunStatus, EntraEntrySummary, EntraHistoryPoint,
  EntraSchema, EntraScopeConfig,
} from '../types';

import { IS_DEMO, DemoDisabledError } from '../demo/demoMode';

const BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  // Static demo build: answer from bundled files, never from a server. (Loaded lazily so normal builds don't carry it.)
  if (IS_DEMO) return (await import('../demo/demoApi')).demoRequest<T>(path, options);

  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  const contentType = res.headers.get('content-type');
  if (contentType?.includes('text/csv') || contentType?.includes('spreadsheetml')) {
    return res.blob() as any;
  }

  return res.json();
}

export interface TenantSummary {
  key: string;
  name: string;
  azureTenantId: string;
  exchangeOrganization: string;
  configured: boolean;
  isActive: boolean;
  dbFile: string;
  createdAt: string;
}

export const tenantsApi = {
  list:      () => request<{ activeKey: string; tenants: TenantSummary[] }>('/tenants'),
  create:    (name: string, activate = false) =>
    request<TenantSummary>('/tenants', { method: 'POST', body: JSON.stringify({ name, activate }) }),
  rename:    (key: string, name: string) =>
    request<{ success: boolean }>(`/tenants/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  remove:    (key: string) =>
    request<{ success: boolean; keptDatabaseFile: string; activeKey: string }>(`/tenants/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  setActive: (key: string) =>
    request<{ success: boolean; activeKey: string }>('/tenants/active', { method: 'POST', body: JSON.stringify({ key }) }),
};

/**
 * Switches the active tenant and reloads the app. A full reload guarantees no
 * page or store keeps showing the previous tenant's data.
 */
export async function switchTenant(key: string): Promise<void> {
  await tenantsApi.setActive(key);
  window.location.reload();
}

export const healthApi = {
  check: () => request<{ status: string; timestamp: string }>('/health'),
};

export const settingsApi = {
  get:         () => request<any>('/settings'),
  save:        (s: any) => request<any>('/settings', { method: 'POST', body: JSON.stringify(s) }),
  test:        () => request<any>('/settings/test', { method: 'POST' }),
  getAutorun:  () => request<any>('/settings/autorun'),
  saveAutorun: (s: any) => request<any>('/settings/autorun', { method: 'POST', body: JSON.stringify(s) }),
  subscriptions: (refresh?: boolean) =>
    request<Array<{ subscriptionId: string; displayName: string; state: string }>>(
      `/settings/subscriptions${refresh ? '?refresh=1' : ''}`,
    ),
  validateMailSend: () =>
    request<{ valid: boolean; message: string }>('/settings/validate-mailsend', { method: 'POST' }),
};

export const kqlApi = {
  all:         () => request<any[]>('/kql/all'),
  run:         (query: string, filename?: string, category?: string) =>
    request<any>('/kql/run', { method: 'POST', body: JSON.stringify({ query, filename, category }) }),
  save:        (p: { category: string; filename: string; description: string; query: string }) =>
    request<any>('/kql/save', { method: 'POST', body: JSON.stringify(p) }),
  delete:      (p: { category: string; filename: string }) =>
    request<any>('/kql/delete', { method: 'DELETE', body: JSON.stringify(p) }),
  addCategory: (category: string) =>
    request<any>('/kql/add-category', { method: 'POST', body: JSON.stringify({ category }) }),
};

export const azscriptsApi = {
  scripts:     () => request<any[]>('/azscripts/scripts'),
  run:         (scriptName: string, parameters?: Record<string, string>) =>
    request<any>('/azscripts/run', { method: 'POST', body: JSON.stringify({ scriptName, parameters }) }),
  cancel:      (key: string) =>
    request<{ cancelled: boolean }>('/azscripts/cancel', { method: 'POST', body: JSON.stringify({ key }) }),
  latestRuns:  (scriptNames: string[]) =>
    request<Record<string, any>>(`/azscripts/latest-runs?scripts=${encodeURIComponent(scriptNames.join(','))}`),
  runHistory:  (scriptName: string) =>
    request<Array<{ runDate: string; recordCount: number }>>(`/azscripts/run-history?script=${encodeURIComponent(scriptName)}`),
  dashboardBars: () => request<any[]>('/azscripts/dashboard-bars'),
  runTotals: () => request<Array<{ runDate: string; azTotal: number; kqlTotal: number; m365Total: number }>>('/azscripts/run-totals'),
};

export const m365Api = {
  scripts:     () => request<Array<{ category: string; scripts: any[] }>>('/m365/scripts'),
  run:         (scriptName: string, category: string, parameters?: Record<string, string>) =>
    request<any>('/m365/run', { method: 'POST', body: JSON.stringify({ scriptName, category, parameters }) }),
  cancel:      (key: string) =>
    request<{ cancelled: boolean }>('/m365/cancel', { method: 'POST', body: JSON.stringify({ key }) }),
  latestRuns:  (scriptNames: string[]) =>
    request<Record<string, any>>(`/m365/latest-runs?scripts=${encodeURIComponent(scriptNames.join(','))}`),
  dashboardBars: () => request<any[]>('/m365/dashboard-bars'),
};

export const dashboardApi = {
  reportHistory: () => request<Record<'kql' | 'm365' | 'az' | 'azgov', ReportHistory[]>>('/dashboard/report-history'),
};

export const azGovApi = {
  reports:    () => request<Array<{ category: string; reports: any[] }>>('/azgov/reports'),
  run:        (category: string, filename: string) =>
    request<{ success: boolean; data: any[]; warnings: string[]; notes: string[]; errorOutput: string }>(
      '/azgov/run', { method: 'POST', body: JSON.stringify({ category, filename }) }),
  latestRuns: (filenames: string[]) =>
    request<Record<string, any>>(`/azgov/latest-runs?scripts=${encodeURIComponent(filenames.join(','))}`),
};

export const governanceApi = {
  subscriptions: (refresh?: boolean) =>
    request<Array<{ subscriptionId: string; displayName: string; state: string }>>(
      `/governance/subscriptions${refresh ? '?refresh=1' : ''}`,
    ),
  latest: () => request<{ runDate: string; recordCount: number; data: any[] } | null>('/governance/latest'),
  analyze: (p: { subscriptionIds: string[]; activityLogDays: number; includeCost: boolean }) =>
    request<{ success: boolean; data: any[]; errors: string[]; skippedSubscriptions?: Array<{ id: string; name: string; state: string }> }>('/governance/analyze', {
      method: 'POST', body: JSON.stringify(p),
    }),
  tags: (p: { targets: Array<{ subscriptionId: string; resourceGroupName: string }>; tags: Record<string, string>; operation: 'Merge' | 'Delete' }) =>
    request<{ success: boolean; applied: number; failed: number; results: any[] }>('/governance/tags', {
      method: 'POST', body: JSON.stringify(p),
    }),
};

export interface EmailReportSection {
  type: string;
  label: string;
  groups: Array<{ category: string; reports: Array<{ key: string; name: string }> }>;
}

export const autorunApi = {
  status:  () => request<any>('/autorun/status'),
  trigger: () => request<any>('/autorun/trigger', { method: 'POST' }),
  log:     () => request<any[]>('/autorun/log'),
  variables: () => request<Array<{ key: string; label: string }>>('/autorun/variables'),
  emailReports: () => request<EmailReportSection[]>('/autorun/email-reports'),
  preview: (tpl: { emailSubject: string; emailIntro: string; emailReports: string[] | null }) =>
    request<{ subject: string; html: string }>('/autorun/preview', { method: 'POST', body: JSON.stringify(tpl) }),
  testEmail: (p: { emailFrom: string; emailTo: string; emailSubject: string; emailIntro: string; emailReports: string[] | null }) =>
    request<{ success: boolean; message: string }>('/autorun/test-email', { method: 'POST', body: JSON.stringify(p) }),
};

export const entraApi = {
  snapshots: () => request<EntraSnapshot[]>('/entra/snapshots'),
  deleteSnapshot: (id: number) => request<{ deleted: boolean }>(`/entra/snapshots/${id}`, { method: 'DELETE' }),
  entries: (id: number) => request<EntraEntrySummary[]>(`/entra/snapshots/${id}/entries`),
  settings: (id: number, p: { q?: string; field?: string; area?: string; source?: string; compareTo?: number | null; onlyChanges?: boolean; hideEmpty?: boolean }) => {
    const qs = new URLSearchParams();
    if (p.q) qs.set('q', p.q);
    if (p.field) qs.set('field', p.field);
    if (p.area) qs.set('area', p.area);
    if (p.source) qs.set('source', p.source);
    if (p.compareTo) qs.set('compareTo', String(p.compareTo));
    if (p.onlyChanges) qs.set('onlyChanges', 'true');
    if (p.hideEmpty) qs.set('hideEmpty', 'true');
    return request<EntraSettingsResult>(`/entra/snapshots/${id}/settings?${qs}`);
  },
  history: (source: string, objectId: string, setting: string) =>
    request<EntraHistoryPoint[]>(`/entra/history?${new URLSearchParams({ source, objectId, setting })}`),
  run:       () => request<{ started: boolean }>('/entra/run', { method: 'POST' }),
  stop:      () => request<any>('/entra/run/stop', { method: 'POST' }),
  schema:    () => request<EntraSchema>('/entra/schema'),
  config:    () => request<EntraScopeConfig>('/entra/config'),
  saveConfig: (selected: string[]) =>
    request<EntraScopeConfig>('/entra/config', { method: 'PUT', body: JSON.stringify({ selected }) }),
  runStatus: () => request<EntraRunStatus>('/entra/run/status'),
  import:     (files: Array<{ path: string; content: string }>, takenAt: string, label?: string) =>
    request<{ snapshotId: number; entries: number; skipped: string[] }>('/entra/import', {
      method: 'POST', body: JSON.stringify({ files, takenAt, label }),
    }),
};

export const docsApi = {
  setupGuide: () => request<{ content: string; file: string; modified: string }>('/docs/setup-guide'),
};

export const exportApi = {
  csv: (columns: string[], data: any[], filename?: string) =>
    IS_DEMO ? Promise.reject(new DemoDisabledError()) : fetch(`${BASE}/export/csv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ columns, data, filename }),
    }).then(r => r.blob()),

  xlsx: async (sheets: Array<{ name: string; columns: string[]; data: any[] }>, filename?: string) => {
    if (IS_DEMO) throw new DemoDisabledError();
    const res = await fetch(`${BASE}/export/xlsx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sheets, filename }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || 'XLSX export failed');
    }
    return res.blob();
  },
};

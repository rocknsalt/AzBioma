import { getGraphToken } from './auth';
import { getReportHistory } from './db';
import { getAutorunSettings, getCurrentTenant } from './settingsStore';
import { listAllReports, REPORT_SECTIONS, reportKey, type ReportType } from './reportCatalog';

// ─── Template variables ─────────────────────────────────────────────────────────
//
// Use {{name}} in subject and intro. Every number refers to the reports selected
// for the email table (all reports unless the selection is narrowed), using each
// report's latest run.
//
export interface ReportVars {
  tenant: string;
  date: string;
  datetime: string;
  summary: string;
  totalFindings: number;
  reportsIncluded: number;
  reportsWithFindings: number;
  reportsClean: number;
  newFindings: number;
  resolvedFindings: number;
  netChange: string;
  topReport: string;
  errorCount: number;
  dataAsOf: string;
  kqlFindings: number;
  m365Findings: number;
  azFindings: number;
  azGovFindings: number;
}

export const TEMPLATE_VARIABLES: Array<{ key: keyof ReportVars; label: string }> = [
  { key: 'tenant',              label: 'Tenant name' },
  { key: 'date',                label: 'Report date (YYYY-MM-DD)' },
  { key: 'datetime',            label: 'Full timestamp' },
  { key: 'summary',             label: 'Run summary line' },
  { key: 'totalFindings',       label: 'Items found across the included reports' },
  { key: 'reportsIncluded',     label: 'Reports in the table' },
  { key: 'reportsWithFindings', label: 'Reports that found something' },
  { key: 'reportsClean',        label: 'Reports with zero findings' },
  { key: 'newFindings',         label: 'Items added since the previous run' },
  { key: 'resolvedFindings',    label: 'Items gone since the previous run' },
  { key: 'netChange',           label: 'Net change since the previous run (e.g. +4)' },
  { key: 'topReport',           label: 'Report with the most findings' },
  { key: 'errorCount',          label: 'Errors in this run' },
  { key: 'dataAsOf',            label: 'Oldest last-run date in the table' },
  { key: 'kqlFindings',         label: 'Items from KQL Assessment' },
  { key: 'm365Findings',        label: 'Items from M365 Assessment' },
  { key: 'azFindings',          label: 'Items from Az Assessment' },
  { key: 'azGovFindings',       label: 'Items from Az Governance' },
];

export const DEFAULT_EMAIL_SUBJECT = 'AzBioma Assessment Report — {{date}}';

export const DEFAULT_EMAIL_INTRO =
  'Hi team,\n\nHere is the latest AzBioma assessment for {{tenant}}, generated on {{datetime}}.\n\n{{summary}}\n\nThe table below lists each report with the number of items it found and how that changed since its previous run.';

// ─── Report data ────────────────────────────────────────────────────────────────

interface ReportRow {
  type: ReportType;
  name: string;
  label: string;
  category: string;
  current: number;
  /** Count of the run before the latest one; null when the report has run only once. */
  previous: number | null;
  runDate: string;
}

const labelOf = (name: string) => name.replace(/\.(ps1|kql)$/i, '').replace(/^Az-Report-/, '').replace(/-/g, ' ');

/**
 * Latest result of every report in the email selection. `selection` null or empty
 * means everything. Reports that never ran or no longer exist are left out.
 */
function collectRows(selection: string[] | null | undefined): ReportRow[] {
  const wanted = selection && selection.length > 0 ? new Set(selection) : null;
  const existing = listAllReports();
  const rows: ReportRow[] = [];

  for (const { type } of REPORT_SECTIONS) {
    const history = new Map(getReportHistory(type).map(h => [h.name, h]));
    for (const rep of existing.filter(r => r.type === type)) {
      if (wanted && !wanted.has(reportKey(type, rep.name))) continue;
      const h = history.get(rep.name);
      if (!h) continue;
      rows.push({
        type, name: rep.name, label: labelOf(rep.name), category: rep.category,
        current: h.current,
        previous: h.history.length >= 2 ? h.history[h.history.length - 2].count : null,
        runDate: h.lastRunDate,
      });
    }
  }
  return rows;
}

export function renderTemplate(template: string, vars: ReportVars): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => {
    const v = (vars as any)[key];
    return v === undefined || v === null ? '' : String(v);
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Builds the full HTML email body from a (variable-rendered) plain-text intro
 * plus the auto-generated data table.
 */
export function buildReportHtml(renderedIntro: string, vars: ReportVars, selection?: string[] | null): string {
  const rows = collectRows(selection === undefined ? getAutorunSettings().emailReports : selection);
  const cell = 'padding:6px 10px;border-bottom:1px solid #eee';

  const changeCell = (r: ReportRow) => {
    if (r.previous === null) return `<span style="color:#9ca3af">new</span>`;
    const d = r.current - r.previous;
    if (d === 0) return `<span style="color:#9ca3af">–</span>`;
    // more findings is worse, fewer is better
    return `<span style="color:${d > 0 ? '#dc2626' : '#16a34a'}">${d > 0 ? '▲ +' : '▼ '}${d}</span>`;
  };

  const tableRows = REPORT_SECTIONS.map(section => {
    const mine = rows.filter(r => r.type === section.type);
    if (mine.length === 0) return '';
    const total = mine.reduce((s, r) => s + r.current, 0);
    const header = `<tr><td colspan="4" style="padding:8px 10px;background:#f0f9f8;color:#155a56;font-weight:600;border-bottom:1px solid #d0eeec">${escapeHtml(section.label)} <span style="font-weight:400;color:#6b7280">· ${total} item(s) in ${mine.length} report(s)</span></td></tr>`;
    return header + mine.map(r =>
      `<tr><td style="${cell}">${escapeHtml(r.label)}</td>` +
      `<td style="${cell};text-align:center;font-weight:600;color:${r.current > 0 ? '#dc2626' : '#16a34a'}">${r.current}</td>` +
      `<td style="${cell};text-align:center">${changeCell(r)}</td>` +
      `<td style="${cell};color:#6b7280">${escapeHtml(r.runDate)}</td></tr>`,
    ).join('');
  }).join('');

  const introHtml = escapeHtml(renderedIntro).replace(/\n/g, '<br>');

  return `
<div style="font-family:'Segoe UI',sans-serif;max-width:720px;margin:0 auto;color:#1f2937">
  <div style="background:#155a56;padding:24px 32px;border-radius:10px 10px 0 0">
    <h1 style="color:#fff;margin:0;font-size:21px;letter-spacing:-0.3px">AzBioma Assessment Report</h1>
    <p style="color:#a3ddd9;margin:6px 0 0;font-size:13px">${escapeHtml(vars.tenant)} · ${escapeHtml(vars.datetime)}</p>
  </div>
  <div style="background:#fff;padding:24px 32px;border:1px solid #e5e7eb;border-top:none">
    <p style="margin:0 0 20px;color:#374151;font-size:14px;line-height:1.6">${introHtml}</p>

    <div style="display:flex;gap:12px;margin-bottom:22px;flex-wrap:wrap">
      <div style="flex:1;min-width:140px;background:#f0f9f8;border:1px solid #d0eeec;border-radius:8px;padding:14px 16px">
        <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.4px">Items found</div>
        <div style="font-size:24px;font-weight:700;color:#155a56">${vars.totalFindings}</div>
      </div>
      <div style="flex:1;min-width:140px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:14px 16px">
        <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.4px">Reports with findings</div>
        <div style="font-size:24px;font-weight:700;color:#dc2626">${vars.reportsWithFindings}<span style="font-size:13px;font-weight:400;color:#6b7280"> / ${vars.reportsIncluded}</span></div>
      </div>
      <div style="flex:1;min-width:140px;background:#f0f9f8;border:1px solid #d0eeec;border-radius:8px;padding:14px 16px">
        <div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.4px">Since previous run</div>
        <div style="font-size:24px;font-weight:700;color:#155a56">${escapeHtml(vars.netChange)}</div>
      </div>
    </div>

    <h3 style="color:#155a56;margin:0 0 12px;font-size:15px">Assessment Breakdown</h3>
    <table style="border-collapse:collapse;width:100%;font-size:13px">
      <thead><tr style="background:#155a56;color:#fff">
        <th style="padding:8px 10px;text-align:left">Report</th>
        <th style="padding:8px 10px">Items</th>
        <th style="padding:8px 10px">Change</th>
        <th style="padding:8px 10px;text-align:left">Last run</th>
      </tr></thead>
      <tbody>${tableRows || '<tr><td colspan="4" style="padding:14px;text-align:center;color:#9ca3af">No data available</td></tr>'}</tbody>
    </table>
  </div>
  <div style="background:#f0f9f8;padding:12px 32px;border:1px solid #d0eeec;border-top:none;border-radius:0 0 10px 10px">
    <p style="color:#6b7280;font-size:11px;margin:0">Sent by AzBioma — Smarteo · Azure FinOps Platform</p>
  </div>
</div>`;
}

/**
 * Sends an email via the Microsoft Graph sendMail endpoint using the
 * Service Principal's application token (requires Mail.Send application
 * permission granted on the app registration).
 *
 * `from` must be a licensed Exchange Online mailbox the SP is allowed to send as.
 */
export async function sendMailViaGraph(opts: {
  from: string;
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  if (!opts.from) throw new Error('From address is required for Graph sendMail');
  if (!opts.to) throw new Error('To address is required');

  const token = await getGraphToken();

  const recipients = opts.to
    .split(/[;,]/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(address => ({ emailAddress: { address } }));

  const body = {
    message: {
      subject: opts.subject,
      body: { contentType: 'HTML', content: opts.html },
      toRecipients: recipients,
    },
    saveToSentItems: true,
  };

  const url = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(opts.from)}/sendMail`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Graph sendMail failed (${res.status}): ${text.slice(0, 400)}`);
  }
}

export function buildReportVars(summary: string, errorCount = 0, selection?: string[] | null): ReportVars {
  const rows = collectRows(selection === undefined ? getAutorunSettings().emailReports : selection);
  const now = new Date();

  const sumOf = (type: ReportType) => rows.filter(r => r.type === type).reduce((s, r) => s + r.current, 0);
  // Only reports with an earlier run can say what changed.
  const deltas = rows.filter(r => r.previous !== null).map(r => r.current - r.previous!);
  const added = deltas.filter(d => d > 0).reduce((s, d) => s + d, 0);
  const gone = -deltas.filter(d => d < 0).reduce((s, d) => s + d, 0);
  const net = added - gone;
  const top = [...rows].sort((a, b) => b.current - a.current)[0];

  return {
    tenant: getCurrentTenant().name,
    date: now.toISOString().slice(0, 10),
    datetime: now.toLocaleString(),
    summary,
    totalFindings: rows.reduce((s, r) => s + r.current, 0),
    reportsIncluded: rows.length,
    reportsWithFindings: rows.filter(r => r.current > 0).length,
    reportsClean: rows.filter(r => r.current === 0).length,
    newFindings: added,
    resolvedFindings: gone,
    netChange: deltas.length === 0 ? 'n/a' : net > 0 ? `+${net}` : String(net),
    topReport: top && top.current > 0 ? `${top.label} (${top.current})` : 'none',
    errorCount,
    dataAsOf: rows.map(r => r.runDate).sort()[0] ?? 'n/a',
    kqlFindings: sumOf('kql'),
    m365Findings: sumOf('m365'),
    azFindings: sumOf('az'),
    azGovFindings: sumOf('azgov'),
  };
}

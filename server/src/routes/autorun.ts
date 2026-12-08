import { Router, Request, Response } from 'express';
import { getAutorunSettings, getSettings, getCurrentTenant } from '../services/settingsStore';
import { getAutorunLog } from '../services/db';
import {
  buildReportHtml,
  buildReportVars,
  renderTemplate,
  sendMailViaGraph,
  TEMPLATE_VARIABLES,
} from '../services/emailReport';
import { listAllReports, REPORT_SECTIONS, reportKey } from '../services/reportCatalog';

export const autorunRouter = Router();

// The actual scheduler is initialized in index.ts to avoid circular deps.
// This router just exposes status and manual trigger endpoints.

// Per tenant — each tenant has its own schedule and trigger history.
const lastTriggers = new Map<string, { triggeredAt: string; by: string }>();
let triggerCallback: (() => Promise<void>) | null = null;
let cronReinit: (() => void) | null = null;

export function setTriggerCallback(cb: () => Promise<void>) {
  triggerCallback = cb;
}

/** Registered by index.ts so the scheduler can be rebuilt when settings change. */
export function setCronReinit(cb: () => void) {
  cronReinit = cb;
}

/** Called after autorun settings are saved to apply the new schedule live. */
export function reinitCron() {
  cronReinit?.();
}

export function setLastTrigger(by: string) {
  lastTriggers.set(getCurrentTenant().key, { triggeredAt: new Date().toISOString(), by });
}

autorunRouter.get('/status', (_req: Request, res: Response) => {
  const settings = getAutorunSettings();
  res.json({
    enabled: settings.enabled,
    schedule: settings.schedule,
    emailEnabled: settings.emailEnabled,
    emailTo: settings.emailTo,
    lastTrigger: lastTriggers.get(getCurrentTenant().key) ?? null,
  });
});

autorunRouter.post('/trigger', async (_req: Request, res: Response) => {
  if (!triggerCallback) {
    res.status(503).json({ error: 'Trigger not initialized' });
    return;
  }
  setLastTrigger('manual');
  res.json({ success: true, message: 'Autorun triggered manually' });
  // Run in background, don't await in request
  triggerCallback().catch(console.error);
});

autorunRouter.get('/variables', (_req: Request, res: Response) => {
  res.json(TEMPLATE_VARIABLES);
});

/** The report selection posted by the editor (unsaved), else the saved one. */
function selectionFrom(body: any, saved: string[] | null): string[] | null {
  return Array.isArray(body?.emailReports) ? body.emailReports.map(String) : saved;
}

// Everything that can appear in the email table, grouped for the selector.
autorunRouter.get('/email-reports', (_req: Request, res: Response) => {
  try {
    const all = listAllReports();
    res.json(REPORT_SECTIONS.map(s => {
      const byCat = new Map<string, Array<{ key: string; name: string }>>();
      for (const r of all.filter(r => r.type === s.type)) {
        if (!byCat.has(r.category)) byCat.set(r.category, []);
        byCat.get(r.category)!.push({ key: reportKey(r.type, r.name), name: r.name });
      }
      return { type: s.type, label: s.label, groups: [...byCat].map(([category, reports]) => ({ category, reports })) };
    }));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Renders the email exactly as it would be sent, using current (or posted) template.
// Returns HTML so the client can show a live preview.
autorunRouter.post('/preview', (req: Request, res: Response) => {
  try {
    const settings = getAutorunSettings();
    const subjectTpl = req.body?.emailSubject ?? settings.emailSubject;
    const introTpl = req.body?.emailIntro ?? settings.emailIntro;

    const selection = selectionFrom(req.body, settings.emailReports);
    const vars = buildReportVars('Sample summary: results below are the latest stored runs.', 0, selection);
    const subject = renderTemplate(subjectTpl, vars);
    const intro = renderTemplate(introTpl, vars);
    const html = buildReportHtml(intro, vars, selection);

    res.json({ subject, html });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Sends a one-off test email using the saved settings (and any posted template overrides).
autorunRouter.post('/test-email', async (req: Request, res: Response) => {
  try {
    const settings = getAutorunSettings();
    const from = getSettings().emailFrom || '';
    const to = req.body?.emailTo || settings.emailTo;
    if (!from) {
      res.status(400).json({ error: 'No From address configured — set it in Settings → Email' });
      return;
    }
    if (!to) {
      res.status(400).json({ error: 'To address is required' });
      return;
    }

    const selection = selectionFrom(req.body, settings.emailReports);
    const vars = buildReportVars('Test email — this is a sample AzBioma assessment report.', 0, selection);
    const subject = renderTemplate(req.body?.emailSubject ?? settings.emailSubject, vars);
    const intro = renderTemplate(req.body?.emailIntro ?? settings.emailIntro, vars);
    const html = buildReportHtml(intro, vars, selection);

    await sendMailViaGraph({ from, to, subject, html });
    res.json({ success: true, message: `Test email sent to ${to}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

autorunRouter.get('/log', (_req: Request, res: Response) => {
  try {
    const log = getAutorunLog(50);
    res.json(log);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

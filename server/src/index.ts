import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import cron from 'node-cron';
import { sendMailViaGraph, buildReportHtml, buildReportVars, renderTemplate } from './services/emailReport';
import { settingsRouter } from './routes/settings';
import { kqlRouter } from './routes/kql';
import { azscriptsRouter, getScriptsDir as getAzScriptsDir } from './routes/azscripts';
import { exportRouter } from './routes/export';
import { autorunRouter, setTriggerCallback, setLastTrigger, setCronReinit } from './routes/autorun';
import { governanceRouter } from './routes/governance';
import { m365Router, getScriptsDir as getM365ScriptsDir } from './routes/m365';
import { docsRouter } from './routes/docs';
import { azGovRouter } from './routes/azgov';
import { dashboardRouter } from './routes/dashboard';
import { tenantsRouter } from './routes/tenants';
import { entraRouter } from './routes/entra';
import {
  getAutorunSettings, getSettings, getActiveTenantKey, getAllTenants, getCurrentTenant,
} from './services/settingsStore';
import { runWithTenant } from './services/tenantContext';
import {
  executeScriptAcrossSubs, listScripts, listM365Scripts, executeM365Script,
} from './services/powershellRunner';
import { saveAssessmentRun, logAutorun } from './services/db';
import { getScanScope } from './services/subscriptions';
import { runKqlQuery, getAllKqlQueries } from './services/kqlRunner';
import { filterIgnoredRows } from './services/ignoreFilter';
import { listGovReports, runGovReport } from './services/azGovernance';
import { runExpirationPolicy } from './services/expirationPolicy';
import { startEntraExport, resolveSelection } from './services/entraJob';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '50mb' }));

// Bind every request to the tenant that is active when it arrives. The binding
// follows the whole async chain (including long-running scripts), so switching
// tenants in the UI never redirects work that is already in flight.
app.use((_req, _res, next) => runWithTenant(getActiveTenantKey(), next));

app.use('/api/tenants', tenantsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/kql', kqlRouter);
app.use('/api/azscripts', azscriptsRouter);
app.use('/api/export', exportRouter);
app.use('/api/autorun', autorunRouter);
app.use('/api/governance', governanceRouter);
app.use('/api/m365', m365Router);
app.use('/api/docs', docsRouter);
app.use('/api/azgov', azGovRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/entra', entraRouter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../../client/dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, '../../client/dist/index.html'));
  });
}

// ─── Scheduled Assessments ───────────────────────────────────────────────────
// Always runs inside a tenant binding — either the request that triggered
// "Run Now" or the per-tenant cron job below.

// Bulk scripts change tenant data (disable users, rewrite attributes); an
// unattended run must never execute them.
const AUTORUN_EXCLUDED_M365_CATEGORIES = new Set(['bulk']);

async function runAllAssessments(): Promise<void> {
  const settings = getAutorunSettings();
  const tenantName = getCurrentTenant().name;
  const tag = `[Autorun:${tenantName}]`;
  console.log(`${tag} Starting full assessment run...`);
  logAutorun('started', `schedule: ${settings.schedule}`);

  const errors: string[] = [];
  let totalResults = 0;

  if (settings.runKql) {
    const categories = getAllKqlQueries();
    const totalQueries = categories.reduce((n, c) => n + c.queries.length, 0);
    console.log(`${tag} KQL Assessment: ${totalQueries} query(ies) across ${categories.length} category(ies)`);
    for (const cat of categories) {
      for (const q of cat.queries) {
        try {
          const result = await runKqlQuery(q.query);
          if (result.success) {
            const { rows } = await filterIgnoredRows(result.data);
            saveAssessmentRun(q.filename, 'kql', cat.category, rows);
            totalResults += rows.length;
          } else {
            errors.push(`KQL ${cat.category}/${q.filename}: ${result.errorOutput.slice(0, 200)}`);
          }
        } catch (err: any) {
          errors.push(`KQL ${cat.category}/${q.filename}: ${err.message}`);
        }
      }
    }
  }

  if (settings.runM365) {
    const scriptsDir = getM365ScriptsDir();
    const categories = listM365Scripts(scriptsDir)
      .filter(c => !AUTORUN_EXCLUDED_M365_CATEGORIES.has(c.category.toLowerCase()));
    const totalScripts = categories.reduce((n, c) => n + c.scripts.length, 0);
    console.log(`${tag} M365 Assessment: ${totalScripts} script(s) across ${categories.length} category(ies)`);
    for (const cat of categories) {
      for (const script of cat.scripts) {
        try {
          const result = await executeM365Script(script.name, cat.category, scriptsDir);
          if (result.success) {
            const rows = result.data.filter((d: any) => !d?._rawOutput && !d?._error);
            const failed = result.data.find((d: any) => d?._error);
            if (failed) {
              errors.push(`M365 ${cat.category}/${script.name}: ${String(failed._error).slice(0, 200)}`);
            } else {
              saveAssessmentRun(script.name, 'm365', cat.category, rows);
              totalResults += rows.length;
            }
          } else {
            errors.push(`M365 ${cat.category}/${script.name}: ${result.errorOutput.slice(0, 200)}`);
          }
        } catch (err: any) {
          errors.push(`M365 ${cat.category}/${script.name}: ${err.message}`);
        }
      }
    }
  }

  if (settings.runAz) {
    const scriptsDir = getAzScriptsDir();
    const scope = await getScanScope().catch(() => ({ subs: [], skipped: [], nothingToScan: false }));
    if (scope.skipped.length > 0) {
      console.log(`${tag} Skipping ${scope.skipped.length} disabled subscription(s): ${scope.skipped.map(s => s.name).join(', ')}`);
    }
    if (scope.nothingToScan) {
      errors.push('Az: all candidate subscriptions are disabled — nothing scanned');
    } else if (fs.existsSync(scriptsDir)) {
      const subs = scope.subs;
      const scripts = listScripts(scriptsDir);
      console.log(`${tag} Az Assessment: ${scripts.length} script(s) across ${subs.length || 'default'} subscription(s)`);
      for (const script of scripts) {
        try {
          const result = await executeScriptAcrossSubs(script.name, 'az', scriptsDir, subs);
          if (result.success) {
            const { rows } = await filterIgnoredRows(result.data);
            saveAssessmentRun(script.name, 'az', 'az', rows);
            totalResults += rows.length;
          } else {
            errors.push(`Az ${script.name}: ${result.errorOutput.slice(0, 200)}`);
          }
        } catch (err: any) {
          errors.push(`Az ${script.name}: ${err.message}`);
        }
      }
    }
  }

  if (settings.runAzGov) {
    const categories = listGovReports();
    const total = categories.reduce((n, c) => n + c.reports.length, 0);
    console.log(`${tag} Az Governance: ${total} report(s) across ${categories.length} category(ies)`);
    for (const cat of categories) {
      for (const rep of cat.reports) {
        try {
          const result = await runGovReport(cat.category, rep.filename);
          if (result.success) {
            saveAssessmentRun(rep.filename, 'azgov', cat.category, result.data);
            totalResults += result.data.length;
          } else {
            errors.push(`Az Governance ${cat.category}/${rep.filename}: ${result.errorOutput.slice(0, 200)}`);
          }
        } catch (err: any) {
          errors.push(`Az Governance ${cat.category}/${rep.filename}: ${err.message}`);
        }
      }
    }
  }

  let entraNote = '';
  if (settings.runEntra) {
    try {
      console.log(`${tag} Entra Spector: ${resolveSelection().selected.length} selected source(s)`);
      const job = await startEntraExport();
      if (job.error) {
        errors.push(`Entra Spector: ${job.error.slice(0, 200)}`);
      } else {
        // Sources the app cannot read (permissions, service not in use) don't fail the run — the snapshot is still saved.
        entraNote = `; Entra Spector snapshot of ${job.sourcesOk} source(s)${job.sourcesFailed ? `, ${job.sourcesFailed} unavailable` : ''}`;
      }
    } catch (err: any) {
      errors.push(`Entra Spector: ${err.message}`);
    }
  }

  const summary = `${totalResults} findings across all assessments, ${errors.length} error(s)${entraNote}`;
  logAutorun(errors.length > 0 ? 'completed_with_errors' : 'completed', summary);
  console.log(tag, summary);

  const senderFrom = getSettings().emailFrom || '';
  if (settings.emailEnabled && senderFrom && settings.emailTo) {
    try {
      const vars = buildReportVars(summary, errors.length);
      const subject = renderTemplate(settings.emailSubject, vars);
      const intro = renderTemplate(settings.emailIntro, vars);
      const html = buildReportHtml(intro, vars, settings.emailReports);

      await sendMailViaGraph({ from: senderFrom, to: settings.emailTo, subject, html });

      logAutorun('email_sent', `to: ${settings.emailTo}`);
      console.log(`${tag} Email sent to`, settings.emailTo);
    } catch (err: any) {
      logAutorun('email_failed', err.message);
      console.error(`${tag} Email failed:`, err.message);
    }
  }
}

setTriggerCallback(runAllAssessments);

// ─── Scheduler: one set of jobs per tenant ───────────────────────────────────

let scheduledJobs: cron.ScheduledTask[] = [];

function initCron() {
  for (const job of scheduledJobs) job.stop();
  scheduledJobs = [];

  for (const tenant of getAllTenants()) {
    const s = tenant.autorun;

    if (s.enabled && s.schedule && cron.validate(s.schedule)) {
      scheduledJobs.push(cron.schedule(s.schedule, () =>
        runWithTenant(tenant.key, async () => {
          setLastTrigger('scheduler');
          await runAllAssessments().catch(err => console.error(`[Autorun:${tenant.name}] Run failed:`, err.message));
        })));
      console.log(`[AzBioma] ${tenant.name}: assessment cron scheduled (${s.schedule})`);
    }

    if (s.expirationEnabled && s.expirationSchedule && cron.validate(s.expirationSchedule)) {
      scheduledJobs.push(cron.schedule(s.expirationSchedule, () =>
        runWithTenant(tenant.key, async () => {
          await runExpirationPolicy().catch(err => console.error(`[Expiration:${tenant.name}] Run failed:`, err.message));
        })));
      console.log(`[AzBioma] ${tenant.name}: expiration policy cron scheduled (${s.expirationSchedule})`);
    }
  }
}

setCronReinit(initCron);
initCron();

app.listen(PORT, () => {
  console.log(`[AzBioma] Server running on http://localhost:${PORT} — ${getAllTenants().length} tenant(s), active: ${getCurrentTenant().name}`);
});

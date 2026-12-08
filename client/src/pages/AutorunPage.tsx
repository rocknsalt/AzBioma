import { useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  Zap, Save, Play, Loader2, Mail, Calendar, ToggleLeft, ToggleRight,
  RefreshCw, AlertCircle, Send, Eye, Code, ChevronDown, ChevronRight,
  Clock, Timer, Search, X, AlertTriangle,
} from 'lucide-react';
import { settingsApi, autorunApi, governanceApi, type EmailReportSection } from '../services/api';
import toast from 'react-hot-toast';
import EntraSpectorName from '../components/EntraSpectorName';
import type { AutorunSettings, AzSubscription } from '../types';
import {
  friendlyToCron, cronToFriendly, describeSchedule,
  WEEKDAYS, type FriendlySchedule, type Frequency,
} from '../utils/cron';
import { blockedInDemo } from '../demo/demoMode';

const defaults: AutorunSettings = {
  enabled: false,
  schedule: '0 6 * * 1',
  emailEnabled: false,
  emailTo: '',
  emailSubject: 'AzBioma Assessment Report — {{date}}',
  emailIntro:
    'Hi team,\n\nHere is the latest AzBioma assessment for {{tenant}}, generated on {{datetime}}.\n\n{{summary}}\n\nThe table below lists each report with the number of items it found and how that changed since its previous run.',
  runKql: true,
  runM365: false,
  runAz: true,
  runAzGov: false,
  runEntra: false,
  emailReports: null,
  expirationEnabled: false,
  expirationSchedule: '0 7 * * *',
  expirationSubscriptions: [],
  expirationMoveEnabled: false,
  expirationTargetSubscription: '',
  expirationTagName: 'Expiration',
  ownerTagName: 'Owner',
  expirationEmailSubject: 'Resource group {{resourceGroup}} expires in {{daysLeft}} day(s)',
  expirationEmailBody:
    'Hi,\n\nYou are listed as the owner of the Azure resource group {{resourceGroup}} (subscription {{subscription}}).\n\nIt is tagged to expire on {{expirationDate}} — in {{daysLeft}} day(s). On that date the tag will be set to EXPIRED and its resources may be moved out of this subscription.\n\nIf you still need this environment, update or remove its expiration tag before the deadline.\n\n— AzBioma Expiration Policy',
};

// Same names and order as the sidebar sections they run.
const ASSESSMENT_TOGGLES: Array<{ field: 'runKql' | 'runM365' | 'runAz' | 'runAzGov' | 'runEntra'; label: ReactNode; hint: string }> = [
  { field: 'runKql',   label: 'KQL Assessment',  hint: 'All KQL queries against Azure Resource Graph' },
  { field: 'runM365',  label: 'M365 Assessment', hint: 'All Microsoft 365 scripts via Graph and Exchange Online (bulk scripts excluded)' },
  { field: 'runAz',    label: 'Az Assessment',   hint: 'All Az PowerShell scripts across the selected subscriptions' },
  { field: 'runAzGov', label: 'Az Governance',   hint: 'All Policy and RBAC reports, tenant-wide' },
  { field: 'runEntra', label: <EntraSpectorName />, hint: 'Snapshot of the Entra ID configuration sources selected on the Entra Spector page' },
];

const EXPIRY_VARS = ['resourceGroup', 'subscription', 'expirationDate', 'daysLeft', 'owner'];

const FREQUENCIES: Array<{ value: Frequency; label: string }> = [
  { value: 'hourly',  label: 'Hourly' },
  { value: 'daily',   label: 'Daily' },
  { value: 'weekly',  label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom',  label: 'Custom (cron)' },
];

function describeStatus(status: string): { label: string; color: string } {
  const map: Record<string, { label: string; color: string }> = {
    started:                 { label: 'Started', color: 'text-blue-600' },
    completed:               { label: 'Completed', color: 'text-az-600' },
    completed_with_errors:   { label: 'Completed with errors', color: 'text-orange-600' },
    email_sent:              { label: 'Email sent', color: 'text-az-600' },
    email_failed:            { label: 'Email failed', color: 'text-red-600' },
    expiration_started:      { label: 'Expiration check', color: 'text-blue-600' },
    expiration_completed:    { label: 'Expiration done', color: 'text-az-600' },
    expiration_mail_sent:    { label: 'Expiry warning sent', color: 'text-az-600' },
    expiration_mail_failed:  { label: 'Expiry mail failed', color: 'text-red-600' },
    rg_expired:              { label: 'RG expired', color: 'text-orange-600' },
    rg_moved:                { label: 'Resources moved', color: 'text-az-600' },
    expiration_action_failed:{ label: 'Expiry action failed', color: 'text-red-600' },
    rg_deleted:              { label: 'RG deleted', color: 'text-red-600' },
    expiration_delete_failed:{ label: 'RG delete failed', color: 'text-red-600' },
  };
  return map[status] || { label: status, color: 'text-gray-600' };
}

export default function AutorunPage() {
  const [settings, setSettings] = useState<AutorunSettings>(defaults);
  const [isSaving, setIsSaving] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [isDirty, setIsDirty]   = useState(false);
  const [status, setStatus]     = useState<any>(null);
  const [log, setLog]           = useState<any[]>([]);
  const [senderFrom, setSenderFrom] = useState('');

  const [expanded, setExpanded] = useState<Record<string, boolean>>({ schedule: true, expiration: false });

  const [loaded, setLoaded] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewSubject, setPreviewSubject] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  // Expiration subscription picker
  const [subs, setSubs] = useState<AzSubscription[]>([]);
  const [subsLoading, setSubsLoading] = useState(false);
  const [subsOpen, setSubsOpen] = useState(false);
  const [subSearch, setSubSearch] = useState('');

  // Email table: every report that can be listed, and the template variables.
  const [emailCatalog, setEmailCatalog] = useState<EmailReportSection[]>([]);
  const [reportVars, setReportVars] = useState<Array<{ key: string; label: string }>>([]);

  const loadStatus = useCallback(() => {
    autorunApi.status().then(setStatus).catch(() => {});
    autorunApi.log().then(setLog).catch(() => {});
  }, []);

  useEffect(() => {
    settingsApi.getAutorun()
      .then(s => {
        const merged = { ...defaults, ...s };
        setSettings(merged);
        setLoaded(true);
      })
      .catch(() => {});
    settingsApi.get().then(s => setSenderFrom(s.emailFrom || '')).catch(() => {});
    autorunApi.emailReports().then(setEmailCatalog).catch(() => {});
    autorunApi.variables().then(setReportVars).catch(() => {});
    loadStatus();
  }, [loadStatus]);

  const update = useCallback(<K extends keyof AutorunSettings>(field: K, value: AutorunSettings[K]) => {
    setSettings(prev => ({ ...prev, [field]: value }));
    setIsDirty(true);
  }, []);

  const save = useCallback(async () => {
    setIsSaving(true);
    try {
      await settingsApi.saveAutorun(settings);
      toast.success('Automation settings saved');
      setIsDirty(false);
      setTimeout(loadStatus, 500);
    } catch (err: any) {
      toast.error('Save failed: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  }, [settings, loadStatus]);

  const triggerNow = useCallback(async () => {
    if (blockedInDemo()) return;
    setIsTriggering(true);
    try {
      await autorunApi.trigger();
      toast.success('Assessment run triggered — running in background');
      setTimeout(loadStatus, 2000);
    } catch (err: any) {
      toast.error('Trigger failed: ' + err.message);
    } finally {
      setIsTriggering(false);
    }
  }, [loadStatus]);

  const refreshPreview = useCallback(async () => {
    try {
      const { subject, html } = await autorunApi.preview({
        emailSubject: settings.emailSubject,
        emailIntro: settings.emailIntro,
        emailReports: settings.emailReports,
      });
      setPreviewSubject(subject);
      setPreviewHtml(html);
      setShowPreview(true);
    } catch (err: any) {
      toast.error('Preview failed: ' + err.message);
    }
  }, [settings.emailSubject, settings.emailIntro, settings.emailReports]);

  const sendTestEmail = useCallback(async () => {
    setIsTestingEmail(true);
    try {
      if (isDirty) { await settingsApi.saveAutorun(settings); setIsDirty(false); }
      const res = await autorunApi.testEmail({
        emailFrom: '',
        emailTo: settings.emailTo,
        emailSubject: settings.emailSubject,
        emailIntro: settings.emailIntro,
        emailReports: settings.emailReports,
      });
      toast.success(res.message || 'Test email sent');
    } catch (err: any) {
      toast.error('Test email failed: ' + err.message);
    } finally {
      setIsTestingEmail(false);
    }
  }, [settings, isDirty]);

  const loadSubs = useCallback(async (refresh?: boolean, open = true) => {
    setSubsLoading(true);
    try {
      const list = await governanceApi.subscriptions(refresh);
      setSubs(list);
      setSubsOpen(open);
      if (list.length === 0) toast.error('No subscriptions are visible to the Service Principal (it needs at least Reader on them)');
    } catch (err: any) {
      toast.error('Could not load subscriptions: ' + err.message);
    } finally {
      setSubsLoading(false);
    }
  }, []);

  // Load the subscription list as soon as the Expiration card is opened.
  useEffect(() => {
    if (expanded.expiration && subs.length === 0 && !subsLoading) loadSubs(false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded.expiration]);

  const toggleExpSub = useCallback((id: string) => {
    setSettings(prev => {
      const sel = new Set(prev.expirationSubscriptions || []);
      if (sel.has(id)) sel.delete(id); else sel.add(id);
      return { ...prev, expirationSubscriptions: [...sel] };
    });
    setIsDirty(true);
  }, []);

  const insertVar = (field: 'emailIntro' | 'expirationEmailBody', key: string) => {
    update(field, settings[field] + `{{${key}}}`);
  };

  return (
    <div className="p-8 max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Zap size={22} className="text-az-600" /> Automations
          </h2>
          <p className="text-gray-400 text-sm mt-1">
            Scheduled, non-interactive workflows. Emails are sent as{' '}
            {senderFrom
              ? <code className="bg-gray-100 px-1 rounded">{senderFrom}</code>
              : <span className="text-orange-500">no sender configured — set one in Settings → Email</span>}
          </p>
        </div>
        <button onClick={loadStatus} className="az-btn-outline">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* ═══ Automation: Scheduled Assessments ═══ */}
      <div className="az-card overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 cursor-pointer hover:bg-gray-50"
          onClick={() => setExpanded(p => ({ ...p, schedule: !p.schedule }))}>
          <div className="w-9 h-9 rounded-xl bg-az-100 flex items-center justify-center flex-shrink-0">
            <Clock size={17} className="text-az-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-900">Scheduled Assessments</p>
            <p className="text-xs text-gray-400">
              Runs the selected assessments on a schedule and emails a report.
              {status?.enabled && <span className="ml-1 text-az-600">Active · {status.schedule}</span>}
            </p>
          </div>
          <button
            onClick={e => { e.stopPropagation(); update('enabled', !settings.enabled); }}
            className="flex items-center gap-1.5 text-sm flex-shrink-0"
          >
            {settings.enabled
              ? <><ToggleRight size={24} className="text-az-600" /> <span className="text-az-700 font-medium text-xs">Enabled</span></>
              : <><ToggleLeft size={24} className="text-gray-400" /> <span className="text-gray-500 text-xs">Disabled</span></>}
          </button>
          <ChevronRight size={16} className={`text-gray-400 transition-transform ${expanded.schedule ? 'rotate-90' : ''}`} />
        </div>

        {expanded.schedule && (
          <div className="border-t border-gray-100 p-5 space-y-5">
            <ScheduleEditor key={String(loaded)} cron={settings.schedule} onChange={cron => update('schedule', cron)} />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Assessments to run</label>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {ASSESSMENT_TOGGLES.map(a => (
                  <label key={a.field} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer" title={a.hint}>
                    <input type="checkbox" checked={!!settings[a.field]}
                      onChange={e => update(a.field, e.target.checked)} className="rounded accent-az-600" />
                    {a.label}
                  </label>
                ))}
                <button onClick={triggerNow} disabled={isTriggering || !ASSESSMENT_TOGGLES.some(a => settings[a.field])}
                  className="az-btn-outline ml-auto">
                  {isTriggering ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                  Run Now
                </button>
              </div>
              {settings.runM365 && (
                <p className="text-xs text-gray-400 mt-2">
                  M365 Assessment skips the <code>bulk</code> category (scripts that modify users) during unattended runs.
                </p>
              )}
              {settings.runEntra && (
                <p className="text-xs text-gray-400 mt-2">
                  <EntraSpectorName /> snapshots whichever sources are selected under <i>Snapshot scope</i> on its own page
                  (saved per tenant). Sources the app can't read are skipped and don't fail the run.
                </p>
              )}
            </div>

            {/* Email report */}
            <div className="border-t border-gray-100 pt-4 space-y-4">
              <div className="flex items-center gap-2">
                <Mail size={15} className="text-az-600" />
                <h4 className="font-medium text-gray-800 text-sm">Email report</h4>
                <button onClick={() => update('emailEnabled', !settings.emailEnabled)} className="ml-auto flex items-center gap-1.5">
                  {settings.emailEnabled
                    ? <ToggleRight size={20} className="text-az-600" />
                    : <ToggleLeft size={20} className="text-gray-400" />}
                </button>
              </div>

              {settings.emailEnabled && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">To (recipients)</label>
                    <input className="az-input" type="text" value={settings.emailTo}
                      onChange={e => update('emailTo', e.target.value)} placeholder="team@company.com; ops@company.com" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                    <input className="az-input" type="text" value={settings.emailSubject}
                      onChange={e => update('emailSubject', e.target.value)} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Message body</label>
                    <textarea className="az-input font-mono text-xs leading-relaxed" rows={5}
                      value={settings.emailIntro} onChange={e => update('emailIntro', e.target.value)} />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {reportVars.map(v => (
                        <button key={v.key} onClick={() => insertVar('emailIntro', v.key)} title={v.label}
                          className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-az-50 text-az-700 border border-az-200 hover:bg-az-100">
                          {'{{'}{v.key}{'}}'}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-gray-400 mt-1.5">Hover a variable to see what it contains. Numbers cover the reports selected below.</p>
                  </div>
                  <EmailReportPicker
                    catalog={emailCatalog}
                    selected={settings.emailReports}
                    onChange={sel => update('emailReports', sel)}
                  />
                  <div className="flex items-center gap-3">
                    <button onClick={refreshPreview} className="az-btn-outline"><Eye size={14} /> Preview</button>
                    <button onClick={sendTestEmail} disabled={isTestingEmail || !settings.emailTo || !senderFrom} className="az-btn-outline">
                      {isTestingEmail ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      Send test email
                    </button>
                  </div>
                  {showPreview && (
                    <div className="border border-gray-200 rounded-xl overflow-hidden">
                      <div className="bg-gray-50 px-4 py-2.5 border-b border-gray-200 flex items-center gap-2">
                        <Code size={13} className="text-gray-400" />
                        <span className="text-xs text-gray-500">Subject:</span>
                        <span className="text-xs font-medium text-gray-800 truncate">{previewSubject}</span>
                        <button onClick={() => setShowPreview(false)} className="ml-auto text-gray-400 hover:text-gray-600">
                          <ChevronDown size={16} />
                        </button>
                      </div>
                      <iframe title="Email preview" srcDoc={previewHtml} className="w-full bg-white" style={{ height: 420, border: 'none' }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ═══ Automation: Expiration Policy ═══ */}
      <div className="az-card overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 cursor-pointer hover:bg-gray-50"
          onClick={() => setExpanded(p => ({ ...p, expiration: !p.expiration }))}>
          <div className="w-9 h-9 rounded-xl bg-orange-100 flex items-center justify-center flex-shrink-0">
            <Timer size={17} className="text-orange-500" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-900">Expiration Policy</p>
            <p className="text-xs text-gray-400">
              Warns owners 7 / 3 / 1 day(s) ahead, then marks resource groups whose expiration date is reached as EXPIRED and can move their resources to another subscription.
            </p>
          </div>
          <button
            onClick={e => { e.stopPropagation(); update('expirationEnabled', !settings.expirationEnabled); }}
            className="flex items-center gap-1.5 text-sm flex-shrink-0"
          >
            {settings.expirationEnabled
              ? <><ToggleRight size={24} className="text-az-600" /> <span className="text-az-700 font-medium text-xs">Enabled</span></>
              : <><ToggleLeft size={24} className="text-gray-400" /> <span className="text-gray-500 text-xs">Disabled</span></>}
          </button>
          <ChevronRight size={16} className={`text-gray-400 transition-transform ${expanded.expiration ? 'rotate-90' : ''}`} />
        </div>

        {expanded.expiration && (
          <div className="border-t border-gray-100 p-5 space-y-5">
            <div className="flex items-start gap-2 bg-orange-50 border border-orange-100 rounded-lg px-3 py-2.5">
              <AlertTriangle size={15} className="text-orange-500 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-orange-800 leading-relaxed">
                When the <code>{settings.expirationTagName}</code> tag (value format <code>DD.MM.YYYY</code>) reaches its
                date, its value is replaced with <code>EXPIRED</code>. If moving is enabled below, the resource
                group's resources are also moved to the target subscription. <strong>Nothing is deleted.</strong>{' '}
                Malformed dates are skipped. Warnings go to the RG's <code>{settings.ownerTagName}</code> tag when it
                contains a valid email; without one, no mail is sent.
              </p>
            </div>

            {/* Subscriptions picker */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Applies to subscriptions</label>
              <button onClick={() => subs.length ? setSubsOpen(v => !v) : loadSubs()} className="az-btn-outline">
                {subsLoading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                {subs.length
                  ? `Subscriptions: ${(settings.expirationSubscriptions || []).length} selected`
                  : 'Load subscriptions'}
                {subs.length > 0 && <ChevronDown size={13} className={subsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />}
              </button>
              {subsOpen && subs.length > 0 && (
                <div className="mt-2 max-w-md bg-white rounded-xl border border-gray-200">
                  <div className="px-3 py-2 border-b border-gray-50">
                    <div className="flex items-center gap-2 border rounded-lg px-2 py-1.5">
                      <Search size={12} className="text-gray-400" />
                      <input className="flex-1 text-xs outline-none" placeholder="Search subscriptions…"
                        value={subSearch} onChange={e => setSubSearch(e.target.value)} autoFocus />
                      {subSearch && <button onClick={() => setSubSearch('')} className="text-gray-300 hover:text-gray-500"><X size={12} /></button>}
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    {subs
                      .filter(s => {
                        const q = subSearch.toLowerCase();
                        return !q || s.displayName.toLowerCase().includes(q) || s.subscriptionId.includes(q);
                      })
                      .map(s => (
                        <label key={s.subscriptionId} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                          <input type="checkbox" className="rounded accent-az-600"
                            checked={(settings.expirationSubscriptions || []).includes(s.subscriptionId)}
                            onChange={() => toggleExpSub(s.subscriptionId)} />
                          <span className="text-xs text-gray-700 truncate flex-1">{s.displayName}</span>
                        </label>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expiration tag name</label>
                <input className="az-input" type="text" value={settings.expirationTagName}
                  onChange={e => update('expirationTagName', e.target.value)} placeholder="Expiration" />
                <p className="text-xs text-gray-400 mt-1">Value must be DD.MM.YYYY</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Owner tag name</label>
                <input className="az-input" type="text" value={settings.ownerTagName}
                  onChange={e => update('ownerTagName', e.target.value)} placeholder="Owner" />
                <p className="text-xs text-gray-400 mt-1">Warning recipient (must be an email)</p>
              </div>
            </div>

            {/* Move expired resource groups */}
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
                <input type="checkbox" className="rounded accent-az-600" checked={settings.expirationMoveEnabled}
                  onChange={e => update('expirationMoveEnabled', e.target.checked)} />
                Move the resources of expired resource groups to another subscription
              </label>
              {settings.expirationMoveEnabled && (
                <div className="ml-6 space-y-2">
                  <label className="block text-sm text-gray-700">Target subscription</label>
                  {subs.length > 0 ? (
                    <select className="az-input max-w-md" value={settings.expirationTargetSubscription}
                      onChange={e => update('expirationTargetSubscription', e.target.value)}>
                      <option value="">— select a subscription —</option>
                      {subs.map(sub => <option key={sub.subscriptionId} value={sub.subscriptionId}>{sub.displayName}</option>)}
                    </select>
                  ) : (
                    <p className="text-xs text-gray-400">Subscriptions are loading… use “Load subscriptions” above if this stays empty.</p>
                  )}
                  {settings.expirationMoveEnabled && !settings.expirationTargetSubscription && (
                    <p className="text-xs text-orange-600">No target selected: expired groups will only be tagged, nothing is moved.</p>
                  )}
                  {(settings.expirationSubscriptions || []).includes(settings.expirationTargetSubscription) && settings.expirationTargetSubscription && (
                    <p className="text-xs text-gray-500">The target subscription is also in the list above; it is skipped when scanning.</p>
                  )}
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Each resource group gets a same-named group in the target (created with the same location and tags if
                    missing), then its resources are moved with Azure's resource move. Azure validates the move first; resource
                    types that cannot be moved make that group fail and stay where they are, and the attempt is retried on the
                    next check. The source group stays behind, tagged <code>EXPIRED</code>. The service principal needs
                    Contributor on both subscriptions.
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Check schedule</label>
              <ScheduleEditor key={String(loaded)} cron={settings.expirationSchedule} onChange={cron => update('expirationSchedule', cron)} />
            </div>

            {/* Warning email template */}
            <div className="border-t border-gray-100 pt-4 space-y-3">
              <h4 className="font-medium text-gray-800 text-sm flex items-center gap-1.5">
                <Mail size={14} className="text-az-600" /> Warning email (sent 7, 3 and 1 day before expiry)
              </h4>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                <input className="az-input" type="text" value={settings.expirationEmailSubject}
                  onChange={e => update('expirationEmailSubject', e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Body</label>
                <textarea className="az-input font-mono text-xs leading-relaxed" rows={7}
                  value={settings.expirationEmailBody} onChange={e => update('expirationEmailBody', e.target.value)} />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {EXPIRY_VARS.map(v => (
                    <button key={v} onClick={() => insertVar('expirationEmailBody', v)}
                      className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-az-50 text-az-700 border border-az-200 hover:bg-az-100">
                      {'{{'}{v}{'}}'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Coming soon */}
      <div className="az-card p-5 border border-dashed border-az-300 bg-az-50">
        <div className="flex items-start gap-2">
          <AlertCircle size={16} className="text-az-500 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-az-800">More automations coming soon</p>
            <p className="text-xs text-az-600 mt-1">Tag compliance enforcement and idle-resource shutdown are planned for a future release.</p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={isSaving || !isDirty} className="az-btn-primary px-6 py-2.5">
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Save
        </button>
      </div>

      {/* Log */}
      {log.length > 0 && (
        <div className="az-card p-5">
          <h4 className="font-semibold text-gray-800 text-sm mb-3">Recent Activity</h4>
          <div className="space-y-2">
            {log.map(entry => {
              const { label, color } = describeStatus(entry.status);
              return (
                <div key={entry.id} className="flex items-start gap-3 py-2 border-b border-gray-50 last:border-0">
                  <span className={`text-xs font-medium flex-shrink-0 mt-0.5 ${color}`}>{label}</span>
                  <span className="text-xs text-gray-400 flex-shrink-0">{new Date(entry.runTimestamp).toLocaleString()}</span>
                  {entry.details && <span className="text-xs text-gray-500 truncate">{entry.details}</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Small reusable controls ────────────────────────────────────────────────────

const reportLabel = (name: string) => name.replace(/\.(ps1|kql)$/i, '').replace(/^Az-Report-/, '').replace(/-/g, ' ');

/**
 * Chooses which reports appear in the email's breakdown table. `selected` null
 * means "all" (so reports added later are included automatically); once the list
 * is narrowed, exactly the ticked reports are listed.
 */
function EmailReportPicker({ catalog, selected, onChange }: {
  catalog: EmailReportSection[];
  selected: string[] | null;
  onChange: (sel: string[] | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  const allKeys = catalog.flatMap(s => s.groups.flatMap(g => g.reports.map(r => r.key)));
  const chosen = new Set(selected && selected.length > 0 ? selected : allKeys);
  const count = allKeys.filter(k => chosen.has(k)).length;

  // At least one report must stay ticked: an empty list would mean "everything" again.
  const commit = (next: Set<string>) => {
    const keys = allKeys.filter(k => next.has(k));
    if (keys.length === 0) { toast.error('Keep at least one report in the email'); return; }
    onChange(keys.length === allKeys.length ? null : keys);
  };

  const toggleMany = (keys: string[], on: boolean) => {
    const next = new Set(chosen);
    keys.forEach(k => (on ? next.add(k) : next.delete(k)));
    commit(next);
  };

  return (
    <div className="border border-gray-200 rounded-xl">
      <button onClick={() => setOpen(v => !v)} className="w-full flex items-center gap-2 px-4 py-2.5 text-left hover:bg-gray-50 rounded-xl">
        <ChevronRight size={14} className={`text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`} />
        <span className="text-sm font-medium text-gray-700">Reports in the email table</span>
        <span className="ml-auto text-xs text-gray-500">
          {allKeys.length === 0 ? 'loading…' : count === allKeys.length ? `All ${count} reports` : `${count} of ${allKeys.length} selected`}
        </span>
      </button>

      {open && (
        <div className="border-t border-gray-100 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-400">Reports that have never run are skipped automatically.</p>
            <button onClick={() => onChange(null)} disabled={count === allKeys.length}
              className="text-xs text-az-600 hover:underline disabled:text-gray-300 disabled:no-underline">Select all</button>
          </div>

          {catalog.map(section => {
            const keys = section.groups.flatMap(g => g.reports.map(r => r.key));
            if (keys.length === 0) return null;
            const on = keys.filter(k => chosen.has(k)).length;
            const isOpen = !!openSections[section.type];
            return (
              <div key={section.type} className="border border-gray-100 rounded-lg">
                <div className="flex items-center gap-2 px-3 py-2">
                  <input type="checkbox" className="rounded accent-az-600" checked={on === keys.length}
                    ref={el => { if (el) el.indeterminate = on > 0 && on < keys.length; }}
                    onChange={e => toggleMany(keys, e.target.checked)} aria-label={`Select all ${section.label}`} />
                  <button className="flex-1 flex items-center gap-2 text-left"
                    onClick={() => setOpenSections(p => ({ ...p, [section.type]: !p[section.type] }))}>
                    <span className="text-sm text-gray-800">{section.label}</span>
                    <span className="text-xs text-gray-400">{on} / {keys.length}</span>
                    <ChevronDown size={13} className={`ml-auto text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                </div>
                {isOpen && (
                  <div className="border-t border-gray-100 px-3 py-2 max-h-64 overflow-y-auto space-y-2">
                    {section.groups.map(g => (
                      <div key={g.category}>
                        {section.groups.length > 1 && (
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-1">{g.category}</p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                          {g.reports.map(r => (
                            <label key={r.key} className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer min-w-0">
                              <input type="checkbox" className="rounded accent-az-600 flex-shrink-0" checked={chosen.has(r.key)}
                                onChange={e => toggleMany([r.key], e.target.checked)} />
                              <span className="truncate" title={r.name}>{reportLabel(r.name)}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Friendly schedule builder (hourly / daily / weekly / monthly / custom cron).
 * Owns the friendly form of the schedule; reports every change as a cron string.
 * Remount it (key) after the saved cron has loaded so it starts from that value.
 */
function ScheduleEditor({ cron, onChange }: { cron: string; onChange: (cron: string) => void }) {
  const [friendly, setFriendly] = useState<FriendlySchedule>(() => cronToFriendly(cron));

  const patch = (p: Partial<FriendlySchedule>) => {
    const next = { ...friendly, ...p };
    setFriendly(next);
    if (next.frequency !== 'custom') onChange(friendlyToCron(next));
  };

  return (
    <div className="space-y-5">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
          <Calendar size={14} className="text-az-600" /> How often?
        </label>
        <div className="flex flex-wrap gap-2">
          {FREQUENCIES.map(f => (
            <button key={f.value} onClick={() => patch({ frequency: f.value })}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                friendly.frequency === f.value ? 'bg-az-600 text-white border-az-600' : 'border-gray-200 text-gray-600 hover:border-az-300'
              }`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {friendly.frequency === 'hourly' && (
        <div className="flex items-center gap-3 text-sm text-gray-700">
          <span>Run every</span>
          <NumberSelect value={friendly.everyHours} min={1} max={23} onChange={v => patch({ everyHours: v })} />
          <span>hour(s), at minute</span>
          <NumberSelect value={friendly.minute} min={0} max={59} pad onChange={v => patch({ minute: v })} />
        </div>
      )}
      {friendly.frequency === 'daily' && (
        <TimePicker hour={friendly.hour} minute={friendly.minute} onChange={(h, m) => patch({ hour: h, minute: m })} />
      )}
      {friendly.frequency === 'weekly' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map(d => (
              <button key={d.value} onClick={() => patch({ weekday: d.value })}
                className={`w-12 py-1.5 rounded-lg text-xs font-medium border ${
                  friendly.weekday === d.value ? 'bg-az-600 text-white border-az-600' : 'border-gray-200 text-gray-600 hover:border-az-300'
                }`}>
                {d.label}
              </button>
            ))}
          </div>
          <TimePicker hour={friendly.hour} minute={friendly.minute} onChange={(h, m) => patch({ hour: h, minute: m })} />
        </div>
      )}
      {friendly.frequency === 'monthly' && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 text-sm text-gray-700">
            <span>On day</span>
            <NumberSelect value={friendly.dayOfMonth} min={1} max={31} onChange={v => patch({ dayOfMonth: v })} />
            <span>of the month</span>
          </div>
          <TimePicker hour={friendly.hour} minute={friendly.minute} onChange={(h, m) => patch({ hour: h, minute: m })} />
        </div>
      )}
      {friendly.frequency === 'custom' && (
        <input className="az-input font-mono" type="text" value={cron}
          onChange={e => onChange(e.target.value)} placeholder="0 6 * * 1" />
      )}

      <div className="flex items-center gap-2 bg-az-50 border border-az-100 rounded-lg px-3 py-2.5">
        <Clock size={14} className="text-az-600 flex-shrink-0" />
        <span className="text-sm text-az-800">{describeSchedule(friendly, cron)}</span>
        <code className="ml-auto text-[11px] text-az-600 bg-white px-1.5 py-0.5 rounded border border-az-100">{cron}</code>
      </div>
    </div>
  );
}

function TimePicker({ hour, minute, onChange }: { hour: number; minute: number; onChange: (h: number, m: number) => void }) {
  return (
    <div className="flex items-center gap-2 text-sm text-gray-700">
      <span className="font-medium text-gray-700">At</span>
      <NumberSelect value={hour} min={0} max={23} pad onChange={h => onChange(h, minute)} />
      <span className="text-gray-400">:</span>
      <NumberSelect value={minute} min={0} max={59} pad onChange={m => onChange(hour, m)} />
    </div>
  );
}

function NumberSelect({ value, min, max, onChange, pad }: { value: number; min: number; max: number; onChange: (v: number) => void; pad?: boolean }) {
  const opts: number[] = [];
  for (let i = min; i <= max; i++) opts.push(i);
  return (
    <div className="relative">
      <select value={value} onChange={e => onChange(Number(e.target.value))}
        className="appearance-none az-input py-1.5 pl-3 pr-8 w-auto cursor-pointer">
        {opts.map(o => <option key={o} value={o}>{pad ? String(o).padStart(2, '0') : o}</option>)}
      </select>
      <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
    </div>
  );
}

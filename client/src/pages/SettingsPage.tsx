import { useState, useEffect, useCallback } from 'react';
import {
  Save, TestTube, Loader2, CheckCircle, XCircle,
  Key, Building2, FolderOpen, Cloud, Layers, RefreshCw, Search, Mail, Users,
} from 'lucide-react';
import { settingsApi } from '../services/api';
import toast from 'react-hot-toast';
import TenantManager from '../components/TenantManager';
import { isScannableState, subscriptionStateClass } from '../utils/subscriptions';
import type { AppSettings, AzSubscription } from '../types';

const defaults: AppSettings = {
  tenantId: '',
  clientId: '',
  clientSecret: '',
  certificatePath: '',
  certificateThumbprint: '',
  subscriptionId: '',
  selectedSubscriptions: [],
  skipDisabledSubscriptions: true,
  ignoreTagName: '',
  ignoreTagValue: '',
  emailFrom: '',
  exchangeOrganization: '',
  customAzScriptsPath: '',
  customKqlScriptsPath: '',
  customM365ScriptsPath: '',
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings>(defaults);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isDirty, setIsDirty]   = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const [mailResult, setMailResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [isValidatingMail, setIsValidatingMail] = useState(false);

  const [subs, setSubs] = useState<AzSubscription[]>([]);
  const [subsLoading, setSubsLoading] = useState(false);
  const [subsError, setSubsError] = useState<string | null>(null);
  const [subFilter, setSubFilter] = useState('');

  useEffect(() => {
    settingsApi.get()
      .then(s => setSettings({ ...defaults, ...s, selectedSubscriptions: s.selectedSubscriptions || [] }))
      .catch(() => {});
  }, []);

  const update = useCallback((field: keyof AppSettings, value: any) => {
    setSettings(prev => ({ ...prev, [field]: value }));
    setIsDirty(true);
    setTestResult(null);
  }, []);

  const loadSubscriptions = useCallback(async (refresh?: boolean) => {
    setSubsLoading(true);
    setSubsError(null);
    try {
      // Persist current credentials first so the server can authenticate.
      if (isDirty) { await settingsApi.save(settings); setIsDirty(false); }
      const list = await settingsApi.subscriptions(refresh);
      setSubs(list);
      if (list.length === 0) setSubsError('No subscriptions visible to this Service Principal.');
    } catch (err: any) {
      setSubsError(err.message);
      toast.error('Could not load subscriptions: ' + err.message);
    } finally {
      setSubsLoading(false);
    }
  }, [settings, isDirty]);

  const validateMailSend = useCallback(async () => {
    setIsValidatingMail(true);
    setMailResult(null);
    try {
      if (isDirty) { await settingsApi.save(settings); setIsDirty(false); }
      const result = await settingsApi.validateMailSend();
      setMailResult(result);
      if (result.valid) toast.success('Mail.Send validated');
      else toast.error(result.message);
    } catch (err: any) {
      setMailResult({ valid: false, message: err.message });
    } finally {
      setIsValidatingMail(false);
    }
  }, [settings, isDirty]);

  const toggleSub = useCallback((id: string) => {
    setSettings(prev => {
      const sel = new Set(prev.selectedSubscriptions || []);
      if (sel.has(id)) sel.delete(id); else sel.add(id);
      return { ...prev, selectedSubscriptions: [...sel] };
    });
    setIsDirty(true);
  }, []);

  const setAllSubs = useCallback((checked: boolean) => {
    setSettings(prev => ({
      ...prev,
      selectedSubscriptions: checked ? subs.map(s => s.subscriptionId) : [],
    }));
    setIsDirty(true);
  }, [subs]);

  const save = useCallback(async () => {
    setIsSaving(true);
    try {
      await settingsApi.save(settings);
      toast.success('Settings saved');
      setIsDirty(false);
    } catch (err: any) {
      toast.error('Save failed: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  }, [settings]);

  const testConnection = useCallback(async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      if (isDirty) { await settingsApi.save(settings); setIsDirty(false); }
      const result = await settingsApi.test();
      setTestResult(result);
      if (result.success) toast.success('Connection configured correctly');
      else toast.error(result.message);
    } catch (err: any) {
      setTestResult({ success: false, message: err.message });
    } finally {
      setIsTesting(false);
    }
  }, [settings, isDirty]);

  return (
    <div className="p-8 max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Settings</h2>
        <p className="text-gray-400 text-sm mt-1">Manage tenants, then configure the active tenant's Service Principal, Microsoft 365 and email settings.</p>
      </div>

      <TenantManager />

      {/* Tenant & App */}
      <Section icon={<Building2 size={18} className="text-az-600" />} title="Azure Entra ID / Tenant">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Tenant ID">
            <input className="az-input" type="text" value={settings.tenantId}
              onChange={e => update('tenantId', e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
          </Field>
          <Field label="Client ID (App ID)">
            <input className="az-input" type="text" value={settings.clientId}
              onChange={e => update('clientId', e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
          </Field>
        </div>
        <Field label="Default Subscription ID" hint="Optional fallback used when no subscriptions are selected below">
          <input className="az-input" type="text" value={settings.subscriptionId}
            onChange={e => update('subscriptionId', e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
        </Field>
      </Section>

      {/* Subscriptions */}
      <Section icon={<Layers size={18} className="text-az-600" />} title="Subscriptions">
        <p className="text-sm text-gray-500 -mt-1">
          Choose which subscriptions to assess. KQL queries and Az scripts run across all selected
          subscriptions, and every result row is tagged with its subscription.
        </p>

        <label className="flex items-start gap-3 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.skipDisabledSubscriptions !== false}
            onChange={e => update('skipDisabledSubscriptions', e.target.checked)}
            className="rounded accent-az-600 mt-0.5"
          />
          <span>
            <span className="block text-sm font-medium text-gray-800">Skip disabled subscriptions</span>
            <span className="block text-xs text-gray-500 mt-0.5">
              Ignores <strong>Disabled</strong> and <strong>Deleted</strong> subscriptions in KQL, Az, RG Governance, Az Governance and the
              Expiration Policy — even if selected below. <strong>Warned</strong> and <strong>Past due</strong> subscriptions
              are still scanned: they are live and still generating cost.
            </span>
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button onClick={() => loadSubscriptions(false)} disabled={subsLoading} className="az-btn-outline">
            {subsLoading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {subs.length > 0 ? 'Reload' : 'Load subscriptions'}
          </button>
          {subs.length > 0 && (
            <>
              <button onClick={() => loadSubscriptions(true)} disabled={subsLoading} className="text-xs text-gray-400 hover:text-gray-600">
                Force refresh
              </button>
              <span className="text-xs text-gray-400 ml-auto">
                {(settings.selectedSubscriptions?.length || 0)} of {subs.length} selected
              </span>
            </>
          )}
        </div>

        {subsError && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">{subsError}</div>
        )}

        {subs.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  className="az-input pl-9"
                  type="text"
                  value={subFilter}
                  onChange={e => setSubFilter(e.target.value)}
                  placeholder="Filter subscriptions…"
                />
              </div>
              <button onClick={() => setAllSubs(true)}  className="text-xs text-az-600 hover:underline whitespace-nowrap">Select all</button>
              <button onClick={() => setAllSubs(false)} className="text-xs text-gray-400 hover:underline whitespace-nowrap">Clear</button>
            </div>

            <div className="border border-gray-200 rounded-xl divide-y divide-gray-50 max-h-72 overflow-y-auto">
              {subs
                .filter(s => {
                  const q = subFilter.toLowerCase();
                  return !q || s.displayName.toLowerCase().includes(q) || s.subscriptionId.includes(q);
                })
                .map(s => {
                  const checked = (settings.selectedSubscriptions || []).includes(s.subscriptionId);
                  const skipped = settings.skipDisabledSubscriptions !== false && !isScannableState(s.state);
                  return (
                    <label key={s.subscriptionId}
                      className={`flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 cursor-pointer ${skipped ? 'opacity-50' : ''}`}
                      title={skipped ? 'Skipped during scans — subscription is not active' : undefined}>
                      <input type="checkbox" checked={checked} onChange={() => toggleSub(s.subscriptionId)} className="rounded accent-az-600" />
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-medium truncate ${skipped ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{s.displayName}</p>
                        <p className="text-[11px] text-gray-400 font-mono truncate">{s.subscriptionId}</p>
                      </div>
                      {skipped && <span className="text-[10px] text-gray-400 italic">skipped</span>}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${subscriptionStateClass(s.state)}`}>{s.state}</span>
                    </label>
                  );
                })}
            </div>
          </div>
        )}
      </Section>

      {/* Auth */}
      <Section icon={<Key size={18} className="text-az-600" />} title="Authentication">
        <p className="text-sm text-gray-500 mb-4">
          Prefer certificate authentication for production use. Client secret is the simpler alternative.
        </p>
        <div className="space-y-4">
          <Field label="Certificate Thumbprint" hint="Recommended — load from Windows Certificate Store">
            <input className="az-input" type="text" value={settings.certificateThumbprint}
              onChange={e => update('certificateThumbprint', e.target.value)} placeholder="ABC123DEF456..." />
          </Field>
          <Field label="Certificate File Path (.pfx / .pem)" hint="Alternative: load certificate from a file">
            <input className="az-input" type="text" value={settings.certificatePath}
              onChange={e => update('certificatePath', e.target.value)} placeholder="C:\certs\azbioma.pfx" />
          </Field>
          <div className="border-t border-gray-100 pt-4">
            <Field label="Client Secret" hint="Simpler, but less secure than certificate auth">
              <input className="az-input" type="password" value={settings.clientSecret}
                onChange={e => update('clientSecret', e.target.value)} placeholder="Enter client secret..." />
            </Field>
          </div>
        </div>
      </Section>

      {/* Microsoft 365 */}
      <Section icon={<Users size={18} className="text-az-600" />} title="Microsoft 365">
        <p className="text-sm text-gray-500 -mt-1">
          Used by M365 Assessment scripts. Microsoft Graph uses the Service Principal configured above
          (grant the relevant <strong>Application</strong> permissions, e.g. User.Read.All, Directory.Read.All,
          AuditLog.Read.All, Application.Read.All).
        </p>
        <Field
          label="Exchange Online organization"
          hint="Tenant domain (e.g. contoso.onmicrosoft.com). Leave empty to skip Exchange Online — mailbox scripts will then fail. Requires certificate auth: app-only EXO does not support client secrets."
        >
          <input className="az-input" type="text" value={settings.exchangeOrganization}
            onChange={e => update('exchangeOrganization', e.target.value)} placeholder="contoso.onmicrosoft.com" />
        </Field>
      </Section>

      {/* Email (Microsoft Graph) */}
      <Section icon={<Mail size={18} className="text-az-600" />} title="Email (Microsoft Graph)">
        <p className="text-sm text-gray-500 -mt-1">
          All platform emails (assessment reports, expiration warnings) are sent via Microsoft Graph
          <code className="bg-gray-100 px-1 rounded mx-1">sendMail</code>
          as this mailbox. Requires the <strong>Mail.Send</strong> application permission (admin consent)
          on the Service Principal, and the mailbox must be a licensed Exchange Online mailbox.
        </p>
        <Field label="From address (sender mailbox)">
          <input className="az-input" type="email" value={settings.emailFrom}
            onChange={e => update('emailFrom', e.target.value)} placeholder="reports@company.com" />
        </Field>
        <div className="flex items-center gap-3">
          <button onClick={validateMailSend} disabled={isValidatingMail} className="az-btn-outline">
            {isValidatingMail ? <Loader2 size={14} className="animate-spin" /> : <TestTube size={14} />}
            Validate Mail.Send
          </button>
        </div>
        {mailResult && (
          <div className={`rounded-xl p-3 flex items-start gap-2 ${mailResult.valid ? 'bg-az-50 border border-az-200' : 'bg-red-50 border border-red-200'}`}>
            {mailResult.valid
              ? <CheckCircle size={16} className="text-az-600 mt-0.5 flex-shrink-0" />
              : <XCircle size={16} className="text-red-500 mt-0.5 flex-shrink-0" />}
            <p className={`text-xs ${mailResult.valid ? 'text-az-700' : 'text-red-700'}`}>{mailResult.message}</p>
          </div>
        )}
      </Section>

      {/* Script Paths */}
      <Section icon={<FolderOpen size={18} className="text-az-600" />} title="Script Paths">
        <p className="text-sm text-gray-500 mb-4">
          Override the default script directories with custom paths.
        </p>
        <div className="space-y-4">
          <Field label="Az Scripts Directory" hint="Folder containing Az PowerShell .ps1 files">
            <input className="az-input" type="text" value={settings.customAzScriptsPath}
              onChange={e => update('customAzScriptsPath', e.target.value)} placeholder="C:\Scripts\Az" />
          </Field>
          <Field label="KQL Scripts Directory" hint="Folder with category subfolders containing .kql files">
            <input className="az-input" type="text" value={settings.customKqlScriptsPath}
              onChange={e => update('customKqlScriptsPath', e.target.value)} placeholder="C:\Scripts\KQL" />
          </Field>
          <Field label="M365 Scripts Directory" hint="Folder with category subfolders containing M365 .ps1 files">
            <input className="az-input" type="text" value={settings.customM365ScriptsPath}
              onChange={e => update('customM365ScriptsPath', e.target.value)} placeholder="C:\Scripts\M365" />
          </Field>
        </div>
      </Section>

      {/* Azure RBAC note */}
      <div className="az-card p-5 border-l-4 border-az-400 bg-az-50">
        <div className="flex items-start gap-2">
          <Cloud size={18} className="text-az-600 mt-0.5 flex-shrink-0" />
          <div>
            <h4 className="font-semibold text-az-800 text-sm mb-1">Azure RBAC Requirements</h4>
            <ul className="text-xs text-az-700 space-y-0.5 list-disc list-inside">
              <li>Assign <strong>Reader</strong> role on the subscription(s) to the Service Principal</li>
              <li>For KQL (Resource Graph): Reader role is sufficient</li>
              <li>For Az PowerShell scripts: Reader or higher depending on the script</li>
              <li>No Graph API permissions required — only Azure RBAC</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button onClick={save} disabled={isSaving || !isDirty} className="az-btn-primary px-6 py-2.5">
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Save Settings
        </button>
        <button onClick={testConnection} disabled={isTesting} className="az-btn-outline px-6 py-2.5">
          {isTesting ? <Loader2 size={16} className="animate-spin" /> : <TestTube size={16} />}
          Test Configuration
        </button>
      </div>

      {testResult && (
        <div className={`rounded-xl p-4 flex items-center gap-3 ${testResult.success ? 'bg-az-50 border border-az-200' : 'bg-red-50 border border-red-200'}`}>
          {testResult.success
            ? <CheckCircle size={18} className="text-az-600" />
            : <XCircle size={18} className="text-red-500" />}
          <p className={`text-sm font-medium ${testResult.success ? 'text-az-700' : 'text-red-700'}`}>
            {testResult.message}
          </p>
        </div>
      )}
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="az-card p-6">
      <div className="flex items-center gap-2 mb-5">
        {icon}
        <h3 className="font-semibold text-gray-900">{title}</h3>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      {children}
      {hint && <p className="text-xs text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

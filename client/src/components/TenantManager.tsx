import { useState, useEffect, useCallback } from 'react';
import { Building2, Plus, Pencil, Trash2, Check, X, Loader2, ArrowRightLeft, AlertTriangle } from 'lucide-react';
import { tenantsApi, switchTenant, type TenantSummary } from '../services/api';
import toast from 'react-hot-toast';

/**
 * Tenant registry management. Every tenant has its own credentials, Exchange
 * Online connection, subscriptions, automations and report database — the
 * rest of the Settings page edits only the active tenant.
 */
export default function TenantManager() {
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [newName, setNewName] = useState('');
  const [switchAfterCreate, setSwitchAfterCreate] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ key: string; name: string } | null>(null);

  const load = useCallback(() => {
    tenantsApi.list().then(r => setTenants(r.tenants)).catch(err => toast.error('Could not load tenants: ' + err.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy('__create__');
    try {
      const created = await tenantsApi.create(name, switchAfterCreate);
      if (switchAfterCreate) {
        toast.success(`Created "${created.name}" — switching to it`);
        window.location.reload();
        return;
      }
      toast.success(`Created tenant "${created.name}"`);
      setNewName('');
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const saveRename = async () => {
    if (!editing) return;
    setBusy(editing.key);
    try {
      await tenantsApi.rename(editing.key, editing.name);
      const renamedActive = tenants.find(t => t.key === editing.key)?.isActive;
      setEditing(null);
      // The header switcher shows the active name; reload so it updates too.
      if (renamedActive) { window.location.reload(); return; }
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (t: TenantSummary) => {
    const msg =
      `Remove tenant "${t.name}"?\n\n` +
      `Its connection settings and automations are removed. Its report database ` +
      `(${t.dbFile}) is kept on disk and is not deleted.` +
      (t.isActive ? '\n\nThis is the active tenant — the app will switch to another one.' : '');
    if (!window.confirm(msg)) return;
    setBusy(t.key);
    try {
      const res = await tenantsApi.remove(t.key);
      toast.success(`Removed "${t.name}" (database ${res.keptDatabaseFile} kept)`);
      if (t.isActive) { window.location.reload(); return; }
      load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const doSwitch = async (t: TenantSummary) => {
    setBusy(t.key);
    try { await switchTenant(t.key); }
    catch (err: any) { toast.error(err.message); setBusy(null); }
  };

  const active = tenants.find(t => t.isActive);

  return (
    <div className="az-card p-6">
      <div className="flex items-center gap-2 mb-1">
        <Building2 size={18} className="text-az-600" />
        <h3 className="font-semibold text-gray-900">Tenants</h3>
      </div>
      <p className="text-sm text-gray-500 mb-4">
        Each tenant has its own Service Principal, Exchange Online connection, subscriptions, automations
        and report history. Switch tenants from here or the header at any time.
      </p>

      <div className="border border-gray-200 rounded-xl divide-y divide-gray-100">
        {tenants.map(t => (
          <div key={t.key} className={`flex items-center gap-3 px-4 py-3 ${t.isActive ? 'bg-az-50/60' : ''}`}>
            <div className="min-w-0 flex-1">
              {editing?.key === t.key ? (
                <div className="flex items-center gap-2">
                  <input
                    className="az-input py-1.5"
                    value={editing.name}
                    autoFocus
                    onChange={e => setEditing({ key: t.key, name: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Enter') saveRename(); if (e.key === 'Escape') setEditing(null); }}
                  />
                  <button onClick={saveRename} className="w-8 h-8 rounded-lg flex items-center justify-center bg-az-100 text-az-700 hover:bg-az-200" title="Save">
                    {busy === t.key ? <Loader2 size={13} className="animate-spin" /> : <Check size={14} />}
                  </button>
                  <button onClick={() => setEditing(null)} className="w-8 h-8 rounded-lg flex items-center justify-center bg-gray-100 text-gray-500 hover:bg-gray-200" title="Cancel">
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-sm font-medium text-gray-900 flex items-center gap-2">
                    <span className="truncate">{t.name}</span>
                    {t.isActive && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-az-600 text-white font-semibold uppercase tracking-wide">Active</span>
                    )}
                  </p>
                  <p className="text-[11px] text-gray-400 truncate mt-0.5">
                    {t.configured
                      ? <>{t.exchangeOrganization || 'No Exchange Online org'} · <span className="font-mono">{t.azureTenantId}</span></>
                      : <span className="text-orange-500 inline-flex items-center gap-1"><AlertTriangle size={10} /> Not configured yet</span>}
                  </p>
                </>
              )}
            </div>

            {editing?.key !== t.key && (
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {!t.isActive && (
                  <button onClick={() => doSwitch(t)} disabled={!!busy} className="az-btn-outline py-1.5 text-xs">
                    {busy === t.key ? <Loader2 size={12} className="animate-spin" /> : <ArrowRightLeft size={12} />}
                    Switch
                  </button>
                )}
                <button onClick={() => setEditing({ key: t.key, name: t.name })} disabled={!!busy}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100" title="Rename">
                  <Pencil size={13} />
                </button>
                <button onClick={() => remove(t)} disabled={!!busy || tenants.length <= 1}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-400"
                  title={tenants.length <= 1 ? 'The last tenant cannot be removed' : 'Remove tenant'}>
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-4">
        <input
          className="az-input py-2 max-w-xs"
          type="text"
          value={newName}
          onChange={e => setNewName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') add(); }}
          placeholder="New tenant name (e.g. Contoso)"
        />
        <button onClick={add} disabled={!newName.trim() || !!busy} className="az-btn-primary py-2">
          {busy === '__create__' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          Add tenant
        </button>
        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none">
          <input type="checkbox" checked={switchAfterCreate} onChange={e => setSwitchAfterCreate(e.target.checked)}
            className="rounded accent-az-600" />
          Switch to it after creating
        </label>
      </div>

      {active && (
        <div className="mt-5 flex items-center gap-2 rounded-lg bg-az-600 text-white px-4 py-2.5 text-sm">
          <Building2 size={15} />
          The settings below apply to <strong className="font-semibold">{active.name}</strong>.
        </div>
      )}
    </div>
  );
}

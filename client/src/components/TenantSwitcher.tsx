import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronDown, Check, Loader2, Settings2, AlertTriangle } from 'lucide-react';
import { tenantsApi, switchTenant, type TenantSummary } from '../services/api';
import toast from 'react-hot-toast';

/**
 * Header dropdown showing the active tenant and switching between tenants.
 * Switching reloads the app so every page and store starts clean on the new
 * tenant's data.
 */
export default function TenantSwitcher() {
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    tenantsApi.list().then(r => setTenants(r.tenants)).catch(() => {});
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const active = tenants.find(t => t.isActive);

  const choose = async (t: TenantSummary) => {
    if (t.isActive) { setOpen(false); return; }
    setSwitching(t.key);
    try {
      await switchTenant(t.key);
    } catch (err: any) {
      toast.error('Could not switch tenant: ' + err.message);
      setSwitching(null);
    }
  };

  if (!active) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 h-9 pl-2.5 pr-2 rounded-xl border border-gray-200 hover:border-az-300 hover:bg-az-50 transition-colors max-w-[240px]"
        title="Switch tenant"
      >
        <Building2 size={15} className="text-az-600 flex-shrink-0" />
        <span className="text-sm font-medium text-gray-800 truncate">{active.name}</span>
        {!active.configured && <AlertTriangle size={13} className="text-orange-500 flex-shrink-0" />}
        <ChevronDown size={14} className={`text-gray-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 top-11 w-72 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-gray-50 text-[11px] uppercase tracking-wider text-gray-400">
            Tenants
          </div>
          <div className="max-h-72 overflow-y-auto py-1">
            {tenants.map(t => (
              <button
                key={t.key}
                onClick={() => choose(t)}
                disabled={!!switching}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-gray-50 ${t.isActive ? 'bg-az-50/60' : ''}`}
              >
                <div className="w-4 flex-shrink-0">
                  {switching === t.key
                    ? <Loader2 size={14} className="animate-spin text-az-600" />
                    : t.isActive && <Check size={14} className="text-az-600" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-800 truncate">{t.name}</p>
                  <p className="text-[11px] text-gray-400 truncate">
                    {t.configured
                      ? (t.exchangeOrganization || t.azureTenantId)
                      : <span className="text-orange-500">Not configured</span>}
                  </p>
                </div>
              </button>
            ))}
          </div>
          <Link
            to="/settings"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-4 py-2.5 border-t border-gray-50 text-xs text-az-700 hover:bg-gray-50"
          >
            <Settings2 size={13} /> Manage tenants
          </Link>
        </div>
      )}
    </div>
  );
}

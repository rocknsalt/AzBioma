import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Routes, Route, NavLink, useLocation, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Code2,
  Terminal,
  Settings,
  Fingerprint,
  Clock,
  Info,
  CloudCog,
  Bell,
  X,
  CheckCircle,
  XCircle,
  AlertCircle,
  ShieldCheck,
  Users,
  Scale,
} from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import DashboardPage      from './pages/DashboardPage';
import KqlAssessmentPage  from './pages/KqlAssessmentPage';
import M365AssessmentPage from './pages/M365AssessmentPage';
import AzAssessmentPage   from './pages/AzAssessmentPage';
import AutorunPage        from './pages/AutorunPage';
import GovernancePage     from './pages/GovernancePage';
import EntraSpectorPage    from './pages/EntraSpectorPage';
import EntraSpectorName    from './components/EntraSpectorName';
import AzGovernancePage   from './pages/AzGovernancePage';
import SettingsPage       from './pages/SettingsPage';
import AboutPage          from './pages/AboutPage';
import GuidePage          from './pages/GuidePage';
import { useNotificationsStore } from './stores/useStore';
import TenantSwitcher from './components/TenantSwitcher';
import { IS_DEMO } from './demo/demoMode';

const navItems = [
  { to: '/',           icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/kql',        icon: Code2,           label: 'KQL Assessment' },
  { to: '/m365',       icon: Users,           label: 'M365 Assessment' },
  { to: '/az',         icon: Terminal,        label: 'Az Assessment' },
  { to: '/azgov',      icon: Scale,           label: 'Az Governance' },
  { to: '/governance', icon: ShieldCheck,     label: 'RG Governance' },
  { to: '/entra',      icon: Fingerprint,     label: <EntraSpectorName /> },
  { to: '/autorun',    icon: Clock,           label: 'Automations' },
];

const PAGE_TITLES: Record<string, ReactNode> = {
  '/':           'Dashboard',
  '/kql':        'KQL Assessment',
  '/m365':       'M365 Assessment',
  '/az':         'Az Assessment',
  '/azgov':      'Az Governance',
  '/governance': 'RG Governance',
  '/entra':      <EntraSpectorName />,
  '/autorun':    'Automations',
  '/settings':   'Settings',
  '/about':      'About',
  '/guide':      'Setup guide',
};

function NotifIcon({ type }: { type: 'success' | 'error' | 'info' }) {
  if (type === 'success') return <CheckCircle size={14} className="text-az-500 flex-shrink-0" />;
  if (type === 'error')   return <XCircle size={14} className="text-red-500 flex-shrink-0" />;
  return <AlertCircle size={14} className="text-blue-500 flex-shrink-0" />;
}

function NotificationsDropdown() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { notifications, markAllRead, dismiss, unreadCount } = useNotificationsStore();
  const count = unreadCount();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleOpen = () => {
    setOpen(v => !v);
    if (!open) markAllRead();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={handleOpen}
        className="relative w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 bg-az-600 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 w-80 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-50 flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-800">Notifications</span>
            {notifications.length > 0 && (
              <button
                onClick={() => notifications.forEach(n => dismiss(n.id))}
                className="text-xs text-gray-400 hover:text-gray-600"
              >
                Clear all
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-400">No notifications yet</div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-gray-50">
              {notifications.map(n => (
                <div key={n.id} className="px-4 py-3 flex gap-2.5 hover:bg-gray-50">
                  <div className="mt-0.5"><NotifIcon type={n.type} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-800 truncate">{n.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5 leading-snug">{n.message}</p>
                    <p className="text-[10px] text-gray-300 mt-1">{n.time.toLocaleTimeString()}</p>
                  </div>
                  <button onClick={() => dismiss(n.id)} className="text-gray-300 hover:text-gray-500 self-start mt-0.5">
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TopBar() {
  const location = useLocation();
  const title = PAGE_TITLES[location.pathname] ?? 'AzBioma';

  return (
    <header className="h-14 bg-white border-b border-gray-100 flex items-center px-6 flex-shrink-0">
      <div className="flex-1">
        <h2 className="text-sm font-semibold text-gray-800">{title}</h2>
      </div>
      <div className="flex items-center gap-1">
        <div className="mr-2"><TenantSwitcher /></div>
        <NotificationsDropdown />
        <Link
          to="/settings"
          className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
          title="Settings"
        >
          <Settings size={18} />
        </Link>
        <Link
          to="/about"
          className="w-9 h-9 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
          title="About"
        >
          <Info size={18} />
        </Link>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Toaster position="top-right" toastOptions={{ style: { borderRadius: '12px', fontSize: '13px' } }} />

      {/* Sidebar */}
      <aside className="w-56 bg-az-950 flex flex-col flex-shrink-0">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-az-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <CloudCog size={20} className="text-white" />
            </div>
            <div>
              <h1 className="text-white font-bold text-base tracking-tight leading-none">AzBioma</h1>
              <p className="text-az-400 text-[10px] mt-0.5 leading-none">Azure FinOps Platform</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          <p className="az-section-title">Navigation</p>
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-az-700 text-white shadow-sm'
                    : 'text-az-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon size={17} className="flex-shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-3 border-t border-white/5">
          <p className="text-az-600 text-[10px] px-3">&copy; 2025 Smarteo</p>
        </div>
      </aside>

      {/* Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {IS_DEMO && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 text-xs px-5 py-2 flex items-center gap-2 flex-shrink-0">
            <span className="px-1.5 py-0.5 rounded bg-amber-200 font-semibold tracking-wide">DEMO</span>
            <span>
              Sample data for a fictional tenant (AzPilot). Browse reports, history, search and comparison freely —
              Run, Save, Import and Export are switched off.
            </span>
          </div>
        )}
        <TopBar />
        <main className="flex-1 overflow-auto">
          <Routes>
            <Route path="/"         element={<DashboardPage />} />
            <Route path="/kql"      element={<KqlAssessmentPage />} />
            <Route path="/m365"     element={<M365AssessmentPage />} />
            <Route path="/az"         element={<AzAssessmentPage />} />
            <Route path="/azgov"      element={<AzGovernancePage />} />
            <Route path="/governance" element={<GovernancePage />} />
            <Route path="/entra"      element={<EntraSpectorPage />} />
            <Route path="/autorun"    element={<AutorunPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/about"    element={<AboutPage />} />
            <Route path="/guide"    element={<GuidePage />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

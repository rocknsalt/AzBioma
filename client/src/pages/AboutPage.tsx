import { Link } from 'react-router-dom';
import {
  CloudCog, Code2, Terminal, Users, ShieldCheck, Scale, Zap, Database, Building2, KeyRound, BookOpen, ArrowRight,
} from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="p-8 max-w-3xl space-y-8">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 bg-az-600 rounded-2xl flex items-center justify-center">
          <CloudCog size={28} className="text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AzBioma</h1>
          <p className="text-az-600 font-medium text-sm">Azure &amp; Microsoft 365 FinOps Platform · v1.0</p>
          <p className="text-gray-400 text-xs mt-0.5">by Smarteo</p>
        </div>
      </div>

      <p className="text-gray-600 text-sm leading-relaxed">
        AzBioma assesses Azure and Microsoft 365 tenants for cost waste, inactive resources and governance gaps.
        It runs KQL against Azure Resource Graph, Az PowerShell scripts and Microsoft Graph / Exchange Online scripts,
        stores every run in a per-tenant SQLite database, and can run unattended on a schedule. All connections
        are made outbound with a Service Principal per tenant.
      </p>

      <Link
        to="/guide"
        className="flex items-center gap-4 az-card p-5 border-az-200 bg-az-50 hover:border-az-400 transition-colors group"
      >
        <div className="w-11 h-11 rounded-xl bg-az-600 flex items-center justify-center flex-shrink-0">
          <BookOpen size={20} className="text-white" />
        </div>
        <div className="flex-1">
          <p className="font-semibold text-az-900">Setup and permissions guide</p>
          <p className="text-xs text-az-700 mt-0.5">
            Which permissions each assessment needs, how to grant them, and which ports and hosts to allow in the firewall.
          </p>
        </div>
        <ArrowRight size={18} className="text-az-600 group-hover:translate-x-0.5 transition-transform" />
      </Link>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {[
          { icon: Code2,       title: 'KQL Assessment',  desc: 'Azure Resource Graph queries' },
          { icon: Users,       title: 'M365 Assessment', desc: 'Graph and Exchange Online scripts' },
          { icon: Terminal,    title: 'Az Assessment',   desc: 'Az PowerShell across subscriptions' },
          { icon: Scale,       title: 'Az Governance',   desc: 'Policy and RBAC findings, tenant wide' },
          { icon: ShieldCheck, title: 'RG Governance',   desc: 'Resource group owners, RBAC, cost, tagging' },
          { icon: Zap,         title: 'Automations',     desc: 'Scheduled runs and expiration policy' },
          { icon: Building2,   title: 'Multi-tenant',    desc: 'Separate credentials and data per tenant' },
          { icon: Database,    title: 'SQLite',          desc: 'Local, per-tenant report history' },
          { icon: KeyRound,    title: 'Encrypted',       desc: 'Settings encrypted at rest' },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="az-card p-3.5">
            <div className="flex items-center gap-2 mb-1">
              <Icon size={14} className="text-az-600" />
              <h3 className="text-xs font-semibold text-gray-800">{title}</h3>
            </div>
            <p className="text-[11px] text-gray-500 leading-snug">{desc}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-gray-400">&copy; 2025 Smarteo. All rights reserved.</p>
    </div>
  );
}

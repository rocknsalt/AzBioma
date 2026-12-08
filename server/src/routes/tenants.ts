import { Router, Request, Response } from 'express';
import {
  getAllTenants, getActiveTenantKey, setActiveTenant,
  createTenant, renameTenant, deleteTenant, TenantProfile,
} from '../services/settingsStore';
import { reinitCron } from './autorun';

export const tenantsRouter = Router();

/** Public view of a tenant profile — never includes credentials. */
function summarize(t: TenantProfile, activeKey: string) {
  const s = t.settings;
  return {
    key: t.key,
    name: t.name,
    azureTenantId: s.tenantId || '',
    exchangeOrganization: s.exchangeOrganization || '',
    configured: !!(s.tenantId && s.clientId && (s.clientSecret || s.certificatePath || s.certificateThumbprint)),
    isActive: t.key === activeKey,
    dbFile: t.dbFile,
    createdAt: t.createdAt,
  };
}

tenantsRouter.get('/', (_req: Request, res: Response) => {
  try {
    const activeKey = getActiveTenantKey();
    res.json({ activeKey, tenants: getAllTenants().map(t => summarize(t, activeKey)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

tenantsRouter.post('/', (req: Request, res: Response) => {
  try {
    const profile = createTenant(String(req.body?.name || ''));
    if (req.body?.activate) setActiveTenant(profile.key);
    res.json(summarize(profile, getActiveTenantKey()));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

tenantsRouter.post('/active', (req: Request, res: Response) => {
  try {
    setActiveTenant(String(req.body?.key || ''));
    res.json({ success: true, activeKey: getActiveTenantKey() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

tenantsRouter.put('/:key', (req: Request, res: Response) => {
  try {
    renameTenant(String(req.params.key), String(req.body?.name || ''));
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

tenantsRouter.delete('/:key', (req: Request, res: Response) => {
  try {
    const removed = deleteTenant(String(req.params.key));
    reinitCron(); // drop the removed tenant's scheduled jobs
    res.json({ success: true, keptDatabaseFile: removed.dbFile, activeKey: getActiveTenantKey() });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

import { Router, Request, Response } from 'express';
import { getSettings, saveSettings, testConnection, getAutorunSettings, saveAutorunSettings } from '../services/settingsStore';
import { resetAuthCache, getGraphToken } from '../services/auth';
import { listSubscriptions, clearSubscriptionsCache } from '../services/subscriptions';
import { reinitCron } from './autorun';
import { clearIgnoreCache } from '../services/ignoreFilter';

export const settingsRouter = Router();

// Validates that the Service Principal's Graph token carries the Mail.Send
// application permission (decoded from the token's `roles` claim — no email is sent).
settingsRouter.post('/validate-mailsend', async (_req: Request, res: Response) => {
  try {
    const s = getSettings();
    const token = await getGraphToken();
    let roles: string[] = [];
    try {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf-8'));
      roles = Array.isArray(payload.roles) ? payload.roles : [];
    } catch {
      res.json({ valid: false, message: 'Could not decode the Graph token' });
      return;
    }

    const hasMailSend = roles.includes('Mail.Send');
    if (!hasMailSend) {
      res.json({
        valid: false,
        message: `Mail.Send is NOT granted to this Service Principal. Token roles: ${roles.length ? roles.join(', ') : '(none)'}. Grant Mail.Send (Application) with admin consent on the app registration.`,
      });
      return;
    }
    if (!s.emailFrom) {
      res.json({ valid: false, message: 'Mail.Send is granted, but no From address is configured yet.' });
      return;
    }
    res.json({ valid: true, message: `Mail.Send granted — emails will be sent as ${s.emailFrom}.` });
  } catch (err: any) {
    res.json({ valid: false, message: `Token acquisition failed: ${err.message}` });
  }
});

settingsRouter.get('/subscriptions', async (req: Request, res: Response) => {
  try {
    const force = String(req.query.refresh || '') === '1';
    const subs = await listSubscriptions(force);
    res.json(subs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

settingsRouter.get('/', (_req: Request, res: Response) => {
  try {
    const s = getSettings();
    // Mask secrets in response
    res.json({
      ...s,
      clientSecret: s.clientSecret ? '***' : '',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

settingsRouter.post('/', (req: Request, res: Response) => {
  try {
    const current = getSettings();
    const incoming = req.body;

    // Don't overwrite secrets with mask
    const merged = {
      ...current,
      ...incoming,
      clientSecret: incoming.clientSecret === '***' ? current.clientSecret : (incoming.clientSecret || ''),
    };
    saveSettings(merged);
    resetAuthCache();
    clearSubscriptionsCache();
    clearIgnoreCache();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

settingsRouter.post('/test', (_req: Request, res: Response) => {
  try {
    const result = testConnection();
    res.json({ success: result.configured, message: result.details });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

settingsRouter.get('/autorun', (_req: Request, res: Response) => {
  try {
    res.json(getAutorunSettings());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

settingsRouter.post('/autorun', (req: Request, res: Response) => {
  try {
    const current = getAutorunSettings();
    const merged = { ...current, ...req.body };
    saveAutorunSettings(merged);
    reinitCron();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

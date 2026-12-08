import { getAzureManagementToken } from './auth';
import { getSettings, getAutorunSettings } from './settingsStore';
import { sendMailViaGraph, renderTemplate } from './emailReport';
import { logAutorun } from './db';
import { filterScannableIds } from './subscriptions';

// ─── Expiration Policy automation ──────────────────────────────────────────────
//
// Scans the selected subscriptions for resource groups carrying the expiration
// tag (value format DD.MM.YYYY):
//   - 7, 3 and 1 day(s) before the date → warning email to the RG's owner tag.
//   - On (or after) the date → the tag value is replaced by EXPIRED and, when
//     enabled, the group's resources are moved into a same-named resource group
//     in the configured target subscription. Nothing is ever deleted.
// Rules:
//   - Malformed expiration values are skipped entirely (the automation must not
//     act on a tag it cannot parse).
//   - A missing or non-email owner tag means no mail is sent (expiry on the
//     due date still applies — the tag contract is the source of truth).
//   - A group already tagged EXPIRED is not expired again; it is only revisited to
//     retry a move that left resources behind.

const ARM = 'https://management.azure.com';
const WARNING_DAYS = new Set([7, 3, 1]);
const EXPIRED_VALUE = 'EXPIRED';
const MOVE_BATCH = 800; // ARM limit per moveResources call

function parseExpirationDate(value: string): Date | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim());
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
  // Reject impossible dates like 31.02.2026 (Date would roll them over)
  if (d.getUTCDate() !== Number(dd) || d.getUTCMonth() !== Number(mm) - 1) return null;
  return d;
}

function daysUntil(target: Date): number {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target.getTime() - today) / 86400000);
}

const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ─── ARM helpers ───────────────────────────────────────────────────────────────

interface ArmResult { status: number; json: any; location: string | null; retryAfter: number }

async function armJson(token: string, method: string, url: string, body?: unknown): Promise<ArmResult> {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text().catch(() => '');
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text.slice(0, 300) }; }
  return { status: res.status, json, location: res.headers.get('location'), retryAfter: Number(res.headers.get('retry-after')) || 10 };
}

const errText = (r: ArmResult) => `HTTP ${r.status} ${r.json?.error?.message || r.json?.raw || ''}`.trim().slice(0, 300);

/** Follows an ARM long-running operation (202 + Location) until it finishes. */
async function waitForOperation(token: string, first: ArmResult): Promise<{ ok: boolean; error?: string }> {
  let r = first;
  const deadline = Date.now() + 15 * 60 * 1000;
  while (r.status === 202 && r.location) {
    if (Date.now() > deadline) return { ok: false, error: 'timed out waiting for Azure to finish' };
    await new Promise(res => setTimeout(res, Math.min(r.retryAfter, 30) * 1000));
    r = await armJson(token, 'GET', r.location);
  }
  return r.status >= 200 && r.status < 300 ? { ok: true } : { ok: false, error: errText(r) };
}

async function setExpiredTag(token: string, subId: string, rgName: string, tagName: string): Promise<void> {
  const r = await armJson(
    token, 'PATCH',
    `${ARM}/subscriptions/${subId}/resourcegroups/${encodeURIComponent(rgName)}/providers/Microsoft.Resources/tags/default?api-version=2022-09-01`,
    { operation: 'Merge', properties: { tags: { [tagName]: EXPIRED_VALUE } } },
  );
  if (r.status < 200 || r.status >= 300) throw new Error(`could not set tag: ${errText(r)}`);
}

async function listRgResourceIds(token: string, subId: string, rgName: string): Promise<string[]> {
  const ids: string[] = [];
  let url: string | null = `${ARM}/subscriptions/${subId}/resourceGroups/${encodeURIComponent(rgName)}/resources?api-version=2021-04-01&$select=id`;
  while (url) {
    const r: ArmResult = await armJson(token, 'GET', url);
    if (r.status !== 200) throw new Error(`could not list resources: ${errText(r)}`);
    for (const x of r.json?.value || []) ids.push(x.id);
    url = r.json?.nextLink || null;
  }
  return ids;
}

/**
 * Moves every resource of the source group into a resource group of the same
 * name in the target subscription (created if missing, with the source's
 * location and tags). Each batch is validated first, so a resource type that
 * cannot be moved fails the batch before anything changes. Returns the number
 * of resources moved.
 */
async function moveResourceGroupContents(token: string, srcSub: string, rg: any, tagName: string, targetSub: string): Promise<number> {
  const ids = await listRgResourceIds(token, srcSub, rg.name);
  if (ids.length === 0) return 0;

  const targetRgUrl = `${ARM}/subscriptions/${targetSub}/resourcegroups/${encodeURIComponent(rg.name)}?api-version=2021-04-01`;
  const existing = await armJson(token, 'GET', targetRgUrl);
  if (existing.status === 404) {
    const created = await armJson(token, 'PUT', targetRgUrl, { location: rg.location, tags: { ...(rg.tags || {}), [tagName]: EXPIRED_VALUE } });
    if (created.status < 200 || created.status >= 300) throw new Error(`could not create target resource group: ${errText(created)}`);
  } else if (existing.status !== 200) {
    throw new Error(`could not read target resource group: ${errText(existing)}`);
  }

  const body = (batch: string[]) => ({ resources: batch, targetResourceGroup: `/subscriptions/${targetSub}/resourceGroups/${rg.name}` });
  const base = `${ARM}/subscriptions/${srcSub}/resourceGroups/${encodeURIComponent(rg.name)}`;

  let moved = 0;
  for (let i = 0; i < ids.length; i += MOVE_BATCH) {
    const batch = ids.slice(i, i + MOVE_BATCH);
    const valid = await waitForOperation(token, await armJson(token, 'POST', `${base}/validateMoveResources?api-version=2021-04-01`, body(batch)));
    if (!valid.ok) throw new Error(`move validation failed: ${valid.error}`);
    const done = await waitForOperation(token, await armJson(token, 'POST', `${base}/moveResources?api-version=2021-04-01`, body(batch)));
    if (!done.ok) throw new Error(`move failed: ${done.error}`);
    moved += batch.length;
  }
  return moved;
}

// ─── Run ───────────────────────────────────────────────────────────────────────

export async function runExpirationPolicy(): Promise<void> {
  const auto = getAutorunSettings();
  if (!auto.expirationEnabled) return;
  if (!auto.expirationSubscriptions || auto.expirationSubscriptions.length === 0) {
    console.log('[Expiration] Enabled but no subscriptions selected — nothing to do');
    return;
  }

  const app = getSettings();
  const tagName = (auto.expirationTagName || 'Expiration').trim();
  const ownerTag = (auto.ownerTagName || 'Owner').trim();
  const targetSub = auto.expirationMoveEnabled ? (auto.expirationTargetSubscription || '').trim() : '';
  if (auto.expirationMoveEnabled && !targetSub) {
    console.warn('[Expiration] Move is enabled but no target subscription is set — groups will only be tagged');
  }

  console.log(`[Expiration] Checking ${auto.expirationSubscriptions.length} subscription(s) for tag '${tagName}'`);
  logAutorun('expiration_started', `subs: ${auto.expirationSubscriptions.length}, tag: ${tagName}`);

  let warned = 0, expired = 0, moved = 0, failed = 0;
  const token = await getAzureManagementToken();

  const { kept: expirationSubs, skipped } = await filterScannableIds(auto.expirationSubscriptions);
  if (skipped.length > 0) {
    console.log(`[Expiration] Skipping ${skipped.length} disabled subscription(s): ${skipped.map(s => s.name).join(', ')}`);
  }

  for (const subId of expirationSubs) {
    if (targetSub && subId.toLowerCase() === targetSub.toLowerCase()) continue; // never move a group onto itself

    let rgs: any[] = [];
    try {
      const res = await fetch(`${ARM}/subscriptions/${subId}/resourcegroups?api-version=2021-04-01`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      rgs = ((await res.json()) as any).value || [];
    } catch (err: any) {
      console.error(`[Expiration] Could not list RGs for sub ${subId}: ${err.message}`);
      failed++;
      continue;
    }

    for (const rg of rgs) {
      const tagValue = rg.tags?.[tagName];
      if (!tagValue) continue;

      const alreadyExpired = String(tagValue).trim().toUpperCase() === EXPIRED_VALUE;
      const expiry = alreadyExpired ? null : parseExpirationDate(String(tagValue));
      if (!alreadyExpired && !expiry) {
        console.warn(`[Expiration] ${rg.name}: unparseable ${tagName}='${tagValue}' (expected DD.MM.YYYY) — skipped`);
        continue;
      }

      const days = expiry ? daysUntil(expiry) : 0;

      if (alreadyExpired || days <= 0) {
        // Due (or overdue) → mark as expired, then move the contents when configured
        try {
          if (!alreadyExpired) {
            await setExpiredTag(token, subId, rg.name, tagName);
            expired++;
            console.log(`[Expiration] Expired resource group ${rg.name} (was ${tagValue}); tag set to ${EXPIRED_VALUE}`);
            logAutorun('rg_expired', `${rg.name} (sub ${subId}, was ${tagValue})`);
          }
          if (targetSub) {
            const n = await moveResourceGroupContents(token, subId, rg, tagName, targetSub);
            if (n > 0) {
              moved += n;
              console.log(`[Expiration] Moved ${n} resource(s) of ${rg.name} to subscription ${targetSub}`);
              logAutorun('rg_moved', `${rg.name}: ${n} resource(s) → sub ${targetSub}`);
            }
          }
        } catch (err: any) {
          failed++;
          console.error(`[Expiration] ${rg.name}: ${err.message}`);
          logAutorun('expiration_action_failed', `${rg.name}: ${err.message}`.slice(0, 400));
        }
        continue;
      }

      if (WARNING_DAYS.has(days)) {
        const owner = String(rg.tags?.[ownerTag] || '').trim();
        if (!owner || !isEmail(owner)) {
          console.warn(`[Expiration] ${rg.name}: expires in ${days}d but ${ownerTag} tag is missing/not an email — no mail sent`);
          continue;
        }
        if (!app.emailFrom) {
          console.warn(`[Expiration] ${rg.name}: no From address configured in Settings — no mail sent`);
          continue;
        }

        const vars: any = {
          resourceGroup: rg.name,
          subscription: subId,
          expirationDate: String(tagValue),
          daysLeft: days,
          owner,
        };
        try {
          await sendMailViaGraph({
            from: app.emailFrom,
            to: owner,
            subject: renderTemplate(auto.expirationEmailSubject, vars),
            html: `<div style="font-family:'Segoe UI',sans-serif;max-width:640px;white-space:pre-line;color:#1f2937;font-size:14px;line-height:1.6">${esc(renderTemplate(auto.expirationEmailBody, vars))}</div>`,
          });
          warned++;
          console.log(`[Expiration] Warned ${owner} about ${rg.name} (${days}d left)`);
          logAutorun('expiration_mail_sent', `${rg.name} → ${owner} (${days}d left)`);
        } catch (err: any) {
          failed++;
          console.error(`[Expiration] Mail failed for ${rg.name}: ${err.message}`);
          logAutorun('expiration_mail_failed', `${rg.name}: ${err.message}`);
        }
      }
    }
  }

  const summary = `${warned} warning(s) sent, ${expired} RG(s) expired, ${moved} resource(s) moved, ${failed} error(s)`;
  console.log(`[Expiration] Done: ${summary}`);
  logAutorun('expiration_completed', summary);
}

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getContextTenantKey } from './tenantContext';

export interface AppSettings {
  tenantId: string;
  clientId: string;
  clientSecret?: string;
  certificatePath?: string;
  certificateThumbprint?: string;
  subscriptionId?: string;
  /** Subscriptions selected for assessment (KQL + Az). Empty = use subscriptionId / all. */
  selectedSubscriptions?: string[];
  /** Skip Disabled / Deleted subscriptions in KQL, Az, Governance and automations (default on). */
  skipDisabledSubscriptions?: boolean;
  /** Resource groups carrying this tag are excluded from Az + KQL scans. */
  ignoreTagName?: string;
  ignoreTagValue?: string;
  /** Sender mailbox for all Graph sendMail operations (reports, expiration warnings). */
  emailFrom?: string;
  /** Tenant domain for Exchange Online (e.g. contoso.onmicrosoft.com). Enables EXO cmdlets in M365 scripts. */
  exchangeOrganization?: string;
  customAzScriptsPath?: string;
  customKqlScriptsPath?: string;
  customM365ScriptsPath?: string;
}

export interface AutorunSettings {
  enabled: boolean;
  schedule: string;
  emailEnabled: boolean;
  emailTo: string;
  emailSubject: string;
  emailIntro: string;
  runKql: boolean;
  runM365: boolean;
  runAz: boolean;
  runAzGov: boolean;
  /** Entra Spector: snapshot the sources selected on its page. */
  runEntra: boolean;
  /** Reports listed in the email table as "<type>:<file name>"; null or empty = all reports. */
  emailReports: string[] | null;
  /** Expiration Policy automation: deletes RGs whose expiration tag date is reached. */
  expirationEnabled: boolean;
  expirationSchedule: string;
  expirationSubscriptions: string[];
  /** After expiring a group, move its resources to a same-named group in expirationTargetSubscription. */
  expirationMoveEnabled: boolean;
  expirationTargetSubscription: string;
  expirationTagName: string;
  ownerTagName: string;
  expirationEmailSubject: string;
  expirationEmailBody: string;
}

// Multi-tenant registry: every tenant profile carries its own connection
// settings, automations and SQLite database file. The legacy single-tenant
// files are read once to seed the first profile (see migrateLegacy).
// AZBIOMA_DATA_DIR (same variable as db.ts) keeps the registry next to the databases instead of in server/.
const REGISTRY_DIR        = process.env.AZBIOMA_DATA_DIR ? path.resolve(process.env.AZBIOMA_DATA_DIR) : path.join(__dirname, '../..');
const TENANTS_FILE        = path.join(REGISTRY_DIR, '.tenants.enc.json');
const LEGACY_SETTINGS     = path.join(REGISTRY_DIR, '.settings.enc.json');
const LEGACY_AUTORUN      = path.join(REGISTRY_DIR, '.autorun.enc.json');
const LEGACY_DB_FILE      = 'azbioma.db';
const ENCRYPTION_KEY = process.env.SETTINGS_KEY || 'azbioma-default-key-change-me-32c';

// scrypt is deliberately slow; derive the key once rather than on every
// settings read (settings are now read on every request, per tenant).
let derivedKey: Buffer | null = null;
function getKey(): Buffer {
  if (!derivedKey) derivedKey = crypto.scryptSync(ENCRYPTION_KEY, 'azbioma-salt', 32);
  return derivedKey;
}

function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', getKey(), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decrypt(text: string): string {
  const [ivHex, encrypted] = text.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', getKey(), iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

const defaultSettings: AppSettings = {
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

const defaultAutorun: AutorunSettings = {
  enabled: false,
  schedule: '0 6 * * 1',
  emailEnabled: false,
  emailTo: '',
  emailSubject: 'AzBioma Assessment Report — {{date}}',
  emailIntro:
    'Hi team,\n\nHere is the latest AzBioma assessment for {{tenant}}, generated on {{datetime}}.\n\n{{summary}}\n\nThe table below lists each report with the number of items it found and how that changed since its previous run.',
  runKql: true,
  // Off by default so existing schedules don't silently start running M365
  // scripts (which can be long and need Exchange Online for some reports).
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

function readEncrypted<T>(file: string, defaults: T): T {
  try {
    if (!fs.existsSync(file)) return { ...defaults };
    const raw = fs.readFileSync(file, 'utf-8');
    const decrypted = decrypt(raw);
    return { ...defaults, ...JSON.parse(decrypted) };
  } catch {
    return { ...defaults };
  }
}

function writeEncrypted(file: string, data: any): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const json = JSON.stringify(data);
  fs.writeFileSync(file, encrypt(json), 'utf-8');
}

// ─── Tenant registry ───────────────────────────────────────────────────────────

export interface TenantProfile {
  /** Internal stable identifier (not the Entra tenant GUID — that's settings.tenantId). */
  key: string;
  name: string;
  /** SQLite file name under server/data — reports are stored per tenant. */
  dbFile: string;
  createdAt: string;
  settings: AppSettings;
  autorun: AutorunSettings;
}

interface TenantRegistry {
  activeKey: string;
  tenants: TenantProfile[];
}

// The registry is only ever written by this process, so it is safe to keep it
// in memory and write through on change.
let registry: TenantRegistry | null = null;

function makeKey(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'tenant';
  return `${slug}-${crypto.randomBytes(3).toString('hex')}`;
}

function normalizeProfile(p: TenantProfile): TenantProfile {
  return {
    ...p,
    settings: { ...defaultSettings, ...(p.settings || {}) },
    autorun: { ...defaultAutorun, ...(p.autorun || {}) },
  };
}

/** Seeds the first tenant from the pre-multi-tenant settings, autorun and database files. */
function migrateLegacy(): TenantRegistry {
  const settings = readEncrypted(LEGACY_SETTINGS, defaultSettings);
  const autorun  = readEncrypted(LEGACY_AUTORUN, defaultAutorun);
  const derived  = settings.exchangeOrganization ? settings.exchangeOrganization.split('.')[0] : '';
  const name     = derived ? derived.charAt(0).toUpperCase() + derived.slice(1) : 'Default';
  const profile: TenantProfile = {
    key: makeKey(name),
    name,
    dbFile: LEGACY_DB_FILE, // keep existing reports in place — no data move
    createdAt: new Date().toISOString(),
    settings,
    autorun,
  };
  return { activeKey: profile.key, tenants: [profile] };
}

function loadRegistry(): TenantRegistry {
  if (registry) return registry;
  let loaded: TenantRegistry | null = null;
  if (fs.existsSync(TENANTS_FILE)) {
    // An existing registry that can't be read must NEVER be replaced — doing so
    // would silently wipe every tenant's credentials and automations. The usual
    // cause is a changed SETTINGS_KEY; fail loudly so it can be put back.
    try {
      loaded = JSON.parse(decrypt(fs.readFileSync(TENANTS_FILE, 'utf-8')));
    } catch (err: any) {
      throw new Error(
        `Cannot read ${path.basename(TENANTS_FILE)} (${err.message}). It was probably encrypted with a ` +
        `different SETTINGS_KEY. Restore the original key — the file has NOT been modified.`);
    }
    if (!loaded || !Array.isArray(loaded.tenants) || loaded.tenants.length === 0) {
      throw new Error(`${path.basename(TENANTS_FILE)} contains no tenants. The file has NOT been modified.`);
    }
  } else {
    // First start after upgrading from single-tenant AzBioma.
    loaded = migrateLegacy();
    writeEncrypted(TENANTS_FILE, loaded);
  }

  loaded.tenants = loaded.tenants.map(normalizeProfile);
  if (!loaded.tenants.some(t => t.key === loaded!.activeKey)) loaded.activeKey = loaded.tenants[0].key;
  registry = loaded;
  return registry;
}

function persistRegistry(): void {
  writeEncrypted(TENANTS_FILE, loadRegistry());
}

/** The tenant the current request / job belongs to (falls back to the active one). */
export function getCurrentTenant(): TenantProfile {
  const reg = loadRegistry();
  const key = getContextTenantKey() ?? reg.activeKey;
  return reg.tenants.find(t => t.key === key)
    ?? reg.tenants.find(t => t.key === reg.activeKey)
    ?? reg.tenants[0];
}

export function getActiveTenantKey(): string {
  return loadRegistry().activeKey;
}

export function getAllTenants(): TenantProfile[] {
  return loadRegistry().tenants;
}

export function getTenant(key: string): TenantProfile | undefined {
  return loadRegistry().tenants.find(t => t.key === key);
}

export function setActiveTenant(key: string): void {
  const reg = loadRegistry();
  if (!reg.tenants.some(t => t.key === key)) throw new Error(`Unknown tenant: ${key}`);
  reg.activeKey = key;
  persistRegistry();
}

export function createTenant(name: string): TenantProfile {
  const reg = loadRegistry();
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Tenant name is required');
  if (reg.tenants.some(t => t.name.toLowerCase() === trimmed.toLowerCase())) {
    throw new Error(`A tenant named "${trimmed}" already exists`);
  }

  // Script folders are machine-level, not tenant-level — carry them over so a
  // new tenant can run assessments immediately. Credentials start blank.
  const active = reg.tenants.find(t => t.key === reg.activeKey);
  const key = makeKey(trimmed);
  const profile: TenantProfile = {
    key,
    name: trimmed,
    dbFile: `azbioma-${key}.db`,
    createdAt: new Date().toISOString(),
    settings: {
      ...defaultSettings,
      customAzScriptsPath: active?.settings.customAzScriptsPath || '',
      customKqlScriptsPath: active?.settings.customKqlScriptsPath || '',
      customM365ScriptsPath: active?.settings.customM365ScriptsPath || '',
    },
    autorun: { ...defaultAutorun },
  };
  reg.tenants.push(profile);
  persistRegistry();
  return profile;
}

export function renameTenant(key: string, name: string): void {
  const reg = loadRegistry();
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Tenant name is required');
  const t = reg.tenants.find(x => x.key === key);
  if (!t) throw new Error(`Unknown tenant: ${key}`);
  if (reg.tenants.some(x => x.key !== key && x.name.toLowerCase() === trimmed.toLowerCase())) {
    throw new Error(`A tenant named "${trimmed}" already exists`);
  }
  t.name = trimmed;
  persistRegistry();
}

/**
 * Removes a tenant profile. Its database file is intentionally left on disk —
 * report history is not destroyed by removing a profile.
 */
export function deleteTenant(key: string): TenantProfile {
  const reg = loadRegistry();
  if (reg.tenants.length <= 1) throw new Error('Cannot delete the last tenant');
  const idx = reg.tenants.findIndex(t => t.key === key);
  if (idx === -1) throw new Error(`Unknown tenant: ${key}`);
  const [removed] = reg.tenants.splice(idx, 1);
  if (reg.activeKey === key) reg.activeKey = reg.tenants[0].key;
  persistRegistry();
  return removed;
}

// ─── Settings for the current tenant (call sites are tenant-agnostic) ──────────

export function getSettings(): AppSettings {
  return { ...getCurrentTenant().settings };
}

export function saveSettings(settings: AppSettings): void {
  getCurrentTenant().settings = { ...defaultSettings, ...settings };
  persistRegistry();
}

export function getAutorunSettings(): AutorunSettings {
  return { ...getCurrentTenant().autorun };
}

export function saveAutorunSettings(settings: AutorunSettings): void {
  getCurrentTenant().autorun = { ...defaultAutorun, ...settings };
  persistRegistry();
}

export function testConnection(): { configured: boolean; details: string } {
  const s = getSettings();
  if (!s.tenantId || !s.clientId) {
    return { configured: false, details: 'Missing tenantId or clientId' };
  }
  if (!s.clientSecret && !s.certificatePath && !s.certificateThumbprint) {
    return { configured: false, details: 'Missing clientSecret, certificate path, or certificate thumbprint' };
  }
  return { configured: true, details: 'Settings configured' };
}

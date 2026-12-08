export interface AppSettings {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  certificatePath: string;
  certificateThumbprint: string;
  subscriptionId: string;
  selectedSubscriptions: string[];
  skipDisabledSubscriptions: boolean;
  ignoreTagName: string;
  ignoreTagValue: string;
  emailFrom: string;
  exchangeOrganization: string;
  customAzScriptsPath: string;
  customKqlScriptsPath: string;
  customM365ScriptsPath: string;
}

export interface M365Script {
  name: string;
  description: string;
  category: string;
  path: string;
}

export interface M365Category {
  category: string;
  scripts: M365Script[];
}

export interface AzSubscription {
  subscriptionId: string;
  displayName: string;
  state: string;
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
  runEntra: boolean;
  /** "<type>:<file name>" keys shown in the email table; null or empty = all reports. */
  emailReports: string[] | null;
  expirationEnabled: boolean;
  expirationSchedule: string;
  expirationSubscriptions: string[];
  expirationMoveEnabled: boolean;
  expirationTargetSubscription: string;
  expirationTagName: string;
  ownerTagName: string;
  expirationEmailSubject: string;
  expirationEmailBody: string;
}

export interface PsResult {
  success: boolean;
  data: any[];
  rawOutput: string;
  errorOutput: string;
  exitCode: number | null;
}

export interface ScriptInfo {
  name: string;
  description: string;
  path: string;
}

export interface KqlQuery {
  name: string;
  description: string;
  query: string;
  filename: string;
}

export interface KqlCategory {
  category: string;
  queries: KqlQuery[];
}

export interface DashboardBar {
  scriptName: string;
  category: string;
  scriptType: string;
  total: number;
  inactive: number;
  runDate: string;
}

export interface LatestRun {
  runDate: string;
  runTimestamp: string;
  recordCount: number;
  inactiveCount: number;
  data: any[];
}

export interface AzGovReport {
  category: string;
  filename: string;
  name: string;
  description: string;
}

export interface AzGovCategory {
  category: string;
  reports: AzGovReport[];
}

export interface EntraSnapshot {
  id: number;
  takenAt: string;
  source: 'graph' | 'import';
  label: string | null;
  entryCount: number;
  errorCount: number;
}

export type EntraRowStatus = 'unchanged' | 'changed' | 'added' | 'removed';

export interface EntraSettingRow {
  area: string;
  source: string;
  object: string;
  objectId: string;
  setting: string;
  value: string;
  status: EntraRowStatus;
  previousValue: string | null;
}

export interface EntraSettingsResult {
  total: number;
  truncated: boolean;
  rows: EntraSettingRow[];
  summary: { added: number; changed: number; removed: number; unchanged: number } | null;
  areas: string[];
  sources: string[];
}

export interface EntraRunStatus {
  running: boolean;
  startedAt: string | null;
  progress: { done: number; total: number; current: string; detail?: string };
  error: string | null;
  snapshotId: number | null;
  sourcesOk: number;
  sourcesFailed: number;
}

export interface EntraEntrySummary {
  path: string;
  area: string;
  status: string;
  error: string | null;
  recordCount: number;
}

export interface EntraHistoryPoint {
  snapshotId: number;
  takenAt: string;
  value: string | null;
}

export interface EntraSchemaEntry {
  path: string;
  area: string;
  uri: string;
  beta: boolean;
  heavy: boolean;
  children: string[];
}

export interface EntraSchema {
  entries: EntraSchemaEntry[];
  unsupported: Array<{ path: string; reason: string }>;
}

export interface EntraScopeConfig {
  selected: string[];
  isDefault: boolean;
}

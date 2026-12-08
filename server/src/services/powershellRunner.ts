import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { getSettings, getCurrentTenant } from './settingsStore';

export interface PsResult {
  success: boolean;
  data: any[];
  rawOutput: string;
  errorOutput: string;
  exitCode: number | null;
}

const OUTPUT_START = '___AZBIOMA_JSON_START___';
const OUTPUT_END   = '___AZBIOMA_JSON_END___';
const PROGRESS_MARKER = '___AZBIOMA_PROGRESS___';

// Bundled PowerShell modules (Microsoft.Graph.*, ExchangeOnlineManagement),
// resolved relative to the compiled file. PSModulePath is locked to this folder
// plus pwsh's in-box modules so M365 scripts only ever see these vendored
// versions and ignore whatever Graph/EXO copies exist on the host machine.
const MODULES_DIR = path.resolve(__dirname, '../../modules');

/**
 * Discovers the bundled Microsoft.Graph.* modules and the single version they
 * share, so every submodule can be imported with -RequiredVersion pinned.
 *
 * WHY: importing Graph submodules by name alone lets PowerShell's assembly
 * resolver request a mismatched Microsoft.Graph.Authentication version, and the
 * second submodule loaded in a process dies with "Could not load file or
 * assembly 'Microsoft.Graph.Authentication, Version=…'. Assembly with same name
 * is already loaded."
 *
 * The version is the one shared by the MOST submodules (and also present for
 * Authentication) — not simply the highest. Installing an extra module can drop
 * a newer Authentication alongside the bundled set; picking the highest would
 * pin to a version the submodules don't have, breaking every import.
 *
 * Modules are enumerated from disk, so dropping a new Microsoft.Graph.* module
 * into server/modules at the shared version is picked up automatically.
 */
function getBundledGraph(): { version: string; modules: string[] } {
  try {
    const dirs = fs.readdirSync(MODULES_DIR, { withFileTypes: true })
      .filter(d => d.isDirectory() && d.name.startsWith('Microsoft.Graph.'))
      .map(d => d.name);

    const versionsOf = (mod: string): string[] => {
      try {
        return fs.readdirSync(path.join(MODULES_DIR, mod)).filter(v => /^\d+\.\d+/.test(v));
      } catch { return []; }
    };

    const authVersions = new Set(versionsOf('Microsoft.Graph.Authentication'));
    if (authVersions.size === 0) return { version: '', modules: [] };

    // Tally versions across the submodules (Authentication itself excluded).
    const submodules = dirs.filter(d => d !== 'Microsoft.Graph.Authentication');
    const tally = new Map<string, number>();
    for (const mod of submodules) {
      for (const v of versionsOf(mod)) {
        if (authVersions.has(v)) tally.set(v, (tally.get(v) || 0) + 1);
      }
    }

    // Most-shared version wins; ties break toward the higher version.
    let version = '';
    let best = -1;
    for (const [v, count] of [...tally.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      if (count >= best) { best = count; version = v; }
    }
    if (!version) return { version: '', modules: [] };

    const modules = submodules.filter(m => versionsOf(m).includes(version));
    return { version, modules };
  } catch {
    return { version: '', modules: [] };
  }
}

/**
 * Which cloud the script talks to — decides the auth preamble:
 *   'az'   → Connect-AzAccount (Azure Resource Manager)
 *   'm365' → Connect-MgGraph (+ Connect-ExchangeOnline when configured)
 */
export type AuthMode = 'az' | 'm365' | 'none';

/**
 * How the script's output is captured:
 *   'objects' → the wrapper serializes pipeline objects (Az scripts emit objects)
 *   'text'    → raw text is preserved; the script emits its own ConvertTo-Json
 *               (M365 scripts, bundled with the app, do their own serialization —
 *               re-encoding them here would double-encode into an array of strings)
 */
export type CaptureMode = 'objects' | 'text';

const runningProcesses = new Map<string, ReturnType<typeof spawn>>();
const keyToJobId = new Map<string, string>();

export interface ProgressInfo {
  percent: number;
  status: string;
  updatedAt: number;
}

const progressStore = new Map<string, ProgressInfo>();

// Progress and cancel keys are script names (e.g. "finops/Licenses-Report.ps1"),
// which are identical across tenants. Internally they are namespaced by tenant
// so one tenant's running script never shows up — or gets cancelled — on
// another tenant's page.
const TENANT_SEP = '::';
function tenantScoped(key: string): string {
  return `${getCurrentTenant().key}${TENANT_SEP}${key}`;
}

export function getProgress(jobId: string): ProgressInfo | undefined {
  return progressStore.get(tenantScoped(jobId));
}

/** Progress of the current tenant's running scripts, keyed by plain script key. */
export function getAllProgress(): Record<string, ProgressInfo> {
  const prefix = `${getCurrentTenant().key}${TENANT_SEP}`;
  const result: Record<string, ProgressInfo> = {};
  for (const [k, v] of progressStore) {
    if (k.startsWith(prefix)) result[k.slice(prefix.length)] = v;
  }
  return result;
}

function parseProgressLine(line: string): { percent: number; status: string } | null {
  const idx = line.indexOf(PROGRESS_MARKER);
  if (idx === -1) return null;
  const rest = line.substring(idx + PROGRESS_MARKER.length).trim();
  const spaceIdx = rest.indexOf(' ');
  if (spaceIdx === -1) return null;
  const percent = parseInt(rest.substring(0, spaceIdx), 10);
  const status = rest.substring(spaceIdx + 1).trim();
  if (isNaN(percent)) return null;
  return { percent, status };
}

const LOG_DIR = path.join(__dirname, '../../logs');

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
}

function getLogFile(): string {
  ensureLogDir();
  const date = new Date().toISOString().slice(0, 10);
  return path.join(LOG_DIR, `azbioma-${date}.log`);
}

function log(level: 'INFO' | 'WARN' | 'ERROR', jobId: string, message: string, detail?: string) {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${level}] [${jobId}]`;
  const line = detail ? `${prefix} ${message}\n${detail}\n` : `${prefix} ${message}\n`;

  if (level === 'ERROR') console.error(line.trimEnd());
  else console.log(line.trimEnd());

  try { fs.appendFileSync(getLogFile(), line, 'utf-8'); } catch { /* ignore */ }
}

/**
 * Build PowerShell auth preamble for Azure (Az module).
 * Uses Connect-AzAccount with service principal credentials.
 */
function buildAzAuthPreamble(): string {
  const settings = getSettings();
  const lines: string[] = [
    '$ErrorActionPreference = "Stop"',
    `$tenantId = "${settings.tenantId}"`,
    `$clientId = "${settings.clientId}"`,
  ];

  if (settings.subscriptionId) {
    lines.push(`$SubscriptionId = "${settings.subscriptionId}"`);
  }

  // Credential priority mirrors the MSAL client: client secret first (the
  // reliable path), then certificate file, then certificate thumbprint
  // (Windows cert store — works for Az PowerShell even when MSAL can't use it).
  const useSecret = !!settings.clientSecret;
  const useCertFile = !useSecret && !!settings.certificatePath && fs.existsSync(settings.certificatePath);
  const useThumbprint = !useSecret && !useCertFile && !!settings.certificateThumbprint;

  if (useSecret) {
    lines.push(`$clientSecret = "${settings.clientSecret}"`);
    lines.push('$secureSecret = ConvertTo-SecureString $clientSecret -AsPlainText -Force');
    lines.push('$psCred = New-Object System.Management.Automation.PSCredential($clientId, $secureSecret)');
    lines.push('');
    lines.push('# Connect to Azure with Service Principal (client secret)');
    lines.push('$null = Connect-AzAccount -ServicePrincipal -TenantId $tenantId -Credential $psCred');
  } else if (useCertFile) {
    lines.push(`$certPath = "${settings.certificatePath!.replace(/\\/g, '\\\\')}"`);
    lines.push('$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($certPath)');
    lines.push('');
    lines.push('# Connect to Azure with Service Principal (certificate file)');
    lines.push('$null = Connect-AzAccount -ServicePrincipal -TenantId $tenantId -ApplicationId $clientId -Certificate $cert');
  } else if (useThumbprint) {
    lines.push(`$thumbprint = "${settings.certificateThumbprint}"`);
    lines.push('');
    lines.push('# Connect to Azure with Service Principal (certificate thumbprint / cert store)');
    lines.push('$null = Connect-AzAccount -ServicePrincipal -TenantId $tenantId -ApplicationId $clientId -CertificateThumbprint $thumbprint');
  }

  if (settings.subscriptionId) {
    lines.push('');
    lines.push('# Set subscription context (per-run override via injected $SubscriptionId)');
    lines.push('if ($SubscriptionId) { $null = Set-AzContext -SubscriptionId $SubscriptionId }');
  }

  lines.push('');
  lines.push('# Helper to refresh Az session mid-script');
  lines.push('function Invoke-AzBiomaReauth {');
  lines.push('  $null = Disconnect-AzAccount -ErrorAction SilentlyContinue');
  if (useSecret) {
    lines.push('  $null = Connect-AzAccount -ServicePrincipal -TenantId $tenantId -Credential $psCred');
  } else if (useCertFile) {
    lines.push('  $null = Connect-AzAccount -ServicePrincipal -TenantId $tenantId -ApplicationId $clientId -Certificate $cert');
  } else if (useThumbprint) {
    lines.push('  $null = Connect-AzAccount -ServicePrincipal -TenantId $tenantId -ApplicationId $clientId -CertificateThumbprint $thumbprint');
  }
  lines.push('  if ($SubscriptionId) { $null = Set-AzContext -SubscriptionId $SubscriptionId }');
  lines.push('}');

  return lines.join('\n');
}

/**
 * Build the PowerShell auth preamble for Microsoft 365 (Graph + Exchange Online).
 *
 * Credential priority mirrors the Az preamble and the MSAL client: certificate
 * first for M365, because Exchange Online app-only auth REQUIRES a certificate —
 * client secret works for Graph but EXO will refuse it.
 */
function buildM365AuthPreamble(): string {
  const settings = getSettings();
  const lines: string[] = [
    // Lock module resolution to the bundled modules + pwsh's in-box modules.
    // The in-box ones are needed for e.g. the Cert: drive used below.
    `$env:PSModulePath = '${MODULES_DIR.replace(/\\/g, '\\\\')}' + [IO.Path]::PathSeparator + (Join-Path $PSHOME 'Modules')`,
    '$ErrorActionPreference = "Stop"',
    `$tenantId = "${settings.tenantId}"`,
    `$clientId = "${settings.clientId}"`,
    `$thumbprint = "${settings.certificateThumbprint || ''}"`,
  ];

  // Pre-import every bundled Graph submodule at one pinned version. Without
  // pinning, the second submodule loaded in a process fails with an
  // assembly-version conflict on Microsoft.Graph.Authentication (see
  // getBundledGraph). Pre-importing also means a script that triggers
  // on-demand auto-loading gets the pinned module, not an unpinned one.
  const graph = getBundledGraph();
  if (graph.version) {
    lines.push('');
    lines.push('# Pin all Graph modules to the bundled version (avoids assembly conflicts)');
    lines.push(`$graphVersion = '${graph.version}'`);
    lines.push('Import-Module Microsoft.Graph.Authentication -RequiredVersion $graphVersion -ErrorAction Stop');
    for (const m of graph.modules) {
      lines.push(`Import-Module ${m} -RequiredVersion $graphVersion -ErrorAction SilentlyContinue`);
    }
  }

  const useCertFile = !!settings.certificatePath && fs.existsSync(settings.certificatePath);
  const useThumbprint = !useCertFile && !!settings.certificateThumbprint;
  const useSecret = !useCertFile && !useThumbprint && !!settings.clientSecret;

  if (useCertFile) {
    lines.push(`$certPath = "${settings.certificatePath!.replace(/\\/g, '\\\\')}"`);
    lines.push('$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($certPath)');
    lines.push('');
    lines.push('# Connect to Microsoft Graph (certificate file)');
    lines.push('$null = Connect-MgGraph -ClientId $clientId -TenantId $tenantId -Certificate $cert -NoWelcome');
  } else if (useThumbprint) {
    lines.push('');
    lines.push('# Load certificate from the Windows Certificate Store by thumbprint');
    lines.push('$cert = Get-Item "Cert:\\CurrentUser\\My\\$thumbprint" -ErrorAction Stop');
    lines.push('');
    lines.push('# Connect to Microsoft Graph (certificate thumbprint)');
    lines.push('$null = Connect-MgGraph -ClientId $clientId -TenantId $tenantId -Certificate $cert -NoWelcome');
  } else if (useSecret) {
    lines.push(`$clientSecret = "${settings.clientSecret}"`);
    lines.push('$secureSecret = ConvertTo-SecureString $clientSecret -AsPlainText -Force');
    lines.push('$credential = New-Object System.Management.Automation.PSCredential($clientId, $secureSecret)');
    lines.push('');
    lines.push('# Connect to Microsoft Graph (client secret)');
    lines.push('$null = Connect-MgGraph -ClientSecretCredential $credential -TenantId $tenantId -NoWelcome');
  }

  // Exchange Online — only when an organization domain is configured.
  // App-only EXO requires certificate auth; a secret-only setup cannot connect.
  if (settings.exchangeOrganization) {
    lines.push('');
    lines.push('# Connect to Exchange Online');
    if (useThumbprint) {
      lines.push(`$null = Connect-ExchangeOnline -AppId $clientId -CertificateThumbprint $thumbprint -Organization "${settings.exchangeOrganization}" -ShowBanner:$false`);
    } else if (useCertFile) {
      lines.push(`$null = Connect-ExchangeOnline -AppId $clientId -Certificate $cert -Organization "${settings.exchangeOrganization}" -ShowBanner:$false`);
    } else {
      lines.push('Write-Warning "Exchange Online app-only auth requires a certificate; client secret is not supported. EXO cmdlets will fail."');
    }
  }

  // Re-auth helper for long-running scripts (Graph tokens expire after ~60 min).
  lines.push('');
  lines.push('# Helper: refresh Graph (and Exchange Online) sessions mid-script.');
  lines.push('function Invoke-AzBiomaGraphReauth {');
  lines.push('  $null = Disconnect-MgGraph -ErrorAction SilentlyContinue');
  if (useCertFile || useThumbprint) {
    lines.push('  $null = Connect-MgGraph -ClientId $clientId -TenantId $tenantId -Certificate $cert -NoWelcome');
  } else if (useSecret) {
    lines.push('  $null = Connect-MgGraph -ClientSecretCredential $credential -TenantId $tenantId -NoWelcome');
  }
  if (settings.exchangeOrganization && (useThumbprint || useCertFile)) {
    lines.push('  $null = Disconnect-ExchangeOnline -Confirm:$false -ErrorAction SilentlyContinue');
    if (useThumbprint) {
      lines.push(`  $null = Connect-ExchangeOnline -AppId $clientId -CertificateThumbprint $thumbprint -Organization "${settings.exchangeOrganization}" -ShowBanner:$false`);
    } else {
      lines.push(`  $null = Connect-ExchangeOnline -AppId $clientId -Certificate $cert -Organization "${settings.exchangeOrganization}" -ShowBanner:$false`);
    }
  }
  lines.push('}');

  // Exchange Online v3 only imports the cmdlets the connecting identity is
  // authorised for (RBAC). A missing cmdlet therefore surfaces as the confusing
  // "not recognized as the name of a cmdlet" — this helper turns that into an
  // actionable message naming the role that is actually required.
  lines.push('');
  lines.push('# Helper: assert an Exchange Online cmdlet is available, explaining RBAC when it is not.');
  lines.push('function Assert-AzBiomaExoCmdlet {');
  lines.push('  param([Parameter(Mandatory)][string]$Name, [string]$RequiredRole = "Exchange Administrator")');
  lines.push('  if (Get-Command $Name -ErrorAction SilentlyContinue) { return }');
  const exoConfigured = !!settings.exchangeOrganization;
  if (!exoConfigured) {
    lines.push(`  throw "'$Name' needs an Exchange Online session, but no Exchange Online organization is configured. Set it in Settings > Microsoft 365 (requires certificate authentication)."`);
  } else {
    lines.push('  $conn = $null');
    lines.push('  try { $conn = Get-ConnectionInformation -ErrorAction SilentlyContinue } catch {}');
    lines.push('  if (-not $conn) {');
    lines.push(`    throw "'$Name' needs an Exchange Online session, but Connect-ExchangeOnline did not establish one. Check the Exchange Online organization in Settings and that the Service Principal uses certificate authentication with the Exchange.ManageAsApp permission."`);
    lines.push('  }');
    lines.push(`  throw "'$Name' is not available in this Exchange Online session. Exchange Online only imports cmdlets the connecting identity is authorised for (RBAC), and this one requires the '$RequiredRole' role. Assign that Entra ID role to the Service Principal — mailbox-scoped roles such as 'Exchange Recipient Administrator' are not sufficient."`);
  }
  lines.push('}');

  return lines.join('\n');
}

function extractJsonFromOutput(stdout: string): any[] {
  const startIdx = stdout.indexOf(OUTPUT_START);
  const endIdx   = stdout.indexOf(OUTPUT_END);

  let jsonCandidate = '';
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    jsonCandidate = stdout.substring(startIdx + OUTPUT_START.length, endIdx).trim();
  } else {
    jsonCandidate = stdout.trim();
  }

  if (!jsonCandidate) return [];

  try {
    const parsed = JSON.parse(jsonCandidate);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    const jsonMatch = jsonCandidate.match(/(\[[\s\S]*\]|\{[\s\S]*\})\s*$/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch { /* fall through */ }
    }
  }

  if (jsonCandidate) return [{ _rawOutput: jsonCandidate }];
  return [];
}

export interface ExecuteOptions {
  authMode?: AuthMode;
  captureMode?: CaptureMode;
  timeoutMs?: number;
  progressKey?: string;
}

export function executePowerShell(
  scriptContent: string,
  includeAuth: boolean | ExecuteOptions = true,
  timeoutMs = 86400000,
  progressKey?: string
): Promise<PsResult> {
  // Back-compat: callers may pass (content, boolean, timeout, key) or an options object.
  const opts: ExecuteOptions = typeof includeAuth === 'object'
    ? includeAuth
    : { authMode: includeAuth ? 'az' : 'none', timeoutMs, progressKey };
  const authMode: AuthMode = opts.authMode ?? 'az';
  const captureMode: CaptureMode = opts.captureMode ?? 'objects';
  const effTimeout = opts.timeoutMs ?? timeoutMs;
  const effProgressKey = opts.progressKey ?? progressKey;

  return new Promise((resolve) => {
    const jobId = uuidv4().slice(0, 8);
    const pKey = tenantScoped(effProgressKey || jobId);
    progressStore.set(pKey, { percent: 0, status: 'Starting...', updatedAt: Date.now() });

    log('INFO', jobId, `Starting script (timeout: ${Math.round(effTimeout / 1000)}s, auth: ${authMode}, capture: ${captureMode})`);

    // 'objects': serialize the pipeline ourselves (Az scripts emit PSCustomObjects).
    // 'text'   : preserve raw text — M365 scripts run their own ConvertTo-Json and
    //            re-encoding here would double-encode them into an array of strings.
    const captureExpr = captureMode === 'text'
      ? `  $__azOpusOutput = (& {
${scriptContent}
  }) | Out-String`
      : `  $__azData = & {
${scriptContent}
  }
  $__azArr = @($__azData) | Where-Object { $_ -ne $null }
  $__azOpusOutput = $__azArr | ConvertTo-Json -Depth 12 -AsArray -Compress`;

    const wrappedScript = `
$__azOpusOutput = $null
try {
${captureExpr}
} catch {
  $__azOpusOutput = ConvertTo-Json @([PSCustomObject]@{ _error = $_.Exception.Message })
}
[Console]::Out.Flush()
[Console]::Out.WriteLine('${OUTPUT_START}')
if ($__azOpusOutput -and $__azOpusOutput.Trim()) {
  [Console]::Out.Write($__azOpusOutput.Trim())
}
[Console]::Out.Flush()
[Console]::Out.WriteLine('')
[Console]::Out.WriteLine('${OUTPUT_END}')
[Console]::Out.Flush()
`;

    const preamble =
      authMode === 'az'   ? buildAzAuthPreamble() :
      authMode === 'm365' ? buildM365AuthPreamble() : '';

    const teardown =
      authMode === 'az'   ? 'try { $null = Disconnect-AzAccount -ErrorAction SilentlyContinue } catch {}' :
      authMode === 'm365' ? [
        'try { $null = Disconnect-MgGraph -ErrorAction SilentlyContinue } catch {}',
        'try { $null = Disconnect-ExchangeOnline -Confirm:$false -ErrorAction SilentlyContinue } catch {}',
      ].join('\n') : '';

    const fullScript = [preamble, '', wrappedScript, '', teardown].join('\n');

    const tmpFile = path.join(process.env.TEMP || '/tmp', `azbioma-${jobId}.ps1`);
    fs.writeFileSync(tmpFile, fullScript, 'utf-8');
    log('INFO', jobId, `Temp script: ${tmpFile}`);

    const startTime = Date.now();
    const ps = spawn('pwsh', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpFile], {
      stdio: ['pipe', 'pipe', 'pipe'],
      // M365 scripts must resolve the vendored Graph/EXO modules, never host copies
      env: authMode === 'm365' ? { ...process.env, PSModulePath: MODULES_DIR } : process.env,
    });

    runningProcesses.set(jobId, ps);
    keyToJobId.set(pKey, jobId);
    log('INFO', jobId, `Process spawned (PID: ${ps.pid})`);

    let stdout = '';
    let stderr = '';

    ps.stdout.on('data', (data: Buffer) => { stdout += data.toString(); });

    ps.stderr.on('data', (data: Buffer) => {
      const chunk = data.toString();
      for (const line of chunk.split('\n')) {
        const progress = parseProgressLine(line);
        if (progress) {
          progressStore.set(pKey, { ...progress, updatedAt: Date.now() });
          log('INFO', jobId, `Progress: ${progress.percent}% — ${progress.status}`);
        } else if (line.trim() && !line.includes(PROGRESS_MARKER)) {
          stderr += line + '\n';
        }
      }
    });

    const timer = setTimeout(() => {
      ps.kill('SIGTERM');
      progressStore.set(pKey, { percent: 100, status: 'Timed out', updatedAt: Date.now() });
      setTimeout(() => progressStore.delete(pKey), 5000);
      resolve({ success: false, data: [], rawOutput: stdout, errorOutput: `Timed out after ${Math.round(effTimeout / 1000)}s`, exitCode: -1 });
    }, effTimeout);

    ps.on('close', (code) => {
      clearTimeout(timer);
      runningProcesses.delete(jobId);
      keyToJobId.delete(pKey);
      const elapsed = Math.round((Date.now() - startTime) / 1000);

      progressStore.set(pKey, { percent: 100, status: 'Done', updatedAt: Date.now() });
      setTimeout(() => progressStore.delete(pKey), 5000);

      try { fs.unlinkSync(tmpFile); } catch {}

      const data = extractJsonFromOutput(stdout);
      log(code === 0 ? 'INFO' : 'ERROR', jobId, `Done (exit: ${code}, ${elapsed}s, ${data.length} results)`);
      if (code !== 0) log('ERROR', jobId, 'stderr:', stderr || '(empty)');

      resolve({ success: code === 0, data, rawOutput: stdout, errorOutput: stderr, exitCode: code });
    });

    ps.on('error', (err) => {
      clearTimeout(timer);
      runningProcesses.delete(jobId);
      keyToJobId.delete(pKey);
      setTimeout(() => progressStore.delete(pKey), 5000);
      log('ERROR', jobId, `Process error: ${err.message}`);
      resolve({ success: false, data: [], rawOutput: stdout, errorOutput: `Process error: ${err.message}`, exitCode: -1 });
    });
  });
}

export async function executeScriptFile(
  scriptName: string,
  category: string,
  scriptsDir: string,
  parameters?: Record<string, string>
): Promise<PsResult> {
  const jobId = `${category}/${scriptName}`;
  const scriptPath = path.join(scriptsDir, scriptName);

  if (!fs.existsSync(scriptPath)) {
    return { success: false, data: [], rawOutput: '', errorOutput: `Script not found: ${scriptPath}`, exitCode: -1 };
  }

  let scriptContent = fs.readFileSync(scriptPath, 'utf-8');

  if (parameters) {
    const paramBlock = Object.entries(parameters)
      .map(([key, value]) => `$${key} = "${value.replace(/"/g, '`"')}"`)
      .join('\n');
    scriptContent = paramBlock + '\n\n' + scriptContent;
  }

  return executePowerShell(scriptContent, true, 86400000, jobId);
}

/**
 * Runs an Az script once per selected subscription, setting the Az context to
 * that subscription and tagging every result row with SubscriptionId /
 * SubscriptionName. Results from all subscriptions are concatenated so the grid
 * and XLSX export show a single, subscription-aware dataset.
 */
export async function executeScriptAcrossSubs(
  scriptName: string,
  category: string,
  scriptsDir: string,
  subs: Array<{ id: string; name: string }>,
  parameters?: Record<string, string>
): Promise<PsResult> {
  // No subscriptions resolved — run once with whatever default context exists.
  if (!subs || subs.length === 0) {
    return executeScriptFile(scriptName, category, scriptsDir, parameters);
  }

  const scriptPath = path.join(scriptsDir, scriptName);
  if (!fs.existsSync(scriptPath)) {
    return { success: false, data: [], rawOutput: '', errorOutput: `Script not found: ${scriptPath}`, exitCode: -1 };
  }
  const baseContent = fs.readFileSync(scriptPath, 'utf-8');

  const aggregated: any[] = [];
  const rawParts: string[] = [];
  const errorParts: string[] = [];
  let anySuccess = false;

  for (let i = 0; i < subs.length; i++) {
    const sub = subs[i];
    const jobId = `${category}/${scriptName}`;

    // Force the subscription context for this iteration, ahead of the script body.
    const contextPrefix = [
      `$SubscriptionId = "${sub.id}"`,
      `$sub = "${sub.id}"`,
      '$null = Set-AzContext -SubscriptionId $SubscriptionId -ErrorAction SilentlyContinue',
      '',
    ].join('\n');

    let scriptContent = contextPrefix + baseContent;
    if (parameters) {
      const paramBlock = Object.entries(parameters)
        .map(([key, value]) => `$${key} = "${value.replace(/"/g, '`"')}"`)
        .join('\n');
      scriptContent = paramBlock + '\n\n' + scriptContent;
    }

    const result = await executePowerShell(scriptContent, true, 86400000, jobId);
    if (result.success) anySuccess = true;
    if (result.errorOutput) errorParts.push(`[${sub.name}] ${result.errorOutput}`);
    rawParts.push(`=== ${sub.name} (${sub.id}) ===\n${result.rawOutput}`);

    // Tag each row with its subscription (skip the synthetic _error rows).
    for (const row of result.data) {
      if (row && typeof row === 'object' && !('_error' in row)) {
        aggregated.push({ SubscriptionName: sub.name, SubscriptionId: sub.id, ...row });
      } else {
        aggregated.push(row);
      }
    }
  }

  return {
    success: anySuccess || errorParts.length === 0,
    data: aggregated,
    rawOutput: rawParts.join('\n\n'),
    errorOutput: errorParts.join('\n'),
    exitCode: anySuccess ? 0 : (errorParts.length ? -1 : 0),
  };
}

export interface M365Script {
  name: string;
  description: string;
  category: string;
  path: string;
}

/** Lists M365 scripts grouped by their category subfolder (finops, security, …). */
export function listM365Scripts(scriptsDir: string): Array<{ category: string; scripts: M365Script[] }> {
  if (!fs.existsSync(scriptsDir)) return [];

  return fs.readdirSync(scriptsDir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .sort()
    .map(category => {
      const catDir = path.join(scriptsDir, category);
      const scripts = fs.readdirSync(catDir)
        .filter(f => f.endsWith('.ps1'))
        .sort()
        .map(file => {
          const filePath = path.join(catDir, file);
          const content = fs.readFileSync(filePath, 'utf-8');
          const descMatch = content.match(/^#\s*Description:\s*(.+)/m);
          return {
            name: file,
            description: descMatch?.[1]?.trim() || file.replace('.ps1', '').replace(/-/g, ' '),
            category,
            path: filePath,
          };
        });
      return { category, scripts };
    })
    .filter(c => c.scripts.length > 0);
}

/**
 * Runs one M365 script: Graph (+ Exchange Online) auth, text capture so the
 * script's own ConvertTo-Json output passes through intact.
 */
export async function executeM365Script(
  scriptName: string,
  category: string,
  scriptsDir: string,
  parameters?: Record<string, string>,
): Promise<PsResult> {
  const scriptPath = path.join(scriptsDir, category, scriptName);
  if (!fs.existsSync(scriptPath)) {
    return { success: false, data: [], rawOutput: '', errorOutput: `Script not found: ${scriptPath}`, exitCode: -1 };
  }

  let scriptContent = fs.readFileSync(scriptPath, 'utf-8');
  if (parameters) {
    const paramBlock = Object.entries(parameters)
      .map(([key, value]) => `$${key} = "${value.replace(/"/g, '`"')}"`)
      .join('\n');
    scriptContent = paramBlock + '\n\n' + scriptContent;
  }

  return executePowerShell(scriptContent, {
    authMode: 'm365',
    captureMode: 'text',
    progressKey: `${category}/${scriptName}`,
  });
}

export function listScripts(scriptsDir: string): Array<{ name: string; description: string; path: string }> {
  if (!fs.existsSync(scriptsDir)) return [];

  return fs.readdirSync(scriptsDir)
    .filter(f => f.endsWith('.ps1') && f !== 'Az-Launcher.ps1')
    .map(file => {
      const filePath = path.join(scriptsDir, file);
      const content  = fs.readFileSync(filePath, 'utf-8');
      const descMatch = content.match(/^#\s*Description:\s*(.+)/m);
      return {
        name: file,
        description: descMatch?.[1]?.trim() || file.replace('.ps1', '').replace(/-/g, ' '),
        path: filePath,
      };
    });
}

export function cancelJob(jobId: string): boolean {
  const proc = runningProcesses.get(jobId);
  if (proc) { proc.kill('SIGTERM'); runningProcesses.delete(jobId); return true; }
  return false;
}

export function cancelByKey(progressKey: string): boolean {
  const jobId = keyToJobId.get(tenantScoped(progressKey));
  if (!jobId) return false;
  return cancelJob(jobId);
}

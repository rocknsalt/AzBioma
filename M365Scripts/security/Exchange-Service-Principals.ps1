# Description: Exchange Online Service Principal RBAC assignments full exposure
# Source: Get-ManagementRoleAssignment (ServicePrincipal only)
# Enriched with: Entra ID AppId + DisplayName, ManagementScope RecipientFilter
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# --------------------------
# Helper
# --------------------------
function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

function Join-IfArray {
    param(
        [object]$Value,
        [string]$Separator = "|"
    )
    if ($null -eq $Value) { return "" }
    if ($Value -is [System.Array]) { return ($Value -join $Separator) }
    return [string]$Value
}

# --------------------------
# Caches
# --------------------------
$spCache        = @{}   # RoleAssigneeObjectId -> Get-ServicePrincipal object or $null
$scopeCache     = @{}   # scope name           -> Get-ManagementScope object or $null
$recipientCache = @{}   # scope name           -> pipe-delimited resolved recipients

# --------------------------
# Preflight: RBAC cmdlets are only imported when the connecting identity holds
# the Role Management role. Fail early with a clear message rather than the
# generic "not recognized as the name of a cmdlet" further down.
# --------------------------
Send-AzBiomaProgress -Percent 2 -Status "Checking Exchange Online RBAC access..."
Assert-AzBiomaExoCmdlet -Name 'Get-ManagementRoleAssignment' -RequiredRole 'Exchange Administrator (or Global Reader for read-only)'
Assert-AzBiomaExoCmdlet -Name 'Get-ManagementScope'          -RequiredRole 'Exchange Administrator (or Global Reader for read-only)'

# --------------------------
# Pull all SP role assignments in one call
# --------------------------
Send-AzBiomaProgress -Percent 5 -Status "Fetching Service Principal role assignments..."

$assignments = @(
    Get-ManagementRoleAssignment |
    Where-Object { $_.RoleAssigneeType -eq "ServicePrincipal" }
)

$total = $assignments.Count
Send-AzBiomaProgress -Percent 15 -Status "Processing $total role assignments..."

$results = [System.Collections.Generic.List[object]]::new()
$i = 0

foreach ($a in $assignments) {
    $i++
    if ($i % 5 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(15 + ($i / $total) * 75)
        Send-AzBiomaProgress -Percent $pct -Status "Processing assignment $i/$total"
    }

    # ── 1. Resolve Entra ID service principal (cached by ObjectId) ─────────
    $spAppId       = ""
    $spDisplayName = ""
    $spObjectId    = $a.App

    if (-not [string]::IsNullOrWhiteSpace($spObjectId)) {
        if (-not $spCache.ContainsKey($spObjectId)) {
            try {
                $spCache[$spObjectId] =
                    Get-ServicePrincipal -Identity $spObjectId -ErrorAction Stop
            }
            catch {
                $spCache[$spObjectId] = $null
            }
        }

        $sp = $spCache[$spObjectId]
        if ($null -ne $sp) {
            $spAppId       = $sp.AppId
            $spDisplayName = $sp.DisplayName   # application display name from Entra ID
        }
    }

    # ── 2. Resolve CustomResourceScope -> ManagementScope (cached) ───
    $scopeRecipientFilter = ""
    $scopeExclusive       = ""
    $matchedRecipients    = ""
    $scopeName            = $a.CustomResourceScope

    if (-not [string]::IsNullOrWhiteSpace($scopeName)) {

        if (-not $scopeCache.ContainsKey($scopeName)) {
            try {
                $scopeCache[$scopeName] =
                    Get-ManagementScope -Identity $scopeName -ErrorAction Stop
            }
            catch {
                $scopeCache[$scopeName] = $null
            }
        }

        $ms = $scopeCache[$scopeName]

        if ($null -ne $ms) {
            $scopeRecipientFilter = $ms.RecipientFilter
            $scopeExclusive       = $ms.Exclusive

            # ── 3. Resolve recipients matching the scope filter (cached) ────
            if (-not $recipientCache.ContainsKey($scopeName)) {
                if (-not [string]::IsNullOrWhiteSpace($ms.RecipientFilter)) {
                    try {
                        $matched = @(
                            Get-Recipient -Filter $ms.RecipientFilter `
                                          -ResultSize Unlimited `
                                          -ErrorAction Stop
                        )
                        $recipientCache[$scopeName] = (
                            $matched | ForEach-Object {
                                "$($_.DisplayName) <$($_.PrimarySmtpAddress)>"
                            }
                        ) -join "|"
                    }
                    catch {
                        $recipientCache[$scopeName] = "ERROR: $_"
                    }
                }
                else {
                    $recipientCache[$scopeName] = ""
                }
            }

            $matchedRecipients = $recipientCache[$scopeName]
        }
    }

    # ── 4. Emit result row ──────────────────────────────────────────────────
    $results.Add([PSCustomObject]@{
        # Entra ID / service principal identity
        ApplicationDisplayName      = $spDisplayName          # from Get-ServicePrincipal
        AppId                       = $spAppId                # from Get-ServicePrincipal
        ServicePrincipalObjectId    = $spObjectId             # RoleAssigneeObjectId

        # Role assignment
        AssignmentName              = $a.Name
        RoleAssignee                = $a.RoleAssignee         # EXO identity name
        Role                        = $a.Role
        MatchedRecipients           = $matchedRecipients      # DisplayName <SMTP> | ...
        Enabled                     = $a.Enabled

        # Built-in write scopes
        RecipientWriteScope         = (Join-IfArray $a.RecipientWriteScope)
        ConfigWriteScope            = (Join-IfArray $a.ConfigWriteScope)

        # Custom scopes
        CustomRecipientWriteScope   = $scopeName
        CustomConfigWriteScope      = $a.CustomConfigWriteScope

        # Resolved management scope
        ScopeRecipientFilter        = $scopeRecipientFilter   # raw OPATH
        ScopeExclusive              = $scopeExclusive
    })
}

# --------------------------
# Output
# --------------------------
Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."
$results | ConvertTo-Json -Depth 5
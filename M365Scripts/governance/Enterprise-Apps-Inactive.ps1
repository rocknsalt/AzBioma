# Description: Report enterprise apps with owners, members, SCIM status, and last sign-in

# Helper: send progress to AzBioma via stderr
function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

# The beta endpoints are called through Invoke-MgGraphRequest rather than the
# Get-MgBeta* cmdlets: the Microsoft.Graph.Beta.* modules are not bundled with
# AzBioma, so those cmdlets were never available and the script always failed.
function Invoke-GraphPaged {
    param([Parameter(Mandatory)][string]$Uri)
    $items = [System.Collections.Generic.List[object]]::new()
    $next  = $Uri
    while ($next) {
        $page = Invoke-MgGraphRequest -Method GET -Uri $next -OutputType PSObject
        if ($page.value) { foreach ($v in $page.value) { $items.Add($v) } }
        $next = $page.'@odata.nextLink'
    }
    return $items
}

Send-AzBiomaProgress -Percent 5 -Status "Fetching all enterprise apps (service principals)..."
# createdDateTime is only exposed on the beta servicePrincipal resource.
$AllSPs = Invoke-GraphPaged -Uri ("https://graph.microsoft.com/beta/servicePrincipals?`$top=999&`$select=" +
    "id,displayName,appId,loginUrl,appRoleAssignmentRequired,createdDateTime")

$total = $AllSPs.Count
Send-AzBiomaProgress -Percent 10 -Status "Processing $total enterprise apps..."

# Initializing variables
$reauthInterval = [timespan]::FromMinutes(50)
$lastReauth = [datetime]::UtcNow
$results = @()
$i = 0

foreach ($sp in $AllSPs) {
    $i++
    if ($i % 5 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(10 + ($i / $total) * 80)
        Send-AzBiomaProgress -Percent $pct -Status "Processing app $i/$total — $($sp.DisplayName)"
    }

    # ReAuthentication condition
    if (([datetime]::UtcNow - $lastReauth) -gt $reauthInterval) {
        Invoke-AzBiomaGraphReauth
        $lastReauth = [datetime]::UtcNow
    }

    $Id = $sp.Id
    $AppID = $sp.AppId

    # --- CreatedDateTime -------------------------------------------------------
    $CreationTime = "N/A"
    try {
        $rawDate = $sp.createdDateTime
        if ($rawDate) {
            $CreationTime = ([DateTime]$rawDate).ToLocalTime().ToString("dd.MM.yyyy")
        }
    } catch {
        $CreationTime = "N/A"
    }

    # --- LastSignIn via audit log ----------------------------------------------
    $lastSignIn = $null
    try {
        $filter = "appid eq '$AppID' and signInEventTypes/any(t: t eq 'interactiveUser' or t eq 'nonInteractiveUser' or t eq 'servicePrincipal' or t eq 'managedIdentity')"
        $signInPage = Invoke-MgGraphRequest -Method GET -OutputType PSObject `
            -Uri ("https://graph.microsoft.com/beta/auditLogs/signIns?`$top=1&`$filter=" + [uri]::EscapeDataString($filter))
        $latest = @($signInPage.value) | Select-Object -First 1
        if ($latest -and $latest.createdDateTime) {
            $lastSignIn = ([DateTime]$latest.createdDateTime).ToLocalTime().ToString("dd.MM.yyyy")
        }
    } catch {
        $lastSignIn = "Error"
    }

    # --- Owners ----------------------------------------------------------------
    $Owners = ""
    try {
        $ownersResult = Get-MgServicePrincipalOwner -ServicePrincipalId $Id -ErrorAction SilentlyContinue
        $Owners = ($ownersResult.AdditionalProperties.userPrincipalName | Where-Object { $_ }) -join ","
    } catch { }

    # --- Member count ----------------------------------------------------------
    $MemberCount = 0
    try {
        $AppRoleAssignments = Get-MgServicePrincipalAppRoleAssignedTo -ServicePrincipalId $Id -All -ErrorAction SilentlyContinue
        $MemberCount = ($AppRoleAssignments | Measure-Object).Count
    } catch { }

    # --- SCIM / Provisioning status --------------------------------------------
    $ScimStatus = "Disabled"
    try {
        $syncJobs = Get-MgServicePrincipalSynchronizationJob -ServicePrincipalId $Id -ErrorAction SilentlyContinue
        if ($syncJobs) {
            $ScimStatus = ($syncJobs | Select-Object -First 1).Status.Code
            if ([string]::IsNullOrEmpty($ScimStatus)) {
                $ScimStatus = "Configured (unknown status)"
            }
        }
    } catch {
        $ScimStatus = "N/A"
    }

    # --- Build row -------------------------------------------------------------
    $results += [PSCustomObject]@{
        EnterpriseAppName  = $sp.DisplayName
        ObjID              = $Id
        AppId              = $AppID
        SSOUrl             = $sp.LoginUrl
        LastSignIn         = $lastSignIn
        SCIMStatus         = $ScimStatus
        AssignmentRequired = $sp.AppRoleAssignmentRequired
        MemberCount        = $MemberCount
        AppOwners          = $Owners
        CreatedOn          = $CreationTime
    }
}

Send-AzBiomaProgress -Percent 95 -Status "Formatting results..."
$results | ConvertTo-Json -Depth 3
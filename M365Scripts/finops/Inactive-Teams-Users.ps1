# Description: Find licensed users with no Microsoft Teams activity in the last 90 days (Teams licence waste)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Reporting window sent to Graph (D7 | D30 | D90 | D180) and the inactivity cut-off.
$Period                = 'D90'
$InactiveDaysThreshold = 90
# Users below this many total interactions are "barely used" rather than fully idle.
$LowActivityThreshold  = 5

function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

function Invoke-GraphReportRequest {
    param([Parameter(Mandatory)][string]$Uri)
    if (Get-Command -Name Invoke-MgGraphRequest -ErrorAction SilentlyContinue) {
        return Invoke-MgGraphRequest -Method GET -Uri $Uri -OutputType PSObject
    }
    return Invoke-RestMethod -Method GET -Uri $Uri
}

function Get-OptionalPropertyValue {
    param([Parameter(Mandatory)]$InputObject, [Parameter(Mandatory)][string]$PropertyName)
    if ($null -eq $InputObject) { return $null }
    $property = $InputObject.PSObject.Properties[$PropertyName]
    if ($null -eq $property) { return $null }
    return $property.Value
}

function Get-DateOrNull {
    param($Value)
    if ($null -eq $Value -or [string]::IsNullOrWhiteSpace([string]$Value)) { return $null }
    try { return [datetime]::Parse([string]$Value) } catch { return $null }
}

function Get-CountOrZero {
    param($InputObject, [string]$PropertyName)
    $raw = Get-OptionalPropertyValue -InputObject $InputObject -PropertyName $PropertyName
    if ($null -eq $raw -or [string]::IsNullOrWhiteSpace([string]$raw)) { return 0 }
    try { return [int]$raw } catch { return 0 }
}

# ============================================================
# Teams user activity report
# NOTE: if "Reports display concealed user information" is enabled in the
# M365 admin center, Graph returns hashed userPrincipalName values. Turn that
# setting off to get real names in this report.
# ============================================================
Send-AzBiomaProgress -Percent 10 -Status "Requesting Teams user activity report ($Period)..."

$requestUri = "https://graph.microsoft.com/v1.0/reports/getTeamsUserActivityUserDetail(period='$Period')?`$format=application/json"
$response   = Invoke-GraphReportRequest -Uri $requestUri

$allUsers = @()
$value    = Get-OptionalPropertyValue -InputObject $response -PropertyName 'value'
if ($null -ne $value) { $allUsers = @($value) } elseif ($null -ne $response) { $allUsers = @($response) }

Send-AzBiomaProgress -Percent 45 -Status "Evaluating $($allUsers.Count) user record(s)..."

$cutoffDate = (Get-Date).Date.AddDays(-$InactiveDaysThreshold)
$total      = $allUsers.Count
$i          = 0
$results    = [System.Collections.Generic.List[object]]::new()

foreach ($user in $allUsers) {
    $i++
    if ($total -gt 0 -and ($i % 100 -eq 0 -or $i -eq $total)) {
        Send-AzBiomaProgress -Percent ([math]::Round(45 + ($i / $total) * 50)) -Status "Record $i/$total"
    }

    # Only licensed users represent recoverable spend.
    $isLicensed = Get-OptionalPropertyValue -InputObject $user -PropertyName 'isLicensed'
    if ($isLicensed -is [bool]) {
        if (-not $isLicensed) { continue }
    } elseif ("$isLicensed" -eq 'False') { continue }

    $lastActivityDate = Get-DateOrNull (Get-OptionalPropertyValue -InputObject $user -PropertyName 'lastActivityDate')

    $teamChats    = Get-CountOrZero $user 'teamChatMessageCount'
    $privateChats = Get-CountOrZero $user 'privateChatMessageCount'
    $calls        = Get-CountOrZero $user 'callCount'
    $meetings     = Get-CountOrZero $user 'meetingCount'
    $totalActions = $teamChats + $privateChats + $calls + $meetings

    if ($null -eq $lastActivityDate) {
        $status    = 'INACTIVE'
        $daysSince = $null
        $lastText  = 'Never'
    }
    else {
        $daysSince = ((Get-Date).Date - $lastActivityDate.Date).Days
        $lastText  = $lastActivityDate.ToString('yyyy-MM-dd')
        if ($lastActivityDate.Date -le $cutoffDate) { $status = 'INACTIVE' }
        elseif ($totalActions -le $LowActivityThreshold) { $status = 'IDLE' }
        else { continue }   # genuinely active — not a finding
    }

    $results.Add([PSCustomObject]@{
        UserPrincipalName     = Get-OptionalPropertyValue -InputObject $user -PropertyName 'userPrincipalName'
        LastActivityDate      = $lastText
        DaysSinceLastActivity = $daysSince
        TeamChatMessages      = $teamChats
        PrivateChatMessages   = $privateChats
        Calls                 = $calls
        Meetings              = $meetings
        TotalInteractions     = $totalActions
        ReportPeriod          = $Period
        ReportRefreshDate     = Get-OptionalPropertyValue -InputObject $user -PropertyName 'reportRefreshDate'
        Status                = $status
    })
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."

$results |
    Sort-Object @{E = 'TotalInteractions'; Descending = $false}, UserPrincipalName |
    ConvertTo-Json -Depth 3

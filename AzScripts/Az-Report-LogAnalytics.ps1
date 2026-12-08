# Description: Summarizes Log Analytics workspace ingestion volume, active tables and connected hosts
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30

$workspaces = Get-AzOperationalInsightsWorkspace

$results = foreach ($ws in $workspaces) {
    $wsName = $ws.Name
    $rg = $ws.ResourceGroupName
    $ingestedGB = 0; $sources = 0; $tables = 0; $lastData = "N/A"

    try {
        $q = "Usage | where TimeGenerated > ago(${days}d) | summarize IngestedMB = sum(Quantity) by DataType | order by IngestedMB desc"
        $r = Invoke-AzOperationalInsightsQuery -WorkspaceId $ws.CustomerId -Query $q -ErrorAction Stop
        $ingestedGB = [math]::Round(($r.Results | Measure-Object -Property IngestedMB -Sum).Sum / 1024, 2)
        $tables = ($r.Results | Measure-Object).Count
    } catch {}

    try {
        $q = "Heartbeat | where TimeGenerated > ago(${days}d) | summarize Sources = dcount(Computer)"
        $r = Invoke-AzOperationalInsightsQuery -WorkspaceId $ws.CustomerId -Query $q -ErrorAction Stop
        $sources = [int]$r.Results[0].Sources
    } catch {}

    try {
        $q = "Usage | where TimeGenerated > ago(${days}d) | summarize LastEvent = max(TimeGenerated)"
        $r = Invoke-AzOperationalInsightsQuery -WorkspaceId $ws.CustomerId -Query $q -ErrorAction Stop
        $lastData = $r.Results[0].LastEvent
    } catch {}

    $status = if ($ingestedGB -gt 1) { "ACTIVE" }
              elseif ($ingestedGB -gt 0 -or $sources -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name           = $wsName
        ResourceGroup  = $rg
        Sku            = $ws.Sku
        IngestedGB     = $ingestedGB
        ActiveTables   = $tables
        ConnectedHosts = $sources
        LastDataAt     = $lastData
        Status         = $status
    }
}


$grouped = $results | Group-Object Status
Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) workspace(s)" }
Write-Host "  Total: $($results.Count) workspaces"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'LogAnalyticsWorkspace' -Force } }
@($results)

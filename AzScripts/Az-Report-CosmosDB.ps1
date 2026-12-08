# Description: Measures Cosmos DB request volume, RU consumption, storage and throttling to find idle accounts
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$accounts = Get-AzResource -ResourceType "Microsoft.DocumentDB/databaseAccounts"

$results = foreach ($acct in $accounts) {
    $id = $acct.ResourceId
    $totalReqs = 0; $totalRU = 0; $dataGB = 0; $docCount = 0; $http429 = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "TotalRequests" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Count -ErrorAction Stop
        $totalReqs = ($m.Data | Measure-Object -Property Count -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "TotalRequestUnits" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $totalRU = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "DocumentCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $docCount = ($m.Data | Where-Object { $_.Total -gt 0 } | Select-Object -Last 1).Total
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "DataUsage" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $dataBytes = ($m.Data | Where-Object { $_.Total -gt 0 } | Select-Object -Last 1).Total
        $dataGB = [math]::Round($dataBytes / 1GB, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "TotalRequests" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Count -MetricFilter "StatusCode eq '429'" -ErrorAction Stop
        $http429 = ($m.Data | Measure-Object -Property Count -Sum).Sum
    } catch {}

    $status = if ($totalReqs -gt 1000) { "ACTIVE" }
              elseif ($totalReqs -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name          = $acct.Name
        ResourceGroup = $acct.ResourceGroupName
        TotalRequests = [math]::Round($totalReqs, 0)
        TotalRUs      = [math]::Round($totalRU, 0)
        Throttled429  = [math]::Round($http429, 0)
        DocumentCount = [math]::Round($docCount, 0)
        DataSizeGB    = $dataGB
        Status        = $status
    }
}


$grouped = $results | Group-Object Status
Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) account(s)" }
Write-Host "  Total: $($results.Count) Cosmos DB accounts"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'CosmosDB' -Force } }
@($results)

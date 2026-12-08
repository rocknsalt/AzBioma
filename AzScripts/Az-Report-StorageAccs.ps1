# Description: Analyzes storage account transactions, ingress/egress and used capacity to flag inactive accounts
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$storageAccts = Get-AzResource -ResourceType "Microsoft.Storage/storageAccounts"

$results = foreach ($sa in $storageAccts) {
    $id = $sa.ResourceId
    $txn = 0; $inGB = 0; $outGB = 0; $usedGB = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Transactions" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $txn = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Ingress" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $inGB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1GB, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Egress" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $outGB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1GB, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "UsedCapacity" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $capBytes = ($m.Data | Where-Object { $_.Average -gt 0 } | Select-Object -Last 1).Average
        $usedGB = [math]::Round($capBytes / 1GB, 2)
    } catch {}

    $status = if ($txn -gt 1000) { "ACTIVE" }
              elseif ($txn -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name          = $sa.Name
        ResourceGroup = $sa.ResourceGroupName
        Transactions  = [math]::Round($txn, 0)
        IngressGB     = $inGB
        EgressGB      = $outGB
        UsedCapacityGB = $usedGB
        Status        = $status
    }
}


$grouped = $results | Group-Object Status
Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) account(s)" }
Write-Host "  Total: $($results.Count) storage accounts"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'StorageAccount' -Force } }
@($results)

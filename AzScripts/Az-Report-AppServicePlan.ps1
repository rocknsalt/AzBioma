# Description: Analyzes App Service Plan utilization (CPU, memory, queues) and flags empty or inactive plans
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$plans = Get-AzAppServicePlan
$allApps = Get-AzWebApp

$results = foreach ($plan in $plans) {
    $id = $plan.Id
    $avgCpu = 0; $avgMem = 0; $avgDiskQ = 0; $avgHttpQ = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "CpuPercentage" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $avgCpu = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "MemoryPercentage" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $avgMem = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "DiskQueueLength" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $avgDiskQ = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Measure-Object -Property Average -Average).Average, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "HttpQueueLength" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $avgHttpQ = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Measure-Object -Property Average -Average).Average, 2)
    } catch {}

    $hostedApps = ($allApps | Where-Object { $_.ServerFarmId -eq $id }).Count

    # EMPTY = plan hosts no apps at all (paying for nothing) — strongest signal.
    $status = if ($hostedApps -eq 0) { "EMPTY" }
              elseif ($avgCpu -gt 5 -or $avgMem -gt 10) { "ACTIVE" }
              elseif ($avgCpu -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name          = $plan.Name
        ResourceGroup = $plan.ResourceGroup
        Location      = $plan.Location
        Sku           = "$($plan.Sku.Tier) ($($plan.Sku.Name))"
        SkuName       = $plan.Sku.Name
        Workers       = $plan.Sku.Capacity
        HostedApps    = $hostedApps
        AvgCpuPct     = $avgCpu
        AvgMemPct     = $avgMem
        AvgDiskQueue  = $avgDiskQ
        AvgHttpQueue  = $avgHttpQ
        Status        = $status
    }
}

# ── Emit structured records for AzBioma ──
$results = @($results) | Sort-Object AvgCpuPct -Descending
foreach ($r in $results) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'AppServicePlan' -Force }
$results
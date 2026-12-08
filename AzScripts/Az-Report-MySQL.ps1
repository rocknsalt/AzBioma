# Description: Profiles MySQL flexible servers: connections, queries, CPU, memory and storage utilization
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$servers = Get-AzResource -ResourceType "Microsoft.DBforMySQL/flexibleServers"

$results = foreach ($srv in $servers) {
    $id = $srv.ResourceId
    $conns = 0; $aborted = 0; $queries = 0; $avgCpu = 0; $avgMem = 0; $storagePct = 0; $inMB = 0; $outMB = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "total_connections" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $conns = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "aborted_connections" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $aborted = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Queries" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $queries = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "cpu_percent" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $avgCpu = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "memory_percent" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $avgMem = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "storage_percent" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $storagePct = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Select-Object -Last 1).Average, 1)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "network_bytes_ingress" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $inMB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1MB, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "network_bytes_egress" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $outMB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1MB, 2)
    } catch {}

    $status = if ($queries -gt 1000 -or $conns -gt 100) { "ACTIVE" }
              elseif ($queries -gt 0 -or $conns -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name           = $srv.Name
        ResourceGroup  = $srv.ResourceGroupName
        TotalConns     = [math]::Round($conns, 0)
        AbortedConns   = [math]::Round($aborted, 0)
        Queries        = [math]::Round($queries, 0)
        AvgCpuPct      = $avgCpu
        AvgMemPct      = $avgMem
        StoragePct     = $storagePct
        IngressMB      = $inMB
        EgressMB       = $outMB
        Status         = $status
    }
}


Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$results | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) server(s)" }
Write-Host "  Total: $($results.Count) MySQL flexible servers"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'MySQLServer' -Force } }
@($results)

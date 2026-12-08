# Description: Checks SignalR connection and message activity to find unused services
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$signalRs = Get-AzResource -ResourceType "Microsoft.SignalRService/SignalR"

$results = foreach ($sr in $signalRs) {
    $id = $sr.ResourceId
    $conns = 0; $msgs = 0; $inMB = 0; $outMB = 0; $connOpen = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "ConnectionCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Maximum -ErrorAction Stop
        $conns = [math]::Round(($m.Data | Measure-Object -Property Maximum -Maximum).Maximum, 0)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "MessageCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $msgs = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "InboundTraffic" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $inMB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1MB, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "OutboundTraffic" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $outMB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1MB, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "ConnectionOpenCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $connOpen = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    $status = if ($msgs -gt 100 -or $conns -gt 0) { "ACTIVE" }
              elseif ($msgs -gt 0 -or $connOpen -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name            = $sr.Name
        ResourceGroup   = $sr.ResourceGroupName
        PeakConnections = [math]::Round($conns, 0)
        ConnectionOpens = [math]::Round($connOpen, 0)
        Messages        = [math]::Round($msgs, 0)
        InboundMB       = $inMB
        OutboundMB      = $outMB
        Status          = $status
    }
}


Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$results | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) service(s)" }
Write-Host "  Total: $($results.Count) SignalR services"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'SignalR' -Force } }
@($results)

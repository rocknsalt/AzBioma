# Description: Measures Service Bus namespace message volume and connections to find idle namespaces
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$sbNamespaces = Get-AzResource -ResourceType "Microsoft.ServiceBus/namespaces"

$results = foreach ($sb in $sbNamespaces) {
    $id = $sb.ResourceId
    $msgIn = 0; $msgOut = 0; $conns = 0; $okReqs = 0; $throttled = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "IncomingMessages" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $msgIn = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "OutgoingMessages" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $msgOut = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "ActiveConnections" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $conns = [math]::Round(($m.Data | Where-Object { $_.Average -ge 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "SuccessfulRequests" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $okReqs = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "ThrottledRequests" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $throttled = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    $status = if ($msgIn -gt 100 -or $msgOut -gt 100) { "ACTIVE" }
              elseif ($msgIn -gt 0 -or $msgOut -gt 0 -or $conns -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name             = $sb.Name
        ResourceGroup    = $sb.ResourceGroupName
        IncomingMsgs     = [math]::Round($msgIn, 0)
        OutgoingMsgs     = [math]::Round($msgOut, 0)
        AvgConnections   = $conns
        SuccessfulReqs   = [math]::Round($okReqs, 0)
        ThrottledReqs    = [math]::Round($throttled, 0)
        Status           = $status
    }
}


Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$results | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) namespace(s)" }
Write-Host "  Total: $($results.Count) service bus namespaces"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'ServiceBusNamespace' -Force } }
@($results)

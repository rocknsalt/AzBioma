# Description: Tracks Event Grid system topic publish and delivery volumes to spot unused topics
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$topics = Get-AzResource -ResourceType "Microsoft.EventGrid/systemTopics"

$results = foreach ($t in $topics) {
    $id = $t.ResourceId
    $published = 0; $matched = 0; $delivOk = 0; $delivFail = 0; $latency = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "PublishSuccessCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $published = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "MatchedEventCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $matched = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "DeliverySuccessCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $delivOk = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "DeliveryFailCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $delivFail = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "DestinationProcessingDurationInMs" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $latency = [math]::Round(($m.Data | Where-Object { $_.Average -gt 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    $status = if ($published -gt 100) { "ACTIVE" }
              elseif ($published -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name            = $t.Name
        ResourceGroup   = $t.ResourceGroupName
        Published       = [math]::Round($published, 0)
        Matched         = [math]::Round($matched, 0)
        Delivered       = [math]::Round($delivOk, 0)
        DeliveryFailed  = [math]::Round($delivFail, 0)
        AvgLatencyMs    = $latency
        Status          = $status
    }
}


Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$results | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) topic(s)" }
Write-Host "  Total: $($results.Count) event grid system topics"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'EventGridTopic' -Force } }
@($results)

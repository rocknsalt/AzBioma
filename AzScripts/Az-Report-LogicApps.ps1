# Description: Reviews Logic App run and trigger history to find failing or dormant workflows
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$logicApps = Get-AzLogicApp

$results = foreach ($la in $logicApps) {
    $id = $la.Id
    $runsOk = 0; $runsFail = 0; $triggers = 0; $actionsFail = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "RunsSucceeded" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $runsOk = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "RunsFailed" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $runsFail = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "TriggersFired" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $triggers = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "ActionsFailed" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $actionsFail = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    $totalRuns = $runsOk + $runsFail

    $status = if ($totalRuns -gt 50) { "ACTIVE" }
              elseif ($totalRuns -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name          = $la.Name
        State         = $la.State
        ResourceGroup = $la.Id.Split('/')[4]
        RunsSucceeded = [math]::Round($runsOk, 0)
        RunsFailed    = [math]::Round($runsFail, 0)
        TotalRuns     = [math]::Round($totalRuns, 0)
        TriggersFired = [math]::Round($triggers, 0)
        ActionsFailed = [math]::Round($actionsFail, 0)
        LastModified  = $la.ChangedTime
        Status        = $status
    }
}


$grouped = $results | Group-Object Status
Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) logic app(s)" }
Write-Host "  Total: $($results.Count) logic apps"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'LogicApp' -Force } }
@($results)

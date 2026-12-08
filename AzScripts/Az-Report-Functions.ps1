# Description: Evaluates Function App executions, HTTP requests and errors to detect inactive apps
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$funcApps = Get-AzWebApp | Where-Object { $_.Kind -like "*functionapp*" }

$results = foreach ($app in $funcApps) {
    $id = $app.Id
    $execCount = 0; $execUnits = 0; $reqs = 0; $errs = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "FunctionExecutionCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $execCount = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "FunctionExecutionUnits" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $execUnits = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Requests" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $reqs = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Http5xx" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $errs = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    $status = if ($execCount -gt 100) { "ACTIVE" }
              elseif ($execCount -gt 0 -or $reqs -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name           = $app.Name
        State          = $app.State
        ResourceGroup  = $app.ResourceGroup
        Kind           = $app.Kind
        Executions     = [math]::Round($execCount, 0)
        ExecUnitsMBms  = [math]::Round($execUnits, 0)
        HttpRequests   = [math]::Round($reqs, 0)
        Http5xx        = [math]::Round($errs, 0)
        LastModified   = $app.LastModifiedTimeUtc
        Status         = $status
    }
}


$grouped = $results | Group-Object Status
Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) function app(s)" }
Write-Host "  Total: $($results.Count) function apps"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'FunctionApp' -Force } }
@($results)

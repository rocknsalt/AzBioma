# Description: Evaluates App Service HTTP traffic, CPU time and 5xx errors to detect unused web apps
# Requests — total HTTP hits (the primary "is anyone using this" signal)
# CpuTime — actual compute seconds consumed (catches background processing that isn't HTTP-driven, relevant for your WebJobs and Functions-on-ASP)
# Http5xx — error count (an app throwing 500s might be broken but still "needed")
# State — whether Azure reports it as Running/Stopped
# LastModified — when config was last touched

$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }
 
$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1
 
$apps = Get-AzWebApp
 
$results = foreach ($app in $apps) {
    $id = $app.Id
    $totalReqs = 0; $totalCpu = 0; $totalErr = 0
 
    try { 
        $m = Get-AzMetric -ResourceId $id -MetricName "Requests" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $totalReqs = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}
 
    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "CpuTime" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $totalCpu = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}
 
    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Http5xx" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $totalErr = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}
 
    $status = if ($totalReqs -gt 100) { "ACTIVE" }
              elseif ($totalReqs -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }
 
    [PSCustomObject]@{
        Name          = $app.Name
        State         = $app.State
        ResourceGroup = $app.ResourceGroup
        Kind          = $app.Kind
        Requests      = [math]::Round($totalReqs, 0)
        CpuTimeSec    = [math]::Round($totalCpu, 1)
        Http5xx       = [math]::Round($totalErr, 0)
        LastModified  = $app.LastModifiedTimeUtc
        Status        = $status
    }
}
 
 
$grouped = $results | Group-Object Status
Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) app(s)" }
Write-Host "  Total: $($results.Count) app services"

# Export to CSV

# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'AppService' -Force } }
@($results)

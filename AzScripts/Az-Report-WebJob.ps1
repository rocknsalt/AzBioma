# Description: Lists continuous WebJobs and their run state across all App Services
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$apps = Get-AzWebApp

$results = @()

foreach ($app in $apps) {
    $rg = $app.ResourceGroup
    $name = $app.Name
    $path = "/subscriptions/$sub/resourceGroups/$rg/providers/Microsoft.Web/sites/$name/continuouswebjobs?api-version=2023-01-01"

    try {
        $resp = Invoke-AzRestMethod -Path $path -Method GET -ErrorAction Stop
        if ($resp.StatusCode -eq 200) {
            $jobs = ($resp.Content | ConvertFrom-Json).value
            foreach ($job in $jobs) {
                $results += [PSCustomObject]@{
                    AppService    = $name
                    ResourceGroup = $rg
                    WebJobName    = $job.name
                    JobStatus     = $job.properties.status
                    JobType       = $job.properties.web_job_type
                    RunCommand    = $job.properties.run_command
                    UsingSDK      = $job.properties.using_sdk
                    DetailedStatus = $job.properties.detailed_status
                    LogUrl        = $job.properties.log_url
                    Status        = if ($job.properties.status -eq "Running") { "ACTIVE" }
                                    elseif ($job.properties.status -eq "PendingRestart") { "PENDING" }
                                    else { "STOPPED" }
                }
            }
        }
    } catch {}
}

if ($results.Count -gt 0) {

    Write-Host "`n=== SUMMARY ===" -ForegroundColor Cyan
    $results | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) webjob(s)" }
    Write-Host "  Total: $($results.Count) continuous webjobs across $( ($results | Select-Object -Unique AppService).Count ) app services"
} else {
    Write-Host "No continuous webjobs found." -ForegroundColor Yellow
}


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'WebJob' -Force } }
@($results)

# Description: Reviews Automation accounts and runbooks for job activity, schedules and unused runbooks
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$since = (Get-Date).AddDays(-$days).ToUniversalTime()

$autoAccts = Get-AzResource -ResourceType "Microsoft.Automation/automationAccounts"

$acctResults = @()
$runbookResults = @()

foreach ($aa in $autoAccts) {
    $rg = $aa.ResourceGroupName
    $name = $aa.Name
    $jobs = @()

    try {
        $jobs = Get-AzAutomationJob -ResourceGroupName $rg -AutomationAccountName $name -ErrorAction Stop |
                Where-Object { $_.CreationTime.UtcDateTime -ge $since }
    } catch {}

    $runbooks = @()
    try {
        $runbooks = Get-AzAutomationRunbook -ResourceGroupName $rg -AutomationAccountName $name -ErrorAction Stop
    } catch {}

    $schedules = @()
    try {
        $schedules = Get-AzAutomationSchedule -ResourceGroupName $rg -AutomationAccountName $name -ErrorAction Stop
    } catch {}

    $jobsTotal = ($jobs | Measure-Object).Count
    $acctStatus = if ($jobsTotal -gt 10) { "ACTIVE" } elseif ($jobsTotal -gt 0) { "LOW ACTIVITY" } else { "INACTIVE" }

    $acctResults += [PSCustomObject]@{
        Account         = $name
        ResourceGroup   = $rg
        TotalJobs       = $jobsTotal
        Runbooks        = ($runbooks | Measure-Object).Count
        ActiveSchedules = ($schedules | Where-Object { $_.IsEnabled } | Measure-Object).Count
        Status          = $acctStatus
    }

    foreach ($rb in $runbooks) {
        $rbJobs = $jobs | Where-Object { $_.RunbookName -eq $rb.Name }
        $rbTotal = ($rbJobs | Measure-Object).Count
        $rbOk = ($rbJobs | Where-Object { $_.Status -eq "Completed" } | Measure-Object).Count
        $rbFail = ($rbJobs | Where-Object { $_.Status -eq "Failed" } | Measure-Object).Count
        $rbLast = "Never"
        if ($rbTotal -gt 0) {
            $rbLast = ($rbJobs | Sort-Object CreationTime -Descending | Select-Object -First 1).CreationTime
        }

        $linked = @()
        try {
            $linked = Get-AzAutomationScheduledRunbook -ResourceGroupName $rg -AutomationAccountName $name -RunbookName $rb.Name -ErrorAction Stop
        } catch {}

        $rbStatus = if ($rbTotal -gt 10) { "ACTIVE" } elseif ($rbTotal -gt 0) { "LOW ACTIVITY" } else { "INACTIVE" }

        $runbookResults += [PSCustomObject]@{
            Account        = $name
            Runbook        = $rb.Name
            Type           = $rb.RunbookType
            State          = $rb.State
            Jobs           = $rbTotal
            Completed      = $rbOk
            Failed         = $rbFail
            LinkedSchedules = ($linked | Measure-Object).Count
            LastRun        = $rbLast
            LastModified   = $rb.LastModifiedTime
            Status         = $rbStatus
        }
    }
}

Write-Host "=== AUTOMATION ACCOUNTS ===" -ForegroundColor Cyan

Write-Host "`n=== RUNBOOK DETAILS ===" -ForegroundColor Cyan

$grouped = $runbookResults | Group-Object Status
Write-Host "`n=== RUNBOOK SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) runbook(s)" }
Write-Host "  Total: $($runbookResults.Count) runbooks across $($acctResults.Count) accounts"


# -- Emit flattened union for AzBioma --
$__all = @()
foreach ($r in @($acctResults))    { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'AutomationAccount' -Force; $__all += $r } }
foreach ($r in @($runbookResults)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'Runbook'           -Force; $__all += $r } }
$__all

# Description: Detects oversized VMs (under 4% avg CPU) and 24/7 VMs only used during business hours (schedule candidates)
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)

$vms = Get-AzVM -Status

$results = foreach ($vm in $vms) {
    $id = $vm.Id
    $power = ($vm.PowerState -replace 'VM ', '')
    $avgCpu = $null; $bizCpu = $null; $offCpu = $null

    # Daily average CPU over the window
    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Percentage CPU" -StartTime $start -EndTime $end -TimeGrain (New-TimeSpan -Days 1) -AggregationType Average -ErrorAction Stop
        $vals = $m.Data | Where-Object { $_.Average -ge 0 }
        if ($vals) { $avgCpu = [math]::Round(($vals | Measure-Object -Property Average -Average).Average, 1) }
    } catch {}

    # Hourly CPU split into business hours (Mon-Fri 08-17 UTC) vs off-hours,
    # to spot VMs running 24/7 but only actually used ~9h on weekdays.
    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Percentage CPU" -StartTime $start -EndTime $end -TimeGrain (New-TimeSpan -Hours 1) -AggregationType Average -ErrorAction Stop
        $biz = @(); $off = @()
        foreach ($p in $m.Data) {
            if ($null -eq $p.Average) { continue }
            $t = $p.TimeStamp.ToUniversalTime()
            $isBiz = ($t.DayOfWeek -ne 'Saturday' -and $t.DayOfWeek -ne 'Sunday' -and $t.Hour -ge 8 -and $t.Hour -lt 17)
            if ($isBiz) { $biz += $p.Average } else { $off += $p.Average }
        }
        if ($biz) { $bizCpu = [math]::Round(($biz | Measure-Object -Average).Average, 1) }
        if ($off) { $offCpu = [math]::Round(($off | Measure-Object -Average).Average, 1) }
    } catch {}

    $status =
        if ($power -eq 'deallocated') { "DEALLOCATED" }
        elseif ($null -ne $avgCpu -and $avgCpu -lt 1) { "INACTIVE" }
        elseif ($null -ne $avgCpu -and $avgCpu -lt 4) { "OVERSIZED" }
        elseif ($power -eq 'running' -and $null -ne $bizCpu -and $null -ne $offCpu -and $bizCpu -ge 5 -and $offCpu -lt 2) { "SCHEDULE CANDIDATE" }
        else { "ACTIVE" }

    [PSCustomObject]@{
        Name           = $vm.Name
        ResourceGroup  = $vm.ResourceGroupName
        Location       = $vm.Location
        VmSize         = $vm.HardwareProfile.VmSize
        PowerState     = $power
        OsType         = $vm.StorageProfile.OsDisk.OsType
        AvgCpuPct      = $avgCpu
        BusinessHrsCpu = $bizCpu
        OffHoursCpu    = $offCpu
        Status         = $status
    }
}

Write-Host "=== VIRTUAL MACHINES (last $days days) ===" -ForegroundColor Cyan
@($results) | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) VM(s)" }

# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'VirtualMachine' -Force } }
@($results)

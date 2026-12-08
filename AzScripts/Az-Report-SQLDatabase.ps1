# Description: Finds over-provisioned SQL databases (under 6% avg DTU) and idle databases with no connections in 30 days
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$servers = Get-AzSqlServer

$results = foreach ($srv in $servers) {
    $dbs = @()
    try { $dbs = Get-AzSqlDatabase -ServerName $srv.ServerName -ResourceGroupName $srv.ResourceGroupName -ErrorAction Stop | Where-Object { $_.DatabaseName -ne 'master' } } catch {}

    foreach ($db in $dbs) {
        $id = $db.ResourceId
        $avgDtu = $null; $conns = 0; $storagePct = $null

        try {
            $m = Get-AzMetric -ResourceId $id -MetricName "dtu_consumption_percent" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
            $vals = $m.Data | Where-Object { $_.Average -ge 0 }
            if ($vals) { $avgDtu = [math]::Round(($vals | Measure-Object -Property Average -Average).Average, 1) }
        } catch {}

        # vCore databases report cpu_percent instead of DTU
        if ($null -eq $avgDtu) {
            try {
                $m = Get-AzMetric -ResourceId $id -MetricName "cpu_percent" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
                $vals = $m.Data | Where-Object { $_.Average -ge 0 }
                if ($vals) { $avgDtu = [math]::Round(($vals | Measure-Object -Property Average -Average).Average, 1) }
            } catch {}
        }

        try {
            $m = Get-AzMetric -ResourceId $id -MetricName "connection_successful" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
            $conns = ($m.Data | Measure-Object -Property Total -Sum).Sum
        } catch {}

        try {
            $m = Get-AzMetric -ResourceId $id -MetricName "storage_percent" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
            $v = ($m.Data | Where-Object { $_.Average -ge 0 } | Select-Object -Last 1).Average
            if ($null -ne $v) { $storagePct = [math]::Round($v, 1) }
        } catch {}

        $status =
            if ($conns -eq 0) { "IDLE" }
            elseif ($null -ne $avgDtu -and $avgDtu -lt 6) { "OVER-PROVISIONED" }
            else { "ACTIVE" }

        [PSCustomObject]@{
            Server          = $srv.ServerName
            Database        = $db.DatabaseName
            ResourceGroup   = $db.ResourceGroupName
            Location        = $db.Location
            Edition         = $db.Edition
            ServiceObjective = $db.CurrentServiceObjectiveName
            MaxSizeGB       = [math]::Round($db.MaxSizeBytes / 1GB, 0)
            AvgDtuOrCpuPct  = $avgDtu
            Connections30d  = [math]::Round($conns, 0)
            StoragePct      = $storagePct
            Status          = $status
        }
    }
}

Write-Host "=== SQL DATABASES (last $days days) ===" -ForegroundColor Cyan
@($results) | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) database(s)" }

# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'SqlDatabase' -Force } }
@($results)

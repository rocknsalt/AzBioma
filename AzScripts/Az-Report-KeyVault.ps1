# Description: Checks Key Vault API activity and availability to identify unused vaults
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$vaults = Get-AzResource -ResourceType "Microsoft.KeyVault/vaults"

$results = foreach ($kv in $vaults) {
    $id = $kv.ResourceId
    $apiHits = 0; $availability = 0; $satVaultHits = 0

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "ServiceApiHit" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Count -ErrorAction Stop
        $apiHits = ($m.Data | Measure-Object -Property Count -Sum).Sum
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "Availability" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $availability = [math]::Round(($m.Data | Where-Object { $_.Average -gt 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "SaturationShoebox" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $satVaultHits = [math]::Round(($m.Data | Where-Object { $_.Average -gt 0 } | Measure-Object -Property Average -Average).Average, 1)
    } catch {}

    $status = if ($apiHits -gt 100) { "ACTIVE" }
              elseif ($apiHits -gt 0) { "LOW ACTIVITY" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        Name            = $kv.Name
        ResourceGroup   = $kv.ResourceGroupName
        ApiHits         = [math]::Round($apiHits, 0)
        AvailabilityPct = $availability
        CapacityPct     = $satVaultHits
        Status          = $status
    }
}


$grouped = $results | Group-Object Status
Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$grouped | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) vault(s)" }
Write-Host "  Total: $($results.Count) key vaults"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'KeyVault' -Force } }
@($results)

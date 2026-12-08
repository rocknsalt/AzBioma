# Description: Detects over-redundant storage (GRS/RA-GRS/GZRS) on dev/test resources where LRS would suffice
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$accounts = Get-AzStorageAccount

# Heuristics that mark an account (or its resource group / tags) as non-production
$devPatterns = @('dev', 'test', 'tst', 'qa', 'sandbox', 'sbx', 'demo', 'poc', 'stage', 'stg', 'nonprod', 'non-prod')

function Test-IsDev([string[]]$haystacks) {
    foreach ($h in $haystacks) {
        if (-not $h) { continue }
        $lower = $h.ToLowerInvariant()
        foreach ($p in $devPatterns) {
            if ($lower -match "(^|[^a-z])$p([^a-z]|$)" -or $lower -like "*$p*") { return $true }
        }
    }
    return $false
}

$results = foreach ($sa in $accounts) {
    $skuName = $sa.Sku.Name              # e.g. Standard_GRS, Standard_RAGRS, Standard_LRS
    $redundancy = ($skuName -split '_')[-1]
    $isGeo = $redundancy -in @('GRS', 'RAGRS', 'GZRS', 'RAGZRS')

    $envTag = $null
    if ($sa.Tags) {
        foreach ($k in @('environment', 'env', 'Environment', 'Env')) {
            if ($sa.Tags.ContainsKey($k)) { $envTag = $sa.Tags[$k]; break }
        }
    }
    $isDev = Test-IsDev @($sa.StorageAccountName, $sa.ResourceGroupName, $envTag)

    $usedGB = $null
    try {
        $m = Get-AzMetric -ResourceId $sa.Id -MetricName "UsedCapacity" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $v = ($m.Data | Where-Object { $_.Average -gt 0 } | Select-Object -Last 1).Average
        if ($null -ne $v) { $usedGB = [math]::Round($v / 1GB, 2) }
    } catch {}

    $status =
        if ($isGeo -and $isDev) { "OVER-REDUNDANT" }
        elseif ($isGeo) { "GEO-REDUNDANT" }
        else { "OK" }

    [PSCustomObject]@{
        Name           = $sa.StorageAccountName
        ResourceGroup  = $sa.ResourceGroupName
        Location       = $sa.PrimaryLocation
        SkuName        = $skuName
        Redundancy     = $redundancy
        Kind           = $sa.Kind
        AccessTier     = $sa.AccessTier
        EnvironmentTag = $envTag
        LooksDevTest   = $isDev
        UsedCapacityGB = $usedGB
        Status         = $status
    }
}

Write-Host "=== STORAGE REDUNDANCY REVIEW ===" -ForegroundColor Cyan
@($results) | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) account(s)" }

# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'StorageRedundancy' -Force } }
@($results)

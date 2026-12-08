# Description: Flags managed disk snapshots older than 30 days as stale cleanup candidates
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$cutoff = (Get-Date).ToUniversalTime().AddDays(-$days)

$snapshots = Get-AzSnapshot

$results = foreach ($snap in $snapshots) {
    $created = $snap.TimeCreated
    $ageDays = [math]::Round(((Get-Date).ToUniversalTime() - $created.ToUniversalTime()).TotalDays, 0)

    # Does the source disk still exist? Orphaned-source snapshots are prime cleanup targets.
    $sourceExists = "Unknown"
    if ($snap.CreationData.SourceResourceId) {
        try {
            $null = Get-AzResource -ResourceId $snap.CreationData.SourceResourceId -ErrorAction Stop
            $sourceExists = "Yes"
        } catch { $sourceExists = "No" }
    }

    $status = if ($created.ToUniversalTime() -lt $cutoff) { "STALE" } else { "RECENT" }

    [PSCustomObject]@{
        Name          = $snap.Name
        ResourceGroup = $snap.ResourceGroupName
        Location      = $snap.Location
        SizeGB        = $snap.DiskSizeGB
        SkuName       = $snap.Sku.Name
        Incremental   = $snap.Incremental
        CreatedUtc    = $created.ToUniversalTime().ToString('yyyy-MM-dd HH:mm')
        AgeDays       = $ageDays
        SourceExists  = $sourceExists
        Status        = $status
    }
}

Write-Host "=== SNAPSHOTS (stale = older than $days days) ===" -ForegroundColor Cyan
@($results) | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) snapshot(s)" }

# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'Snapshot' -Force } }
@($results)

# Description: Audits NSGs for orphaned or default-only rule sets and flow log coverage
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$nsgs = Get-AzNetworkSecurityGroup

# Try to get Network Watcher for flow log checks
$watcher = $null
try {
    $watcher = Get-AzNetworkWatcher -ErrorAction Stop | Select-Object -First 1
} catch {}

$results = foreach ($nsg in $nsgs) {
    $subnetCount = ($nsg.Subnets | Measure-Object).Count
    $nicCount = ($nsg.NetworkInterfaces | Measure-Object).Count
    $inboundRules = ($nsg.SecurityRules | Where-Object { $_.Direction -eq "Inbound" } | Measure-Object).Count
    $outboundRules = ($nsg.SecurityRules | Where-Object { $_.Direction -eq "Outbound" } | Measure-Object).Count
    $totalCustomRules = ($nsg.SecurityRules | Measure-Object).Count

    $subnets = ($nsg.Subnets | ForEach-Object { $_.Id.Split('/')[-1] }) -join ", "
    $nics = ($nsg.NetworkInterfaces | ForEach-Object { $_.Id.Split('/')[-1] }) -join ", "
    if (-not $subnets) { $subnets = "-" }
    if (-not $nics) { $nics = "-" }

    # Check flow logs
    $flowLogEnabled = "N/A"
    $flowLogTarget = "-"
    if ($watcher) {
        try {
            $fl = Get-AzNetworkWatcherFlowLog -NetworkWatcher $watcher -TargetResourceId $nsg.Id -ErrorAction Stop
            if ($fl) {
                $flowLogEnabled = if ($fl.Enabled) { "YES" } else { "DISABLED" }
                if ($fl.StorageId) { $flowLogTarget = $fl.StorageId.Split('/')[-1] }
            } else { $flowLogEnabled = "NO" }
        } catch { $flowLogEnabled = "NO" }
    }

    $status = if ($subnetCount -eq 0 -and $nicCount -eq 0) { "ORPHANED" }
              elseif ($totalCustomRules -eq 0) { "DEFAULT ONLY" }
              else { "IN USE" }

    [PSCustomObject]@{
        Name           = $nsg.Name
        ResourceGroup  = $nsg.ResourceGroupName
        Subnets        = $subnets
        SubnetCount    = $subnetCount
        NICCount       = $nicCount
        InboundRules   = $inboundRules
        OutboundRules  = $outboundRules
        CustomRules    = $totalCustomRules
        FlowLogs       = $flowLogEnabled
        FlowLogStorage = $flowLogTarget
        Status         = $status
    }
}


Write-Host "`n=== SUMMARY ===" -ForegroundColor Cyan
$results | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) NSG(s)" }
Write-Host "  Total: $($results.Count) network security groups"


# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'NSG' -Force } }
@($results)

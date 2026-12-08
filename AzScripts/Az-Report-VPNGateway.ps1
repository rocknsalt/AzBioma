# Description: Identifies idle VPN gateways with no connections or tunnel traffic in the last 30 days
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

$gwResources = Get-AzResource -ResourceType "Microsoft.Network/virtualNetworkGateways"

$results = foreach ($res in $gwResources) {
    $gw = $null
    try { $gw = Get-AzVirtualNetworkGateway -Name $res.Name -ResourceGroupName $res.ResourceGroupName -ErrorAction Stop } catch {}
    if (-not $gw) { continue }
    if ($gw.GatewayType -ne 'Vpn') { continue }

    # Connections attached to this gateway
    $connCount = 0; $connectedCount = 0
    try {
        $conns = Get-AzVirtualNetworkGatewayConnection -ResourceGroupName $res.ResourceGroupName -ErrorAction Stop |
                 Where-Object { $_.VirtualNetworkGateway1.Id -eq $gw.Id -or $_.VirtualNetworkGateway2.Id -eq $gw.Id }
        $connCount = ($conns | Measure-Object).Count
        $connectedCount = ($conns | Where-Object { $_.ConnectionStatus -eq 'Connected' } | Measure-Object).Count
    } catch {}

    # Tunnel traffic over the window
    $egressGB = 0; $ingressGB = 0; $avgBandwidth = 0
    try {
        $m = Get-AzMetric -ResourceId $gw.Id -MetricName "TunnelEgressBytes" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $egressGB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1GB, 3)
    } catch {}
    try {
        $m = Get-AzMetric -ResourceId $gw.Id -MetricName "TunnelIngressBytes" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $ingressGB = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1GB, 3)
    } catch {}
    try {
        $m = Get-AzMetric -ResourceId $gw.Id -MetricName "AverageBandwidth" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Average -ErrorAction Stop
        $avgBandwidth = [math]::Round(($m.Data | Where-Object { $_.Average -gt 0 } | Measure-Object -Property Average -Average).Average / 1KB, 1)
    } catch {}

    $status =
        if ($connCount -eq 0) { "IDLE" }
        elseif ($connectedCount -eq 0 -and $egressGB -eq 0 -and $ingressGB -eq 0) { "IDLE" }
        elseif ($egressGB -lt 0.01 -and $ingressGB -lt 0.01) { "LOW ACTIVITY" }
        else { "ACTIVE" }

    [PSCustomObject]@{
        Name             = $gw.Name
        ResourceGroup    = $res.ResourceGroupName
        Location         = $res.Location
        Sku              = $gw.Sku.Name
        VpnType          = $gw.VpnType
        Connections      = $connCount
        ConnectedNow     = $connectedCount
        IngressGB30d     = $ingressGB
        EgressGB30d      = $egressGB
        AvgBandwidthKBps = $avgBandwidth
        Status           = $status
    }
}

Write-Host "=== VPN GATEWAYS (last $days days) ===" -ForegroundColor Cyan
@($results) | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) gateway(s)" }

# -- Emit structured records for AzBioma --
foreach ($r in @($results)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'VpnGateway' -Force } }
@($results)

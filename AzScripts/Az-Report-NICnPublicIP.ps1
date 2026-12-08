# Description: Finds orphaned NICs and unassigned public IPs, with traffic stats per attached VM
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$end   = (Get-Date).ToUniversalTime()
$start = $end.AddDays(-$days)
$grain = New-TimeSpan -Days 1

# ── NETWORK INTERFACES ──
$nics = Get-AzNetworkInterface

$nicResults = foreach ($nic in $nics) {
    $attachedTo = "ORPHANED"
    $vmName = ""
    $bytesIn = 0; $bytesOut = 0

    if ($nic.VirtualMachine) {
        $vmId = $nic.VirtualMachine.Id
        $vmName = $vmId.Split('/')[-1]
        $attachedTo = "VM: $vmName"

        try {
            $m = Get-AzMetric -ResourceId $vmId -MetricName "Network In Total" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
            $bytesIn = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1GB, 2)
        } catch {}

        try {
            $m = Get-AzMetric -ResourceId $vmId -MetricName "Network Out Total" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
            $bytesOut = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1GB, 2)
        } catch {}
    }

    $hasPublicIp = ($nic.IpConfigurations | Where-Object { $_.PublicIpAddress }) -ne $null
    $privateIps = ($nic.IpConfigurations | ForEach-Object { $_.PrivateIpAddress }) -join ", "

    $status = if ($attachedTo -eq "ORPHANED") { "ORPHANED" }
              elseif ($bytesIn -gt 0.01 -or $bytesOut -gt 0.01) { "ACTIVE" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        NicName      = $nic.Name
        ResourceGroup = $nic.ResourceGroupName
        AttachedTo   = $attachedTo
        PrivateIPs   = $privateIps
        HasPublicIP  = $hasPublicIp
        TrafficInGB  = $bytesIn
        TrafficOutGB = $bytesOut
        Status       = $status
    }
}

Write-Host "=== NETWORK INTERFACES ===" -ForegroundColor Cyan

$nicResults | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) NIC(s)" }

# ── PUBLIC IPs ──
$pips = Get-AzPublicIpAddress

$pipResults = foreach ($pip in $pips) {
    $id = $pip.Id
    $assocTo = "UNASSIGNED"
    $byteCount = 0; $synCount = 0

    if ($pip.IpConfiguration) {
        $parentId = $pip.IpConfiguration.Id
        $assocTo = $parentId.Split('/')[-3] + "/" + $parentId.Split('/')[-1]
    }

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "ByteCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $byteCount = [math]::Round(($m.Data | Measure-Object -Property Total -Sum).Sum / 1MB, 2)
    } catch {}

    try {
        $m = Get-AzMetric -ResourceId $id -MetricName "SynCount" -StartTime $start -EndTime $end -TimeGrain $grain -AggregationType Total -ErrorAction Stop
        $synCount = ($m.Data | Measure-Object -Property Total -Sum).Sum
    } catch {}

    $status = if ($assocTo -eq "UNASSIGNED") { "UNASSIGNED" }
              elseif ($byteCount -gt 1 -or $synCount -gt 0) { "ACTIVE" }
              elseif ($assocTo -ne "UNASSIGNED") { "ASSIGNED/NO TRAFFIC" }
              else { "INACTIVE" }

    [PSCustomObject]@{
        IpAddress     = $pip.IpAddress
        ResourceGroup = $pip.ResourceGroupName
        Sku           = $pip.Sku.Name
        Allocation    = $pip.PublicIpAllocationMethod
        AssociatedTo  = $assocTo
        TrafficMB     = $byteCount
        SynCount      = [math]::Round($synCount, 0)
        Status        = $status
    }
}

Write-Host "`n=== PUBLIC IPs ===" -ForegroundColor Cyan

$pipResults | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) IP(s)" }

# Export

# -- Emit flattened union for AzBioma --
$__all = @()
foreach ($r in @($nicResults)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'NetworkInterface' -Force; $__all += $r } }
foreach ($r in @($pipResults)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'PublicIP'         -Force; $__all += $r } }
$__all

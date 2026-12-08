# Description: Inventories AVD host pools, session hosts and user sessions with power state and activity status
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$hostPools = Get-AzResource -ResourceType "Microsoft.DesktopVirtualization/hostpools"

$poolResults = @()
$hostResults = @()
$sessionResults = @()

foreach ($hp in $hostPools) {
    $rg = $hp.ResourceGroupName
    $name = $hp.Name

    # Host pool details
    $poolPath = "/subscriptions/$sub/resourceGroups/$rg/providers/Microsoft.DesktopVirtualization/hostpools/${name}?api-version=2023-09-05"
    try {
        $resp = Invoke-AzRestMethod -Path $poolPath -Method GET -ErrorAction Stop
        $pool = ($resp.Content | ConvertFrom-Json).properties

        $poolResults += [PSCustomObject]@{
            HostPool         = $name
            ResourceGroup    = $rg
            Type             = $pool.hostPoolType
            LoadBalancing    = $pool.loadBalancerType
            MaxSessionLimit  = $pool.maxSessionLimit
            ValidationEnv    = $pool.validationEnvironment
            StartVMOnConnect = $pool.startVMOnConnect
            PreferredAppType = $pool.preferredAppGroupType
        }
    } catch {}

    # Session hosts
    $shPath = "/subscriptions/$sub/resourceGroups/$rg/providers/Microsoft.DesktopVirtualization/hostpools/${name}/sessionhosts?api-version=2023-09-05"
    try {
        $resp = Invoke-AzRestMethod -Path $shPath -Method GET -ErrorAction Stop
        $hosts = ($resp.Content | ConvertFrom-Json).value
        foreach ($sh in $hosts) {
            $p = $sh.properties
            $hostResults += [PSCustomObject]@{
                HostPool        = $name
                SessionHost     = $sh.name.Split('/')[-1]
                PowerState      = $p.status
                AllowNewSessions = $p.allowNewSession
                AssignedUser    = $p.assignedUser
                ActiveSessions  = $p.sessions
                LastHeartbeat   = $p.lastHeartBeat
                UpdateState     = $p.updateState
                OSVersion       = $p.osVersion
                AgentVersion    = $p.agentVersion
                Status          = if ($p.status -eq "Available" -and $p.sessions -gt 0) { "ACTIVE" }
                                  elseif ($p.status -eq "Available") { "AVAILABLE/IDLE" }
                                  elseif ($p.status -eq "Unavailable") { "UNAVAILABLE" }
                                  else { $p.status }
            }

            # User sessions per host
            $shName = $sh.name.Split('/')[-1]
            $sessPath = "/subscriptions/$sub/resourceGroups/$rg/providers/Microsoft.DesktopVirtualization/hostpools/${name}/sessionhosts/${shName}/usersessions?api-version=2023-09-05"
            try {
                $resp2 = Invoke-AzRestMethod -Path $sessPath -Method GET -ErrorAction Stop
                $sessions = ($resp2.Content | ConvertFrom-Json).value
                foreach ($s in $sessions) {
                    $sp = $s.properties
                    $sessionResults += [PSCustomObject]@{
                        HostPool     = $name
                        SessionHost  = $shName
                        UserPrincipal = $sp.userPrincipalName
                        SessionState = $sp.sessionState
                        AppType      = $sp.applicationType
                        CreateTime   = $sp.createTime
                    }
                }
            } catch {}
        }
    } catch {}
}

Write-Host "=== HOST POOLS ===" -ForegroundColor Cyan

Write-Host "`n=== SESSION HOSTS ===" -ForegroundColor Cyan
if ($hostResults.Count -gt 0) {
    $hostResults | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) host(s)" }
} else { Write-Host "  No session hosts found." -ForegroundColor Yellow }

Write-Host "`n=== ACTIVE USER SESSIONS ===" -ForegroundColor Cyan
if ($sessionResults.Count -gt 0) {
    Write-Host "  Total active sessions: $($sessionResults.Count)"
} else { Write-Host "  No active user sessions." -ForegroundColor Yellow }


# -- Emit flattened union for AzBioma --
$__all = @()
foreach ($r in @($poolResults))    { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'HostPool'    -Force; $__all += $r } }
foreach ($r in @($hostResults))    { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'SessionHost' -Force; $__all += $r } }
foreach ($r in @($sessionResults)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'UserSession' -Force; $__all += $r } }
$__all

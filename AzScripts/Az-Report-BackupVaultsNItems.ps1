# Description: Audits Recovery Services vaults, backup job health and protected item status
$sub = $SubscriptionId
if ($sub) { $null = Set-AzContext -SubscriptionId $sub -ErrorAction SilentlyContinue }

$days = 30
$since = (Get-Date).AddDays(-$days).ToUniversalTime()

$vaults = Get-AzRecoveryServicesVault

$vaultResults = @()
$itemResults = @()

foreach ($vault in $vaults) {
    Set-AzRecoveryServicesVaultContext -Vault $vault

    $jobs = @()
    try {
        $jobs = Get-AzRecoveryServicesBackupJob -From $since -ErrorAction Stop
    } catch {}

    $jobsTotal = ($jobs | Measure-Object).Count
    $jobsOk = ($jobs | Where-Object { $_.Status -eq "Completed" } | Measure-Object).Count
    $jobsFail = ($jobs | Where-Object { $_.Status -eq "Failed" } | Measure-Object).Count
    $jobsProgress = ($jobs | Where-Object { $_.Status -eq "InProgress" } | Measure-Object).Count
    $lastJob = "Never"
    if ($jobsTotal -gt 0) {
        $lastJob = ($jobs | Sort-Object StartTime -Descending | Select-Object -First 1).StartTime
    }

    $vaultStatus = if ($jobsTotal -gt 10) { "ACTIVE" } elseif ($jobsTotal -gt 0) { "LOW ACTIVITY" } else { "INACTIVE" }

    $vaultResults += [PSCustomObject]@{
        Vault         = $vault.Name
        ResourceGroup = $vault.ResourceGroupName
        TotalJobs     = $jobsTotal
        Completed     = $jobsOk
        Failed        = $jobsFail
        InProgress    = $jobsProgress
        LastJobTime   = $lastJob
        Status        = $vaultStatus
    }

    # Check backup items per workload type
    $containerTypes = @("AzureVM", "AzureSQL", "AzureStorage", "AzureVMAppContainer")
    foreach ($ct in $containerTypes) {
        try {
            $containers = Get-AzRecoveryServicesBackupContainer -ContainerType $ct -ErrorAction Stop
            foreach ($c in $containers) {
                $items = Get-AzRecoveryServicesBackupItem -Container $c -WorkloadType $ct -ErrorAction Stop
                foreach ($item in $items) {
                    $itemResults += [PSCustomObject]@{
                        Vault            = $vault.Name
                        ItemName         = $item.Name.Split(';')[-1]
                        WorkloadType     = $ct
                        ProtectionStatus = $item.ProtectionStatus
                        ProtectionState  = $item.ProtectionState
                        LastBackup       = $item.LastBackupTime
                        HealthStatus     = $item.HealthStatus
                    }
                }
            }
        } catch {}
    }
}

Write-Host "=== RECOVERY SERVICES VAULTS ===" -ForegroundColor Cyan

if ($itemResults.Count -gt 0) {
    Write-Host "`n=== PROTECTED ITEMS ===" -ForegroundColor Cyan
    Write-Host "  Total protected items: $($itemResults.Count)"
}

Write-Host "`n=== SUMMARY (last $days days) ===" -ForegroundColor Cyan
$vaultResults | Group-Object Status | ForEach-Object { Write-Host "  $($_.Name): $($_.Count) vault(s)" }
Write-Host "  Total: $($vaultResults.Count) vaults, $($itemResults.Count) protected items"


# -- Emit flattened union for AzBioma --
$__all = @()
foreach ($r in @($vaultResults)) { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'Vault'         -Force; $__all += $r } }
foreach ($r in @($itemResults))  { if ($r) { $r | Add-Member -NotePropertyName RecordType -NotePropertyValue 'ProtectedItem' -Force; $__all += $r } }
$__all

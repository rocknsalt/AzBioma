# Description: Inactive users (90 days since any sign-in or never)
# Requires Microsoft Graph PowerShell SDK
# Required permission: AuditLog.Read.All and User.Read.All

$DaysThreshold = 90
$ThresholdDate = (Get-Date).AddDays(-$DaysThreshold)

# Connect first if needed:
# Connect-MgGraph -Scopes "User.Read.All","AuditLog.Read.All"

$users = Get-MgUser -All `
    -Property "displayName,userPrincipalName,department,accountEnabled,signInActivity" `
    -ConsistencyLevel eventual

$results = foreach ($user in $users) {

    if ($user.AccountEnabled -ne $true) {
        continue
    }

    $lastInteractive = $null
    $lastNonInteractive = $null
    $lastAny = $null
    $daysSinceActivity = $null
    $status = $null

    if ($user.SignInActivity) {
        $lastInteractive = $user.SignInActivity.LastSignInDateTime
        $lastNonInteractive = $user.SignInActivity.LastNonInteractiveSignInDateTime
    }

    $activityDates = @()
    if ($lastInteractive) { $activityDates += $lastInteractive }
    if ($lastNonInteractive) { $activityDates += $lastNonInteractive }

    if ($activityDates.Count -gt 0) {
        $lastAny = $activityDates | Sort-Object -Descending | Select-Object -First 1
        $daysSinceActivity = ((Get-Date) - $lastAny).Days
    }
    else {
        $daysSinceActivity = "Never"
    }

    if (-not $lastAny -or $lastAny -lt $ThresholdDate) {
        $status = "Inactive (>=$DaysThreshold days or never)"

        [PSCustomObject]@{
            DisplayName        = $user.DisplayName
            UserPrincipalName  = $user.UserPrincipalName
            Department         = $user.Department
            LastInteractive    = $lastInteractive
            LastNonInteractive = $lastNonInteractive
            LastAnyActivity    = $lastAny
            DaysSinceActivity  = $daysSinceActivity
            Status             = $status
        }
    }
}

# Output as JSON
$results | ConvertTo-Json -Depth 3
# Description: Find users inactive for 90+ days who still have licenses (license waste)
Get-Module Microsoft.Graph.Authentication -ListAvailable | Format-Table Name, Version, Path

$threshold = (Get-Date).AddDays(-90)
$newUserThreshold = (Get-Date).AddDays(-30)

$users = Get-MgUser -All -Property DisplayName, UserPrincipalName, SignInActivity, AccountEnabled, AssignedLicenses, CreatedDateTime, Department |
    Where-Object {
        $_.AccountEnabled -eq $true -and
        $_.AssignedLicenses.Count -gt 0 -and
		$_.CreatedDateTime -lt $newUserThreshold -and
        ($null -eq $_.SignInActivity.LastSignInDateTime -or $_.SignInActivity.LastSignInDateTime -lt $threshold)
    }

foreach ($user in $users) {
    try {
        $licenseDetails = Get-MgUserLicenseDetail -UserId $user.UserPrincipalName -ErrorAction Stop
        $licenseSummary = ($licenseDetails.SkuPartNumber -join '; ')
    }
    catch {
        $licenseSummary = 'Unable to retrieve'
    }
    $user | Add-Member -NotePropertyName LicenseSummary -NotePropertyValue $licenseSummary -Force
}

$results = $users | Select-Object `
    @{N='DisplayName';E={$_.DisplayName}},
    @{N='UserPrincipalName';E={$_.UserPrincipalName}},
    @{N='Department';E={$_.Department}},
    @{N='LastSignIn';E={$_.SignInActivity.LastSignInDateTime}},
    @{N='DaysSinceSignIn';E={
        if ($_.SignInActivity.LastSignInDateTime) {
            ((Get-Date) - $_.SignInActivity.LastSignInDateTime).Days
        } else { "Never" }
    }},
    @{N='LicenseCount';E={$_.AssignedLicenses.Count}},
    @{N='Licenses';E={$_.LicenseSummary}},
    @{N='Status';E={"Inactive - License Waste"}}

$results | ConvertTo-Json -Depth 3
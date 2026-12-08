# Description: Find all enabled users with no licenses assigned (potential governance gap)

$users = Get-MgUser -All -Property DisplayName, UserPrincipalName, AccountEnabled, AssignedLicenses, Department, JobTitle, CreatedDateTime, UserType |
    Where-Object { $_.AccountEnabled -eq $true -and $_.AssignedLicenses.Count -eq 0 -and $_.UserType -eq 'Member' }

$results = $users | Select-Object @{N='DisplayName';E={$_.DisplayName}},
    @{N='UserPrincipalName';E={$_.UserPrincipalName}},
    @{N='Department';E={$_.Department}},
    @{N='JobTitle';E={$_.JobTitle}},
    @{N='CreatedDateTime';E={$_.CreatedDateTime}},
    @{N='AccountEnabled';E={$_.AccountEnabled}},
    @{N='LicenseCount';E={$_.AssignedLicenses.Count}}

$results | ConvertTo-Json -Depth 3

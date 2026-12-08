# Description: Audit guest users - find stale or inactive guests for cleanup

$threshold = (Get-Date).AddDays(-180)

$guests = Get-MgUser -All -Filter "userType eq 'Guest'" -Property DisplayName, Mail, UserPrincipalName, CreatedDateTime, SignInActivity, ExternalUserState

$results = $guests | Select-Object @{N='DisplayName';E={$_.DisplayName}},
    @{N='Email';E={$_.Mail}},
    @{N='UserPrincipalName';E={$_.UserPrincipalName}},
    @{N='CreatedDateTime';E={$_.CreatedDateTime}},
    @{N='LastSignIn';E={$_.SignInActivity.LastSignInDateTime}},
    @{N='ExternalUserState';E={$_.ExternalUserState}},
    @{N='DaysSinceCreation';E={((Get-Date) - $_.CreatedDateTime).Days}},
    @{N='IsStale';E={
        if ($null -eq $_.SignInActivity.LastSignInDateTime) { $true }
        elseif ($_.SignInActivity.LastSignInDateTime -lt $threshold) { $true }
        else { $false }
    }},
    @{N='Recommendation';E={
        if ($null -eq $_.SignInActivity.LastSignInDateTime) { "Never signed in - consider removing" }
        elseif ($_.SignInActivity.LastSignInDateTime -lt $threshold) { "Inactive 180+ days - review" }
        else { "Active" }
    }}

$results | ConvertTo-Json -Depth 3

# Description: Audit app registrations for expiring credentials and unused apps
$apps = Get-MgApplication -All -Property Id, DisplayName, AppId, CreatedDateTime, PasswordCredentials, KeyCredentials, SignInAudience

$results = @()

foreach ($app in $apps) {
# Get owners for this app registration
    $ownerNames = ""
    if ($app.Id) {
        $owners = Get-MgApplicationOwner -ApplicationId $app.Id
        if ($owners) {
            $ownerNames = ($owners | ForEach-Object {$_.AdditionalProperties["displayName"]}) -join "; "
        }
    }

    $hasCredentials = $false

    # One row per secret
    foreach ($cred in $app.PasswordCredentials) {
        $hasCredentials = $true
        $daysUntilExpiry = if ($cred.EndDateTime) { ((Get-Date $cred.EndDateTime) - (Get-Date)).Days } else { $null }

        $results += [PSCustomObject]@{
            DisplayName     = $app.DisplayName
            AppId           = $app.AppId
            CreatedDateTime = (Get-Date $app.CreatedDateTime).ToString("dd.MM.yyyy")
            CredentialType  = "Secret"
            CredentialName  = $cred.DisplayName
            ExpiryDate      = if ($cred.EndDateTime) { (Get-Date $cred.EndDateTime).ToString("dd.MM.yyyy") } else { $null }
            DaysUntilExpiry = $daysUntilExpiry
            SignInAudience  = $app.SignInAudience
            Owners          = $ownerNames
            Status          = if ($null -eq $cred.EndDateTime) {
                "No expiry"
            } elseif ($daysUntilExpiry -lt 0) {
                "EXPIRED"
            } elseif ($daysUntilExpiry -lt 30) {
                "Expiring soon"
            } else {
                "OK"
            }
        }
    }

    # One row per certificate
    foreach ($cred in $app.KeyCredentials) {
        $hasCredentials = $true
        $daysUntilExpiry = if ($cred.EndDateTime) { ((Get-Date $cred.EndDateTime) - (Get-Date)).Days } else { $null }

        $results += [PSCustomObject]@{
            DisplayName     = $app.DisplayName
            AppId           = $app.AppId
            CreatedDateTime = (Get-Date $app.CreatedDateTime).ToString("dd.MM.yyyy")
            CredentialType  = "Certificate"
            CredentialName  = $cred.DisplayName
            ExpiryDate      = if ($cred.EndDateTime) { (Get-Date $cred.EndDateTime).ToString("dd.MM.yyyy") } else { $null }
            DaysUntilExpiry = $daysUntilExpiry
            SignInAudience  = $app.SignInAudience
            Owners          = $ownerNames
            Status          = if ($null -eq $cred.EndDateTime) {
                "No expiry"
            } elseif ($daysUntilExpiry -lt 0) {
                "EXPIRED"
            } elseif ($daysUntilExpiry -lt 30) {
                "Expiring soon"
            } else {
                "OK"
            }
        }
    }

    # Apps with no credentials at all still get one row
    if (-not $hasCredentials) {
        $results += [PSCustomObject]@{
            DisplayName     = $app.DisplayName
            AppId           = $app.AppId
            CreatedDateTime = (Get-Date $app.CreatedDateTime).ToString("dd.MM.yyyy")
            CredentialType  = $null
            CredentialName  = $null
            ExpiryDate      = $null
            DaysUntilExpiry = $null
            SignInAudience  = $app.SignInAudience
            Owners          = $ownerNames
            Status          = "No credentials"
        }
    }
}

$results | Sort-Object DaysUntilExpiry | ConvertTo-Json -Depth 3
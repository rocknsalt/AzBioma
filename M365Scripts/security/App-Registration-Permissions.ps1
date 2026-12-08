# Description: Report app registrations with permissions, credential counts, and last sign-in

# Helper: send progress to AzBioma via stderr (parsed in real-time by the server)
function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

Send-AzBiomaProgress -Percent 5 -Status "Fetching all app registrations..."
$apps = Get-MgApplication -All -Property Id, DisplayName, AppId, CreatedDateTime, PasswordCredentials, KeyCredentials, IdentifierUris, RequiredResourceAccess

$total = $apps.Count
Send-AzBiomaProgress -Percent 10 -Status "Processing $total app registrations..."

# Initializing variables
$reauthInterval = [timespan]::FromMinutes(50)
$lastReauth = [datetime]::UtcNow
$results = @()
$i = 0

# Build a cache of service principals to avoid repeated lookups
$spCache = @{}

foreach ($app in $apps) {
    $i++
    if ($i % 5 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(10 + ($i / $total) * 80)
        Send-AzBiomaProgress -Percent $pct -Status "Processing app $i/$total — $($app.DisplayName)"
    }

    # --- Permissions -----------------------------------------------------------
    $applicationPerms = @()
    $delegatePerms    = @()

    foreach ($resource in $app.RequiredResourceAccess) {
        $resourceAppId = $resource.ResourceAppId
		
		# ReAuthentication condition
		if (([datetime]::UtcNow - $lastReauth) -gt $reauthInterval) {
        Invoke-AzBiomaGraphReauth
        $lastReauth = [datetime]::UtcNow
		}
		
        # Resolve service principal with cache
        if (-not $spCache.ContainsKey($resourceAppId)) {
            $sp = Get-MgServicePrincipal -Filter "appId eq '$resourceAppId'" -Top 1 -ErrorAction SilentlyContinue
            $spCache[$resourceAppId] = $sp
        }
        $sp = $spCache[$resourceAppId]

        foreach ($access in $resource.ResourceAccess) {
            if ($sp) {
                if ($access.Type -eq 'Role') {
                    $match = $sp.AppRoles | Where-Object { $_.Id -eq $access.Id }
                    $applicationPerms += if ($match) { "$($sp.DisplayName): $($match.Value)" } else { "$($sp.DisplayName): $($access.Id)" }
                }
                elseif ($access.Type -eq 'Scope') {
                    $match = $sp.Oauth2PermissionScopes | Where-Object { $_.Id -eq $access.Id }
                    $delegatePerms += if ($match) { "$($sp.DisplayName): $($match.Value)" } else { "$($sp.DisplayName): $($access.Id)" }
                }
            }
            else {
                if ($access.Type -eq 'Role')  { $applicationPerms += "$resourceAppId $($access.Id)" }
                if ($access.Type -eq 'Scope') { $delegatePerms    += "$resourceAppId $($access.Id)" }
            }
        }
    }

    # --- Credential counts -----------------------------------------------------
    $certCount   = ($app.KeyCredentials      | Measure-Object).Count
    $secretCount = ($app.PasswordCredentials  | Measure-Object).Count

    # --- Application ID URI ----------------------------------------------------
    $idUri = ($app.IdentifierUris -join "; ")

    # --- Last sign-in (REST API) -----------------------------------------------
    $lastSignIn = $null
    try {
        $filter = "appId eq '$($app.AppId)' and signInEventTypes/any(t: t eq 'interactiveUser' or t eq 'nonInteractiveUser' or t eq 'servicePrincipal' or t eq 'managedIdentity')"
        $encodedFilter = [System.Web.HttpUtility]::UrlEncode($filter)
        $uri = "https://graph.microsoft.com/beta/auditLogs/signIns?`$filter=$encodedFilter&`$top=1&`$orderby=createdDateTime desc"

        $response = Invoke-MgGraphRequest -Method GET -Uri $uri -ErrorAction SilentlyContinue

        if ($response -and $response.value -and $response.value.Count -gt 0) {
            $lastSignIn = (Get-Date $response.value[0].createdDateTime).ToString("dd.MM.yyyy")
        }
    }
    catch {
        $lastSignIn = "Error retrieving"
    }

    # --- Build row -------------------------------------------------------------
    $results += [PSCustomObject]@{
        DisplayName            = $app.DisplayName
        AppId                  = $app.AppId
        CreatedOn              = (Get-Date $app.CreatedDateTime).ToString("dd.MM.yyyy")
        ApplicationPermissions = ($applicationPerms -join "; ")
        DelegatePermissions    = ($delegatePerms    -join "; ")
        CertificateCount       = $certCount
        SecretCount            = $secretCount
        ApplicationIdUri       = $idUri
        LastSignIn             = $lastSignIn
    }
}

Send-AzBiomaProgress -Percent 95 -Status "Formatting results..."
$results | ConvertTo-Json -Depth 3
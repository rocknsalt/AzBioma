# Description: Find guest (external) users holding paid licenses — usually assigned by mistake and rarely needed
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$InactiveDaysThreshold = 90

function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

# ============================================================
# PRICE TABLE (EUR per user/month). Edit to match contracted rates.
# ============================================================
$LicensePricing = @{
    "ENTERPRISEPACK"            = @{ Name = "Office 365 E1";                     Price = 8.67 }
    "ENTERPRISEPREMIUM"         = @{ Name = "Office 365 E5";                     Price = 38.39 }
    "SPE_E3"                    = @{ Name = "Microsoft 365 E3";                  Price = 34.90 }
    "SPE_E5"                    = @{ Name = "Microsoft 365 E5";                  Price = 55.22 }
    "SPE_F1"                    = @{ Name = "Microsoft 365 F3";                  Price = 10.00 }
    "O365_BUSINESS_ESSENTIALS"  = @{ Name = "Microsoft 365 Business Basic";      Price = 5.20 }
    "O365_BUSINESS_PREMIUM"     = @{ Name = "Microsoft 365 Business Standard";   Price = 10.83 }
    "SPB"                       = @{ Name = "Microsoft 365 Business Premium";    Price = 19.06 }
    "OFFICESUBSCRIPTION"        = @{ Name = "Microsoft 365 Apps for Enterprise"; Price = 13.20 }
    "EXCHANGESTANDARD"          = @{ Name = "Exchange Online Plan 1";            Price = 4.00 }
    "EXCHANGEENTERPRISE"        = @{ Name = "Exchange Online Plan 2";            Price = 8.00 }
    "TEAMS_ESSENTIALS"          = @{ Name = "Microsoft Teams Essentials";        Price = 3.50 }
    "Teams_Enterprise"          = @{ Name = "Teams Enterprise";                  Price = 7.40 }
    "TEAMS_EXPLORATORY"         = @{ Name = "Microsoft Teams Exploratory";       Price = 0.00 }
    "POWER_BI_PRO"              = @{ Name = "Power BI Pro";                      Price = 12.10 }
    "EMS"                       = @{ Name = "Enterprise Mobility + Security E3"; Price = 9.20 }
    "EMSPREMIUM"                = @{ Name = "Enterprise Mobility + Security E5"; Price = 14.20 }
    "AAD_PREMIUM"               = @{ Name = "Microsoft Entra ID P1";             Price = 5.20 }
    "AAD_PREMIUM_P2"            = @{ Name = "Microsoft Entra ID P2";             Price = 7.80 }
    "INTUNE_A"                  = @{ Name = "Microsoft Intune Plan 1";           Price = 6.90 }
    "Microsoft_365_Copilot"     = @{ Name = "Microsoft 365 Copilot";             Price = 26.00 }
    "VISIOCLIENT"               = @{ Name = "Visio Plan 2";                      Price = 13.00 }
    "PROJECTPROFESSIONAL"       = @{ Name = "Project Plan 3";                    Price = 26.00 }
}

Send-AzBiomaProgress -Percent 10 -Status "Fetching subscribed SKUs..."

$skuById = @{}
foreach ($sku in (Get-MgSubscribedSku -All)) {
    $skuById[[string]$sku.SkuId] = $sku.SkuPartNumber
}

Send-AzBiomaProgress -Percent 25 -Status "Fetching guest users..."

# SignInActivity requires AuditLog.Read.All; it is requested together with the
# core properties so guests can be ranked by how stale they are.
$guests = @(Get-MgUser -All -Filter "userType eq 'Guest'" `
    -Property Id, DisplayName, UserPrincipalName, Mail, AccountEnabled, UserType, AssignedLicenses, SignInActivity, CreatedDateTime, ExternalUserState |
    Where-Object { $_.AssignedLicenses -and @($_.AssignedLicenses).Count -gt 0 })

$total   = $guests.Count
$i       = 0
$results = [System.Collections.Generic.List[object]]::new()

Send-AzBiomaProgress -Percent 45 -Status "Evaluating $total licensed guest(s)..."

foreach ($guest in $guests) {
    $i++
    if ($total -gt 0 -and ($i % 20 -eq 0 -or $i -eq $total)) {
        Send-AzBiomaProgress -Percent ([math]::Round(45 + ($i / $total) * 50)) -Status "Guest $i/$total"
    }

    $skuNames     = @()
    $skuParts     = @()
    $monthlyCost  = 0.0
    $allPriced    = $true

    foreach ($lic in @($guest.AssignedLicenses)) {
        $skuId = [string]$lic.SkuId
        $part  = if ($skuById.ContainsKey($skuId)) { $skuById[$skuId] } else { $skuId }
        $skuParts += $part

        if ($LicensePricing.ContainsKey($part)) {
            $skuNames    += $LicensePricing[$part].Name
            $monthlyCost += $LicensePricing[$part].Price
        } else {
            $skuNames += $part
            $allPriced = $false
        }
    }

    # Last sign-in drives whether this is merely over-provisioned or fully dormant.
    $lastSignIn = $null
    if ($guest.SignInActivity) {
        $lastSignIn = $guest.SignInActivity.LastSignInDateTime
        if (-not $lastSignIn) { $lastSignIn = $guest.SignInActivity.LastNonInteractiveSignInDateTime }
    }

    if ($null -eq $lastSignIn) {
        $daysSince = $null
        $signInText = 'Never'
        $status     = 'INACTIVE'
    } else {
        $daysSince  = ((Get-Date) - $lastSignIn).Days
        $signInText = ([datetime]$lastSignIn).ToString('yyyy-MM-dd')
        $status     = if ($daysSince -ge $InactiveDaysThreshold) { 'INACTIVE' } else { 'OVER-PROVISIONED' }
    }

    $results.Add([PSCustomObject]@{
        DisplayName        = $guest.DisplayName
        UserPrincipalName  = $guest.UserPrincipalName
        Mail               = $guest.Mail
        AccountEnabled     = $guest.AccountEnabled
        InvitationState    = $guest.ExternalUserState
        LicenseCount       = @($guest.AssignedLicenses).Count
        Licenses           = ($skuNames -join '; ')
        SkuPartNumbers     = ($skuParts -join '; ')
        LastSignIn         = $signInText
        DaysSinceSignIn    = $daysSince
        CreatedDateTime    = if ($guest.CreatedDateTime) { ([datetime]$guest.CreatedDateTime).ToString('yyyy-MM-dd') } else { $null }
        PriceKnown         = $allPriced
        MonthlyCostEUR     = [math]::Round($monthlyCost, 2)
        AnnualCostEUR      = [math]::Round($monthlyCost * 12, 2)
        Status             = $status
    })
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."

$results |
    Sort-Object @{E = 'MonthlyCostEUR'; Descending = $true}, DisplayName |
    ConvertTo-Json -Depth 3

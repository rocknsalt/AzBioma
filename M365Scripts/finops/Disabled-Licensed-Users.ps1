# Description: Find disabled users who still have licenses assigned (license waste),
# excluding newly created users (<30 days) and users with PHONESYSTEM* licenses only.

$newUserThreshold = (Get-Date).AddDays(-30)

# Friendly name mapping
$FriendlyLicenseNames = @{
    "ENTERPRISEPACK"                 = "Office 365 E1"
    "STANDARDPACK"                   = "Office 365 E1 (No Teams)"
    "ENTERPRISEPREMIUM_NOPSTNCONF"   = "Office 365 E3"
    "ENTERPRISEPREMIUM"              = "Office 365 E5"
    "SPE_E3"                         = "Microsoft 365 E3"
    "SPE_E3_NOPSTNCONF"              = "Microsoft 365 E3 (No Teams)"
    "SPE_E5"                         = "Microsoft 365 E5"
    "SPE_E5_NOPSTNCONF"              = "Microsoft 365 E5 (No Teams)"
    "SPE_E7"                         = "Microsoft 365 E7"
    "SPE_E7_NOPSTNCONF"              = "Microsoft 365 E7 (No Teams)"
    "O365_BUSINESS_ESSENTIALS"       = "Microsoft 365 Business Basic"
    "O365_BUSINESS_PREMIUM"          = "Microsoft 365 Business Standard"
    "SPB"                            = "Microsoft 365 Business Premium"
    "O365_BUSINESS"                  = "Microsoft 365 Apps for Business"
    "MCOSTANDARD"                    = "Skype for Business Online Plan 2"
    "DESKLESSPACK"                   = "Microsoft 365 F1"
    "SPE_F1"                         = "Microsoft 365 F3"
    "EXCHANGEDESKLESS"               = "Exchange Online Kiosk"
    "OFFICESUBSCRIPTION"             = "Microsoft 365 Apps for Enterprise"
    "EXCHANGESTANDARD"               = "Exchange Online Plan 1"
    "EXCHANGEENTERPRISE"             = "Exchange Online Plan 2"
    "TEAMS_ESSENTIALS"               = "Microsoft Teams Essentials"
    "TEAMS_EXPLORATORY"              = "Microsoft Teams Exploratory"
    "Teams_Enterprise"               = "Teams Enterprise"
    "POWER_BI_PRO"                   = "Power BI Pro"
    "POWER_BI_PREMIUM_PER_USER"      = "Power BI Premium Per User"
    "FLOW_FREE"                      = "Power Automate Free"
    "POWERFLOW_P1"                   = "Power Automate Premium"
    "EMS"                            = "Enterprise Mobility + Security E3"
    "EMSPREMIUM"                     = "Enterprise Mobility + Security E5"
    "AAD_PREMIUM"                    = "Microsoft Entra ID P1"
    "AAD_PREMIUM_P2"                 = "Microsoft Entra ID P2"
    "INTUNE_A"                       = "Microsoft Intune Plan 1"
    "DEFENDER_ENDPOINT_P1"           = "Defender for Endpoint P1"
    "DEFENDER_ENDPOINT_P2"           = "Defender for Endpoint P2"
    "Microsoft_365_Copilot"          = "Microsoft 365 Copilot"
    "CPC_B_2C_4RAM_64GB"             = "Windows 365 Business 2vCPU 4GB 64GB"
    "CPC_E_2C_4RAM_64GB"             = "Windows 365 Enterprise 2vCPU 4GB 64GB"
    "PROJECTPREMIUM"                 = "Project Plan 5"
    "PROJECTPROFESSIONAL"            = "Project Plan 3"
    "VISIOCLIENT"                    = "Visio Plan 2"
    "VISIOONLINE_PLAN1"              = "Visio Plan 1"
}

$users = Get-MgUser -All -Property DisplayName, UserPrincipalName, SignInActivity, AccountEnabled, AssignedLicenses, Department, CreatedDateTime |
    Where-Object {
        $_.AccountEnabled -eq $false -and
        $_.AssignedLicenses.Count -gt 0 -and
        $_.CreatedDateTime -lt $newUserThreshold
    }

$filteredUsers = foreach ($user in $users) {
    try {
        $licenseDetails = Get-MgUserLicenseDetail -UserId $user.UserPrincipalName -ErrorAction Stop

        # Exclude any PHONESYSTEM* SKUs
        $filteredLicenses = $licenseDetails | Where-Object {
            $_.SkuPartNumber -notlike 'PHONESYSTEM*'
        }

        # Skip user if nothing remains after excluding PHONESYSTEM*
        if (-not $filteredLicenses -or $filteredLicenses.Count -eq 0) {
            continue
        }

        $licenseSummary = ($filteredLicenses | ForEach-Object {
            if ($FriendlyLicenseNames.ContainsKey($_.SkuPartNumber)) {
                $FriendlyLicenseNames[$_.SkuPartNumber]
            }
            else {
                $_.SkuPartNumber
            }
        }) -join '; '

        $licenseCount = $filteredLicenses.Count
    }
    catch {
        $licenseSummary = 'Unable to retrieve'
        $licenseCount = $user.AssignedLicenses.Count
    }

    [PSCustomObject]@{
        DisplayName           = $user.DisplayName
        UserPrincipalName     = $user.UserPrincipalName
        Department            = $user.Department
        LastSignIn            = $user.SignInActivity.LastSignInDateTime
        DaysSinceLastSignIn   = if ($user.SignInActivity.LastSignInDateTime) {
                                    ((Get-Date) - $user.SignInActivity.LastSignInDateTime).Days
                                } else { "Never" }
        LicenseCount          = $licenseCount
        Licenses              = $licenseSummary
        Status                = "Disabled - License Waste"
    }
}

$filteredUsers | ConvertTo-Json -Depth 3
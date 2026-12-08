# Description: M365 license inventory — usage counts and cost per SKU
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

# ============================================================
# PRICE TABLE  (EUR per user/month, annual commitment list price, Germany public pricing)
# Prices exclude VAT.
# Edit to match your contracted rates where applicable.
# Pre = before July 1 2026 | Post = from July 1 2026
# ============================================================
$LicensePricing = @{

    # ── Enterprise suites ────────────────────────────────────
    "ENTERPRISEPACK"               = @{ FriendlyName = "Office 365 E1";                          Pre = 8.67;  Post = 8.67 }
    "STANDARDPACK"                 = @{ FriendlyName = "Office 365 E1 (No Teams)";               Pre = 8.75;  Post = 8.75 }   # TODO: Germany public no-Teams price not clearly exposed
    "ENTERPRISEPREMIUM_NOPSTNCONF" = @{ FriendlyName = "Office 365 E3";                          Pre = 23.24; Post = 23.24 }
    "ENTERPRISEPREMIUM"            = @{ FriendlyName = "Office 365 E5";                          Pre = 38.39; Post = 38.39 }
    "SPE_E3"                       = @{ FriendlyName = "Microsoft 365 E3";                       Pre = 34.90; Post = 34.90 }
    "SPE_E3_NOPSTNCONF"            = @{ FriendlyName = "Microsoft 365 E3 (No Teams)";            Pre = 37.50; Post = 37.50 } # TODO: Germany public no-Teams price not clearly exposed
    "SPE_E5"                       = @{ FriendlyName = "Microsoft 365 E5";                       Pre = 55.22; Post = 55.22 }
    "SPE_E5_NOPSTNCONF"            = @{ FriendlyName = "Microsoft 365 E5 (No Teams)";            Pre = 58.50; Post = 58.50 } # TODO: Germany public no-Teams price not clearly exposed
    "SPE_E7"                       = @{ FriendlyName = "Microsoft 365 E7";                       Pre = 91.90; Post = 91.90 }
    "SPE_E7_NOPSTNCONF"            = @{ FriendlyName = "Microsoft 365 E7 (No Teams)";            Pre = 90.45; Post = 90.45 } # TODO: Germany public no-Teams price not clearly exposed

    # ── Business suites ──────────────────────────────────────
    "O365_BUSINESS_ESSENTIALS"     = @{ FriendlyName = "Microsoft 365 Business Basic";           Pre = 5.20;  Post = 5.20 }
    "O365_BUSINESS_PREMIUM"        = @{ FriendlyName = "Microsoft 365 Business Standard";        Pre = 10.83; Post = 10.83 }
    "SPB"                          = @{ FriendlyName = "Microsoft 365 Business Premium";         Pre = 19.06; Post = 19.06 }
    "O365_BUSINESS"                = @{ FriendlyName = "Microsoft 365 Apps for Business";        Pre = 9.10;  Post = 9.10 }
    "MCOSTANDARD"                  = @{ FriendlyName = "Skype for Business Online Plan 2";       Pre = 5.50;  Post = 5.50 }  # TODO: legacy SKU / no current Germany storefront price found

    # ── Frontline / F-SKUs ───────────────────────────────────
    "DESKLESSPACK"                 = @{ FriendlyName = "Microsoft 365 F1";                       Pre = 2.25;  Post = 2.25 }  # TODO: current Germany public storefront price not clearly exposed
    "SPE_F1"                       = @{ FriendlyName = "Microsoft 365 F3";                       Pre = 10.00; Post = 10.00 } # TODO: current Germany public storefront price not clearly exposed
    "EXCHANGEDESKLESS"             = @{ FriendlyName = "Exchange Online Kiosk (F1)";             Pre = 2.00;  Post = 2.00 }  # TODO: no current Germany storefront price found

    # ── Apps for Enterprise ──────────────────────────────────
    "OFFICESUBSCRIPTION"           = @{ FriendlyName = "Microsoft 365 Apps for Enterprise";      Pre = 13.20; Post = 13.20 }

    # ── Exchange Online standalone ───────────────────────────
    "EXCHANGESTANDARD"             = @{ FriendlyName = "Exchange Online Plan 1";                 Pre = 4.00;  Post = 4.00 }  # TODO: no current Germany storefront price found
    "EXCHANGEENTERPRISE"           = @{ FriendlyName = "Exchange Online Plan 2";                 Pre = 8.00;  Post = 8.00 }  # TODO: no current Germany storefront price found

    # ── Teams standalone ─────────────────────────────────────
    "TEAMS_ESSENTIALS"             = @{ FriendlyName = "Microsoft Teams Essentials";             Pre = 3.50;  Post = 3.50 }
    "TEAMS_EXPLORATORY"            = @{ FriendlyName = "Microsoft Teams Exploratory";            Pre = 0.00;  Post = 0.00 }
    "Teams_Enterprise"             = @{ FriendlyName = "Teams Enterprise";                       Pre = 7.40;  Post = 7.40 }

    # ── Power Platform ───────────────────────────────────────
    "POWER_BI_PRO"                 = @{ FriendlyName = "Power BI Pro";                           Pre = 12.10; Post = 12.10 }
    "POWER_BI_PREMIUM_PER_USER"    = @{ FriendlyName = "Power BI Premium Per User";              Pre = 20.80; Post = 20.80 }
    "FLOW_FREE"                    = @{ FriendlyName = "Power Automate Free";                    Pre = 0.00;  Post = 0.00 }
    "POWERFLOW_P1"                 = @{ FriendlyName = "Power Automate Premium";                 Pre = 13.00; Post = 13.00 }

    # ── Security & Compliance ────────────────────────────────
    "EMS"                          = @{ FriendlyName = "Enterprise Mobility + Security E3";      Pre = 9.20;  Post = 9.20 }
    "EMSPREMIUM"                   = @{ FriendlyName = "Enterprise Mobility + Security E5";      Pre = 14.20; Post = 14.20 }
    "AAD_PREMIUM"                  = @{ FriendlyName = "Microsoft Entra ID P1";                  Pre = 5.20;  Post = 5.20 }
    "AAD_PREMIUM_P2"               = @{ FriendlyName = "Microsoft Entra ID P2";                  Pre = 7.80;  Post = 7.80 }
    "INTUNE_A"                     = @{ FriendlyName = "Microsoft Intune Plan 1";                Pre = 6.90;  Post = 6.90 }
    "DEFENDER_ENDPOINT_P1"         = @{ FriendlyName = "Defender for Endpoint P1";               Pre = 3.00;  Post = 3.00 }  # TODO: no current Germany storefront price found
    "DEFENDER_ENDPOINT_P2"         = @{ FriendlyName = "Defender for Endpoint P2";               Pre = 5.20;  Post = 5.20 }  # TODO: no current Germany storefront price found

    # ── Copilot ──────────────────────────────────────────────
    "Microsoft_365_Copilot"        = @{ FriendlyName = "Microsoft 365 Copilot";                  Pre = 26.00; Post = 26.00 }

    # ── Windows 365 ──────────────────────────────────────────
    "CPC_B_2C_4RAM_64GB"           = @{ FriendlyName = "Windows 365 Business 2vCPU 4GB 64GB";   Pre = 24.00; Post = 24.00 }
    "CPC_E_2C_4RAM_64GB"           = @{ FriendlyName = "Windows 365 Enterprise 2vCPU 4GB 64GB"; Pre = 26.20; Post = 26.20 }

    # ── Project & Visio ──────────────────────────────────────
    "PROJECTPREMIUM"               = @{ FriendlyName = "Project Plan 5";                         Pre = 55.00; Post = 55.00 } # TODO: not clearly exposed; Plan 5 being phased out from new sales
    "PROJECTPROFESSIONAL"          = @{ FriendlyName = "Project Plan 3";                         Pre = 26.00; Post = 26.00 }
    "VISIOCLIENT"                  = @{ FriendlyName = "Visio Plan 2";                           Pre = 13.00; Post = 13.00 }
    "VISIOONLINE_PLAN1"            = @{ FriendlyName = "Visio Plan 1";                           Pre = 4.30;  Post = 4.30 }
}

function Get-UnitPrice {
    param([hashtable]$PriceEntry)
    if ((Get-Variable -Name PricingDate -ErrorAction SilentlyContinue) -and
        $PricingDate -eq "Pre-July-2026") {
        return $PriceEntry.Pre
    }
    return $PriceEntry.Post
}

# ============================================================
# Fetch SKUs and build per-license report
# ============================================================
Send-AzBiomaProgress -Percent 5 -Status "Fetching subscribed SKUs from tenant..."

$subscribedSkus = @(Get-MgSubscribedSku -All)
$total          = $subscribedSkus.Count
$i              = 0
$licenses       = [System.Collections.Generic.List[object]]::new()

Send-AzBiomaProgress -Percent 20 -Status "Processing $total SKUs..."

foreach ($sku in $subscribedSkus) {
    $i++
    if ($i % 5 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(20 + ($i / $total) * 70)
        Send-AzBiomaProgress -Percent $pct -Status "Processing SKU $i/$total"
    }

    $partNumber  = $sku.SkuPartNumber
    $purchased   = $sku.PrepaidUnits.Enabled
    $used        = $sku.ConsumedUnits
    $unused      = $purchased - $used
    $utilization = if ($purchased -gt 0) {
                       [math]::Round(($used / $purchased) * 100, 1)
                   } else { 0 }

    $priceEntry   = $LicensePricing[$partNumber]
    $friendlyName = if ($priceEntry) { $priceEntry.FriendlyName } else { $partNumber }
    $unitPrice    = if ($priceEntry) { Get-UnitPrice $priceEntry } else { 0 }

    $licenses.Add([PSCustomObject]@{
        LicenseName          = $friendlyName
        SkuPartNumber        = $partNumber
        PriceKnown           = ($null -ne $priceEntry)
        UnitPriceEUR         = $unitPrice
        LicensesPurchased    = $purchased
        LicensesUsed         = $used
        LicensesUnused       = $unused
        UtilizationPercent   = $utilization
        MonthlyTotalEUR      = [math]::Round($unitPrice * $purchased, 2)
        MonthlyUsedCostEUR   = [math]::Round($unitPrice * $used,      2)
        MonthlyWastedCostEUR = [math]::Round($unitPrice * $unused,    2)
        AnnualTotalEUR       = [math]::Round($unitPrice * $purchased * 12, 2)
        AnnualUsedCostEUR    = [math]::Round($unitPrice * $used      * 12, 2)
        AnnualWastedCostEUR  = [math]::Round($unitPrice * $unused    * 12, 2)
        CapabilityStatus     = $sku.CapabilityStatus
    })
}

# ============================================================
# Totals row across all SKUs
# ============================================================
Send-AzBiomaProgress -Percent 95 -Status "Computing totals..."

$totals = [PSCustomObject]@{
    TotalLicensesPurchased    = ($licenses | Measure-Object -Property LicensesPurchased    -Sum).Sum
    TotalLicensesUsed         = ($licenses | Measure-Object -Property LicensesUsed         -Sum).Sum
    TotalLicensesUnused       = ($licenses | Measure-Object -Property LicensesUnused       -Sum).Sum
    TotalMonthlyEUR           = [math]::Round(($licenses | Measure-Object -Property MonthlyTotalEUR      -Sum).Sum, 2)
    TotalMonthlyUsedEUR       = [math]::Round(($licenses | Measure-Object -Property MonthlyUsedCostEUR   -Sum).Sum, 2)
    TotalMonthlyWastedEUR     = [math]::Round(($licenses | Measure-Object -Property MonthlyWastedCostEUR -Sum).Sum, 2)
    TotalAnnualEUR            = [math]::Round(($licenses | Measure-Object -Property AnnualTotalEUR       -Sum).Sum, 2)
    TotalAnnualUsedEUR        = [math]::Round(($licenses | Measure-Object -Property AnnualUsedCostEUR    -Sum).Sum, 2)
    TotalAnnualWastedEUR      = [math]::Round(($licenses | Measure-Object -Property AnnualWastedCostEUR  -Sum).Sum, 2)
    SkusWithUnknownPricing    = (($licenses | Where-Object { -not $_.PriceKnown } |
                                    Select-Object -ExpandProperty SkuPartNumber) -join '; ')
}

# ============================================================
# Emit
# ============================================================
Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."

# Append totals as a summary row at the bottom of the same list
$licenses.Add([PSCustomObject]@{
    LicenseName          = "** TOTAL **"
    SkuPartNumber        = ""
    PriceKnown           = $true
    UnitPriceEUR         = $null
    LicensesPurchased    = $totals.TotalLicensesPurchased
    LicensesUsed         = $totals.TotalLicensesUsed
    LicensesUnused       = $totals.TotalLicensesUnused
    UtilizationPercent   = $null
    MonthlyTotalEUR      = $totals.TotalMonthlyEUR
    MonthlyUsedCostEUR   = $totals.TotalMonthlyUsedEUR
    MonthlyWastedCostEUR = $totals.TotalMonthlyWastedEUR
    AnnualTotalEUR       = $totals.TotalAnnualEUR
    AnnualUsedCostEUR    = $totals.TotalAnnualUsedEUR
    AnnualWastedCostEUR  = $totals.TotalAnnualWastedEUR
    CapabilityStatus     = ""
})

$licenses | ConvertTo-Json -Depth 5
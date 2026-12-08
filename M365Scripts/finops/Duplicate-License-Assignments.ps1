# Description: Find users holding overlapping licenses where one SKU's service plans are already covered by another (duplicate spend)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

# ============================================================
# PRICE TABLE (EUR per user/month). Edit to match contracted rates.
# Unknown SKUs are reported with PriceKnown = $false and 0 cost.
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
    "POWER_BI_PRO"              = @{ Name = "Power BI Pro";                      Price = 12.10 }
    "EMS"                       = @{ Name = "Enterprise Mobility + Security E3"; Price = 9.20 }
    "EMSPREMIUM"                = @{ Name = "Enterprise Mobility + Security E5"; Price = 14.20 }
    "AAD_PREMIUM"               = @{ Name = "Microsoft Entra ID P1";             Price = 5.20 }
    "AAD_PREMIUM_P2"            = @{ Name = "Microsoft Entra ID P2";             Price = 7.80 }
    "INTUNE_A"                  = @{ Name = "Microsoft Intune Plan 1";           Price = 6.90 }
    "DEFENDER_ENDPOINT_P2"      = @{ Name = "Defender for Endpoint P2";          Price = 5.20 }
    "Microsoft_365_Copilot"     = @{ Name = "Microsoft 365 Copilot";             Price = 26.00 }
    "VISIOCLIENT"               = @{ Name = "Visio Plan 2";                      Price = 13.00 }
    "PROJECTPROFESSIONAL"       = @{ Name = "Project Plan 3";                    Price = 26.00 }
}

function Get-SkuMeta {
    param([string]$PartNumber)
    if ($LicensePricing.ContainsKey($PartNumber)) {
        return [PSCustomObject]@{ Name = $LicensePricing[$PartNumber].Name; Price = $LicensePricing[$PartNumber].Price; Known = $true }
    }
    return [PSCustomObject]@{ Name = $PartNumber; Price = 0.0; Known = $false }
}

# ============================================================
# Build SKU -> service plan map from the tenant itself.
# Comparing real service-plan sets (rather than a hardcoded
# "E5 supersedes E3" list) keeps this correct as Microsoft
# changes SKU contents over time.
# ============================================================
Send-AzBiomaProgress -Percent 5 -Status "Fetching subscribed SKUs..."

$skuById = @{}
foreach ($sku in (Get-MgSubscribedSku -All)) {
    $planIds = @()
    if ($sku.ServicePlans) {
        $planIds = @($sku.ServicePlans | ForEach-Object { [string]$_.ServicePlanId })
    }
    $skuById[[string]$sku.SkuId] = [PSCustomObject]@{
        PartNumber = $sku.SkuPartNumber
        PlanIds    = $planIds
    }
}

Send-AzBiomaProgress -Percent 20 -Status "Fetching licensed users..."

$users = @(Get-MgUser -All -Property Id, DisplayName, UserPrincipalName, AccountEnabled, UserType, AssignedLicenses |
    Where-Object { $_.AssignedLicenses -and @($_.AssignedLicenses).Count -ge 2 })

$total   = $users.Count
$i       = 0
$results = [System.Collections.Generic.List[object]]::new()

Send-AzBiomaProgress -Percent 25 -Status "Comparing license overlap for $total multi-licensed user(s)..."

foreach ($user in $users) {
    $i++
    if ($total -gt 0 -and ($i % 25 -eq 0 -or $i -eq $total)) {
        Send-AzBiomaProgress -Percent ([math]::Round(25 + ($i / $total) * 70)) -Status "User $i/$total"
    }

    # Effective plans per assigned SKU = the SKU's plans minus any disabled for this user.
    $assigned = @()
    foreach ($lic in @($user.AssignedLicenses)) {
        $skuId = [string]$lic.SkuId
        if (-not $skuById.ContainsKey($skuId)) { continue }

        $disabled = @()
        if ($lic.DisabledPlans) { $disabled = @($lic.DisabledPlans | ForEach-Object { [string]$_ }) }

        $effective = @($skuById[$skuId].PlanIds | Where-Object { $disabled -notcontains $_ })
        if ($effective.Count -eq 0) { continue }

        $assigned += [PSCustomObject]@{
            PartNumber = $skuById[$skuId].PartNumber
            Plans      = $effective
        }
    }
    if ($assigned.Count -lt 2) { continue }

    # Compare each unordered pair once.
    for ($a = 0; $a -lt $assigned.Count - 1; $a++) {
        for ($b = $a + 1; $b -lt $assigned.Count; $b++) {
            $skuA = $assigned[$a]
            $skuB = $assigned[$b]

            $shared     = @($skuA.Plans | Where-Object { $skuB.Plans -contains $_ })
            if ($shared.Count -eq 0) { continue }

            $bInsideA = ($shared.Count -eq $skuB.Plans.Count)
            $aInsideB = ($shared.Count -eq $skuA.Plans.Count)

            # Decide which SKU is the redundant one.
            if ($bInsideA -and $aInsideB) {
                $redundant = $skuB; $covering = $skuA; $note = "Identical service plan sets"
            } elseif ($bInsideA) {
                $redundant = $skuB; $covering = $skuA; $note = "All plans already provided by the covering SKU"
            } elseif ($aInsideB) {
                $redundant = $skuA; $covering = $skuB; $note = "All plans already provided by the covering SKU"
            } else {
                $redundant = $null; $covering = $null; $note = "Partial overlap only — review before removing"
            }

            $smaller = [math]::Min($skuA.Plans.Count, $skuB.Plans.Count)
            $overlap = if ($smaller -gt 0) { [math]::Round(($shared.Count / $smaller) * 100, 1) } else { 0 }

            if ($null -ne $redundant) {
                $meta = Get-SkuMeta $redundant.PartNumber
                $results.Add([PSCustomObject]@{
                    DisplayName        = $user.DisplayName
                    UserPrincipalName  = $user.UserPrincipalName
                    AccountEnabled     = $user.AccountEnabled
                    RedundantSku       = $redundant.PartNumber
                    RedundantSkuName   = $meta.Name
                    CoveredBySku       = $covering.PartNumber
                    CoveredBySkuName   = (Get-SkuMeta $covering.PartNumber).Name
                    SharedPlanCount    = $shared.Count
                    OverlapPercent     = $overlap
                    PriceKnown         = $meta.Known
                    MonthlyWasteEUR    = $meta.Price
                    AnnualWasteEUR     = [math]::Round($meta.Price * 12, 2)
                    Note               = $note
                    Status             = "OVER-PROVISIONED"
                })
            }
            elseif ($overlap -ge 50) {
                # Not fully redundant, but heavy overlap is worth a human look.
                $results.Add([PSCustomObject]@{
                    DisplayName        = $user.DisplayName
                    UserPrincipalName  = $user.UserPrincipalName
                    AccountEnabled     = $user.AccountEnabled
                    RedundantSku       = $skuB.PartNumber
                    RedundantSkuName   = (Get-SkuMeta $skuB.PartNumber).Name
                    CoveredBySku       = $skuA.PartNumber
                    CoveredBySkuName   = (Get-SkuMeta $skuA.PartNumber).Name
                    SharedPlanCount    = $shared.Count
                    OverlapPercent     = $overlap
                    PriceKnown         = $true
                    MonthlyWasteEUR    = 0
                    AnnualWasteEUR     = 0
                    Note               = $note
                    Status             = "REVIEW"
                })
            }
        }
    }
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."

$results |
    Sort-Object @{E = 'Status'; Descending = $false}, @{E = 'MonthlyWasteEUR'; Descending = $true}, DisplayName |
    ConvertTo-Json -Depth 4

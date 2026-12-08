# Description: Find all licensed users which don't fully use license capabilities (potential cost savings by downgrading from E3/E5 to F3/F1)

$Period = 'D90'
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$script:IncludedLicenseSkuPartNumbers = @(
    'SPE_E3',
    'SPE_E5',
    'O365_BUSINESS_ESSENTIALS',
    'Microsoft_365_Business_Basic_EEA_(no_Teams)',
    'Microsoft_365_Business_Basic_(no Teams)',
    'O365_BUSINESS_PREMIUM',
    'MICROSOFT_365_BUSINESS_STANDARD_NO_TEAMS',
    'Microsoft_365_Business_Standard_EEA_(no_Teams)',
    'Office_365_w/o_Teams_Bundle_Business_Standard',
    'SMB_BUSINESS_PREMIUM',
    'ENTERPRISEPACK',
    'Office_365_E5_EEA_(no_Teams)_without_Audio_Conferencing',
    'ENTERPRISEPREMIUM_NOPSTNCONF',
    'SPB',
    'O365_w/o_Teams_Bundle_E3',
    'Office_365_E3_(no_Teams)',
    'O365_w/o_Teams_Bundle_M5',
    'Microsoft_365_Business_Premium_(no_Teams)',           # Fixed: removed extra spaces
    'Office_365_w/o_Teams_Bundle_Business_Premium'
)

function Invoke-GraphReportRequest {
    param(
        [Parameter(Mandatory)]
        [string]$Uri
    )

    if (Get-Command -Name Invoke-MgGraphRequest -ErrorAction SilentlyContinue) {
        return Invoke-MgGraphRequest -Method GET -Uri $Uri -OutputType PSObject
    }

    return Invoke-RestMethod -Method GET -Uri $Uri
}

function Test-EmptyOrNoValue {
    param(
        [AllowNull()]
        $Value
    )

    if ($null -eq $Value) { return $true }
    if ($Value -is [bool]) { return (-not $Value) }

    $text = [string]$Value
    if ([string]::IsNullOrWhiteSpace($text)) { return $true }

    switch ($text.Trim().ToLowerInvariant()) {
        'no'    { return $true }
        'none'  { return $true }
        'false' { return $true }
        default { return $false }
    }
}

function Get-DetailRecord {
    param(
        [Parameter(Mandatory)]
        $UserRecord
    )

    if ($null -eq $UserRecord.details) { return $null }
    if ($UserRecord.details -is [System.Array]) {
        return $UserRecord.details | Select-Object -First 1
    }
    return $UserRecord.details
}

function Get-OptionalPropertyValue {
    param(
        [Parameter(Mandatory)]
        $InputObject,

        [Parameter(Mandatory)]
        [string]$PropertyName
    )

    if ($null -eq $InputObject) { return $null }
    $property = $InputObject.PSObject.Properties[$PropertyName]
    if ($null -eq $property) { return $null }
    return $property.Value
}

# --- Main ---
$requestUri = "https://graph.microsoft.com/beta/reports/getM365AppUserDetail(period='$Period')?`$format=application/json"

$allUsers = New-Object System.Collections.Generic.List[object]

do {
    $response = Invoke-GraphReportRequest -Uri $requestUri

    if ($response.value) {
        foreach ($entry in $response.value) {
            $allUsers.Add($entry)
        }
    }

    $requestUri = Get-OptionalPropertyValue -InputObject $response -PropertyName '@odata.nextLink'
} while ($requestUri)

$filteredUsers = $allUsers |
    Where-Object {
        $detail = Get-DetailRecord -UserRecord $_
        if ($null -eq $detail) { return $false }

        (Test-EmptyOrNoValue $detail.outlookWindows) -and
        (Test-EmptyOrNoValue $detail.wordWindows) -and
        (Test-EmptyOrNoValue $detail.excelWindows) -and
        (Test-EmptyOrNoValue $detail.powerPointWindows) -and
        (Test-EmptyOrNoValue $detail.oneNoteWindows) -and
        (Test-EmptyOrNoValue $detail.outlookMac) -and
        (Test-EmptyOrNoValue $detail.wordMac) -and
        (Test-EmptyOrNoValue $detail.excelMac) -and
        (Test-EmptyOrNoValue $detail.powerPointMac) -and
        (Test-EmptyOrNoValue $detail.oneNoteMac)
    }

$licenseMatchedUsers = foreach ($user in $filteredUsers) {
    try {
        $licenseDetails = Get-MgUserLicenseDetail -UserId $user.userPrincipalName -ErrorAction Stop
    }
    catch {
        continue
    }

    $matched = $false
    foreach ($license in $licenseDetails) {
        if ($IncludedLicenseSkuPartNumbers -contains $license.SkuPartNumber) {
            $matched = $true
            break
        }
    }

    if (-not $matched) { continue }

    $licenseSummary = ($licenseDetails.SkuPartNumber -join '; ')
    $user | Add-Member -NotePropertyName LicenseSummary -NotePropertyValue $licenseSummary -PassThru
}

$results = $licenseMatchedUsers | Select-Object `
    @{N='ReportRefreshDate'; E={$_.reportRefreshDate}},
    @{N='UserPrincipalName';  E={$_.userPrincipalName}},
    @{N='LastActivationDate'; E={$_.lastActivationDate}},
    @{N='LastActivityDate';   E={$_.lastActivityDate}},
    @{N='ReportPeriod';       E={(Get-DetailRecord -UserRecord $_).reportPeriod}},
    @{N='Licenses';           E={$_.LicenseSummary}}

$results | ConvertTo-Json -Depth 3
# Description: Get Microsoft 365 Copilot usage user detail from Graph v1.0 and return users whose lastActivityDate is older than 90 days.

$Period = 'D180'
$InactiveDaysThreshold = 90
$TargetSkuPartNumber = 'Microsoft_365_Copilot'

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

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

function Get-OptionalPropertyValue {
    param(
        [Parameter(Mandatory)]
        $InputObject,

        [Parameter(Mandatory)]
        [string]$PropertyName
    )

    if ($null -eq $InputObject) {
        return $null
    }

    $property = $InputObject.PSObject.Properties[$PropertyName]
    if ($null -eq $property) {
        return $null
    }

    return $property.Value
}

function Convert-ToStringArray {
    param(
        [AllowNull()]
        $Value
    )

    if ($null -eq $Value) {
        return @()
    }

    if ($Value -is [System.Array]) {
        return @($Value | ForEach-Object { [string]$_ } | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
    }

    $text = [string]$Value
    if ([string]::IsNullOrWhiteSpace($text)) {
        return @()
    }

    # Handles cases where Graph returns a single string or a delimited string
    return @(
        $text -split '[,;]'
        | ForEach-Object { $_.Trim() }
        | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
    )
}

function Get-DateOrNull {
    param(
        [AllowNull()]
        $Value
    )

    if ($null -eq $Value) {
        return $null
    }

    $text = [string]$Value
    if ([string]::IsNullOrWhiteSpace($text)) {
        return $null
    }

    try {
        return [datetime]::Parse($text)
    }
    catch {
        return $null
    }
}

# --- Main ---
$requestUri = "https://graph.microsoft.com/beta/copilot/reports/getMicrosoft365CopilotUsageUserDetail(period='$Period')?`$format=application/json"

$allUsers = New-Object System.Collections.Generic.List[object]

do {
    $response = Invoke-GraphReportRequest -Uri $requestUri

    if ($response.value) {
        foreach ($entry in $response.value) {
            $allUsers.Add($entry)
        }
    }

    $requestUri = Get-OptionalPropertyValue -InputObject $response -PropertyName '@odata.nextLink'
}
while ($requestUri)

$cutoffDate = (Get-Date).Date.AddDays(-$InactiveDaysThreshold)

$results = foreach ($user in $allUsers) {

    $lastActivityDate = Get-DateOrNull (Get-OptionalPropertyValue -InputObject $user -PropertyName 'lastActivityDate')
    if ($null -eq $lastActivityDate) {
        continue
    }

    if ($lastActivityDate.Date -gt $cutoffDate) {
        continue
    }

    [PSCustomObject]@{
        ReportRefreshDate            = Get-OptionalPropertyValue -InputObject $user -PropertyName 'reportRefreshDate'
        UserPrincipalName            = Get-OptionalPropertyValue -InputObject $user -PropertyName 'userPrincipalName'
        LastActivityDate             = $lastActivityDate.ToString('yyyy-MM-dd')
        DaysSinceLastActivity        = ((Get-Date).Date - $lastActivityDate.Date).Days
    }
}

$results |
    Sort-Object LastActivityDate, UserPrincipalName |
    ConvertTo-Json -Depth 3
# Description: Find all shared mailboxes that are enabled for sign-in (security risk — shared mailboxes should have sign-in blocked)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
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

Send-AzBiomaProgress -Percent 5 -Status "Downloading mailbox usage report..."

$reportPath = Join-Path (Get-Location).Path 'mailbox-report.csv'
Get-MgReportMailboxUsageDetail -Period 'D90' -OutFile $reportPath
$allMailboxes = Import-Csv -Path $reportPath

$total = $allMailboxes.Count
Send-AzBiomaProgress -Percent 10 -Status "Checking $total mailboxes..."

$results = [System.Collections.Generic.List[object]]::new()
$i = 0

foreach ($mailbox in $allMailboxes) {
    $i++
    if ($i % 10 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(10 + ($i / $total) * 85)
        Send-AzBiomaProgress -Percent $pct -Status "Checking mailbox $i/$total"
    }

    $upn = $mailbox.'User Principal Name'

    $mgUser = try {
        Get-MgUser -UserId $upn -Property 'accountEnabled' -ErrorAction Stop
    }
    catch {
        continue
    }

    # Skip if sign-in is already blocked
    if (-not $mgUser.AccountEnabled) { continue }

    $mailboxSettings = try {
        Invoke-MgGraphRequest -Method GET `
            -Uri "https://graph.microsoft.com/v1.0/users/$upn/mailboxSettings" `
            -OutputType PSObject
    }
    catch {
        continue
    }

    $userPurpose = Get-OptionalPropertyValue -InputObject $mailboxSettings -PropertyName 'userPurpose'

    if ($userPurpose -ne 'shared') { continue }

    $results.Add([PSCustomObject]@{
        ReportRefreshDate = $mailbox.'Report Refresh Date'
        UserPrincipalName = $upn
        Storage           = $mailbox.'Storage Used (Byte)'
        LastActivityDate  = $mailbox.'Last Activity Date'
        Enabled           = $true
    })
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."

$results | ConvertTo-Json -Depth 3
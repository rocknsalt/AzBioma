# Description: Get mailbox usage detail report with last mail activity and mailbox type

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

function Convert-Umlauts {
    param([string]$InputString)

    $InputString = $InputString -replace 'ä', '&auml;'
    $InputString = $InputString -replace 'ö', '&ouml;'
    $InputString = $InputString -replace 'ü', '&uuml;'
    $InputString = $InputString -replace 'Ä', '&Auml;'
    $InputString = $InputString -replace 'Ö', '&Ouml;'
    $InputString = $InputString -replace 'Ü', '&Uuml;'
    $InputString = $InputString -replace 'ß', '&szlig;'

    return $InputString
}

# --- Main ---

Send-AzBiomaProgress -Percent 5 -Status "Downloading mailbox usage report..."

$reportPath = Join-Path (Get-Location).Path 'mailbox-usage-report.csv'
Get-MgReportMailboxUsageDetail -Period 'D180' -OutFile $reportPath
$allMailboxes = Import-Csv -Path $reportPath

$total = $allMailboxes.Count
Send-AzBiomaProgress -Percent 10 -Status "Processing $total mailboxes..."

$results = [System.Collections.Generic.List[object]]::new()
$i = 0

foreach ($row in $allMailboxes) {
    $i++
    if ($i % 10 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(10 + ($i / $total) * 80)
        Send-AzBiomaProgress -Percent $pct -Status "Processing mailbox $i/$total"
    }

    $upn = $row.'User Principal Name'

    # Convert storage from bytes to megabytes
    $storageUsedMB = [math]::Round([int64]$row.'Storage Used (Byte)' / 1MB, 2)

    # Default blank last activity dates to a sentinel value
    $lastActivityDate = if ([string]::IsNullOrWhiteSpace($row.'Last Activity Date')) {
        '2000-01-01'
    } else {
        $row.'Last Activity Date'
    }

    # Sanitize display name
    $displayName = Convert-Umlauts -InputString $row.'Display Name'

    # Get the most recent mail item
    $lastMailData = try {
        Get-MgUserMessage -UserId $upn -Property 'ReceivedDateTime,SentDateTime' -Top 1 -ErrorAction Stop
    }
    catch {
        $null
    }

    # Get mailbox type via mailboxSettings
    $mailboxSettings = try {
        Invoke-MgGraphRequest -Method GET `
            -Uri "https://graph.microsoft.com/v1.0/users/$upn/mailboxSettings" `
            -OutputType PSObject -ErrorAction Stop
    }
    catch {
        $null
    }

    $results.Add([PSCustomObject]@{
        DisplayName       = $displayName
        UserPrincipalName = $upn
        CreatedDate       = $row.'Created Date'
        LastActivityDate  = $lastActivityDate
        ItemCount         = $row.'Item Count'
        StorageUsedMB     = $storageUsedMB
        LastMailReceived  = Get-OptionalPropertyValue -InputObject $lastMailData -PropertyName 'ReceivedDateTime'
        LastMailSent      = Get-OptionalPropertyValue -InputObject $lastMailData -PropertyName 'SentDateTime'
        MailboxType       = Get-OptionalPropertyValue -InputObject $mailboxSettings -PropertyName 'userPurpose'
    })
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."

$results | ConvertTo-Json -Depth 3
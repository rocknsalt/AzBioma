# Description: Find all shared mailboxes that have a license assigned (potential cost savings by removing unnecessary licenses from shared mailboxes)
 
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
 
$sharedMailboxes = [System.Collections.Generic.List[object]]::new()
$i = 0
 
foreach ($mailbox in $allMailboxes) {
    $i++
    if ($i % 10 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(10 + ($i / $total) * 75)
        Send-AzBiomaProgress -Percent $pct -Status "Checking mailbox $i/$total"
    }
 
    $upn = $mailbox.'User Principal Name'
 
    $mgUser = try {
        Get-MgUser -UserId $upn -Property 'accountEnabled' -ErrorAction Stop
    }
    catch {
        continue
    }
 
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
 
    $mailbox | Add-Member -NotePropertyName 'AccountEnabled' -NotePropertyValue $mgUser.AccountEnabled
    $sharedMailboxes.Add($mailbox)
}
 
Send-AzBiomaProgress -Percent 87 -Status "Checking licenses for $($sharedMailboxes.Count) shared mailboxes..."
 
$licenseMatchedMailboxes = [System.Collections.Generic.List[object]]::new()
 
foreach ($mailbox in $sharedMailboxes) {
    $licenseDetails = try {
        Get-MgUserLicenseDetail -UserId $mailbox.'User Principal Name' -ErrorAction Stop
    }
    catch {
        continue
    }
 
    if (-not $licenseDetails) { continue }
 
    $licenseSummary = ($licenseDetails.SkuPartNumber -join '; ')
    $mailbox | Add-Member -NotePropertyName 'LicenseSummary' -NotePropertyValue $licenseSummary
    $licenseMatchedMailboxes.Add($mailbox)
}
 
Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."
 
$results = $licenseMatchedMailboxes | Select-Object `
    @{N='ReportRefreshDate'; E={$_.'Report Refresh Date'}},
    @{N='UserPrincipalName'; E={$_.'User Principal Name'}},
    @{N='Storage';           E={$_.'Storage Used (Byte)'}},
    @{N='LastActivityDate';  E={$_.'Last Activity Date'}},
    @{N='Enabled';           E={$_.AccountEnabled}},
    @{N='Licenses';          E={$_.LicenseSummary}}
 
$results | ConvertTo-Json -Depth 3
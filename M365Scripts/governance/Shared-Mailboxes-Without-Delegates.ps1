# Description: Find shared mailboxes without any delegated permissions assigned
#              Includes Full Access, Send As, Send on Behalf, Forwarding and Inbox Rules checks

# Helper: send progress to AzBioma via stderr (parsed in real-time by the server)
function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

Send-AzBiomaProgress -Percent 5 -Status "Fetching all shared mailboxes..."

$sharedMailboxes = Get-EXOMailbox -RecipientTypeDetails SharedMailbox -ResultSize Unlimited -Properties GrantSendOnBehalfTo, ForwardingAddress,WhenMailboxCreated
$total = $sharedMailboxes.Count

Send-AzBiomaProgress -Percent 10 -Status "Checking permissions for $total shared mailboxes..."

$results = @()
$i = 0

foreach ($mbx in $sharedMailboxes) {
    $i++
    if ($i % 10 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(10 + ($i / $total) * 85)
        Send-AzBiomaProgress -Percent $pct -Status "Checking mailbox $i/$total — $($mbx.DisplayName)"
    }

    # --- Full Access permissions ---
    try {
        $fullAccessUsers = (Get-EXOMailboxPermission -Identity $mbx.PrimarySmtpAddress |
            Where-Object { $_.AccessRights -like 'Full*' -and $_.User -ne "NT AUTHORITY\SELF" -and $_.IsInherited -eq $false } |
            Select-Object -ExpandProperty User) -join ';'
        $fullAccessPermissions = if ($fullAccessUsers) { $fullAccessUsers } else { "None" }
    } catch {
        Write-Host "  Warning: Could not retrieve Full Access permissions for $($mbx.PrimarySmtpAddress)" -ForegroundColor Yellow
        $fullAccessPermissions = "Error"
    }

    # --- Send As permissions ---
    try {
        $sendAsUsers = (Get-EXORecipientPermission -Identity $mbx.PrimarySmtpAddress -ErrorAction SilentlyContinue |
            Where-Object { $_.AccessRights -contains "SendAs" -and $_.Trustee -ne "NT AUTHORITY\SELF" } |
            Select-Object -ExpandProperty Trustee) -join ';'
        $sendAsPermissions = if ($sendAsUsers) { $sendAsUsers } else { "None" }
    } catch {
        Write-Host "  Warning: Could not retrieve Send As permissions for $($mbx.PrimarySmtpAddress)" -ForegroundColor Yellow
        $sendAsPermissions = "Error"
    }

    # --- Send on Behalf permissions ---
    try {
        $sendOnBehalfPermissions = if ($mbx.GrantSendOnBehalfTo) {
            $mbx.GrantSendOnBehalfTo -join ';'
        } else {
            "None"
        }
    } catch {
        Write-Host "  Warning: Could not retrieve Send on Behalf permissions for $($mbx.PrimarySmtpAddress)" -ForegroundColor Yellow
        $sendOnBehalfPermissions = "Error"
    }
    # --- Forwarding address ---
    $forwardingAddress = if ($mbx.ForwardingAddress) { $mbx.ForwardingAddress } else { "None" }

    # --- Inbox rules ---
    try {
        $rules = Get-InboxRule -Mailbox $mbx.PrimarySmtpAddress -ErrorAction SilentlyContinue
        $inboxRuleCount = if ($rules) { $rules.Count } else { 0 }
    } catch {
        Write-Host "  Warning: Could not retrieve inbox rules for $($mbx.PrimarySmtpAddress)" -ForegroundColor Yellow
        $inboxRuleCount = "Error"
    }

    # --- Determine true exposure status ---
    $hasAnyAccess = (
        $fullAccessPermissions -ne "None" -or
        $sendAsPermissions     -ne "None" -or
        $sendOnBehalfPermissions -ne "None" -or
        $forwardingAddress     -ne "None" -or
        ($inboxRuleCount -ne "Error" -and $inboxRuleCount -gt 0)
    )

    $status = if (-not $hasAnyAccess) {
        "No access of any kind - fully abandoned"
    } else {
        "No direct delegates but access exists elsewhere"
    }

    # --- Only report mailboxes with no direct Full Access delegates ---
    if ($fullAccessPermissions -eq "None") {
        $results += [PSCustomObject]@{
            DisplayName              = $mbx.DisplayName
            PrimarySmtpAddress       = $mbx.PrimarySmtpAddress
            WhenCreated              = $mbx.WhenMailboxCreated
            FullAccessPermissions    = $fullAccessPermissions
            SendAsPermissions        = $sendAsPermissions
            SendOnBehalfPermissions  = $sendOnBehalfPermissions
            ForwardingAddress        = $forwardingAddress
            InboxRuleCount           = $inboxRuleCount
            Status                   = $status
        }
    }
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."

$results | ConvertTo-Json -Depth 3
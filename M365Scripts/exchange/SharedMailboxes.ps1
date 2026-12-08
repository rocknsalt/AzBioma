# Description: List all shared mailboxes with permissions and last activity

$sharedMailboxes = Get-EXOMailbox -RecipientTypeDetails SharedMailbox -ResultSize Unlimited

$results = @()
foreach ($mbx in $sharedMailboxes) {
    try {
        $perms = Get-EXOMailboxPermission -Identity $mbx.PrimarySmtpAddress |
            Where-Object { $_.User -ne "NT AUTHORITY\SELF" -and $_.IsInherited -eq $false }

        $stats = Get-EXOMailboxStatistics -Identity $mbx.PrimarySmtpAddress -ErrorAction SilentlyContinue

        $results += [PSCustomObject]@{
            DisplayName        = $mbx.DisplayName
            PrimarySmtpAddress = $mbx.PrimarySmtpAddress
            WhenCreated        = $mbx.WhenCreated
            ItemCount          = $stats.ItemCount
            TotalSize          = $stats.TotalItemSize.ToString()
            DelegateCount      = $perms.Count
            Delegates          = ($perms | ForEach-Object { $_.User }) -join '; '
            LastLogonTime      = $stats.LastLogonTime
        }
    } catch {
        $results += [PSCustomObject]@{
            DisplayName        = $mbx.DisplayName
            PrimarySmtpAddress = $mbx.PrimarySmtpAddress
            Error              = $_.Exception.Message
        }
    }
}

$results | ConvertTo-Json -Depth 3

# Description: Get all mailbox sizes and statistics from Exchange Online

$mailboxes = Get-EXOMailbox -ResultSize Unlimited -Properties DisplayName, PrimarySmtpAddress, RecipientTypeDetails, WhenCreated

$results = @()
foreach ($mbx in $mailboxes) {
    try {
        $stats = Get-EXOMailboxStatistics -Identity $mbx.PrimarySmtpAddress -ErrorAction SilentlyContinue
        $results += [PSCustomObject]@{
            DisplayName          = $mbx.DisplayName
            PrimarySmtpAddress   = $mbx.PrimarySmtpAddress
            RecipientType        = $mbx.RecipientTypeDetails
            ItemCount            = $stats.ItemCount
            TotalSize            = $stats.TotalItemSize.ToString()
            LastLogonTime        = $stats.LastLogonTime
            WhenCreated          = $mbx.WhenCreated
        }
    } catch {
        $results += [PSCustomObject]@{
            DisplayName          = $mbx.DisplayName
            PrimarySmtpAddress   = $mbx.PrimarySmtpAddress
            RecipientType        = $mbx.RecipientTypeDetails
            ItemCount            = "Error"
            TotalSize            = "Error"
            Error                = $_.Exception.Message
        }
    }
}

$results | ConvertTo-Json -Depth 3

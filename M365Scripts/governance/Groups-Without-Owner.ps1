# Description: Find Microsoft 365 groups and teams without owners (governance risk)

# Helper: send progress to AzBioma via stderr (parsed in real-time by the server)
function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

Send-AzBiomaProgress -Percent 5 -Status "Fetching all groups..."
$groups = Get-MgGroup -All -Property DisplayName, Id, GroupTypes, Mail, CreatedDateTime, Description

$total = $groups.Count
Send-AzBiomaProgress -Percent 10 -Status "Checking owners for $total groups..."

$results = @()
$i = 0
foreach ($group in $groups) {
    $i++
    if ($i % 10 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(10 + ($i / $total) * 85)
        Send-AzBiomaProgress -Percent $pct -Status "Checking group $i/$total — $($group.DisplayName)"
    }

    $owners = Get-MgGroupOwner -GroupId $group.Id -ErrorAction SilentlyContinue
    if ($owners.Count -eq 0) {
        $results += [PSCustomObject]@{
            DisplayName     = $group.DisplayName
            GroupId         = $group.Id
            Mail            = $group.Mail
            GroupTypes      = ($group.GroupTypes -join ', ')
            CreatedDateTime = $group.CreatedDateTime
            OwnerCount      = 0
            Risk            = "No owner - governance risk"
        }
    }
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."
$results | ConvertTo-Json -Depth 3

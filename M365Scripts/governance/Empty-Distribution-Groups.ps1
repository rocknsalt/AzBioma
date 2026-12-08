# Description: Exchange Online Distribution Lists with no members or no owners
# Source: Get-DistributionGroup + Get-DistributionGroupMember + owners via ManagedBy
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# --------------------------
# Helper
# --------------------------
function Send-AzBiomaProgress {
    param([int]$Percent, [string]$Status)
    [Console]::Error.WriteLine("___AZBIOMA_PROGRESS___ $Percent $Status")
}

# --------------------------
# Fetch all distribution groups
# --------------------------
Send-AzBiomaProgress -Percent 5 -Status "Fetching distribution groups..."

$groups = @(Get-DistributionGroup -ResultSize Unlimited -ErrorAction Stop)
$total  = $groups.Count

Send-AzBiomaProgress -Percent 15 -Status "Inspecting $total distribution groups..."

$results = [System.Collections.Generic.List[object]]::new()
$i = 0

foreach ($g in $groups) {
    $i++
    if ($i % 10 -eq 0 -or $i -eq $total) {
        $pct = [math]::Round(15 + ($i / $total) * 80)
        Send-AzBiomaProgress -Percent $pct -Status "Processing group $i/$total"
    }

    # ── 1. Member count ────────────────────────────────────────────────────
    $memberCount = 0
    $memberError = ""
    try {
        $members     = @(Get-DistributionGroupMember -Identity $g.Identity -ResultSize Unlimited -ErrorAction Stop)
        $memberCount = $members.Count
    }
    catch {
        $memberError = $_.Exception.Message
    }

    # ── 2. Owner count (ManagedBy) ─────────────────────────────────────────
    # ManagedBy is already a collection of DN strings on the group object —
    # no extra cmdlet call needed.
    $ownerCount        = 0
    $ownerDisplayNames = ""
    if ($null -ne $g.ManagedBy -and $g.ManagedBy.Count -gt 0) {
        $ownerCount        = $g.ManagedBy.Count
        $ownerDisplayNames = $g.ManagedBy -join "|"
    }

    # ── 3. Filter: keep only groups missing members OR owners ──────────────
    $noMembers = $memberCount -eq 0
    $noOwners  = $ownerCount  -eq 0

    if (-not $noMembers -and -not $noOwners) { continue }

    $results.Add([PSCustomObject]@{
        DisplayName          = $g.DisplayName
        PrimarySmtpAddress   = $g.PrimarySmtpAddress
        GroupType            = $g.GroupType
        RecipientTypeDetails = $g.RecipientTypeDetails
        MemberCount          = $memberCount
        OwnerCount           = $ownerCount
        Owners               = $ownerDisplayNames
        NoMembers            = $noMembers
        NoOwners             = $noOwners
        MemberFetchError     = $memberError
        HiddenFromGAL        = $g.HiddenFromAddressListsEnabled
        WhenCreated          = $g.WhenCreated
        WhenChanged          = $g.WhenChanged
    })
}

Send-AzBiomaProgress -Percent 98 -Status "Formatting results..."
$results | ConvertTo-Json -Depth 5
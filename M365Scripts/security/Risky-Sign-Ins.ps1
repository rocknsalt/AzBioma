# Description: Find recent risky sign-in events from Azure AD Identity Protection

# TODO: Replace with actual query
$results = @(
    [PSCustomObject]@{
        UserDisplayName = "PLACEHOLDER - Replace with real query"
        UserPrincipalName = "user@contoso.com"
        RiskLevel       = "high"
        RiskState       = "atRisk"
        IPAddress       = "203.0.113.1"
        Location        = "Unknown"
        CreatedDateTime = "2024-04-01T10:30:00Z"
        Status          = "Needs review"
    }
)

# Real implementation:
# $riskySignIns = Get-MgRiskyUser -All -Property DisplayName, UserPrincipalName, RiskLevel, RiskState, RiskLastUpdatedDateTime |
#     Where-Object { $_.RiskLevel -ne 'none' -and $_.RiskState -eq 'atRisk' }
# $results = $riskySignIns | Select-Object @{N='UserDisplayName';E={$_.DisplayName}},
#     @{N='UserPrincipalName';E={$_.UserPrincipalName}},
#     @{N='RiskLevel';E={$_.RiskLevel}},
#     @{N='RiskState';E={$_.RiskState}},
#     @{N='LastUpdated';E={$_.RiskLastUpdatedDateTime}},
#     @{N='Status';E={"Needs review"}}

$results | ConvertTo-Json -Depth 3

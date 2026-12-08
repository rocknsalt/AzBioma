# Description: Find non-admin users (by display name) who have privileged directory roles assigned
#              Covers both active (permanent) and PIM eligible role assignments

$adminKeyword = "admin"

# Role definitions are fetched once and used as a lookup instead of being
# expanded inline: the roleManagement endpoints reject more than one $expand
# per query ("Only one property can be expanded in a single query"), so only
# Principal is expanded and RoleDefinitionId is resolved from this map.
$roleMap = @{}
foreach ($rd in (Get-MgRoleManagementDirectoryRoleDefinition -All)) {
    if ($rd.Id) { $roleMap[$rd.Id] = $rd.DisplayName }
}

function Resolve-RoleName {
    param($RoleDefinitionId)
    if ($RoleDefinitionId -and $roleMap.ContainsKey($RoleDefinitionId)) { $roleMap[$RoleDefinitionId] }
    else { "Unknown ($RoleDefinitionId)" }
}

# --- Active (permanent) role assignments ---
$activeAssignments = Get-MgRoleManagementDirectoryRoleAssignment -All -ExpandProperty Principal |
    Where-Object {
        $_.Principal -ne $null -and
        $_.Principal.AdditionalProperties.'@odata.type' -eq '#microsoft.graph.user' -and
        $_.Principal.AdditionalProperties.displayName -notlike "*$adminKeyword*"
    } |
    Select-Object `
        @{N='DisplayName';E={$_.Principal.AdditionalProperties.displayName}},
        @{N='UserPrincipalName';E={$_.Principal.AdditionalProperties.userPrincipalName}},
        @{N='AssignedRole';E={Resolve-RoleName $_.RoleDefinitionId}},
        @{N='RoleId';E={$_.RoleDefinitionId}},
        @{N='PrincipalId';E={$_.PrincipalId}},
        @{N='AssignmentType';E={"Active (Permanent)"}},
        @{N='PIMScheduleInfo';E={"N/A"}},
        @{N='Status';E={"Non-Admin User with Privileged Role"}}

# --- PIM eligible role assignments ---
# PIM is not enabled on every tenant; a missing feature must not fail the report.
$pimAssignments = @()
try {
    $pimAssignments = Get-MgRoleManagementDirectoryRoleEligibilitySchedule -All -ExpandProperty Principal -ErrorAction Stop |
        Where-Object {
            $_.Principal -ne $null -and
            $_.Principal.AdditionalProperties.'@odata.type' -eq '#microsoft.graph.user' -and
            $_.Principal.AdditionalProperties.displayName -notlike "*$adminKeyword*"
        } |
        Select-Object `
            @{N='DisplayName';E={$_.Principal.AdditionalProperties.displayName}},
            @{N='UserPrincipalName';E={$_.Principal.AdditionalProperties.userPrincipalName}},
            @{N='AssignedRole';E={Resolve-RoleName $_.RoleDefinitionId}},
            @{N='RoleId';E={$_.RoleDefinitionId}},
            @{N='PrincipalId';E={$_.PrincipalId}},
            @{N='AssignmentType';E={"PIM Eligible"}},
            @{N='PIMScheduleInfo';E={
                if ($_.ScheduleInfo.Expiration.EndDateTime) {
                    "Expires: $($_.ScheduleInfo.Expiration.EndDateTime)"
                } else { "No Expiry Set" }
            }},
            @{N='Status';E={"Non-Admin User with Privileged Role"}}
}
catch {
    Write-Warning "PIM eligible assignments unavailable (Entra ID P2 / PIM may not be enabled): $($_.Exception.Message)"
}

# --- Combine and output ---
$results = @($activeAssignments) + @($pimAssignments) | Sort-Object DisplayName, AssignmentType

$results | ConvertTo-Json -Depth 3

Get-MgServicePrincipal -All | ForEach-Object {
    $EnterpriseAppName = $_.DisplayName 
    $Id = $_.Id
    [DateTime]$CreationTime = ($_.AdditionalProperties.createdDateTime)
    $CreationTime = $CreationTime.ToLocalTime()
    $AppID = $_.AppId
    $SSOUrl = $_.LoginUrl
    
    # Get Assignment Required property
    $AssignmentRequired = $_.AppRoleAssignmentRequired
    
    # Get Owners
    $Owners = (Get-MgServicePrincipalOwner -ServicePrincipalId $Id).AdditionalProperties.userPrincipalName
    $Owners = $Owners -join ","
    
    # Count members (users and groups assigned to the app)
    $AppRoleAssignments = Get-MgServicePrincipalAppRoleAssignedTo -ServicePrincipalId $Id -All
    $MemberCount = ($AppRoleAssignments | Measure-Object).Count
    
	# SCIM / Provisioning status
$ScimStatus = "Disabled"
try {
    $syncJobs = Get-MgServicePrincipalSynchronizationJob -ServicePrincipalId $Id -ErrorAction SilentlyContinue
    if ($syncJobs) {
        # Grab the status of the first (or most relevant) job
        $ScimStatus = ($syncJobs | Select-Object -First 1).Status.Code
        # Typical values: Active, Quarantine, NotConfigured, Paused, etc.
        if ([string]::IsNullOrEmpty($ScimStatus)) {
            $ScimStatus = "Configured (status unknown)"
        }
    }
}
catch {
    $ScimStatus = "N/A"
}
	
	# Get LastSignIn entity
	$lastSignIn = $null
    try {
        $filter = "appId eq '$($app.AppId)' and signInEventTypes/any(t: t eq 'interactiveUser' or t eq 'nonInteractiveUser' or t eq 'servicePrincipal' or t eq 'managedIdentity')"
        $encodedFilter = [System.Web.HttpUtility]::UrlEncode($filter)
        $uri = "https://graph.microsoft.com/beta/auditLogs/signIns?`$filter=$encodedFilter&`$top=1&`$orderby=createdDateTime desc"

        $response = Invoke-MgGraphRequest -Method GET -Uri $uri -ErrorAction SilentlyContinue

        if ($response -and $response.value -and $response.value.Count -gt 0) {
            $lastSignIn = (Get-Date $response.value[0].createdDateTime).ToString("dd.MM.yyyy")
        }
    }
    catch {
        $lastSignIn = "Error retrieving"
    }
	
    # Export result
    $ExportResult = [PSCustomObject]@{
        'Enterprise App Name' = $EnterpriseAppName
        'ObjID' = $Id
        'AppId' = $AppID
        'SSOUrl' = $SSOUrl
		'LastSignIn' = $lastSignIn
        'Assignment Required' = $AssignmentRequired
        'Member Count' = $MemberCount
        'AppOwners' = $Owners
        'CreatedOn' = $CreationTime
    }
    
    $ExportResult | Export-Csv -Path C:\Temp\CSV\TestNC_EnterpriseAppReport.csv -NoTypeInformation -Append
}



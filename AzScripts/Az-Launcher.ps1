param(
    [Parameter(Mandatory)]
    [string]$SubscriptionId
)

Set-AzContext -SubscriptionId $SubscriptionId | Out-Null
Write-Host "=== Subscription set to: $SubscriptionId ===" -ForegroundColor Green

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$scripts = Get-ChildItem -Path $scriptDir -Filter "Az-Report*.ps1" | Sort-Object Name

if ($scripts.Count -eq 0) {
    Write-Host "No Az-Report*.ps1 scripts found in $scriptDir" -ForegroundColor Red
    return
}

Write-Host "Found $($scripts.Count) scripts to run:`n" -ForegroundColor Cyan
$scripts | ForEach-Object { Write-Host "  - $($_.Name)" }
Write-Host ""

foreach ($script in $scripts) {
    Write-Host ("=" * 70) -ForegroundColor DarkGray
    Write-Host "RUNNING: $($script.Name)" -ForegroundColor Yellow
    Write-Host ("=" * 70) -ForegroundColor DarkGray

    $content = Get-Content $script.FullName -Raw
    $patched = $content -replace '\$sub\s*=\s*"[^"]*"', "`$sub = `"$SubscriptionId`""
    $patched = $patched -replace 'Set-AzContext\s+-SubscriptionId\s+\$sub\s*\|\s*Out-Null', '# Context already set by runner'

    $tempFile = Join-Path $env:TEMP "temp_$($script.BaseName).ps1"
    $patched | Set-Content $tempFile -Encoding UTF8

    try {
        & $tempFile
    } catch {
        Write-Host "  ERROR in $($script.Name): $_" -ForegroundColor Red
    }

    Remove-Item $tempFile -Force -ErrorAction SilentlyContinue
    Write-Host ""
}

Write-Host ("=" * 70) -ForegroundColor DarkGray
Write-Host "ALL CHECKS COMPLETE" -ForegroundColor Green
Write-Host ("=" * 70) -ForegroundColor DarkGray
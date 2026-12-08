@echo off
setlocal
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "NSSM=%ROOT%\tools\nssm.exe"

net session >nul 2>&1
if errorlevel 1 (
  echo Run this file as administrator.
  pause & exit /b 1
)
if not exist "%NSSM%" (
  echo %NSSM% not found.
  pause & exit /b 1
)

rem Optional: install-service.bat <SETTINGS_KEY>
set "KEY=%~1"
if not defined KEY if not exist "%ROOT%\server\.tenants.enc.json" (
  for /f %%i in ('powershell -NoProfile -Command "[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')"') do set "KEY=%%i"
  echo.
  echo Generated SETTINGS_KEY - save it somewhere safe, you need it to restore backups:
  echo   %KEY%
  echo.
)

"%NSSM%" install AzBioma "%ROOT%\node\node.exe" dist\index.js
"%NSSM%" set AzBioma AppDirectory "%ROOT%\server"
"%NSSM%" set AzBioma AppEnvironmentExtra "NODE_ENV=production" "PATH=%ROOT%\node;%ROOT%\pwsh;%ProgramFiles%\PowerShell\7;%SystemRoot%\System32;%SystemRoot%;%SystemRoot%\System32\WindowsPowerShell\v1.0"
if defined KEY "%NSSM%" set AzBioma AppEnvironmentExtra+ "SETTINGS_KEY=%KEY%"
"%NSSM%" set AzBioma Start SERVICE_AUTO_START
"%NSSM%" set AzBioma AppStdout "%ROOT%\server\logs\service.log"
"%NSSM%" set AzBioma AppStderr "%ROOT%\server\logs\service.log"
"%NSSM%" set AzBioma AppRotateFiles 1
"%NSSM%" set AzBioma AppRotateBytes 10485760
"%NSSM%" start AzBioma

echo.
echo Done. Open http://localhost:3001
pause
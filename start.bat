@echo off
set "ROOT=%~dp0"
set "PATH=%ROOT%node;%ROOT%pwsh;%PATH%"
set NODE_ENV=production
cd /d "%ROOT%server"
start "" http://localhost:3001
node dist\index.js
@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is required. Install it from https://nodejs.org/
  pause
  exit /b 1
)
node scripts/setup.mjs %*
set "setup_result=%errorlevel%"
if not "%setup_result%"=="0" echo Setup did not finish. See the message above.
pause
exit /b %setup_result%

@echo off
cd /d "%~dp0"
where npm.cmd >nul 2>nul
if errorlevel 1 (
 echo Please install Node.js 24 with npm, then open PLAY-PHONE.cmd again.
 pause
 exit /b 1
)
echo Use on a trusted private network only. Open the LAN address on your phone.
if not exist "node_modules\.bin\tsx.cmd" (
 call npm.cmd install
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
call npm.cmd run dev:lan
pause

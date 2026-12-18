@echo off
setlocal
chcp 65001 >nul
title Leo's Language World - Install Connection Manager
cd /d "%~dp0"

if not exist "tools\Start-LeoConnectionManager.ps1" (
  echo [ERROR] Leo Connection Manager script was not found.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "tools\Start-LeoConnectionManager.ps1" -InstallTask
if errorlevel 1 (
  echo [ERROR] Could not install the Leo Connection Manager scheduled task.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "tools\Start-LeoConnectionManager.ps1" -Once
if errorlevel 1 (
  echo [ERROR] Initial Leo connection check failed.
  echo Check %%LOCALAPPDATA%%\PolskiSwiatKids\leo-connection-manager.log
  pause
  exit /b 1
)

echo.
echo Leo Connection Manager is installed and the initial health check passed.
pause
endlocal

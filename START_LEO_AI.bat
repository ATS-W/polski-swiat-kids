@echo off
setlocal
chcp 65001 >nul
title Leo's Language World - Connection Manager
cd /d "%~dp0"

if not exist "tools\Start-LeoConnectionManager.ps1" (
  echo [ERROR] Leo Connection Manager script was not found.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "tools\Start-LeoConnectionManager.ps1" -Once
if errorlevel 1 (
  echo.
  echo [ERROR] Leo connection setup did not complete.
  echo Check %%LOCALAPPDATA%%\PolskiSwiatKids\leo-connection-manager.log
  pause
  exit /b 1
)

echo.
echo Leo is connected.
pause
endlocal

@echo off
setlocal
chcp 65001 >nul
title Leo's Language World - Telegram Monitoring
cd /d "%~dp0"

if not exist "tools\Configure-TelegramNotifications.ps1" (
  echo [ERROR] Telegram configuration script was not found.
  pause
  exit /b 1
)

echo.
echo This setup connects a Telegram bot to the current Windows user.
echo The bot token is encrypted locally and is never written to GitHub.
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "tools\Configure-TelegramNotifications.ps1"
if errorlevel 1 (
  echo [ERROR] Telegram bot configuration failed.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "tools\Start-TelegramMonitoring.ps1" -InstallTask
if errorlevel 1 (
  echo [ERROR] Could not install the Telegram monitoring task.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "tools\Start-TelegramMonitoring.ps1" -Once
if errorlevel 1 (
  echo [ERROR] Initial monitoring report failed. Check %%LOCALAPPDATA%%\PolskiSwiatKids\telegram-monitor.log
  pause
  exit /b 1
)

echo.
echo Telegram monitoring is installed.
echo It checks every 5 minutes and sends alerts only when status changes, plus a daily report.
pause
endlocal

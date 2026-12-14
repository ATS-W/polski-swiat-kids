@echo off
setlocal
chcp 65001 >nul
title Polski Swiat Kids - Install automatic updates
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0INSTALL_AUTO_UPDATE.ps1"
echo.
pause
endlocal

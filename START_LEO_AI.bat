@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Leo's Language World - Local AI

set "PROJECT_DIR=%~dp0"
set "API_URL=http://127.0.0.1:8788"
set "OLLAMA_URL=http://127.0.0.1:11434"

echo.
echo ============================================
echo       LEO'S LANGUAGE WORLD - START
echo ============================================
echo.

if not exist "%PROJECT_DIR%local-ai\server.mjs" (
  echo [ERROR] local-ai\server.mjs was not found.
  echo Put this BAT file in the project root folder.
  pause
  exit /b 1
)

where node >nul 2>nul || (echo [ERROR] Node.js is missing from PATH.& pause& exit /b 1)
where ollama >nul 2>nul || (echo [ERROR] Ollama is missing from PATH.& pause& exit /b 1)
where cloudflared >nul 2>nul || (echo [ERROR] cloudflared is missing from PATH.& pause& exit /b 1)

if not defined AI_PROXY_SECRET (
  echo [SETUP REQUIRED] AI_PROXY_SECRET is not set in Windows.
  echo Configure it after the Cloudflare gateway setup.
  echo Never put the secret in this file or send it in chat.
  pause
  exit /b 1
)

if not defined PSK_DATA_PROXY_SECRET (
  for /f "usebackq delims=" %%S in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('PSK_DATA_PROXY_SECRET','User')"`) do set "PSK_DATA_PROXY_SECRET=%%S"
)

echo [1/4] Checking Ollama...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Uri '%OLLAMA_URL%/api/tags' -TimeoutSec 3 ^| Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "Ollama service" cmd /k "ollama serve"
  timeout /t 5 /nobreak >nul
)

echo [2/4] Checking model qwen2.5:3b...
ollama list | findstr /i "qwen2.5:3b" >nul
if errorlevel 1 (
  ollama pull qwen2.5:3b
  if errorlevel 1 (echo [ERROR] Model download failed.& pause& exit /b 1)
)

echo [3/4] Starting local AI API...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Uri '%API_URL%/health' -TimeoutSec 2 ^| Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "Leo local AI API" /D "%PROJECT_DIR%" cmd /k "set OLLAMA_MODEL=qwen2.5:3b&& set ALLOWED_ORIGINS=https://ats-w.github.io,http://localhost:5173&& node local-ai\server.mjs"
  timeout /t 3 /nobreak >nul
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $h=Invoke-RestMethod -Uri '%API_URL%/health' -TimeoutSec 5; if ($h.ok -and $h.ollamaAvailable -and ([string]::IsNullOrWhiteSpace($env:PSK_DATA_PROXY_SECRET) -or $h.dataProxyAuthConfigured)) { exit 0 } else { exit 1 } } catch { exit 1 }"
if errorlevel 1 (echo [ERROR] Local AI API health check failed. Check its window.& pause& exit /b 1)

echo [4/4] Starting Cloudflare Quick Tunnel...
echo Copy the trycloudflare.com address from the next window.
echo Update the Worker's LOCAL_AI_ORIGIN when that address changes.
start "Leo Cloudflare Tunnel" cmd /k "cloudflared tunnel --url http://127.0.0.1:8788"

echo.
echo Local AI API: %API_URL%
echo Keep the Ollama, API and Tunnel windows open.
echo Never expose Ollama port 11434.
pause
endlocal

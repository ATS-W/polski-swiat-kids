# Windows automatic updates

The updater checks the trusted main branch of this repository every 30 minutes and at Windows sign-in. It runs under the current Windows user; administrator privileges are not required.

## One-time setup

1. Make sure the project folder is a clean Git checkout on the main branch.
2. Open the project folder in File Explorer.
3. Double-click INSTALL_AUTO_UPDATE.bat.
4. Keep the Windows user session signed in. The task can run while the PC is locked.

The installer registers a per-user Windows Task Scheduler task and performs the first update check.

## Safety behavior

- It accepts updates only from origin matching ATS-W/polski-swiat-kids and only from main.
- It refuses to update if the working tree contains modified or untracked files.
- It requires a fast-forward update; it never force-pushes or resets local work.
- It creates a Git bundle backup before applying an update.
- It installs dependencies with npm ci --ignore-scripts, then runs the production build.
- If installation or build fails, it resets to the previous commit, rebuilds, and attempts to restart the previous local API.
- It restarts the local Leo API only if it was already running.
- The API remains bound to 127.0.0.1; Ollama is not exposed to the internet.
- It does not update Cloudflare Tunnel settings or rotate gateway secrets.

## Requirements

- Windows PowerShell 5.1 or newer
- Git for Windows
- Node.js and npm
- A local clone of this repository on branch main
- For automatic API restart: AI_PROXY_SECRET must be stored as a persistent Windows User or Machine environment variable. The updater never writes the secret to a file or log.

If AI_PROXY_SECRET is currently set only in a terminal session, the scheduled task may not inherit it. In that case the updater will log the problem rather than silently restarting the API without authentication.

## Logs and backups

- Log: %LOCALAPPDATA%\PolskiSwiatKids\auto-update.log
- Git bundle backups: %LOCALAPPDATA%\PolskiSwiatKids\backups
- The updater keeps the five most recent bundles.

## Disable

Run REMOVE_AUTO_UPDATE.ps1 from the project folder. This removes only the scheduled task; it does not delete the project or backups.

## Manual update check

Run this in PowerShell:

    powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\Update-PolskiSwiat.ps1

If the updater detects local modifications or untracked files, review and commit or back them up yourself before trying again.

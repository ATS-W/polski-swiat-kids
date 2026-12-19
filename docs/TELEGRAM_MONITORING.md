# Telegram monitoring

Telegram monitoring runs locally on the Windows host. It is independent of the Leo tutor API and does not require a paid hosting service.

## Setup

1. In Telegram, create a bot with @BotFather.
2. Open the bot's private chat and press Start.
3. Pull the latest main branch on the Windows computer.
4. Run INSTALL_TELEGRAM_MONITORING.bat from the project folder.
5. Paste the bot token into the hidden secure prompt in PowerShell.

The setup script validates the token, discovers the private chat ID from the bot's updates, stores the token protected for the current Windows user under %LOCALAPPDATA%\PolskiSwiatKids, and sends a test message. The token is not committed to Git and must never be pasted into GitHub files or chat messages.

## Automatic rollout

When the existing auto-updater runs, it checks for the protected per-user Telegram configuration. If that configuration exists and the Telegram monitor task is missing or disabled, the updater installs the task and runs one initial report automatically. No bot token is requested again, and no manual installer launch is needed for an already-configured bot. If the Telegram configuration is absent, monitoring remains unconfigured and the normal setup steps above are still required.
## Monitoring

The PolskiSwiatKids-TelegramMonitor scheduled task runs at Windows sign-in and every five minutes. It checks:

- Ollama availability and the configured qwen2.5:3b model;
- authenticated local Leo API health;
- SQLite data API health;
- the saved Leo Quick Tunnel origin using the local proxy secret;
- GitHub Pages and the local production preview;
- the state of the existing project scheduled tasks.
The report also includes read-only deployment telemetry:

- local Git HEAD short SHA and the locally fetched origin/main short SHA;
- synchronization state: CURRENT, BEHIND, AHEAD, DIVERGED, WORKTREE_DIRTY or UNKNOWN;
- the updater scheduled task's last run time and exit result;
- the last updater-log timestamp, age, and recognized outcome (UPDATED old -> new, UP_TO_DATE, ERROR, or an unavailable state);
- updater-log freshness, marked stale when the log has not changed for more than 90 minutes.

The monitor does not run git fetch, change files, restart services, or execute the updater. The origin/main value reflects the tracking reference refreshed by the existing updater, which normally runs every 30 minutes. Therefore, a CURRENT result means the local checkout matches the most recently fetched origin/main; it is not an independent live query to GitHub. No credentials, environment-variable values, or raw updater log contents are sent in the status report.

The bot sends an initial report, a notification when any monitored status changes, and one daily report. Unchanged five-minute checks do not generate message spam. Telegram delivery failures do not stop Leo or the automatic updater.

## Local files

- Configuration: %LOCALAPPDATA%\PolskiSwiatKids\telegram-notifications.json
- Monitor state: %LOCALAPPDATA%\PolskiSwiatKids\telegram-monitor-state.json
- Monitor log: %LOCALAPPDATA%\PolskiSwiatKids\telegram-monitor.log

The bot token is protected with Windows DPAPI for the current user. Therefore the scheduled task must run as that same Windows user with an interactive logon, as installed by the setup script. Do not copy the protected configuration to another Windows account or computer.

The monitor is read-only: it reports service state but does not execute restart commands. Existing Leo connection manager and updater tasks remain responsible for recovery.

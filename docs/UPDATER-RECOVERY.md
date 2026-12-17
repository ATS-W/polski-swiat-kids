# Windows updater recovery

This is a one-time recovery path for a Windows computer whose scheduled updater is still running an older or incomplete local copy.

## What the bootstrap script changes

Run the PowerShell bootstrap script in a normal session under the same Windows account that runs the scheduled updater. Do not run it as Administrator unless the project folder itself requires that.

The script:
- downloads two files from a fixed, reviewed Git commit;
- verifies each file against its expected Git blob SHA-1 before writing;
- checks the existing updater lock so it will not overlap an active update;
- backs up both current files under the local application data folder for PolskiSwiatKids;
- replaces only tools/Update-PolskiSwiat.ps1 and tools/Telegram-Notifications.ps1;
- verifies both written files and restores the backups if replacement fails.

It does not run the updater, start or stop services, change Scheduled Tasks, alter environment variables, or touch the SQLite database or browser data.

## Running it once

After the recovery PR is merged, download tools/Bootstrap-Updater.ps1 from the repository and save it locally. Then run:

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\Downloads\Bootstrap-Updater.ps1" -ProjectRoot "$env:USERPROFILE\Documents\polski-swiat-kids"
~~~

Adjust the two paths only if the script was saved elsewhere or the project folder is different.

If the script says the updater lock is held, do not delete the lock file. Wait for the current scheduled cycle to finish and retry.

After a successful bootstrap, leave the existing scheduled task settings unchanged and wait for its next normal cycle. A failure should now attach auto-update-report.log to the configured Telegram chat, provided Telegram is reachable. The bootstrap log and timestamped backups remain on the Windows computer for recovery.

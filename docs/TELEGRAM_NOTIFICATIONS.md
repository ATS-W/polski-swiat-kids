# Telegram update notifications

Telegram notifications are optional. Automatic updates continue to work when Telegram is not configured or is temporarily unavailable.

## First-time setup on Windows

1. In Telegram, open **@BotFather**, create a bot with `/newbot`, and copy its token. Keep the token private.
2. Open the bot you created and press **Start** (or send `/start`) from your own private Telegram account.
3. On the Windows computer, open PowerShell in the project folder and run:

   ```powershell
   .\tools\Configure-TelegramNotifications.ps1
   ```

4. Paste the token into the secure prompt. The setup discovers the private chat ID from the bot's incoming `/start` message and sends a test notification.

The token is stored under `%LOCALAPPDATA%\PolskiSwiatKids\telegram-notifications.json` encrypted with Windows DPAPI for the current Windows user. The chat ID is stored alongside it. Neither value is written to Git, GitHub, app code, or logs. The scheduled updater runs as the same Windows user, which is required to decrypt the token.

## Notifications

- Successful update: includes the short old/new commit IDs.
- Update failure: reports that the updater failed and attempted its existing rollback.
- No updates: sent at most once per calendar day, avoiding a message every 30 minutes.
- Telegram unavailable: written to `auto-update.log`; it does not stop or roll back an app update.

The updater intentionally does not send a message for every routine check, to avoid excessive notifications.

## Disconnect

Delete `%LOCALAPPDATA%\PolskiSwiatKids\telegram-notifications.json`. This disables Telegram messages without affecting automatic updates.

Never paste the bot token into GitHub, an issue, a chat, a screenshot, or the project source.

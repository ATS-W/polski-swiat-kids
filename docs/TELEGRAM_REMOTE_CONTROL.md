# Telegram remote PC control — implementation plan

## Status

Design baseline only. This document does not enable remote control and does not execute commands. The bot must remain notification-only until the implementation, tests, and local configuration are reviewed and explicitly enabled.

## Goals

Allow the owner to request a small, auditable set of maintenance actions from Telegram while away from the Windows PC. The feature must be additive to the existing Telegram update notifications and must not interfere with the updater, Cloudflare Tunnel, child profiles, or learning progress.

## Initial command set

| Command | Behavior | Permission |
|---|---|---|
| `/help` | List supported commands | Authorized Telegram user |
| `/status` | Report allowlisted local service health and updater state | Authorized Telegram user |
| `/logs` | Return a bounded, redacted tail of the updater log | Authorized Telegram user |
| `/update` | Queue the existing updater; report result | Authorized Telegram user; confirmation required |
| `/restart_site` | Restart only the identified Polski Świat Vite Preview service | Authorized Telegram user; confirmation required |
| `/restart_ai` | Restart only the identified local Leo API service | Authorized Telegram user; confirmation required |

No arbitrary shell, PowerShell, filesystem path, process name, URL, or script arguments may be accepted from Telegram. No generic `/exec`, `/cmd`, or free-form command endpoint.

## Security requirements

1. **Identity allowlist:** accept commands only from an explicitly configured numeric Telegram user ID. Never authorize by display name, username, chat title, or message text.
2. **Private-chat scope:** reject group and channel updates. Bind authorization to the expected private chat and user ID.
3. **Secret handling:** reuse the existing protected bot-token storage; never put tokens, chat IDs, or credentials in source control, logs, command replies, or error messages.
4. **Opt-in:** remote control is disabled by default and requires an explicit local configuration switch. Existing notification behavior remains unchanged when disabled.
5. **Confirmation:** state-changing actions create a short-lived, single-use confirmation challenge. Confirmation must come from the same authorized user and private chat. Expired, replayed, or mismatched confirmations are rejected.
6. **Allowlisted actions:** each command maps to a fixed internal action. Never pass Telegram input to a shell, PowerShell, `eval`, command-line concatenation, or dynamic script path.
7. **Process ownership:** restart only the exact application service identified by its configured executable/command and expected local port. Never terminate arbitrary Node.js processes. Do not stop or modify Cloudflare Tunnel.
8. **Rate limits:** apply per-user and global limits; prevent overlapping update/restart jobs.
9. **Audit trail:** record timestamp, Telegram numeric user ID, action name, outcome, and correlation ID. Do not record message contents, secrets, or child learning data.
10. **Safe logs:** redact tokens, authorization headers, private paths where practical, and cap response size. Never send full environment variables or arbitrary files.
11. **Failure behavior:** fail closed if identity, service ownership, configuration, or confirmation cannot be verified. Report a concise error without exposing secrets.
12. **No remote desktop:** this feature is a maintenance command interface, not screen sharing, keylogging, file browsing, or interactive shell access.

## Implementation outline

- Inspect the existing Telegram notification module and updater lifecycle before editing production code.
- Extract a small command router with a strict command registry and dependency-injected action handlers.
- Add an authorization layer, private-chat validation, confirmation state with expiry, rate limiting, and structured audit logging.
- Implement read-only `/status` and redacted `/logs` first.
- Add `/update`, `/restart_site`, and `/restart_ai` only after service ownership checks and confirmation handling are covered by tests.
- Keep the notification-only path operational and preserve existing DPAPI secret storage.
- Add automated tests for unauthorized users, group chats, replayed/expired confirmations, rate limits, overlapping jobs, log redaction, and attempts to inject shell metacharacters or arbitrary arguments.
- Add a local setup guide that explains how to obtain the numeric Telegram user ID safely and enable the feature. Do not ask the user to paste bot tokens into chat or commit them.

## Acceptance criteria

- Feature is disabled by default; existing notifications still work.
- Only the configured numeric user ID in the configured private chat can use commands.
- Every state-changing command requires a fresh confirmation.
- No Telegram-provided text reaches a shell or dynamic process invocation.
- Only the three explicitly identified application services can be queried or restarted; Cloudflare Tunnel remains untouched.
- Status and logs are bounded and redacted.
- Audit events are written for accepted and rejected control attempts without storing secrets or child data.
- Tests cover authorization, confirmation, replay, rate limiting, service targeting, and redaction.
- Build, test suite, dependency audit, and CodeQL pass.

## Rollout

1. Merge the reviewed implementation while remote control remains disabled.
2. Configure the numeric owner ID locally on the Windows PC; never commit it.
3. Enable read-only commands and test from a private Telegram chat.
4. Enable state-changing commands only after read-only tests pass.
5. Expand the registry later with additional narrowly scoped actions; retain the same security controls.

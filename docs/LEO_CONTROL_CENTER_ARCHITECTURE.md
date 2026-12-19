# Leo Control Center — Architecture and Delivery Plan

Status: design proposal, based on repository audit at main commit 3f878a1.
Scope of this document: architecture and phased implementation plan only. It does not install an agent, change Windows tasks, deploy a Worker, or execute maintenance commands.

## 1. Existing architecture discovered

The repository already has several useful building blocks:

- `tools/Start-LeoConnectionManager.ps1` and `PolskiSwiatKids-Leo-ConnectionManager`: starts/checks Ollama, the loopback-only Leo API, the SQLite data API, and a Cloudflare Quick Tunnel; synchronizes Worker secret/origin. It runs at sign-in and every five minutes.
- `tools/Start-DataServer.ps1`: manages the SQLite API on `127.0.0.1:8789`, uses the shared updater lock, and verifies health after startup.
- `tools/Update-PolskiSwiat.ps1`: transactional updater with rollback and the same `%LOCALAPPDATA%\\PolskiSwiatKids\\update.lock` maintenance lock.
- `tools/Reset-Local-Data.ps1`: guarded, interactive destructive reset; it requires the exact phrase `RESET ALL LOCAL DATA`, acquires the updater lock, requires a backup-verified graceful shutdown, resets the SQLite data and verifies the new empty database.
- `tools/Start-TelegramMonitoring.ps1`: read-only monitor. It checks services, tasks, website and deployment telemetry; it does not restart services, run Git operations, or execute the updater.
- `cloudflare-worker/src/index.js`: production `leo-ai-gateway` for tutor and parent-data traffic. It is not currently a management command plane.
- Leo API, data API and Ollama bind to loopback addresses. The existing Worker is the public application gateway, not a general-purpose remote shell.

No remote command queue, Windows management agent, or authenticated management API was found in the repository tree.

## 2. Design goals and non-goals

Goals:

1. Allow an authorized administrator to request a small set of predefined maintenance operations while the home PC is online.
2. Keep all Windows services bound to loopback; the PC makes outbound HTTPS requests only.
3. Reuse existing scripts and health checks where safe, rather than duplicating service orchestration.
4. Preserve updater rollback, task registrations, current secrets and the existing Telegram monitor.
5. Make destructive operations explicit, auditable, time-limited and recoverable.
6. Report PC offline/unreachable distinctly from service unhealthy.

Non-goals:

- No arbitrary PowerShell, CMD, shell, Node, or executable command endpoint.
- No remote desktop, general file browser, secret retrieval, or arbitrary file upload/download.
- No exposing ports 8788, 8789, or 11434 to the LAN or internet.
- No Telegram chat commands in the first version.
- No automatic data deletion, credential rotation, or software installation without a separately approved workflow.

## 3. Proposed topology

```text
Administrator UI / authenticated operator
                 |
          HTTPS + admin auth
                 |
       Dedicated Control Plane
       (separate from leo-ai-gateway)
                 |
        Durable command queue
                 ^
                 | outbound HTTPS polling
                 |
        Windows Management Agent
        (current Windows user, least privilege)
                 |
      fixed local operation handlers
       /          |           \
  diagnostics   backup     reset workflow
       |          |           |
  existing local services and guarded scripts
```

Use a dedicated Cloudflare Worker and durable storage for management traffic. Do not add management routes to the public child tutor/data gateway in the first iteration. Evaluate Cloudflare D1 or another low-cost durable queue after validating account limits, retention and backup requirements. The design must not depend on a temporary Quick Tunnel URL for the agent's control connection.

The Windows Agent polls the control plane over HTTPS. No inbound listener is required on the home PC. The agent should be a separate scheduled task and must not take over the responsibilities of the Leo Connection Manager.

## 4. Authentication and command integrity

Use credentials dedicated to management; never reuse `AI_PROXY_SECRET`, `PSK_DATA_PROXY_SECRET`, `LOCAL_AI_SECRET`, the child access code, or parent login credentials.

Proposed controls:

- One-time device enrollment initiated locally on the Windows PC.
- Per-device random credential stored using Windows DPAPI for the current Windows user.
- Agent authenticates each poll and result submission.
- Signed command envelope with command ID, device ID, operation, constrained parameters, issue time, expiry, nonce and idempotency key.
- HMAC verification, strict timestamp window, one-time nonce tracking and replay rejection.
- Short command expiry; expired commands are never executed after a PC reconnects.
- Separate administrator authentication at the control plane. The public GitHub Pages application must never contain an admin credential.
- Redact credentials, tokens, setup codes, child data and raw environment variables from all logs.

The agent must fail closed if authentication, signature, device identity, expiry, nonce or command schema validation fails.

## 5. Initial command allowlist

Read-only first:

- `health.snapshot`: service health, process/task state and safe version metadata.
- `diagnostics.collect`: bounded diagnostic bundle with explicit secret and personal-data redaction.
- `update.status`: local revision, last updater result and timestamp; no fetch or update.
- `backup.verify`: verify the latest existing SQLite backup and report integrity.

Controlled maintenance after the read-only stage is proven:

- `service.restart_named`: restart only a fixed enumerated service through a dedicated handler; no caller-supplied executable, path or arguments.
- `backup.create`: request a verified SQLite backup through the data service's existing backup lifecycle.
- `data.reset.prepare`: return a preview of exactly which server-side records and backup files would be removed, without changing anything.
- `data.reset.execute`: accept only a separately confirmed, short-lived reset authorization, acquire the existing updater lock, require a verified backup and graceful shutdown, invoke the existing reset implementation through a reviewed non-interactive wrapper, then verify the empty database and fresh baseline backup.

The existing reset script currently requires an interactive console confirmation. Do not weaken or bypass that safeguard. If remote reset is implemented, add a separate wrapper with an explicit one-time confirmation token issued only after the administrator reviews the preview. The token must be scoped to one device, one operation and one short expiry. The wrapper must preserve backup, lock, shutdown and post-reset integrity checks.

Never implement a generic `run`, `powershell`, `exec`, `script`, or arbitrary path operation.

## 6. Destructive-operation protocol

For reset and any future destructive operation:

1. Administrator requests a preview.
2. Agent reports target device, current state, affected data categories, backup status and expected consequences.
3. Control plane records the preview and a unique operation ID.
4. Administrator explicitly confirms the exact operation in the authenticated control UI.
5. Control plane issues a one-use, short-lived authorization bound to the preview hash, device ID and operation ID.
6. Agent revalidates the authorization and local preconditions.
7. Agent acquires the existing updater lock; if unavailable, it refuses.
8. Agent requires a verified backup and safe shutdown.
9. Agent executes only the fixed handler.
10. Agent performs post-operation health/integrity checks and returns a redacted audit result.

A timeout, lost connection, expired command or uncertain result must never trigger automatic retries for a destructive action. The operator must first request a fresh status/verification.

For the current requested clean test environment, server-side SQLite reset and browser-origin storage cleanup are separate operations. The browser cannot be forcibly cleared while it is closed. A browser cleanup request can be delivered on the next app launch, where the app clears only its own origin storage and acknowledges completion.

## 7. Windows Agent lifecycle

- Install as a separate per-user scheduled task, following the existing project task conventions.
- Run at sign-in and periodically with `MultipleInstances IgnoreNew`.
- Use a bounded execution time and a single-instance lock.
- Do not modify or replace AutoUpdate, Leo Connection Manager, DataServer or Telegram Monitor tasks.
- Do not run with elevated administrator privileges unless a specifically justified operation requires it.
- Store only the management device credential via DPAPI; do not persist command secrets in plaintext.
- Keep a local append-only operation log with rotation and redaction.
- On PC sleep/offline, leave commands queued only until their expiry. Report the device as offline; never execute stale commands on wake.

## 8. Browser storage reset

A remote server cannot directly clear localStorage, IndexedDB, Cache Storage, cookies or service-worker registrations in a user's browser.

Proposed app-side mechanism:

- Each browser installation receives a non-secret device registration ID.
- On app startup, the app checks an authenticated reset marker for that device.
- A reset marker identifies exact storage categories and a version/operation ID.
- The app clears only the Leo’s Language World origin data specified by the marker, reinitializes required defaults, then acknowledges.
- Parent sessions may be invalidated if cookies or auth storage are included; this must be explicit in the preview.
- No cross-origin browser storage is touched.
- If the browser never opens again, its cleanup remains pending and is reported as unconfirmed.

## 9. Audit trail and notifications

Record command ID, device ID, requested operation, requester identity, creation/expiry/confirmation/execution timestamps, result state, redacted output summary and verification outcome.

Use Telegram as a notification channel only in the initial release. Send state changes and completion/failure summaries; do not accept command text from Telegram.

## 10. Delivery phases and acceptance criteria

### Phase 0 — Repository audit (current)

- Map current scripts, scheduled tasks, service endpoints, authentication and shared locks.
- Identify existing operations that can be safely reused.
- No runtime or production changes.

### Phase 1 — Threat model and control-plane contract

- Document command schema, device enrollment, authentication, replay protection, expiry, idempotency, audit events and data retention.
- Define explicit administrator authentication and recovery procedure.
- Security review before any agent can execute commands.

### Phase 2 — Read-only control plane and agent

- Device enrollment and heartbeat.
- Read-only health snapshot, diagnostics and update status.
- Offline/online state and expiring queue.
- Automated tests for invalid signatures, replay, expired commands, wrong device, malformed payload and secret redaction.
- No restart or reset capability.

### Phase 3 — Safe maintenance

- Add named restart and verified backup handlers.
- Prove lock contention, backup failure, service shutdown failure, agent interruption and rollback behavior.
- Keep reset disabled.

### Phase 4 — Two-step reset

- Preview and one-time confirmation flow.
- Test against disposable SQLite fixtures in CI.
- Verify backup retention policy and baseline backup.
- Require explicit operator approval before production reset.

### Phase 5 — Browser cleanup and operations dashboard

- Per-browser reset marker and acknowledgement.
- Dashboard for PC availability, service health, command history and pending browser cleanup.
- Telegram notifications only.

### Phase 6 — Product roadmap

After operations are reliable, prioritize family account experience, independent Polish/English progress, curriculum coverage, Leo's language-specific teaching and voice behavior, parent progress reports, child-safe media, games/achievements and PWA/Android packaging.

## 11. Audit findings and open decisions

Confirmed from repository source:

- The production Worker is `cloudflare-worker/src/index.js`, named `leo-ai-gateway`.
- The Worker currently routes tutor and parent-data traffic only; it is not a management queue.
- Local Leo API, SQLite data API and Ollama use loopback addresses.
- The data API already has a backup-verified `POST /admin/shutdown` operation protected by its data-proxy secret.
- The updater and data-server startup/reset workflows coordinate through `%LOCALAPPDATA%\\PolskiSwiatKids\\update.lock`.
- The reset script is manual and interactive; it is not called by normal startup or updater.
- Telegram monitoring is read-only.
- No management agent, command queue or remote control endpoint exists in the current repository tree.

Decisions to validate before implementation:

1. Whether the control plane can use Cloudflare D1 under the desired free-cost constraint, including account-specific limits and operational recovery.
2. Whether the admin UI should use Cloudflare Access or a separate strong login with MFA.
3. Whether a separate Worker is sufficient isolation or a separate Cloudflare account/project is warranted.
4. The exact data retention period for command and audit records.
5. Whether remote reset should include only server SQLite data or also request per-browser origin storage cleanup.

## 12. Safety boundary

This document is a design only. It does not authorize or perform a local database reset, browser storage deletion, secret rotation, service restart, scheduled-task change, Worker deployment or production merge. Each such operation requires its own reviewed implementation and explicit approval.

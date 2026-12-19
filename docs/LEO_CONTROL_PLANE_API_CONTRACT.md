# Leo Control Plane API Contract

Status: Phase 1 contract proposal, stacked on `feature/leo-control-center-design`.
This contract is for the first read-only agent release. It does not enable service restarts, backup creation, database reset, arbitrary commands, or production deployment.

## 1. Trust boundaries

- **Administrator:** authenticated through Cloudflare Access. The admin interface is not the public child-facing application.
- **Control Plane Worker:** a dedicated Worker, separate from `leo-ai-gateway`.
- **Durable store:** Cloudflare D1 (proposed) stores device public keys, pairing state, commands and audit events. The implementation must confirm account limits and retention/cost before production binding.
- **Windows Agent:** makes outbound HTTPS requests only. No inbound listener and no port forwarding.
- **Local services:** accessed only through loopback and existing local health/diagnostic interfaces.

The control plane must not proxy arbitrary URLs or requests to local services.

## 2. Device enrollment

Use an asymmetric device identity rather than a reusable shared fleet secret.

1. The Windows Agent generates a P-256 ECDSA key pair locally.
2. The private key is protected with Windows DPAPI for the dedicated agent account and never leaves the PC.
3. The agent submits its public JWK and device metadata to `POST /v1/agent/enroll`.
4. The Worker creates a pending device record and a cryptographically random, single-use pairing code with a short expiry (10 minutes).
5. The code is shown only in the local agent setup output. It is not written to logs.
6. The administrator signs in through Cloudflare Access and enters the pairing code in the management UI.
7. The Worker validates the code, binds the pending public key to the approved device record, consumes the code and writes an audit event.
8. The agent polls for enrollment approval and then uses its private key to sign all subsequent requests.

Pairing codes must have high entropy, rate limits, one-time consumption, a strict expiry and no user-identifying information. The control plane must never accept a public key replacement through an ordinary heartbeat. Key rotation is a separate, authenticated operation requiring the old key or a locally confirmed re-enrollment flow.

## 3. Request authentication

Every agent request is signed using ECDSA P-256 / SHA-256. Canonical signing input:

```text
v1
{HTTP_METHOD}
{PATH_AND_QUERY}
{UNIX_TIMESTAMP}
{NONCE}
{SHA256_HEX_OF_RAW_BODY}
```

Required headers:

- `X-Leo-Device-Id`
- `X-Leo-Timestamp`
- `X-Leo-Nonce` (at least 128 bits of randomness, base64url)
- `X-Leo-Signature` (base64url ECDSA signature)

Validation requirements:

- Device exists, is approved and is not revoked.
- Signature verifies against the stored public key.
- Timestamp is within a narrow window (target: ±90 seconds).
- Nonce has not been used for that device.
- Nonce is recorded atomically with the request acceptance.
- Request body and path match the signed bytes exactly.
- Request size, JSON depth and schema are bounded.

Reject invalid requests without disclosing whether a device ID, pairing code or signature was the failing factor. The agent must not fall back to unsigned requests.

## 4. Administrator authentication

All `/v1/admin/*` routes require a valid Cloudflare Access JWT.

The Worker must validate:

- JWT signature using the Access issuer's published JWKS;
- exact issuer and audience;
- expiry and not-before claims;
- allowed email/identity policy configured server-side.

Do not trust an email, role, or admin flag supplied in request JSON or browser storage. CORS is not authentication. The public GitHub Pages app must never contain a Cloudflare Access service token or management credential.

The first release has no Telegram command interface. Telegram remains notifications-only.

## 5. HTTP endpoints

### Agent endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/agent/enroll` | Submit a new device public key and request pairing |
| GET | `/v1/agent/enrollment` | Check whether the pending device has been approved |
| POST | `/v1/agent/heartbeat` | Report agent version, safe health summary and timestamp |
| GET | `/v1/agent/commands` | Claim the next eligible read-only command |
| POST | `/v1/agent/commands/{id}/result` | Submit a bounded result for a claimed command |

Every endpoint requires the signed-device authentication scheme except the initial enrollment request. Enrollment is constrained by strict rate limits, short-lived pairing codes and an administrator approval step.

### Administrator endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/admin/devices` | List devices and their last heartbeat |
| POST | `/v1/admin/devices/{id}/revoke` | Revoke a device |
| GET | `/v1/admin/commands` | List command history and status |
| POST | `/v1/admin/devices/{id}/commands` | Enqueue an allowlisted read-only command |
| GET | `/v1/admin/audit` | Read redacted audit events |

Admin routes require Cloudflare Access JWT validation. Device revocation takes effect on the next request and invalidates outstanding commands.

## 6. Command envelope

The server issues commands with this logical shape:

```json
{
  "id": "server-generated-uuid",
  "deviceId": "server-generated-device-id",
  "type": "health.snapshot",
  "schemaVersion": 1,
  "parameters": {},
  "issuedAt": "ISO-8601",
  "expiresAt": "ISO-8601",
  "idempotencyKey": "server-generated-random-value"
}
```

The agent accepts only exact command types and parameter schemas compiled into the agent. Unknown fields, command types, oversized values and stale commands are rejected. The agent does not interpret command strings as code.

### Initial allowlist — read-only only

- `health.snapshot`
- `diagnostics.collect` (bounded and redacted)
- `update.status`
- `backup.verify`

No restart, update, backup creation, reset, file transfer, arbitrary path, shell or PowerShell operation is included in this contract.

## 7. Command lifecycle

States:

```text
queued -> claimed -> succeeded
                   -> failed
                   -> expired
                   -> rejected
```

- Commands are bound to one device.
- A claim has a short lease. A lease expiry may return a read-only command to the queue only if it has not expired.
- Results are idempotent by command ID and idempotency key.
- A result cannot change a terminal command state.
- Expired commands are never executed after reconnect.
- Device revocation expires queued and claimed commands.
- Agent and Worker both enforce command expiry.
- A destructive command type is rejected by schema and allowlist, not merely hidden in the UI.

## 8. D1 data model proposal

Tables:

- `devices`: device ID, display label, public JWK, key thumbprint, status, agent version, created/approved/revoked timestamps, last heartbeat.
- `pairings`: pairing ID, device ID, hashed one-time code, expiry, consumed timestamp, attempt counter.
- `commands`: command ID, device ID, type, schema version, bounded JSON parameters, idempotency key, state, created/issued/expiry/claim/finish timestamps, redacted result summary.
- `command_events`: append-only audit events with actor, operation, timestamps and redacted metadata.
- `request_nonces`: device ID, nonce hash, expiry; unique composite key to reject replay.

Use foreign keys and unique constraints. Queue claim and nonce consumption must use atomic SQL transactions/conditional updates. Add indexes for device/status/expiry queries. Never store private keys, raw pairing codes, session cookies or proxy secrets.

Retention proposal: command payload/results 30 days; audit events 90 days; expired nonces pruned after their validity window. Confirm retention against account and legal requirements before deployment.

## 9. Agent response limits

- Heartbeat interval target: 60 seconds with jitter.
- Command poll target: 30 seconds with jitter; long-polling is not required initially.
- Agent request timeout: bounded (10–15 seconds).
- Command execution timeout: per-operation fixed maximum, never supplied by the caller.
- Diagnostic output: bounded (target 64 KiB), redacted, no raw environment, no database rows, no child names, no account identifiers, no tokens or setup codes.
- If the PC is offline, report it as offline. Do not treat missing heartbeat as proof of a service failure.
- If the agent clock is invalid, fail closed and report a local clock diagnostic.

## 10. Read-only command semantics

### `health.snapshot`

Return only named status booleans and safe metadata for the known services/tasks. Do not return environment variables, process command lines, user profile paths, account names or secret-bearing configuration.

### `diagnostics.collect`

Return a fixed diagnostic schema with redaction performed before serialization. No arbitrary file collection. The list of allowed diagnostic fields is part of the agent code and covered by tests.

### `update.status`

Return current installed revision and last known updater outcome from an explicitly safe status source. Do not fetch, pull, install or roll back.

### `backup.verify`

Verify the latest known SQLite backup using the existing integrity-checking flow. Do not create, delete, rename or prune backups in Phase 2.

## 11. Threat model and required tests

Threats:

- stolen or guessed pairing code;
- replayed signed request;
- revoked or unknown device;
- command substitution or cross-device delivery;
- stale command execution after PC sleep;
- malicious or malformed command payload;
- forged admin identity;
- diagnostic data leaking secrets or child information;
- concurrent poll/claim race;
- duplicate result submission;
- Worker/D1 outage or partial failure.

Required automated tests:

1. Valid device signature accepted.
2. Wrong key, changed body, changed path or changed method rejected.
3. Expired/future timestamp rejected.
4. Reused nonce rejected atomically.
5. Pairing code expires, is single-use and is rate-limited.
6. Unapproved/revoked device rejected.
7. Admin routes reject missing, wrong-audience, wrong-issuer and expired Access JWT.
8. Command cannot be claimed by a different device.
9. Unknown command, extra parameter and malformed JSON rejected.
10. Expired command never executes after reconnect.
11. Duplicate result is idempotent; terminal state cannot be overwritten.
12. Diagnostics contain no test secret, child name, owner setup code or environment variable.
13. Queue/heartbeat behavior is bounded under D1 errors and concurrent polls.

## 12. Phase 2 acceptance criteria

- Agent enrollment requires explicit adult approval.
- Device private key never leaves the home PC.
- All post-enrollment agent requests are signed and replay-protected.
- Admin operations require Cloudflare Access.
- Agent makes outbound HTTPS requests only.
- First release can run only the four read-only operations listed above.
- No production Worker deployment until tests, threat review, D1 limits, backup/retention and operator recovery are documented.
- No reset or browser cleanup is enabled by the Phase 2 agent.

## 13. Explicitly deferred

The following require a later, separate contract and explicit approval:

- named service restart;
- backup creation;
- software update execution;
- server-side SQLite reset;
- browser-origin storage cleanup marker;
- secret rotation;
- Telegram command execution.

This contract does not authorize or perform any of those operations.

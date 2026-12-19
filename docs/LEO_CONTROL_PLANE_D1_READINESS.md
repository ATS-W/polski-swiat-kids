# Leo Control Plane — D1 Readiness Decision

Status: implementation gate; documentation only.
Related contracts:
- `docs/LEO_CONTROL_CENTER_ARCHITECTURE.md`
- `docs/LEO_CONTROL_PLANE_API_CONTRACT.md`

## Decision

D1 is a suitable candidate for the first single-device Control Plane queue, provided the account-level limits and access configuration are verified before creating a production database. The first implementation must remain small, bounded, and read-only.

No database, Worker, binding, secret, Access application, or Windows Agent is created or deployed by this document.

## Current published limits to design against

Cloudflare's published D1 documentation currently lists:

| Metric | Workers Free | Workers Paid |
|---|---:|---:|
| Rows read | 5 million/day | 25 billion/month included |
| Rows written | 100,000/day | 50 million/month included |
| Account storage | 5 GB total | 5 GB included |
| Maximum database size | 500 MB | 10 GB |
| Databases | 10 | 100,000 included |
| Time Travel | 7 days | 30 days |

Free-tier daily read/write quotas are enforced: requests can fail until the UTC daily reset after a quota is exceeded. D1 storage is not billed until the included storage allowance is exceeded on Paid; query usage is metered as documented by Cloudflare.

References (re-check before provisioning):
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/

## Workload estimate

Initial deployment is intended for one home Windows Agent, one administrator, low-frequency heartbeats, and occasional diagnostic commands. The API contract targets a 60-second heartbeat and 30-second command poll with jitter.

At one device, this workload should be comfortably below the published Free daily quotas if each heartbeat/poll uses indexed point lookups and writes only one bounded event when state changes. Avoid writing an audit row for every unchanged heartbeat; update the device's last-seen fields and sample operational telemetry separately if needed.

This is a workload estimate, not a guarantee of the user's account quota or billing status.

## D1 operational constraints

- Each individual D1 database is single-threaded; concurrent queries queue and may return an overload error.
- Keep transactions short. Use prepared statements and indexes for all device/status/expiry lookups.
- Use `D1Database.batch()` for logically atomic multi-statement operations; Cloudflare executes a batch in order as one transaction.
- Bound result and diagnostic payload sizes. Never store raw diagnostic dumps.
- Keep nonce insertion and command claiming atomic; use unique constraints and conditional updates to prevent replay and double-claim.
- Treat D1 unavailability as a closed state: the Worker must not issue commands or accept unauthenticated fallback behavior.
- Do not depend on a single-threaded queue for high-throughput workloads; revisit architecture if device count or command volume grows.

References:
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/d1/worker-api/d1-database/

## Proposed minimal schema

The first migration should create only these tables:

1. `devices`: server-generated ID, public JWK, key thumbprint, approval/revocation state, agent version, created/approved/revoked/last-seen timestamps.
2. `pairings`: device ID, hash of one-time pairing code, expiry, consumed timestamp, attempt counter. Never persist the raw pairing code.
3. `commands`: device ID, exact allowlisted command type, schema version, bounded JSON parameters, idempotency key, lifecycle state, issued/expiry/claim/finish timestamps, redacted result summary.
4. `command_events`: append-only administrative and lifecycle audit events with redacted metadata.
5. `request_nonces`: device ID, nonce hash, expiry; unique composite key to reject replay.

Required indexes:
- `devices(status, last_seen_at)`
- `pairings(device_id, expires_at)`
- unique `pairings(code_hash)`
- `commands(device_id, state, expires_at, created_at)`
- unique `commands(idempotency_key)`
- `command_events(created_at)`
- unique `request_nonces(device_id, nonce_hash)`
- `request_nonces(expires_at)`

Foreign keys should be enabled and all IDs generated server-side. SQL migrations must be versioned and tested locally before any remote binding exists.

## Access and authentication decision

Protect the dedicated Control Plane Worker with Cloudflare Access. The admin interface must be separate from the public child-facing GitHub Pages app. The Worker must validate the Access identity using the documented Worker integration or validate the `Cf-Access-Jwt-Assertion` signature, issuer, audience, and time claims. Merely checking that a header exists is not authentication.

References:
- https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/

Agent authentication remains independent: P-256 device key, DPAPI-protected private key on Windows, signed requests, timestamp, nonce, body hash, and explicit adult approval. Do not reuse the existing Leo AI proxy secret.

## Provisioning gate — must be checked in the Cloudflare account

Before creating a D1 database or deploying anything, an adult account owner must verify:

- Workers plan and D1 usage page show the expected Free/Paid limits.
- Current daily rows read/written and account storage are comfortably below quota.
- The account has room for another database.
- Time Travel retention and backup/export recovery are understood.
- Cloudflare Access / Zero Trust is available and can protect the dedicated Worker.
- No unexpected billing method, paid upgrade, or resource creation is triggered.

If the account dashboard differs from published documentation, stop and update this decision record. Do not create a Paid resource or upgrade a plan automatically.

## Implementation sequence

1. Add and test the D1 SQL migration locally (no remote database).
2. Implement pure validation and command-state modules with unit tests.
3. Implement a dedicated Worker with no binding required for local tests.
4. Add D1 repository operations with prepared statements, bounded queries, and atomic claim/nonce behavior.
5. Security-test Access enforcement, device signatures, replay rejection, pairing expiry, revocation, and redaction.
6. Only after review, ask for separate approval to provision a non-production D1 database and configure Access.
7. Production deployment and Windows Agent installation require separate explicit approval.

## Explicit non-goals

This phase does not implement service restarts, software updates, backup creation, database reset, browser storage cleanup, arbitrary file access, shell/PowerShell execution, Telegram commands, or child-data access. No local machine or local database action is authorized by this document.

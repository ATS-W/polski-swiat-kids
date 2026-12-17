# Windows data server — implementation plan

## Current repository audit

Audited from `main` at commit `797813690d522f37c033dc8264cbe4467bd73ab7`.

- Learning state is read and written through the synchronous `profileStorage` wrapper over browser `localStorage`. This is persistent browser storage, not the Service Worker HTTP cache.
- `src/child-profiles.js` scopes 26 keys to a child profile. Three other persisted keys in `src/main.js` are device/application preferences rather than child progress: `psk-lang`, `psk-video-language`, and `psk-videos`.
- The parent PIN is a salted PBKDF2 hash stored locally. It is a device-level screen lock, not a parent account and not server authentication. It must not be treated as a transferable account credential.
- The Leo access code is also device-local and must not be copied into child progress or uploaded to the data database.
- Legacy progress is copied to the first child profile by `migrateLegacyProgress`; the original keys are retained. The server migration must preserve this non-destructive behavior.
- The app reads progress synchronously during startup and throughout gameplay. Replacing `profileStorage` directly with asynchronous network calls would break initialization and many reward/lesson handlers.
- The current Vite project is configured for Node 20.19+ or 22.12+ by its locked Vite toolchain. Node's built-in SQLite is available without the `--experimental-sqlite` flag from Node 22.13, but remains experimental on the Node 22 line; it reaches release-candidate status in Node 24.15+ and 25.7+. This foundation targets Node 22.13+ and must be treated as an experimental runtime dependency until the deployment runtime is verified. The Windows updater's generic “Node 20 or newer” check is therefore too broad and must be corrected before activating the data service.
- The existing Leo API is loopback-only on port 8788. Keep it intact as the gateway and run a separate persistence API on loopback port 8789. The persistence service must never bind to `0.0.0.0`.
- The existing auto-updater has a transactional Git/dependency/build rollback. Any new service must be added to its stop/start/health/rollback lifecycle without changing the existing Watchdog task or its hidden logon launch.

## Target architecture

1. **Windows host:** Node.js data API on `127.0.0.1:8789`; SQLite database and backups under `%LOCALAPPDATA%\\PolskiSwiatKids\\data`, outside the Git working tree.
2. **Gateway:** reuse the already configured Cloudflare Worker → existing loopback Leo API tunnel. The Worker authenticates to the Leo API; the Leo API proxies only the `/api/data/*` route to the separate data service using a second local-only secret. This avoids introducing a second Quick Tunnel URL or exposing SQLite/API ports directly.
3. **Parent accounts:** server-side password hashing with scrypt; opaque, hashed, expiring sessions; rate limits; first-account registration; one-time, expiring invitations for additional guardians. The existing six-digit parent PIN remains only a local screen lock.
4. **Child profiles:** server records are owned by a parent account. A second adult may be linked as guardian through a single-use invitation. Store only a short child nickname; no child email, address, school, phone, photo, or location.
5. **Progress:** keep the existing synchronous local storage as the immediate offline cache. Add an asynchronous sync queue and server snapshots/revisions. Never use blind last-write-wins for XP, stars, lesson completion, or statistics. Sync requests need idempotency IDs and explicit conflict handling.
6. **Migration:** show the parent which local profiles and keys will be imported; back up/export the local payload; upload transactionally; verify counts and a round-trip read; only then mark the profile as synced. Do not clear local keys during import or on a failed upload.
7. **Backups:** use SQLite-consistent snapshots (not a raw copy of a live WAL database), run integrity checks, retain multiple dated backups, and document a tested restore procedure.
8. **Offline behavior:** if the Windows PC or tunnel is unavailable, the app continues using its local cache and queues changes. It must clearly show pending synchronization and retry when connectivity returns.

## Rollout and safety gates

- Implement and test the isolated SQLite API first.
- Add the authenticated gateway proxy and Windows service lifecycle next. The updater must stop/restart the new service safely and roll back source/build changes without touching the database files.
- Add parent account screens and server-backed child profile management.
- Add non-destructive local import, background sync, revision conflict handling, and offline queue.
- Verify backup creation, integrity checking, retention, and restore before switching the server to the authoritative copy.
- Keep the existing local data untouched until a parent explicitly confirms that server data matches the local export.

## Explicit non-goals

- Do not use Supabase as the primary database.
- Do not store passwords, session secrets, or server secrets in Vite variables, browser storage, or Git.
- Do not move the Leo AI model or Ollama database into the learning-progress database.
- Do not change the existing Watchdog scheduled task or its launch mode.

# Windows data service — implementation record and recovery requirements

This document supersedes the earlier implementation plan. The SQLite service, parent accounts, child guardianship, progress revisions, backups and gateway proxy are now present in the repository.

## Implemented architecture

- The data API is a separate Node.js service bound to `127.0.0.1:8789`.
- SQLite data and backups live outside the Git working tree under `%LOCALAPPDATA%\\PolskiSwiatKids\\data`.
- The Leo API on `127.0.0.1:8788` proxies a fixed allowlist of parent-data routes to the SQLite service.
- The gateway uses a separate data-proxy secret. Neither local API nor Ollama should bind to `0.0.0.0`.
- Parent passwords are hashed with scrypt; sessions are opaque, hashed, expiring tokens.
- Child profiles are linked to parent accounts. Additional guardians use single-use invitations and restricted permissions.
- Progress is revisioned, idempotent and conflict-aware. The browser retains its local cache for offline operation.
- SQLite backups are created using `VACUUM INTO`, integrity-checked and retained with a bounded policy.

## Validation

The automated suite covers registration, owner setup, invitations, access control, progress revisions, duplicate operations, conflicts, backup integrity and shutdown behavior.

The backup test also performs a restore drill: it copies a generated snapshot into a separate temporary SQLite database, opens that database, runs an integrity check and verifies that the expected progress record is readable. This is a test of backup recoverability, not a substitute for periodic recovery checks on the actual Windows host.

## Windows operational checks still required

Repository code cannot establish whether the local Windows services or scheduled tasks are installed and healthy. After code changes are merged, verify on the host:

1. Leo API health at `http://127.0.0.1:8788/health`.
2. Data API health at `http://127.0.0.1:8789/health`.
3. Both APIs remain loopback-only.
4. The data service's scheduled startup/recovery and updater lifecycle are functioning.
5. A recent backup exists under `%LOCALAPPDATA%\\PolskiSwiatKids\\data\\backups`.
6. A manual restore drill succeeds without replacing the live database.

## Safety constraints

- Do not store database files, backups, owner setup codes, session secrets or proxy secrets in Git.
- Do not expose port 8789, port 8788 or Ollama port 11434 directly to the internet.
- Do not delete the browser cache as part of synchronization or migration.
- Never use blind last-write-wins for XP, stars, lesson completion or statistics.
- Keep Polish and English progress isolated.
- A failed upload or restore must not delete or overwrite the last known-good local data.

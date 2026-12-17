# Parent accounts, child profiles and progress synchronization

## Product and privacy rules

- A child profile is managed by adults; it is not a login account.
- Each child has one owner parent and may have invited guardian accounts.
- A parent may manage multiple child profiles.
- Collect only a first name or short nickname. Do not collect a child's email, address, school, phone number, photos, or precise location.
- The child-facing interface is designed around listening, pictures, choices, and voice interaction. Free-form text entry is not required in the child-facing Leo companion.

## Active architecture

The selected storage is a Windows-hosted SQLite service, not Supabase.

1. The data service listens only on `127.0.0.1:8789`.
2. The local AI gateway listens on `127.0.0.1:8788` and proxies only allowlisted data routes.
3. The Cloudflare Worker forwards public `/api/data/*` requests to the local AI gateway.
4. The Worker secret and data-proxy secret remain on the server. They are never placed in browser code.
5. The SQLite database is stored under `%LOCALAPPDATA%\\PolskiSwiatKids\\data\\progress.sqlite`; integrity-checked backups are stored in the adjacent `backups` directory.

Do not expose SQLite, the data service port, or Ollama's port to the public internet.

## First-owner bootstrap

The first account is not created by an open registration race.

- When the database contains no parent accounts, the data service creates a cryptographically random one-time code in `%LOCALAPPDATA%\\PolskiSwiatKids\\data\\owner-setup-code.txt`.
- The browser registration form asks the adult to enter this code. It is not fetched by the website.
- The server stores only the SHA-256 hash in SQLite and validates/consumes the code inside the same transaction that creates the first parent.
- After successful registration, the local code file is deleted. If the service restarts while the database is still empty and the file is missing, it creates a replacement code.
- Once an owner exists, all further parent registrations require a valid, unexpired, single-use invitation.

The code must be read locally on the Windows PC and entered only into the HTTPS parent registration form. Never paste it into chat, GitHub, Telegram, or a public issue.

## Parent roles and invitations

- The first parent is the owner.
- The owner can create child profiles, rename/delete them, and issue invitations.
- A second adult registers with the one-time invitation token and becomes a guardian.
- Guardians can access linked progress but cannot rename/delete the child profile or create invitations.
- Invitation tokens are random, single-use, time-limited, and stored as SHA-256 hashes.

## Progress synchronization

The browser stores child progress under a profile-specific prefix. The server accepts only the allowlisted keys in `src/child-profiles.js` and validates the snapshot size.

- A parent signs in, then links the active local child profile to a server child profile or creates the server profile.
- The first sync merges existing local and server snapshots; it does not blindly overwrite either side.
- Sync runs after profile-scoped progress changes, after linking, when the app opens, and when connectivity returns.
- Offline progress remains in localStorage and is retried on reconnect/reopen.
- The API uses a monotonically increasing revision and operation IDs. A stale write receives HTTP 409; the client fetches the latest revision, merges again, and retries.
- Monotonic totals use the maximum value, completed-item arrays are unioned, nested statistics are merged recursively, and date fields keep the latest date. For other simultaneous scalar-state conflicts, the active device's value is retained.
- Each browser/device keeps its own authenticated session in sessionStorage. Each device must sign in and link the appropriate local profile.

The sync layer never uploads parent PINs, Leo access codes, session tokens, or arbitrary localStorage entries. Only `CHILD_DATA_KEYS` are eligible.

## Backups and recovery

The data service creates SQLite backups and verifies them with `PRAGMA integrity_check`. Keep the backup directory with the database when moving or restoring the service. A database restore should be performed only after stopping the data service and preserving a copy of the current data directory.

## Legacy data

Existing browser progress is not deleted during account setup. It is uploaded only after an adult explicitly links a local profile to a server profile. If no server account is configured or the service is offline, the app continues using local progress.

The older Supabase migration in `supabase/migrations/` is historical and is not the active data architecture.

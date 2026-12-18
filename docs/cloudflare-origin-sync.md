# Automatic Cloudflare Quick Tunnel origin sync

The Windows host writes the current Leo API tunnel origin to:
%LOCALAPPDATA%\PolskiSwiatKids\leo-tunnel-url.txt.

Run the script once with `-Configure` to save the Cloudflare Account ID, Worker script name, and a dedicated API token. The token must be scoped to the account and have Workers Scripts Write permission. It is stored using Windows DPAPI for the current Windows user; it is never committed, printed, or logged.

Then run with `-InstallTask`. A separate hidden scheduled task checks the Leo API health endpoint and synchronizes the Worker `LOCAL_AI_ORIGIN` binding when the tunnel address changes. It does not modify the existing Watchdog or AutoUpdate tasks.

The updater validates that the URL is an HTTPS `*.trycloudflare.com` origin and that Leo reports a healthy model, Ollama connection, API proxy authentication, and data proxy authentication before contacting Cloudflare. It reads `leo-tunnel-url.txt`, never `site-url.txt`.

## Version-safe update procedure

The updater uses Cloudflare's Worker Versions API rather than the legacy Script Settings PATCH endpoint:

1. Reads the latest Worker version and the most recent active deployment.
2. Proceeds only if the latest version is the single version currently receiving 100% of traffic. If there is a gradual deployment or a newer uploaded-but-not-deployed version, it stops without changing Cloudflare.
3. Uses `PATCH /accounts/{account_id}/workers/workers/{worker_id}/versions/latest?deploy=true` with a JSON Merge Patch containing only `env.LOCAL_AI_ORIGIN`.
4. The version API applies an `env` map patch one binding at a time. Other omitted settings and bindings, including secret bindings, are inherited from the verified deployed baseline; secret values are never read, supplied, printed, or logged.
5. Verifies that the returned version contains exactly one `LOCAL_AI_ORIGIN` plain-text binding with the expected origin, that every other returned binding matches the baseline, and that the new version is the active 100% deployment.

If any precondition or verification fails, the updater stops and logs a redacted error. A post-update deployment verification failure is reported for manual Cloudflare inspection; the script does not attempt an automatic rollback.

Run once manually with `-Once` to test. Logs contain status messages only, never the API token.

## Scheduled task identity and Telegram events

The scheduled task must run as the same interactive Windows user who configured the Cloudflare token. The token is protected with Windows DPAPI, which is user-bound; running the task as a different account or as SYSTEM can make decryption fail. The installer explicitly records the current user as the task principal and uses an interactive logon.

If the optional Telegram notification helper is configured for that same user, the synchronizer sends a notification when the Worker origin is changed, when synchronization first fails, and when service recovers. Repeated failures are deduplicated so the two-minute task does not flood the chat. Notification text is generic and does not include the origin, account ID, API token or secrets.

Cloudflare references:
- [Patch Latest Worker Version](https://developers.cloudflare.com/api/workers/versions/latest/methods/edit/) — JSON Merge Patch creates a new version; `deploy=true` deploys it to 100%.
- [List Worker Deployments](https://developers.cloudflare.com/api/workers/deployments/methods/list/) — the first deployment is the latest active deployment.
- [Multipart upload metadata and binding inheritance](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/) — documents the distinction between legacy `latest` inheritance and version-aware endpoints.

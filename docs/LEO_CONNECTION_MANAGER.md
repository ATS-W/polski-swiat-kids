# Leo Connection Manager

The Windows connection manager coordinates the local Leo services and Cloudflare gateway without exposing Ollama or the local APIs to the LAN.

## One-time setup

1. Confirm Node.js 22.13 or newer, Ollama, and cloudflared are installed and available in PATH.
2. Ensure the existing Cloudflare DPAPI configuration exists at `%LOCALAPPDATA%\PolskiSwiatKids\cloudflare-origin-sync.json`. If it does not, run `tools\Update-CloudflareWorkerOrigin.ps1 -Configure` once from the project directory. The API token needs the account-scoped **Workers Scripts Write** permission. The token is entered as a secure prompt and stored with Windows DPAPI.
3. Run `INSTALL_LEO_CONNECTION_MANAGER.bat` once. It installs a logon + five-minute scheduled task and performs the first connection check.

## Normal operation

- `START_LEO_AI.bat` runs the manager immediately.
- The manager starts Ollama if needed, ensures `qwen2.5:3b` is present, starts/checks the SQLite data API, and starts the local AI API.
- Both APIs remain bound to loopback addresses. Ollama is not exposed publicly.
- A Cloudflare Quick Tunnel is started and its HTTPS origin is captured only after the protected local health check passes.
- `LOCAL_AI_SECRET` is synchronized to the Worker only when the local SHA-256 fingerprint changes. The manager verifies the Worker version and 100% deployment before continuing.
- The existing guarded origin synchronizer then updates `LOCAL_AI_ORIGIN` if the tunnel URL changed.
- The child access code is not generated or rotated by this manager.

## State and diagnostics

Runtime state is stored under `%LOCALAPPDATA%\PolskiSwiatKids`:
- `leo-connection-manager.log`
- `leo-tunnel-url.txt`
- `leo-tunnel.stdout.log` and `leo-tunnel.stderr.log`
- `leo-worker-secret.sha256` (fingerprint only, not the secret)
- Existing Cloudflare origin-sync logs and status files

Secret values and Cloudflare API tokens are not written to logs or repository files. Existing updater, website, and data-server scheduled tasks are not removed or reconfigured.

## Fail-closed behavior

If the Worker deployment is not a single 100% deployment of the latest version, the secret synchronizer refuses to promote a new version. If the local data API cannot verify a safe shutdown, its process is left running. If a stale tunnel process cannot be identified safely, it is not force-terminated. Resolve the logged condition and run the manager again.

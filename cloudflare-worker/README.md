# Secure local Leo AI and parent-data gateway

Cloudflare Worker relay:

- Child tutor: app origin -> Worker -> Cloudflare Quick Tunnel -> local Leo API -> Ollama.
- Parent data: app origin -> Worker -> local Leo API -> loopback-only SQLite data API.

## Production deployment source

The production parent-data gateway is the Worker named `leo-ai-gateway`. Its source of truth is:

- Entry point: `cloudflare-worker/src/index.js`
- Wrangler config: `cloudflare-worker/wrangler.toml`

The older `worker/index.js` and `worker/wrangler.toml` belong to the legacy tutor-only Worker named `polski-swiat-kids-ai`. Do not deploy that legacy folder to the `leo-ai-gateway` script.

From the repository root, authenticate Wrangler with the Cloudflare account that owns `leo-ai-gateway`, then validate and deploy explicitly:

```powershell
npx wrangler@4 deploy --config cloudflare-worker/wrangler.toml --dry-run
npx wrangler@4 deploy --config cloudflare-worker/wrangler.toml
```

The config sets `keep_vars = true` so dashboard-managed values such as `LOCAL_AI_ORIGIN` are retained during code deployment. Wrangler deployments preserve existing secrets; never move secrets into `[vars]` or commit their values. Confirm the deployment output names `leo-ai-gateway` before proceeding.

After deployment, verify CORS preflight from the current app origin for `PUT` with `authorization,content-type`. The response must be HTTP 204 and include `GET, POST, PUT, PATCH, DELETE, OPTIONS` plus `Authorization` in the allow headers.

## Worker configuration

Set these values in the Cloudflare Worker environment. Never commit their values:

- `CHILD_ACCESS_CODE`: dedicated family code for the child tutor and `/api/connect`.
- `LOCAL_AI_SECRET`: separate random proxy secret shared only by the Worker and local Leo API.
- `LOCAL_AI_ORIGIN`: current HTTPS Quick Tunnel origin (for example, `https://...trycloudflare.com`). Quick Tunnel URLs can change after restart.

The child tutor routes `POST /api/tutor` and `POST /api/connect` require both the family code and the Worker-to-local-AI secret.

## Parent data routes

The Worker also forwards the following route family:

- `/api/data/auth/*`
- `/api/data/children`
- `/api/data/children/:id/*`
- `/api/data/invitations/accept`

These routes do **not** use the shared child access code. Parent registration/login and subsequent requests are protected by the server-side parent-account/session system. The Worker forwards only the browser's bearer `Authorization` header and its own `X-Worker-Secret`. The local Leo API validates that secret and injects a second secret, `X-Data-Proxy-Secret`, when it calls the data API.

The browser must never receive `LOCAL_AI_SECRET` or `PSK_DATA_PROXY_SECRET`. Do not add either secret to Vite variables, Worker responses, URLs, or client-side code.

## Windows host configuration

- Leo API: `127.0.0.1:8788`
- SQLite data API: `127.0.0.1:8789`
- Ollama: `127.0.0.1:11434` (never expose this port)

Set `AI_PROXY_SECRET` for the local Leo API and a different `PSK_DATA_PROXY_SECRET` for both local Node processes. The data API reads `PSK_DATA_PROXY_SECRET`; the Leo API reads the same value and adds it to its private loopback request. `PSK_DATA_API_URL` defaults to `http://127.0.0.1:8789` and rejects non-loopback URLs.

The data API has its own allowlist of routes and methods. It does not expose a generic HTTP proxy. Parent login uses bearer sessions; the SQLite service remains loopback-only.

## CORS, limits and availability

The Worker accepts the GitHub Pages origin, the local development origins, and a Cloudflare Quick Tunnel origin. CORS is not authentication. Parent data requests have a separate best-effort per-IP rate limit and a 256 KiB request-body cap. Configure Cloudflare rate limiting as an additional edge control.

The in-memory Worker limits reset when an isolate restarts. Quick Tunnels are temporary and not high availability. If the Windows computer or tunnel is unavailable, the browser-side offline queue must retain pending progress until the data service returns.

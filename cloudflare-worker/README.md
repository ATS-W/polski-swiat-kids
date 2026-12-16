# Secure local Leo AI gateway

Cloudflare Worker relay for GitHub Pages -> Worker -> Quick Tunnel -> local Node API -> Ollama.

Worker secrets/settings (never commit values):
- CHILD_ACCESS_CODE: long random family code provided privately by a parent to approved users.
- LOCAL_AI_SECRET: separate random proxy secret shared only by Worker and local Node server.
- LOCAL_AI_ORIGIN: current HTTPS Quick Tunnel origin (https://...trycloudflare.com). Quick Tunnel URL changes after restart.

Start local Node API with AI_PROXY_SECRET set to the same value as LOCAL_AI_SECRET. When configured,
the API rejects /api/tutor calls without a matching X-Worker-Secret header. Keep it bound to 127.0.0.1;
never expose Ollama port 11434.

Set VITE_LOCAL_AI_API to the deployed Worker URL (origin only), then rebuild/deploy the static site.
Parents enter the family access code in the protected Parents section. The browser verifies it
through `POST /api/connect`, then stores it in localStorage so the site can check the gateway automatically
when opened again. The code is not embedded in the site bundle. Because browser storage is accessible to
people with access to the device and developer tools, use a dedicated family code and rotate it if exposed.

Configure a Cloudflare rate-limiting rule too. The Worker has a basic in-memory per-isolate limit,
which is best-effort and resets when an isolate restarts. The family code is shared, not per-child
identity. Rotate it if it is shared too widely. Quick Tunnels are temporary and not high availability.

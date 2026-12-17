# Local Leo API (Ollama) and data gateway

The local Node.js API runs on the Windows computer. It forwards narrowly scoped tutoring requests to Ollama and authenticated parent-data requests to the separate SQLite service.

## Requirements

- Windows 10/11
- Node.js 22.13 or newer for the built-in SQLite data API
- Ollama installed and running locally
- A model already downloaded in Ollama and selected through `OLLAMA_MODEL`

Node's built-in `node:sqlite` module is available without the experimental command-line flag from Node 22.13, but remains experimental on the Node 22 release line. See the Node.js documentation and keep the data API covered by backup and restore tests.

## Start locally

From the repository folder in PowerShell:

```powershell
$env:OLLAMA_MODEL = "qwen2.5:3b"
$env:ALLOWED_ORIGINS = "http://localhost:5173,https://ats-w.github.io"
$env:AI_PROXY_SECRET = "set-a-private-worker-secret"
node .\local-ai\server.mjs
```

The Leo API listens only on `127.0.0.1:8788`:

- Health: `http://127.0.0.1:8788/health`
- Tutor: `POST http://127.0.0.1:8788/api/tutor`
- Parent data gateway: `/api/data/*`

The data gateway requires `AI_PROXY_SECRET` from the Worker and a separate `PSK_DATA_PROXY_SECRET` stored only on the Windows computer. It forwards an explicit allowlist of parent-account and child-progress routes to `http://127.0.0.1:8789`. The SQLite data API binds to `127.0.0.1`; do not bind either API to `0.0.0.0`.

Do not expose Ollama's port `11434` directly to the internet. Do not put access tokens, tunnel credentials or proxy secrets in the repository or browser code.

## API limits and scope

The tutor accepts short user/assistant chat messages and a sanitized learning-progress snapshot. It does not expose shell commands, filesystem operations, arbitrary tools or computer control. Chat history is not saved by this server.

The parent-data gateway is a fixed-route proxy, not a generic URL proxy. It forwards only the parent-account, guardian-invitation, child-profile and progress endpoints supported by the local data API. It does not forward the browser's data-proxy secret.

## Universal knowledge roadmap

The first local retrieval stage is implemented. The child tutor searches reviewed Polish or English documents plus shared pedagogy, based on the active course. The general collection is not available to child mode. Internet research, quarantine ingestion, general-assistant mode and model training remain disabled until separately implemented and reviewed.

Run the retrieval tests with `node --test .\local-ai\knowledge\tests\retrieval.test.mjs`. See [Leo Universal AI](../docs/LEO_UNIVERSAL_AI.md) for the staged roadmap. Retrieval (RAG) supplies reference passages at answer time; it does not change model weights.

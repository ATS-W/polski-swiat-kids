# Local Leo API (Ollama)

The local Node.js tutor API runs on the Windows computer and forwards narrowly scoped tutoring requests to Ollama.

## Requirements

- Windows 10/11
- Node.js 20 or newer
- Ollama installed and running locally
- A model already downloaded in Ollama and selected through `OLLAMA_MODEL`

## Start locally

From the repository folder in PowerShell:

```powershell
$env:OLLAMA_MODEL = "qwen2.5:3b"
$env:ALLOWED_ORIGINS = "http://localhost:5173,https://ats-w.github.io"
node .\local-ai\server.mjs
```

The API listens only on `127.0.0.1:8788`:

- Health: `http://127.0.0.1:8788/health`
- Tutor: `POST http://127.0.0.1:8788/api/tutor`

Do not bind this API to `0.0.0.0`. Do not expose Ollama's port `11434` directly to the internet.

## Remote access

Remote access must use an adult-managed, authenticated Cloudflare Access/Tunnel setup. The tunnel should forward only to `http://127.0.0.1:8788`. CORS and Origin checks are not authentication. Never put access tokens, tunnel credentials or proxy secrets in the repository or browser code.

## API limits and scope

The API accepts short user/assistant chat messages and a sanitized learning-progress snapshot. It does not expose shell commands, filesystem operations, arbitrary tools or computer control. Chat history is not saved by this server.

## Universal knowledge roadmap

The first local retrieval stage is implemented. The child tutor searches reviewed Polish or English documents plus shared pedagogy, based on the active course. The general collection is not available to child mode. Internet research, quarantine ingestion, general-assistant mode and model training remain disabled until separately implemented and reviewed.

Run the retrieval tests with `node --test .\\local-ai\\knowledge\\tests\\retrieval.test.mjs`. See [Leo Universal AI](../docs/LEO_UNIVERSAL_AI.md) for the staged roadmap. Retrieval (RAG) supplies reference passages at answer time; it does not change model weights.

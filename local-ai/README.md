# Local Leo API (Ollama)

This is the first local-backend scaffold for the free, on-device AI plan.

## Important status

The server is prepared in source control but has **not** been run against Ollama or tested on the target Windows computer yet. The model name must be selected after checking the computer's RAM, CPU, GPU and free disk space.

## Requirements

- Windows 10/11
- Node.js 20 or newer (uses built-in Node APIs; no npm packages required)
- Ollama installed and running locally
- A model pulled into Ollama and selected through `OLLAMA_MODEL`

## Start locally (after Ollama and a model are installed)

Open PowerShell in the repository folder:

```powershell
$env:OLLAMA_MODEL = "MODEL_NAME_SELECTED_FOR_THIS_PC"
$env:ALLOWED_ORIGINS = "http://localhost:5173,https://ats-w.github.io"
node .\local-ai\server.mjs
```

The API listens only on `127.0.0.1:8788`:
- Health: `http://127.0.0.1:8788/health`
- Tutor: `POST http://127.0.0.1:8788/api/tutor`

Do not replace the loopback host with `0.0.0.0`. Do not expose Ollama's port `11434` directly to the internet.

## Remote access

Remote access is intentionally not configured in code yet. When the Windows computer is available, set up Cloudflare Tunnel to forward only to `http://127.0.0.1:8788`, then put a Cloudflare Access policy in front of the public hostname. Allow only the intended family account(s). CORS and Origin checks are not authentication; a random Tunnel URL is not sufficient protection.

## API request

```json
{
  "messages": [
    { "role": "user", "content": "Hello, Leo!" }
  ]
}
```

The API accepts only short user/assistant chat messages. It does not expose shell commands, filesystem operations, arbitrary tools, or computer control. Chat history is not saved by this server.

## Limits

- Maximum 8 messages per request.
- Maximum 400 characters per message.
- Maximum request body 10 KB.
- Maximum 10 requests per minute per local connection bucket (edge rate limiting is still required for public access).
- The model runs locally; remote tutoring is unavailable while the PC is off or disconnected.

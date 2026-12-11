# Free local AI for Polski Świat Kids

## Goal

Run Leo's language model on the owner's Windows computer. Keep the learning website static and hosted for free, keep source code in a private GitHub repository, and avoid paid model APIs and monthly server hosting.

## Target architecture

- **Source:** private GitHub repository.
- **Website:** Cloudflare Pages is the preferred candidate. Its current Git integration documentation explicitly supports both private and public GitHub repositories. Verify current free-plan quotas when creating the project. GitHub Pages on GitHub Free is limited to public repositories; Pages sites are public even when the source repository is private.
- **Model runtime:** Ollama on Windows.
- **Local API:** a small Node.js service bound only to `127.0.0.1`, forwarding a narrowly defined tutoring request to Ollama.
- **Remote connection:** Cloudflare Tunnel from a named hostname to the local API. Do not expose Ollama's port directly.
- **Access control:** protect the public tutoring endpoint with Cloudflare Access (allowlisted adult-managed sign-in) or an equivalent real authentication layer. CORS and an Origin check alone are not authentication.
- **Child UI:** Leo can only send tutoring messages and receive replies. The agent must not expose shell commands, filesystem access, arbitrary tools, or computer control to the child.

## Cost policy

The design must not require a paid OpenAI API, paid model inference, paid domain, or paid always-on server. Ollama runs the model on the local computer. Cloudflare and static hosting free tiers may have limits and terms that can change; check the current plan limits before relying on them. A computer, electricity, and internet connection are still required while remote tutoring is in use.

## Privacy and child safety

- Do not ask for a child's full name, address, school, phone number, photos, precise location, or passwords.
- Do not send learning progress unless it is needed; send only small counters and weak vocabulary items.
- Do not persist chat transcripts by default.
- Keep the model prompt age-appropriate and focused on beginner English/Polish learning.
- Validate request size, message count, message length, and allowed roles on the local API.
- Apply request throttling and authentication at the edge; an unguessable Tunnel URL is not sufficient protection.
- Never put a tunnel credential, access token, model secret, or private key in frontend code or Git.
- The model runtime must be inaccessible from the public internet directly.

## Phased implementation

### Phase 1 — preparation (can be done without access to the Windows PC)
- Record the architecture and security requirements.
- Keep the current website and its existing learning/progress features working.
- Identify the existing OpenAI Worker integration as a temporary scaffold only; it is not the selected free architecture.
- Prepare Windows setup instructions and a model-selection checklist.

### Phase 2 — local setup (requires the Windows PC)
- Check Windows version, RAM, CPU, GPU and available disk space.
- Install Ollama and select a model that fits the hardware.
- Pull the model and verify a local chat request.
- Install/start the narrow Node.js tutoring API on loopback only.
- Test the API locally before creating any public tunnel.

### Phase 3 — secure remote access (requires adult-managed Cloudflare setup)
- Create a Cloudflare Tunnel to the local Node.js API, not to Ollama.
- Add an Access policy for the intended family users.
- Verify that unauthenticated requests are denied and authenticated tutoring requests work.
- Add rate limits and conservative request caps.

### Phase 4 — website integration
- Point the website's tutor client at the protected API.
- Keep the existing rule-based teacher as a fallback whenever the PC is offline.
- Test on a phone/tablet and confirm the site remains usable if the tunnel or PC is unavailable.

## Current status

The repository currently contains an earlier OpenAI-backed Worker scaffold. It is not a local Ollama integration and should not be described as active. Do not deploy it or add an OpenAI API key as part of the free local-AI plan. Replace or retire that scaffold only after the local API has been tested on the Windows computer.

# Security Policy

## Scope

This repository contains the public client-side source for Polski Świat Kids. The application is intended for children.

## Reporting a vulnerability

Please do not publish exploit details, private data, credentials, or information about a child in a public issue. Report suspected security problems privately to the repository owner through GitHub's private vulnerability reporting feature, if it is enabled for this repository.

If private vulnerability reporting is unavailable, contact the repository owner through a trusted private channel and share only the minimum information needed to reproduce the issue.

## Security principles

- Never commit API keys, passwords, access tokens, private keys, .env files, or personal data.
- Treat all browser-side code and configuration as public.
- Do not put secrets in Vite variables prefixed with VITE_; they are exposed to the browser.
- The child-facing app must not expose shell, filesystem, arbitrary tool, or computer-control capabilities.
- The local Ollama service must remain bound to 127.0.0.1. Never expose Ollama port 11434 directly to the internet.
- The remote local-AI endpoint is reached through the configured gateway and a shared secret between the gateway and the loopback-only Leo API. CORS and Origin checks are not authentication; do not remove the gateway authentication checks. The local `/health` endpoint also requires the Worker shared secret; the gateway must send it on its health probe.
- The gateway rejects child access codes shorter than 16 characters and rate-limits failed authentication attempts (best-effort per Worker instance). Configure a long, randomly generated value and rotate it privately; never commit it or put it in a `VITE_` variable.
- Deterministic child-safety checks run before a request reaches Ollama and again on generated drafts. These checks are a defence-in-depth layer, not a guarantee that a language model can never produce an unsafe answer; keep adult supervision and report any unsafe output.
- Learning progress remains in the browser's local cache for offline use. When a parent signs in and links a child profile, the app synchronizes the allowlisted progress data to the loopback-only SQLite service through the authenticated gateway. Do not send children's personal information to external services. In particular, omit child names from AI progress snapshots.
- Review dependency and workflow changes before merging.

## Supported versions

Only the latest version on the main branch is actively maintained.

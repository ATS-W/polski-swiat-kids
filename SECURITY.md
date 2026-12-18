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
- The remote local-AI endpoint is reached through the Cloudflare Worker gateway and a shared secret between the Worker and the loopback-only Leo API. CORS and Origin checks are not authentication; do not remove the gateway authentication checks.
- Learning progress remains in the browser's local cache for offline use. When a parent signs in and links a child profile, the app synchronizes the allowlisted progress data to the loopback-only SQLite service through the authenticated gateway. Do not send children's personal information to external services.
- Review dependency and workflow changes before merging.

## Supported versions

Only the latest version on the main branch is actively maintained.

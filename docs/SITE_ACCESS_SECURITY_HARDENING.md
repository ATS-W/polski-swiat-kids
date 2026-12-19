# Site access security hardening

## Status

This document records the repository audit and the implementation boundary for the family-only site. It does not change the live Windows host, Cloudflare configuration, scheduled tasks, GitHub repository visibility, or deployed services.

## User-approved target

- The Windows-hosted Vite application behind Cloudflare Quick Tunnel is the primary family site.
- The site must require a family access code before serving the application.
- After passing the family gate, parents use their individual parent accounts; children use linked child profiles.
- The source repository is intended to become private.
- No paid hosting or permanent custom domain is required.
- Existing local AI and SQLite services remain local; AI and website tunnels remain separate.

## Findings from the current main branch

### Existing account and data protection

The current implementation already has a parent/child account system:

- The first parent registers with a one-time owner bootstrap code.
- Subsequent parent registrations require a single-use invitation.
- Parent passwords are hashed with scrypt; parent sessions are stored as hashes and expire after 30 days.
- Child profiles are linked to parents through owner/guardian relationships.
- Leo sessions are child-scoped, short-lived (15 minutes), and tied to the issuing parent session.
- The SQLite data service listens on 127.0.0.1:8789 and fails closed unless the data-proxy secret is configured.
- The Leo API listens on 127.0.0.1:8788. The Cloudflare Worker is the authenticated remote gateway; the browser does not receive the Worker/local service secrets.

These protections must be preserved. The local owner bootstrap file is a secret and must never be read, printed, committed, or copied into logs.

### Public site exposure

The current Vite Preview service listens on 127.0.0.1:4173, and the current site Quick Tunnel is configured to forward to that port. Vite Preview serves the static application without a family-level authentication check. Therefore, anyone who obtains the current Quick Tunnel URL can currently download the application shell and static assets, even though protected account/data API operations still require authentication.

The family access gate must sit in front of Vite Preview. Merely adding another login screen inside the browser application would not protect the static site origin.

### Worker origin policy

The current AI Worker accepts any HTTPS origin matching the pattern `*.trycloudflare.com`, in addition to legacy GitHub Pages and local development origins. This is a CORS policy, not authentication. It is broader than necessary for a family-only deployment and should be replaced by an exact configured production site origin, with explicit loopback development origins only.

### GitHub publication and updater

The current README describes the repository as public and GitHub Pages as the publishing target. The deployment workflow builds and publishes GitHub Pages on pushes to main. The Windows updater uses an HTTPS GitHub remote and performs `git fetch` against main.

Making the repository private is not sufficient by itself:
- The Pages publishing workflow must be deliberately disabled or removed from the production path so it cannot remain an unintended public entry point.
- The Windows updater must be given authenticated repository access before the repository is made private.
- Repository visibility must be changed manually by the owner after these prerequisites are tested; this project branch must not change visibility.

## Target request path

```text
Family browser / installed PWA
          |
          v
Cloudflare Quick Tunnel (public URL)
          |
          v
Local Site Access Gateway (127.0.0.1:4174)
  - family-code gate
  - signed, HttpOnly, Secure, SameSite cookie
  - rate-limited failed attempts
  - no-store responses for gate/auth endpoints
          |
          v
Vite Preview (127.0.0.1:4173; loopback only)
          |
          v
Static application

Browser account/data requests
          |
          v
Existing Leo AI Cloudflare Worker
          |
          v
Local AI API (127.0.0.1:8788)
          |
          v
Local SQLite Data API (127.0.0.1:8789)
```

The public tunnel must forward only to the Site Access Gateway. Vite Preview must remain loopback-only and must not be an alternate public origin. The AI tunnel remains separate and must never be reused as the website tunnel.

## Family gate design requirements

1. Implement a small Node.js reverse-proxy gateway on loopback, separate from Vite Preview.
2. Keep Vite Preview on port 4173; the gateway listens on a separate port (proposed 4174).
3. The gateway serves a minimal family-code entry page and proxies application requests to Vite only after successful verification.
4. Generate a high-entropy family access code locally. Store it only on the Windows host in the per-user runtime directory with restrictive file permissions. Never commit it, print it, include it in a URL, or place it in browser storage.
5. The gateway must compare secrets using a constant-time comparison, rate-limit failures, reject malformed requests, and set a signed, HttpOnly, Secure, SameSite=Strict cookie with a bounded lifetime.
6. The cookie must be scoped to the application path and must not be readable by JavaScript.
7. Provide a deliberate local-only setup/rotation procedure. Do not silently regenerate the code on every restart.
8. Preserve the existing parent login, one-time owner bootstrap, invitation, guardian, child-session, and progress-sync flows. The family code is an outer site-access gate, not a replacement for parent identity.
9. Add automated tests for missing/invalid/valid gate credentials, cookie expiry/tampering, rate limiting, path traversal, proxy behavior, and fail-closed configuration.
10. Ensure the PWA service worker does not turn an expired online gate into a cached authenticated response. Offline behavior must be documented: a previously installed/cached PWA cannot be remotely revoked while the device is offline; sensitive account/data APIs must continue to require their own authentication.

## Worker origin tightening

- Replace the wildcard Quick Tunnel origin match with an exact `SITE_ORIGIN` Worker variable.
- Keep only explicit local development origins in development/test configuration.
- Synchronize `SITE_ORIGIN` from the current site tunnel URL, using the existing version-safe Worker update pattern where appropriate.
- Reject requests with absent or unapproved browser origins for browser-facing routes, while retaining server-to-server authentication checks. Origin/CORS checks must never be treated as a substitute for authentication.
- Do not deploy Worker changes as part of this repository PR.

## Private repository readiness

Before the owner changes repository visibility:

1. Remove/disable GitHub Pages publication from the intended production path and verify no active public Pages deployment is relied upon.
2. Configure Windows Git authentication for the private repository using an approved credential manager or narrowly scoped token. Do not place a token in the remote URL, script, environment dump, or logs.
3. Test a read-only `git ls-remote` / `git fetch` under the same Windows account used by the scheduled updater.
4. Confirm the updater's rollback and recovery behavior remains intact.
5. Only then should the owner manually change repository visibility to Private.

GitHub Actions availability/quotas and Pages entitlements depend on the account/plan and must be checked before disabling or replacing any workflow.

## First implementation slice on this branch

The following code-only components are now present for review:

- `site-gateway/server.mjs`: a loopback-only reverse proxy with a family-code gate, signed 30-day HttpOnly/SameSite cookie, Secure cookie on HTTPS tunnel requests, constant-time code comparison, login rate limiting, same-origin POST checks, path-base enforcement, and a GET/HEAD-only static proxy.
- `tools/Initialize-SiteAccess.ps1`: generates a high-entropy family code in the per-user runtime directory and applies a current-user-only Windows ACL. It does not print the code. Rotation is explicit and invalidates existing tickets after the gateway is restarted.
- `tools/Start-SiteAccessGateway.ps1`: starts the gateway without displaying secrets.
- `site-gateway/tests/server.test.mjs`: covers fail-closed startup, unauthenticated gate, invalid/valid code, cookie flags, ticket tampering/expiry, same-origin enforcement, path boundaries, rate limiting, and method restrictions.
- The Worker now accepts only the exact HTTPS origin configured in `SITE_ORIGIN`, plus explicit loopback development origins. It no longer trusts every `*.trycloudflare.com` host or GitHub Pages as a production origin.
- CI now syntax-checks the gateway and runs its security tests.

The gateway currently defaults to 127.0.0.1:4174 and proxies to Vite Preview on 127.0.0.1:4173. The current live Quick Tunnel still targets the old Vite port. **Do not start the gateway as the public entry point or change the tunnel target until the coordinated cutover is prepared.** The Worker production binding `SITE_ORIGIN` is also not yet configured or deployed by this PR.

## Deployment and approval boundary

- Development occurs on a dedicated feature branch and through a pull request.
- No direct commits to main.
- Do not merge this PR without explicit user approval.
- Do not change GitHub repository visibility, publish or deploy a Worker, change a Quick Tunnel target, edit scheduled tasks, restart Windows services, or modify local data as part of this code-only phase.
- A later operational cutover must be a separate, explicit checklist with a rollback path.

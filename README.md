# Leo’s Language World

**Świat Języków Leo** — a playful language-learning platform for children, with Polish and English learning areas and a separate parent area. The learning companion is Leo the dragon. The interface currently supports Russian and Polish.

## Features
- Russian / Polish interface toggle.
- Interactive Polish alphabet cards with example words and speech synthesis.
- Beginner-friendly activities that do not require typing.
- English beginner course with adaptive progress tracking and a Leo tutor dashboard.
- Parent dashboard for locally stored progress.
- Responsive layout for phones, tablets and desktops.
- PWA manifest and service worker foundation.

## Curriculum roadmap

The planned CEFR curriculum from Pre-A1 through B1, including Polish/English lesson maps, legacy-content mapping, assessment rules and implementation acceptance criteria, is documented in [CEFR Curriculum Implementation Plan](docs/CEFR_CURRICULUM_IMPLEMENTATION_PLAN.md). The current implementation is a starter course and must not be presented as a completed CEFR pathway until the roadmap acceptance criteria are met.

## Development
```bash
npm ci
npm run dev
npm run build
npm run preview
npm test
npm run test:data
```

## Current publishing setup
The source repository is intentionally public, and the website is published through GitHub Pages. GitHub Actions builds and deploys the `dist` directory. The site is public; do not put private information or secrets in the repository or browser app.

## Security
- Dependabot checks npm packages and GitHub Actions weekly.
- CodeQL scans JavaScript/TypeScript on pushes, pull requests, and a weekly schedule.
- An npm audit workflow checks dependencies for high-severity known vulnerabilities.
- See [SECURITY.md](SECURITY.md) for reporting and security rules.
- GitHub account-level security controls such as secret-scanning push protection, private vulnerability reporting, and branch rules must also be reviewed in repository settings. These controls are not all configurable through repository files.

A public repository exposes all committed source and history. Vite variables prefixed with `VITE_` are compiled into public browser code and must never contain secrets. Never commit tokens, passwords, private keys, `.env` files, or children's personal information.

## Progress, accounts and privacy

On a new browser with no local child profile, first launch now starts with parent account login or registration. The first parent registers with the one-time owner setup code; later parents use single-use invitations. After authentication, the parent can select an unlinked child already on the account or create a new child profile. The app then creates the local profile and maps it to that server child before the child enters the learning area. The six-digit parent-area PIN remains a separate local screen-lock setting and is not the account password. Existing local child profiles are retained; after a parent signs in, an exact matching server child is linked or a missing/stale server mapping is repaired without discarding local profile data. Learning progress remains available locally in the browser and is synchronized to the Windows-hosted SQLite service after a parent signs in. Ambiguous matches are never linked automatically. Sync runs after progress changes, on reconnect, and when the app is opened; revision checks and deterministic merges protect concurrent changes. Offline changes remain local until the connection returns. Leo receives a short-lived child-scoped session only after the parent session is authenticated and the parent has access to that child. The token is stored in session storage, expires after 15 minutes, and is invalidated when its issuing parent session ends. The AI gateway secret is held by the Windows host and Cloudflare Worker; the separate data-proxy secret remains only between the two Windows local services. Neither secret is sent to the browser. The server is loopback-only and is reached through the authenticated Cloudflare/Worker gateway. The first parent account requires a one-time owner setup code generated locally in `%LOCALAPPDATA%\\PolskiSwiatKids\\data\\owner-setup-code.txt`; the code is consumed during registration and is never published to the browser or repository. Later parent accounts require single-use invitations. The legacy Supabase schema is not the selected storage architecture. Avoid entering children's personal information.

## Local data reset (Windows)

The local SQLite service stores parent accounts, child profiles, invitations, sessions and synchronized learning progress in `%LOCALAPPDATA%\\PolskiSwiatKids\\data\\progress.sqlite`. Existing SQLite backups are stored in the adjacent `backups` directory. These files are not part of the public GitHub Pages site.

For an intentional full reset, run PowerShell from the installed project directory:

```powershell
.\\tools\\Reset-Local-Data.ps1
```

The script requires the exact interactive confirmation `RESET ALL LOCAL DATA`, acquires the updater lock, asks the data API to stop cleanly, removes the database and SQLite sidecars, removes the old backup contents and old owner setup code, then starts a new empty database. It verifies that all account, child, progress, session, invitation and sync tables are empty and that a fresh one-time owner bootstrap code was generated locally. The code value is never printed. Startup creates a new integrity-checked backup for the empty database; this is a fresh baseline, not a retained old backup.

This operation is irreversible. It does not clear browser-local profiles or browser localStorage; those are separate client-side data and must be reset separately if a completely clean browser profile is required. Never run this script as part of the normal updater or application startup.

## Free local AI

**The local Ollama integration is implemented in the repository.** The Windows host runs the Leo Node.js API on `127.0.0.1:8788`, Ollama locally, and a separate SQLite data API on `127.0.0.1:8789`. The child tutor uses reviewed Polish/English knowledge retrieval (RAG) and a quality-control/retry path. The Cloudflare Worker is the authenticated remote gateway; the website remains a static GitHub Pages app.

Repository code and CI tests confirm the implementation, but they do not prove that the Windows services, tunnels, scheduled tasks or deployed Worker are currently running. Those runtime states must be checked on the host and in Cloudflare. The earlier `worker/` directory is a legacy prototype and is not the production deployment target.

Read [the current local AI architecture](docs/LOCAL_AI_ARCHITECTURE.md) and [the Cloudflare origin sync runbook](docs/cloudflare-origin-sync.md).

## Illustration credits

Learning illustrations are loaded from the **OpenMoji** color SVG collection (version 17.0.0):
- Source: https://github.com/hfg-gmuend/openmoji
- License: [Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
- CDN: https://cdn.jsdelivr.net/npm/openmoji@17.0.0/color/svg/

All emojis designed by OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0.

The app uses the original OpenMoji artwork without modifying the SVG illustrations. The SVGs are loaded from the CDN, so an internet connection is needed to display them; the rest of the app remains hosted by the selected static host.

## Leo mascot

The project includes a locally bundled, original SVG mascot at `src/leo.svg`. It is used in the header, home screen, adventure scenes, and the persistent tutor panel. The character follows the approved friendly green-dragon direction and is animated with CSS, so the app does not need to fetch its mascot from a third-party host at runtime.

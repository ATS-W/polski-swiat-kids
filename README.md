# Leo’s Language World

**Świat Języków Leo** — a playful language-learning platform for children, with Polish and English learning areas and a separate parent area. The learning companion is Leo the dragon. The interface currently supports Russian and Polish.

## Features
- Russian / Polish interface toggle.
- Interactive Polish alphabet cards with example words and speech synthesis.
- Beginner-friendly activities that do not require typing.
- English beginner course with adaptive progress tracking and a Leo tutor dashboard.
- Parent dashboard for locally stored progress.
- Responsive layout for phones, tablets and desktops.
- Responsive layout for phones, tablets and desktops.
- PWA manifest and service worker foundation.

## Development
```bash
npm install
npm run dev
npm run build
npm run preview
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

Learning progress in the currently deployed app is still stored locally in the browser and is not synchronized between devices. The first Windows-hosted SQLite data-service foundation is now in the repository: it provides parent-account primitives, child profiles, guardian invitations, revisioned progress snapshots, and integrity-checked backups. The parent UI, Cloudflare data gateway, non-destructive browser-data import, and background sync are being implemented in separate tested stages. **No browser data is migrated or deleted by the current foundation.** The older Supabase schema in `supabase/migrations/202612110001_parent_profiles.sql` is not the selected primary storage. Avoid entering children's personal information.

## Free local AI direction

The selected direction is to run Leo's language model on a Windows computer using Ollama, with a small local tutoring API and a protected Cloudflare Tunnel for remote access. No paid model API or always-on cloud server is intended.

**This local Ollama integration is not implemented or active yet.** The computer is needed to inspect hardware, select a suitable model, install Ollama, and test the local API. The earlier `worker/` directory is an OpenAI-backed prototype scaffold; it is not part of the selected free local-AI setup and should not be deployed for this plan.

Read [the local AI architecture and implementation plan](docs/LOCAL_AI_ARCHITECTURE.md) before setup.

## Illustration credits

Learning illustrations are loaded from the **OpenMoji** color SVG collection (version 17.0.0):
- Source: https://github.com/hfg-gmuend/openmoji
- License: [Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
- CDN: https://cdn.jsdelivr.net/npm/openmoji@17.0.0/color/svg/

All emojis designed by OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0.

The app uses the original OpenMoji artwork without modifying the SVG illustrations. The SVGs are loaded from the CDN, so an internet connection is needed to display them; the rest of the app remains hosted by the selected static host.

## Leo mascot

The project includes a locally bundled, original SVG mascot at `src/leo.svg`. It is used in the header, home screen, adventure scenes, and the persistent tutor panel. The character follows the approved friendly green-dragon direction and is animated with CSS, so the app does not need to fetch its mascot from a third-party host at runtime.

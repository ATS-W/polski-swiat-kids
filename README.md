# Polski Świat Kids

A bilingual (Russian–Polish) playful Polish-learning app for children, built as a responsive web app.

## Features
- Russian / Polish interface toggle.
- Interactive Polish alphabet cards with example words and speech synthesis.
- Beginner-friendly activities that do not require typing.
- English beginner course with adaptive progress tracking and a Leo tutor dashboard.
- Local progress tracking in the current browser.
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
The project currently has a GitHub Pages deployment workflow configured for the repository path `/polski-swiat-kids/`. GitHub Actions builds and deploys the `dist` directory. In repository Settings → Pages, select **GitHub Actions** as the build and deployment source if it is not already selected.

The long-term goal is to keep source code in a private GitHub repository while publishing the static website on Cloudflare Pages. Cloudflare Pages currently supports private GitHub repositories through its Git integration. GitHub Pages on GitHub Free is limited to public repositories, and a published Pages site is public even if its source repository is private. Check current Cloudflare free-plan quotas before migration.

## Progress and privacy
Learning progress is currently stored locally in the browser. It is not synchronized between devices. Chat history is not intended to be stored by the local-AI design. Avoid entering children's personal information.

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

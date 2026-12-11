# Polski Świat Kids

A bilingual (Russian–Polish) playful Polish-learning app for children, built as a responsive web app and published with GitHub Pages.

## Features in the first MVP
- Russian / Polish interface toggle.
- Interactive Polish alphabet cards with example words and speech synthesis.
- Beginner-friendly activities that do not require typing.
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

## GitHub Pages
The project is configured for the repository path `/polski-swiat-kids/`. GitHub Actions builds and deploys the `dist` directory. In repository Settings → Pages, select **GitHub Actions** as the build and deployment source if it is not already selected.

## Important
Progress is stored locally in the browser in this MVP. Cross-device accounts and cloud synchronization require a backend and will be added in a later phase.

## Illustration credits

Learning illustrations are loaded from the **OpenMoji** color SVG collection (version 17.0.0):
- Source: https://github.com/hfg-gmuend/openmoji
- License: [Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
- CDN: https://cdn.jsdelivr.net/npm/openmoji@17.0.0/color/svg/

All emojis designed by OpenMoji – the open-source emoji and icon project. License: CC BY-SA 4.0.

The app uses the original OpenMoji artwork without modifying the SVG illustrations. The SVGs are loaded from the CDN, so an internet connection is needed to display them; the rest of the app remains hosted by GitHub Pages.


## AI English tutor backend

The English tutor chat uses a separate Cloudflare Worker. The browser never receives the OpenAI API key.

1. An adult account owner creates/configures the Cloudflare account.
2. Deploy the Worker: `npx wrangler deploy --config worker/wrangler.toml`.
3. Add the OpenAI key as a Cloudflare Worker secret: `npx wrangler secret put OPENAI_API_KEY --config worker/wrangler.toml`.
4. Copy the deployed Worker URL (the public `workers.dev` address).
5. In GitHub repository Settings → Secrets and variables → Actions → Variables, create `VITE_AI_TUTOR_API` with that Worker URL. This URL is public and is not a secret.
6. Run the GitHub Pages workflow again. The English section will then enable the Leo chat.

Never commit the API key. The Worker accepts short text messages, sends only a limited learning-progress summary, and does not store chat history. Children should not enter names, contact details, school, or other identifying information. API usage may incur separate charges, so an adult should manage the API account and billing. Progress remains local to the current browser.

For local Worker development, create `worker/.dev.vars` with `OPENAI_API_KEY=...` (do not commit it), then run `npx wrangler dev --config worker/wrangler.toml`.

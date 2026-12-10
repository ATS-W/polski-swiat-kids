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

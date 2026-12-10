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

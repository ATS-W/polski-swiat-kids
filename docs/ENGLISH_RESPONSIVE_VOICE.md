# English, responsive layout and voice experience

## English visual alignment

The English course keeps its existing curriculum, unit IDs, lesson order, word statistics and completion keys. This change does not translate or replace the Polish curriculum. The English teacher dashboard now uses Leo's established dragon artwork and the shared visual language: warm gradient, rounded learning panels, consistent spacing and clear progress cards.

## Responsive behavior

- Desktop: wider content canvas, larger lesson typography and controls, two-column English unit list.
- Tablet: unit list collapses to one column before text becomes cramped; progress metrics remain readable.
- Phone: the hero stacks Leo above the copy in normal document flow, preventing the mascot from covering lesson controls. English dashboard and word/answer cards use compact grids with explicit minimum touch sizes.
- Keyboard focus and reduced-motion preferences are respected.

## Speech behavior

The app continues to use the browser Speech Synthesis API as its no-secret, no-extra-service fallback. Voice selection now:
1. prefers an exact locale match (for example, `pl-PL`);
2. prefers voices explicitly identified by the platform as neural/natural/premium when available;
3. falls back to another regional voice of the same language;
4. exposes a compact diagnostic object for future parent-side voice settings.

English word playback now uses the same shared speech helper as the Polish course, so language selection, rate handling and voice selection are consistent.

### Production voice limitation

Browser voice quality depends on the operating system, browser, installed voices and network availability. This change improves selection but does **not** create studio-quality human recordings. A consistently natural Leo voice requires a server-side TTS provider adapter and cached pre-generated lesson words/prompts. Provider evaluation should compare Polish pronunciation, child-friendly warmth, latency, usage terms, data handling and total cost before enabling a paid service. Provider API keys must never be placed in browser code.

Official language-support references reviewed:
- Microsoft Azure Speech lists Polish (`pl-PL`) neural voices including Marek and Zofia: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support
- Google Cloud Text-to-Speech lists Polish Standard and WaveNet voices: https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types
- ElevenLabs documents Polish support and multilingual models: https://elevenlabs.io/docs/overview/models

No external provider, API key, paid usage or child-text upload is enabled by this change.

## Android-first voice testing

The parent-only voice test panel enumerates Polish voices exposed by the current browser through `speechSynthesis.getVoices()`. It lets an adult select one of those exposed voices, adjust speech rate, and play four short Polish test phrases. The list is refreshed after the browser reports voice availability changes.

Important platform boundaries:
- A PWA cannot install Android voice data or switch the Android system TTS engine. The engine and Polish voice data must be configured in Android system settings.
- Android Chrome may expose an incomplete voice list. An empty list is not proof that no Polish system voice is installed; the automatic voice request may still be handled by the system.
- The panel does not send audio, child progress or test phrases to a server. It uses only the browser's local Speech Synthesis API.
- To compare Google Speech Services and RHVoice, change the preferred engine in Android's Text-to-speech settings, then return to the panel and repeat the same phrases. Voice availability and quality vary by device and Android version.

This remains a browser-native test harness, not a production human-quality voice service.

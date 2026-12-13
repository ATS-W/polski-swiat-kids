# English course parity audit

Date: 2026-12-13

## Baseline findings

- Polish currently has a 32-letter alphabet, a 32-stop lesson path, a picture/word dictionary, and four reusable games (memory pairs, missing picture, listen-and-choose, first-letter selection), plus adventures and parent progress.
- English currently has 12 vocabulary units with word cards and a listen-and-choose flow. It has separate completion and word-practice statistics.
- English was missing a dedicated A–Z alphabet screen and did not expose the shared games from its own navigation.
- The parent dashboard reports Polish and English separately, but the main XP/stars counters are shared. This needs a deliberate data migration before XP/stars can be split without losing existing progress.
- The shared game data source was Polish-only, so merely exposing the game screen in English would have presented Polish vocabulary. The update changes the game word bank to use English course vocabulary when opened from English Games.
- Child-facing lesson explanations remain localized in the existing Russian/Polish interface.

## Changes in this branch

1. Added an English A–Z alphabet with child-friendly picture-word examples, speech playback, and separately persisted learned-letter progress.
2. Added English navigation shortcuts for Learning Path, Alphabet, and Games.
3. Exposed the existing shared games in the English course and switched their vocabulary source to English words.
4. Made the first-letter game use the active language's alphabet.

## Remaining parity work

- Expand English from 12 vocabulary topics to a structured sequential A1 pathway and add beginner phonics/blending lessons.
- Add English adventures and equivalent parent reporting for English letters, lesson mastery, and game activity.
- Split XP/stars by language while migrating existing shared counters safely.
- Audit game word lists for phonics accuracy, ensure each round has enough unique distractors, and test every game end-to-end.
- Validate on mobile and run a production build before merging.

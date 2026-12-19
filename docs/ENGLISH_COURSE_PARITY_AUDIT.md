# English course parity audit

Date: 2026-12-13

## Baseline findings

- Polish has a 32-letter alphabet, a 32-stop lesson path, a picture/word dictionary, five shared game types, an adventure, and a parent progress view.
- English previously had 12 vocabulary topics, word cards, and listen-and-choose practice.
- English was missing its own alphabet screen, shared games, adventures, and a separate XP/stars economy.
- The parent dashboard had separate English word statistics but did not yet show separate English rewards and adventure progress.

## Implemented in feature/english-course-parity

1. English A–Z alphabet with picture-word examples, speech playback, and separately persisted learned-letter progress.
2. English learning-path navigation and shortcuts for Alphabet, Games, and Adventures.
3. English curriculum expanded from 12 to 26 sequential themed units. The first two units introduce letters A–J and their first words before the existing vocabulary themes.
4. Existing memory, missing-picture, listening, first-letter, and word-building games use English vocabulary when opened from English Games. English speech synthesis is selected in those games.
5. English adventure island path with listen-and-choose tasks, persistent progress, and its own rewards.
6. English lesson, adventure, and word-building rewards use separate `psk-english-xp` and `psk-english-stars` storage keys. Existing Polish XP/stars remain in their original keys and are not overwritten by English activity.
7. Parent area shows English alphabet, completed units, word mastery, accuracy, sessions, English XP/stars, and adventure progress alongside Polish progress.
8. Parent reset now clears both language profiles together, consistent with the existing “reset all progress” confirmation.
9. GitHub Actions now runs the production build for pull requests targeting main as well as manual runs and main pushes.

## Validation checklist — run before merging

- [ ] `npm.cmd run build` succeeds on Windows and GitHub Actions.
- [ ] English path starts with A–E and F–J and unlocks units in sequence.
- [ ] All 26 alphabet letters can be selected, spoken, and marked learned.
- [ ] Each of the five games works in English and uses English words/audio.
- [ ] English adventure answers advance only on correct choices and persist after reload.
- [ ] English XP/stars increase without changing Polish XP/stars; Polish rewards do not change English totals.
- [ ] Parent area reports both language profiles accurately.
- [ ] Reset clears both profiles only after confirmation.
- [ ] Tablet and desktop layouts have no overflow, clipped controls, or unreachable buttons.
- [ ] Local AI tutor follows the active target language in both courses.

## Notes

- Progress is stored locally first and synchronized with the linked server child profile after a parent signs in and links the profile. Offline changes remain on the device and are retried when connectivity returns. Polish and English progress use separate storage keys and reward totals.
- The English curriculum is a beginner/A1 starter pathway, not a complete certified CEFR A1–C2 curriculum. It needs educator review and further graded grammar, listening, speaking, and reading content.
- Do not merge or publish until the validation checklist is completed.


## Source-count correction — 2026-12-18

The earlier 26-unit figure above describes a previous implementation snapshot and is no longer the current baseline. Recounting the current `main` source at commit `58c590f13c677707847e22940ca6cf8a7d21771f` shows 12 original themed units, 2 alphabet-introduction units prepended to the course, and 8 extension units: 22 course units in total. The A–Z alphabet screen is separate from those units. Use the live source as the authority when future lesson packs are added; do not rely on this historical audit count.

The 22 units remain a beginner starter course, not evidence of full CEFR A1. See [the CEFR curriculum implementation plan](CEFR_CURRICULUM_IMPLEMENTATION_PLAN.md) for the target Pre-A1/A1 structure and mapping.

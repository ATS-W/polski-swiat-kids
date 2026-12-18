# CEFR Curriculum Implementation Plan — Pre-A1 to B1

Date: 2026-12-18  
Repository baseline: `main` at `58c590f13c677707847e22940ca6cf8a7d21771f`

## 1. Product decision

Build two independent child-learning courses: Polish and English. Each course has its own curriculum, lesson IDs, vocabulary, grammar sequence, assessments, completion state, XP and stars. The interface/explanation language (Russian or Polish) is independent from the target language.

The implementation target is Pre-A1, A1, A2 and B1. This document specifies Pre-A1 and A1 in lesson-level detail and defines the A2/B1 progression contract. It is a curriculum design target, not a claim of accredited CEFR certification. A qualified Polish/English teacher should review the final content and assessment tasks.

### Learning principles

- Target learner is an early reader and may not yet be able to type.
- Pre-A1 activities must not require free typing: listen-and-select, picture choice, matching, sorting, drag-and-drop, letter/syllable/word assembly, and optional speech repetition.
- A1 introduces supported word and sentence construction. Keyboard writing is optional at first and introduced gradually.
- Every lesson has a listening model, comprehensible visual context, guided practice, retrieval practice and a short exit check.
- Speaking practice is offered without forcing microphone access. Browser speech playback is a model, not an assessment of the child's pronunciation.
- Do not use translation as the only evidence of understanding. Include picture, audio and meaning-based tasks.
- Teach pronunciation contrasts explicitly, but do not describe Polish letters as having perfectly equivalent Russian sounds.
- Use spaced review and interleaving. Revisit old vocabulary in new sentence contexts.
- Do not unlock a level solely because a child completed a fixed number of lessons.

## 2. Level architecture and exit outcomes

| Level | Main outcome | Writing/input expectation |
|---|---|---|
| Pre-A1 | Recognise familiar sounds, letters and words; understand classroom language; use rehearsed greetings and chunks | No free typing required; select, match, assemble |
| A1 | Understand and use familiar everyday expressions; exchange simple information; describe immediate surroundings | Word tiles and sentence frames first; short independent writing only when ready |
| A2 | Communicate in routine tasks; describe background, immediate needs and past/future events in simple connected language | Short messages, descriptions and connected paragraphs |
| B1 | Understand main points on familiar matters; handle many everyday situations; produce simple connected text and give reasons | Independent short texts, narratives, opinions and practical messages |

### Skill evidence

Each course records separate evidence for:
- Listening: identify words, follow instructions, understand short exchanges and short recordings.
- Speaking: repeat/produce words and rehearsed phrases; answer simple prompts. Record "not assessed" when microphone/speech recognition is unavailable.
- Reading: letter-sound recognition, decoding, word recognition, sentence and short-text comprehension.
- Writing: Pre-A1 assembly and copying readiness; A1 supported sentences; A2 connected short text; B1 coherent text for a stated purpose.

A level gate should require a minimum overall score and minimum evidence in every skill, with accommodations for skills that cannot be assessed by the current device. Suggested initial thresholds are 80% for lesson checks, 75% for module reviews and 70% in each assessed skill at a level gate. These are product thresholds to calibrate with pilot data, not official CEFR cut scores.

## 3. Polish course — Pre-A1 (20 core lessons)

### PL-PA-01 — Getting started
1. `pl-pa-01-greetings`: cześć, dzień dobry, do widzenia, pa; respond to a greeting.
2. `pl-pa-02-classroom`: słuchaj, popatrz, wybierz, powtórz, jeszcze raz; follow one-step instructions.
3. `pl-pa-03-yes-no`: tak, nie, proszę, dziękuję; select an appropriate response.
4. `pl-pa-04-name`: Jak masz na imię? Mam na imię…; rehearse a personal introduction.

### PL-PA-02 — Polish alphabet and sound awareness
5. `pl-pa-05-vowels`: A, E, I, O, U, Y; identify letter names and initial sounds.
6. `pl-pa-06-consonants-1`: B, C, D, F, G, H, K, L, M, N, P, R, S, T, W, Z.
7. `pl-pa-07-diacritics-1`: Ą, Ć, Ę, Ł; visual discrimination and example words.
8. `pl-pa-08-diacritics-2`: Ń, Ó, Ś, Ź, Ż; visual discrimination and example words.
9. `pl-pa-09-case-forms`: uppercase/lowercase matching for all Polish letters.
10. `pl-pa-10-letter-sound-review`: hear a target sound/letter and select it; distinguish letter name from sound.

### PL-PA-03 — Polish letter combinations and syllables
11. `pl-pa-11-sz-cz`: recognise SZ and CZ in familiar words.
12. `pl-pa-12-rz-ch`: recognise RZ and CH; introduce that spelling and sound are not a one-to-one rule.
13. `pl-pa-13-digraphs`: SZ, CZ, RZ, CH, DZ, DŹ, DŻ as visual chunks; hear them in model words.
14. `pl-pa-14-syllable-building`: combine simple open syllables; tap/drag syllable cards.
15. `pl-pa-15-first-words`: build and recognise short familiar words from syllable/letter tiles.

### PL-PA-04 — First semantic fields
16. `pl-pa-16-colours-shapes`: czerwony, niebieski, żółty, zielony, koło, kwadrat.
17. `pl-pa-17-numbers`: jeden–dziesięć; count pictured objects.
18. `pl-pa-18-animals`: kot, pies, ryba, ptak, koń, żaba; identify by audio and picture.
19. `pl-pa-19-family`: mama, tata, brat, siostra, babcia, dziadek.
20. `pl-pa-20-prea1-review`: mixed listening, letter recognition, picture vocabulary and rehearsed phrases.

**PL Pre-A1 exit evidence:** recognise the Polish alphabet including diacritics; identify selected common letter combinations; understand familiar classroom instructions; identify at least 40–60 high-frequency concrete words from audio/pictures; respond to greetings and give a rehearsed name phrase. Do not require fluent reading or independent writing.

## 4. Polish course — A1 (24 core lessons)

### PL-A1-01 — Personal information
1. `pl-a1-01-introductions`: name, greeting, polite forms; `być`, personal pronouns.
2. `pl-a1-02-age-numbers`: age, numbers 0–20; `mieć` in familiar patterns.
3. `pl-a1-03-origin-languages`: country/city/language; skąd, gdzie, jaki/jaka.
4. `pl-a1-04-profile-dialogue`: exchange name, age and origin; consolidate questions and answers.

### PL-A1-02 — Family and home
5. `pl-a1-05-family`: family members; gender and basic noun forms.
6. `pl-a1-06-describe-people`: simple adjectives, agreement in gender and number.
7. `pl-a1-07-home-rooms`: rooms and furniture; jest/są.
8. `pl-a1-08-location`: na, w, pod, obok; answer Gdzie jest…? Use high-frequency locative chunks before explaining case paradigms.

### PL-A1-03 — Everyday life and preferences
9. `pl-a1-09-daily-routine`: common daily verbs; present tense in high-frequency patterns.
10. `pl-a1-10-likes`: lubić, nie lubić; infinitive after lubić in familiar phrases.
11. `pl-a1-11-food`: food and drinks; basic accusative chunks (jem jabłko, piję wodę).
12. `pl-a1-12-shopping`: prices, quantities and polite requests; poproszę, ile kosztuje?

### PL-A1-04 — School and surroundings
13. `pl-a1-13-school`: classroom objects and subjects; ten/ta/to.
14. `pl-a1-14-instructions`: classroom commands and simple imperatives.
15. `pl-a1-15-clothes-colours`: clothing and adjective agreement.
16. `pl-a1-16-weather-seasons`: weather, days and seasons; dziś/jutro.

### PL-A1-05 — Free time and town
17. `pl-a1-17-hobbies`: hobby verbs and preference questions.
18. `pl-a1-18-sport-abilities`: umieć/móc in simple chunks; can/cannot do.
19. `pl-a1-19-town-places`: common places; gdzie? dokąd? Basic destination phrases.
20. `pl-a1-20-directions`: left/right/straight and simple directions; guided role-play.

### PL-A1-06 — Communication and review
21. `pl-a1-21-time-calendar`: clock times, days and dates at an age-appropriate level.
22. `pl-a1-22-dialogues`: combine introductions, shopping, school and town dialogues.
23. `pl-a1-23-short-description`: create a 4–6 sentence supported description of self/family/room.
24. `pl-a1-24-level-check`: integrated listening, speaking prompt, reading and supported writing.

**Polish A1 grammar coverage:** personal pronouns; być and mieć; present-tense high-frequency verb patterns and regular conjugation groups; noun gender and plural; adjective agreement; question words; negation; basic word order; high-frequency preposition + case chunks; introductory nominative/accusative/locative use in fixed everyday contexts; modal ability expressions; simple imperatives. Avoid presenting a full case table as a prerequisite for A1.

## 5. English course — Pre-A1 (20 core lessons)

### EN-PA-01 — First communication
1. `en-pa-01-greetings`: hello, hi, goodbye, bye; respond to greetings.
2. `en-pa-02-classroom`: listen, look, choose, point, match, repeat.
3. `en-pa-03-social-words`: yes, no, please, thank you.
4. `en-pa-04-first-chunks`: I am…, My name is…, This is…

### EN-PA-02 — Alphabet and phonics readiness
5. `en-pa-05-letters-a-e`: A–E; letter names and familiar anchor words.
6. `en-pa-06-letters-f-j`: F–J.
7. `en-pa-07-letters-k-o`: K–O.
8. `en-pa-08-letters-p-t`: P–T.
9. `en-pa-09-letters-u-z`: U–Z.
10. `en-pa-10-letter-forms`: uppercase/lowercase matching and alphabet review.

### EN-PA-03 — Sound awareness and first decoding
11. `en-pa-11-short-vowels`: introductory short vowel sounds in CVC words.
12. `en-pa-12-consonant-sounds`: common consonant sounds and initial/final sound awareness.
13. `en-pa-13-cvc-blending`: blend and segment simple CVC words with counters/cards.
14. `en-pa-14-common-digraphs`: sh, ch, th, ck as early visual/phonics chunks; avoid overloading.
15. `en-pa-15-first-reading`: decode a small controlled set of taught words.

### EN-PA-04 — First topics
16. `en-pa-16-colours`: basic colours and picture identification.
17. `en-pa-17-numbers`: numbers 1–10 and counting.
18. `en-pa-18-animals`: common animals.
19. `en-pa-19-family`: mum/mom, dad, sister, brother, baby; note dialect variants.
20. `en-pa-20-prea1-review`: mixed listening, alphabet, phonics, vocabulary and chunks.

**English Pre-A1 exit evidence:** recognise A–Z; identify a taught set of letter sounds; blend a small controlled set of simple CVC words; understand classroom instructions; identify familiar concrete words; use rehearsed greetings and personal chunks. Do not require independent spelling of untaught words.

## 6. English course — A1 (24 core lessons)

### EN-A1-01 — About me
1. `en-a1-01-introductions`: greetings, names, `be` affirmative.
2. `en-a1-02-age-numbers`: age and numbers; `be` questions/short answers.
3. `en-a1-03-origin`: country, city and nationality vocabulary; Where are you from?
4. `en-a1-04-personal-profile`: short guided introduction; subject pronouns and possessive adjectives.

### EN-A1-02 — Family and home
5. `en-a1-05-family`: family words; possessives.
6. `en-a1-06-describing-people`: basic adjectives; `be` + adjective.
7. `en-a1-07-home`: rooms and furniture; `there is/there are`.
8. `en-a1-08-where-things-are`: in, on, under, next to; location questions.

### EN-A1-03 — Everyday life
9. `en-a1-09-daily-routines`: Present Simple affirmative; common verbs.
10. `en-a1-10-likes`: like/don't like + nouns and -ing chunks.
11. `en-a1-11-food`: food, drinks and basic countable/uncountable chunks.
12. `en-a1-12-shopping`: prices, quantities, polite requests; how much/how many in supported contexts.

### EN-A1-04 — School and world
13. `en-a1-13-school`: school subjects and objects; a/an/the introduction.
14. `en-a1-14-instructions-abilities`: imperatives and can/can't.
15. `en-a1-15-clothes`: clothes, colours and simple descriptions.
16. `en-a1-16-weather-time`: weather, days, months and basic time expressions.

### EN-A1-05 — Free time and town
17. `en-a1-17-hobbies`: hobbies and Present Simple questions.
18. `en-a1-18-sports-abilities`: can/can't; simple frequency adverbs.
19. `en-a1-19-town-places`: places in town; there is/are review.
20. `en-a1-20-directions`: go straight, turn left/right; simple location exchanges.

### EN-A1-06 — Communication and review
21. `en-a1-21-now-actions`: introductory Present Continuous for actions happening now; contrast only in familiar examples.
22. `en-a1-22-dialogues`: integrated everyday dialogues.
23. `en-a1-23-short-description`: supported 4–6 sentence description.
24. `en-a1-24-level-check`: integrated listening, speaking prompt, reading and supported writing.

**English A1 grammar coverage:** be; subject/object pronouns in common phrases; possessive adjectives; a/an/the introduction; singular/plural nouns; have got; there is/are; Present Simple affirmative/negative/questions; basic Present Continuous; can/can't; imperatives; prepositions of place; basic countable/uncountable chunks; question words; basic conjunctions (and, but, because).

## 7. A2 and B1 progression contract

Do not build these as ungraded extensions of A1 vocabulary. They need a separately reviewed syllabus and level-gate assessments.

### A2 — Polish and English
- Everyday transactions: shops, services, travel, appointments, directions and plans.
- Describe past events, routines, people, places and experiences in connected sentences.
- Express preferences, needs, invitations, agreement/disagreement and simple reasons.
- Understand the main information in short clear announcements, messages and conversations.
- Grammar progression: past and future reference; comparison; common modal forms; expanded pronouns and prepositions; basic subordinate clauses; connectors; high-frequency Polish case patterns and verb aspect exposure in context; English Past Simple, going to/will, comparatives, countable/uncountable, some/any, modals and introductory Present Perfect.
- Writing: short messages, invitations, descriptions, simple stories and practical notes.

### B1 — Polish and English
- Handle common situations while travelling/studying; describe experiences, plans, hopes and goals.
- Explain opinions and give simple reasons; narrate events in a connected sequence.
- Understand main points of clear standard speech on familiar topics and read straightforward factual texts.
- Grammar progression: control of common tense/aspect patterns; conditionals and complex sentences; passive/indirect speech exposure where appropriate; Polish case government, aspect pairs and subordinate clauses; English Present Perfect, Past Continuous, conditionals, passive, reported speech and relative clauses.
- Writing: coherent connected texts, personal narratives, opinion paragraphs, practical/formal and informal messages.

## 8. Mapping existing content to the new curriculum

Baseline inspected from `main` commit `58c590f`. Do not delete existing content until replacement lessons pass parity tests.

### Polish

| Existing asset | Decision | Target mapping |
|---|---|---|
| 32 sequential alphabet lessons | KEEP as reusable letter-practice micro-lessons; REORGANISE into PL-PA-02/03 | Preserve current IDs/progress; group in the new Pre-A1 map. Add explicit sound/diacritic/digraph learning outcomes and review checkpoints. |
| 15 beginner thematic packs | KEEP and REWORK prompts/assessment where needed | Greetings, family, colours, numbers, animals, food, home, body, clothes, toys, school, routine, weather, transport, town. Map into PL-PA-01/04 and PL-A1 modules. |
| 4 intermediate packs | REWORK, do not label them as a completed CEFR level | Sentence building, singular/plural, verbs, descriptions become selected A1 practice; add missing explicit teaching and assessments. |
| Existing picture/audio choice tasks | KEEP | Reuse as activity templates, not as evidence that all four skills are covered. |
| Existing `beginner` / `intermediate` labels | REPLACE with explicit CEFR stage metadata in the curriculum layer | Keep legacy values for migration compatibility until data migration is tested. |

The Polish course currently has 32 alphabet lessons + 19 thematic lessons = 51 lesson records. The 19 thematic packs include 15 tagged beginner and 4 tagged intermediate in `src/lesson-expansion.js`. This is not yet a full A1 syllabus.

### English

At the inspected baseline, `src/main.js` defines 12 original themed units and prepends 2 alphabet-introduction units; `src/lesson-expansion.js` contributes 8 extension units: **22 units total**. The A–Z alphabet is also available as a separate screen. This differs from the older parity document's count of 26 and from a prior audit estimate of 34; use the live source count of 22 for this baseline and correct documentation after implementation.

| Existing asset | Decision | Target mapping |
|---|---|---|
| A–Z alphabet screen | KEEP | Connect to EN-PA-02 and EN-PA-03; add sound/phonics sequence. |
| 2 alphabet-introduction units | KEEP and REWORK | EN-PA-02; add systematic letter-sound and case review. |
| 12 original themed units | KEEP and REORDER | greetings, colours, numbers, animals, family, toys, food, body, clothes, school, weather, actions. Map to EN-PA-01/04 and EN-A1 modules. |
| 8 extension units | KEEP selectively and REWORK | phonics, pronouns, actions, prepositions, singular/plural, sentence patterns, question words, daily sequence. Map to Pre-A1 phonics and A1 grammar/communication. |
| English word review and separate XP/stars | KEEP | Extend to level/module/skill evidence without merging with Polish progress. |

## 9. Required data model and implementation sequence

### Curriculum data contract

Create a curriculum module separate from the large UI entry point. Every lesson must declare:

- `id`: stable, language-prefixed ID (never renumber an existing legacy ID).
- `language`: `pl` or `en`.
- `cefrLevel`: `pre-a1`, `a1`, `a2` or `b1`.
- `moduleId`, `order`, `title`, `ageBand`.
- `objectives`: observable can-do statements.
- `vocabulary`: target words with target-language audio text, meaning, image key and tags.
- `grammar`: explicit focus and prerequisites.
- `skills`: one or more of listening, speaking, reading, writing.
- `activities`: typed task schema with prompt/localisations, stimulus, choices, answer key and feedback.
- `assessment`: item count, scoring rule, skill mapping and retry policy.
- `completionCriteria`: mastery threshold and required evidence.
- `reviewLinks`: IDs of earlier objectives/words to revisit.

Use a validated schema and reject unknown activity kinds. Do not place child names or personal data in curriculum content.

### Suggested file layout

```text
src/curriculum/
  schema.js
  polish-pre-a1.js
  polish-a1.js
  english-pre-a1.js
  english-a1.js
  curriculum-index.js
  curriculum-validation.js
  curriculum-progress.js
tests/
  curriculum-schema.test.mjs
  curriculum-coverage.test.mjs
  curriculum-progress.test.mjs
docs/
  CEFR_CURRICULUM_IMPLEMENTATION_PLAN.md
```

### Implementation order (all changes on a feature branch)

1. Freeze the current baseline and preserve all legacy lesson IDs and progress keys.
2. Add the curriculum schema and validation tests before adding UI.
3. Add complete Polish and English Pre-A1/A1 lesson metadata, starting with the 20 + 24 lesson maps in this document.
4. Build a legacy-to-curriculum mapping table; do not silently mark an old lesson as a CEFR lesson unless its objectives and assessment satisfy the new definition.
5. Add lesson renderer adapters for existing task kinds; preserve current games and non-typing activities.
6. Add skill-level evidence and module review; mark unavailable speech assessment as `not-assessed`, never as failure.
7. Add independent per-language level/module progress, XP and stars. Preserve legacy progress and migrate only with deterministic, tested mappings.
8. Connect Leo to the active lesson's objectives, target vocabulary, grammar focus, next lesson ID and explanation language. Leo must not invent lesson state or jump back to lesson 1.
9. Extend the parent dashboard with level, module, skill evidence, last activity and review recommendations; do not expose unnecessary child personal data.
10. Update retrieval knowledge by language and level; keep Polish and English stores isolated and shared pedagogy separate.
11. Run unit, migration, build, accessibility and device tests. Merge only after GitHub Actions passes and the parent/child flows are manually verified.

### Test requirements

- Unique, stable lesson IDs; correct ordering and no missing prerequisites.
- All lesson references point to existing vocabulary, audio/image keys and review targets.
- All four skills have planned evidence at level gates; speaking can be explicitly not assessed.
- No Pre-A1 activity requires keyboard/free-text entry.
- Answer keys are valid and every choice question has one unambiguous correct answer.
- English and Polish progress, XP, stars and weak-word review never cross-contaminate.
- Legacy completed lessons remain completed after migration, but are not automatically treated as full CEFR mastery.
- Lesson continuation uses stable IDs and first-uncompleted curriculum item, not hard-coded lesson number 1.
- Leo response language follows the selected explanation language while target-language examples stay in the target language.
- Parent dashboard totals reconcile with child profile data and offline sync.
- Responsive, keyboard-accessible and screen-reader-usable controls; audio controls have visible text alternatives.

## 10. Acceptance criteria for the full initiative

The initiative is complete only when:
- Both courses expose Pre-A1 and A1 as structured curricula with explicit learning outcomes.
- The A2/B1 architecture is documented and can be added without redesigning progress storage.
- Every lesson has a skill map, assessment and completion rule.
- The legacy lesson mapping is implemented and tested.
- The child can complete Pre-A1 without typing.
- The parent view reports independent Polish/English level and skill progress.
- Leo correctly explains the current lesson and proposes the actual next lesson in Russian or Polish.
- GitHub CI passes; build and tests are green; no live deployment is assumed from source inspection alone.

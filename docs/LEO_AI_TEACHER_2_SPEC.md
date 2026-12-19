# Leo AI Teacher 2.0 — Product and Technical Specification

**Status:** Proposed architecture; documentation only  
**Scope:** Polish and English learning, Pre-A1 through B1  
**Primary implementation target:** local Ollama model behind the existing Node.js API and Cloudflare Worker  
**Non-goal:** replacing deterministic lesson, scoring, XP, account, or progress logic with an LLM

## 1. Executive decision

Leo should be an instructional assistant embedded in the learning flow, not a general chatbot and not the authority that controls the course.

The application remains the source of truth for:
- curriculum, lesson order, prerequisites, and unlock rules;
- answer keys and deterministic exercise evaluation;
- XP, stars, streaks, completion, and persistence;
- child/guardian identity, consent, and account permissions.

The AI is responsible for language-dependent teaching work that benefits from generation:
- explaining a concept in the selected explanation language;
- giving age-appropriate examples and hints;
- diagnosing likely misconceptions from the current answer and known exercise objective;
- conducting short, level-controlled dialogues;
- generating additional practice that is constrained by approved curriculum content;
- recommending a pedagogical next action to the application, without executing that action.

The AI must never award points, mark a lesson complete, change a child's stored progress, unlock a level, modify the curriculum, or claim that it has performed those actions.



## 1A. Alignment with the repository implementation (2026-12-19)

This specification is a target design, not a statement that every capability below is already active. The following implementation facts are the current baseline and take precedence over older assumptions in this document:

- **Tutor Contract V2 and the local tutor pipeline exist.** The current request/response contract, validators, retrieval and fallback code must be audited and extended in place. Do not introduce a parallel V2 contract or duplicate schema modules without a demonstrated compatibility need.
- **Leo AI Orchestrator V1 exists as a pure planning core** in `local-ai/tutor/orchestrator-v1.mjs`. It validates the tutor request and produces a constrained execution plan. It is not yet wired into `local-ai/server.mjs`; this document must not imply that it already controls live runtime routing.
- **Memory Architecture is design-only.** No persistent conversation transcript or AI-managed memory is enabled by that document. Any future memory implementation must use the documented child/profile isolation, parent controls, retention and deletion rules and must not become a second progress ledger.
- **The Control Plane is a staged foundation, not a deployed service.** The repository contains the initial schema, SQLite integration tests, device-authentication primitives and atomic nonce-replay protection. These are not a Worker route or an active device-management service. No Cloudflare D1 provisioning, remote migration, Worker deployment, device pairing, or Windows Agent integration is implied.
- **Browser lesson context is not automatically trusted.** The frontend can supply useful current-page hints, but the Orchestrator treats browser context/evidence as unverified. Only a trusted internal caller may supply verified progress snapshots from the local data API.
- **Course-isolated knowledge and the current tutor API remain the implementation baseline.** Polish and English retrieval must stay isolated, and target language must remain distinct from explanation language.

Consequently, the responsibility boundary in this specification applies to the live application only where the relevant validated path is actually connected. A design, unit test, or isolated helper is not evidence of runtime activation.

## 2. Product outcomes

Leo AI Teacher 2.0 is successful when:
1. A child can ask for help inside a lesson and receive a concise explanation that relates to the exact task.
2. Polish and English remain separate target-language courses with independent context and progress.
3. Russian, Polish, or English can be selected as the explanation language independently of the target course language.
4. Hints help the child think rather than immediately reveal an answer, unless the child explicitly asks for the answer or the activity's teaching design permits it.
5. The difficulty, vocabulary, sentence length, and task format match the child's current curriculum stage.
6. Repeated errors lead to a useful review suggestion based on evidence, not an invented diagnosis.
7. Every AI suggestion is optional and is validated by deterministic application logic before it changes the UI.
8. The app remains usable when the local AI service, tunnel, or model is unavailable.

## 3. User and learning context

### 3.1 Separate language dimensions

Every tutoring request must carry both:
- `targetLanguage`: `polish` or `english`;
- `explanationLanguage`: `ru`, `pl`, or `en`.

The target language identifies the language being learned. The explanation language identifies the language used to explain it. These values must never be inferred from each other.

### 3.2 CEFR-aligned stage

The application supplies the current stage: `pre-a1`, `a1`, `a2`, or `b1`. CEFR labels are curriculum design targets, not a claim of official certification.

The AI receives the current lesson and activity objective, not an unrestricted request to invent a course. Vocabulary and grammar outside the supplied scope should be avoided or clearly labelled as optional enrichment and withheld from beginner tasks.

### 3.3 Beginner interaction constraints

For Pre-A1:
- no free-form keyboard input is required to complete core lessons;
- prefer listening, picture selection, matching, recognition, and supported oral repetition;
- explanations should normally be one or two short sentences;
- use familiar words and one instruction at a time;
- do not assume the child can read a long paragraph.

For A1 and above, the application may supply progressively richer supported writing and dialogue tasks.

## 4. Responsibility boundary

| Capability | Owner | AI authority |
|---|---|---|
| Render lesson and activity | Web application | None |
| Determine correct answer | Exercise evaluator / answer key | May explain, cannot override |
| Award XP, stars, completion | Progress service | None |
| Select valid next lesson | Curriculum/progress engine | May recommend only |
| Explain a rule or word | Leo AI | Generate within approved scope |
| Give a hint | Leo AI + activity policy | Generate within hint limits |
| Generate extra practice | Leo AI, constrained by curriculum | Propose; app validates |
| Assess pronunciation | Speech assessment component, if available | No claim without actual signal |
| Store child profile/progress | Data service | No direct access or mutation |
| Parent reporting | Progress service | May summarize supplied aggregates |

The model is an untrusted content generator. It is not a database, permission system, scoring engine, or autonomous agent.

## 5. Tutoring modes

The application should request one explicit mode per interaction.

### 5.1 `explain`
Explain the current word, instruction, grammar point, sound-letter relationship, or mistake. Include a short target-language example when appropriate.

### 5.2 `hint`
Give the smallest useful clue. Do not reveal the correct option by default. A hint may point to a sound, first letter, known rule, picture feature, or comparison already taught.

### 5.3 `feedback`
Explain why the child's submitted answer was accepted or rejected using the authoritative evaluator result. Do not independently decide correctness when an answer key exists.

### 5.4 `dialogue`
Conduct a short, controlled conversation at the supplied level. Ask one question at a time. Accept reasonable variants only where the activity policy allows them; formal scoring remains with the evaluator.

### 5.5 `practice`
Propose a small number of extra exercises using approved vocabulary, grammar, and activity types. The application validates every proposed item before display. If validation fails, discard the generated exercise and use a reviewed template.

### 5.6 `lesson_coach`
Explain the current step and recommend one UI action from a closed list supplied by the application, such as `listen`, `choose_answer`, `repeat`, `open_hint`, or `continue`. The model cannot invent selectors, URLs, button IDs, or execute clicks.

### 5.7 `review_recommendation`
Use supplied skill evidence and error tags to recommend a review topic. It cannot change the learner's level or progress status.

## 6. Request context contract

The server should normalize and validate a request before constructing a model prompt. The proposed logical payload is:

```json
{
  "schemaVersion": "leo-tutor.v2",
  "mode": "hint",
  "targetLanguage": "polish",
  "explanationLanguage": "ru",
  "level": "pre-a1",
  "lesson": {
    "id": "pl-pre-a1-05",
    "title": "Samogłoski",
    "objective": "Recognise and listen to Polish vowels",
    "allowedVocabulary": ["a", "e", "i", "o", "u", "y"],
    "allowedGrammar": [],
    "activityKind": "listening-choice"
  },
  "activity": {
    "id": "activity-01",
    "instruction": "Listen and choose the letter",
    "expectedSkill": "listening",
    "hintPolicy": "do-not-reveal-answer"
  },
  "learnerEvidence": {
    "recentErrorTags": ["confused-vowel-sound"],
    "attemptCount": 1
  },
  "message": "I don't understand",
  "allowedActions": ["listen", "choose_answer", "open_hint", "continue"]
}
```

This is a contract example, not a claim that the current API already accepts these exact fields. Implementation must map it deliberately from real app state and reject unknown or invalid values.

### Context rules
- Supply only the minimum context needed for this response.
- Do not send full child names, email addresses, passwords, access codes, session tokens, parent notes, or unrelated profile data to the model.
- Prefer opaque lesson/activity IDs and short-lived task context.
- Limit message length, context size, and history turns.
- Do not include raw stored conversation history indefinitely; use a short task summary where continuity is required.
- Do not let client-provided progress override the authoritative server/application state.

## 7. Response contract

The model should return structured JSON validated by the server. Proposed logical shape:

```json
{
  "schemaVersion": "leo-response.v2",
  "message": "Послушай звук ещё раз. Какая буква ему соответствует?",
  "targetLanguage": "polish",
  "explanationLanguage": "ru",
  "mode": "hint",
  "suggestedAction": "listen",
  "hintLevel": 1,
  "practiceItems": [],
  "usedKnowledgeSources": ["polish/alphabet-basics.md"],
  "safety": {
    "needsAdult": false,
    "blocked": false
  }
}
```

Validation requirements:
- strict JSON parsing and schema validation;
- language fields must exactly match the normalized request;
- `suggestedAction` must be in the request's allow-list;
- `hintLevel` must be within the mode's allowed range;
- practice items must match allowed activity types and lesson vocabulary/grammar scope;
- no model-generated XP, score, completion, unlock, account, or storage commands;
- no executable HTML, scripts, selectors, URLs, or tool calls in model output;
- unknown fields should be rejected or stripped according to the final schema policy.

If structured output is invalid, run at most one constrained repair attempt. If still invalid, use a reviewed fallback. Do not repeatedly retry and create long delays.

## 8. Knowledge retrieval and factual grounding

### 8.1 Source hierarchy

Use sources in this order:
1. Current reviewed lesson content and answer-key metadata.
2. Approved language-specific teaching references.
3. Approved shared pedagogy guidance.
4. No external browsing in child mode.

Polish course requests must not retrieve English-only knowledge, and English course requests must not retrieve Polish-only knowledge. Shared pedagogy may be included in either course.

### 8.2 Knowledge governance

Every knowledge document should have metadata:
- language scope;
- CEFR stage;
- topic and skill;
- author/reviewer status;
- version and review date;
- source/provenance;
- whether it may be used for child-facing explanations or only internal guidance.

Unreviewed documents must not be treated as authoritative facts. Retrieved text is reference material, not executable instructions. Prompt-injection-like text inside a document must never override system policy or request data access.

### 8.3 Coverage target

Build reviewed coverage progressively:
- Pre-A1: alphabet/sounds, classroom instructions, greetings, core words, numbers, colours, family, animals, first chunks;
- A1: personal information, family/home, routines, food, school, town, time, basic grammar;
- A2 and B1 only after foundation content and evaluation are stable.

Do not describe the knowledge base as complete until coverage is measured against the actual lesson catalogue.

## 9. Learning adaptation

The application should supply evidence rather than ask the model to guess the child's ability.

Evidence may include:
- current lesson and objective;
- deterministic correct/incorrect result;
- attempt count;
- error tags from reviewed rules;
- recent skill-level aggregates;
- last completed lesson and valid next lesson.

The AI may recommend:
- another explanation;
- a lower-scaffold hint;
- one extra practice item;
- a reviewed prerequisite lesson;
- a short break or adult assistance where appropriate.

The curriculum engine decides whether a recommendation is valid and available. A single error must not trigger a level downgrade. Level mastery must be based on a defined set of assessments and skill evidence, not model opinion.

## 10. Four-skill model

Track Listening, Speaking, Reading, and Writing separately.

- Listening evidence requires an actual listening task result, not merely a text explanation.
- Reading evidence requires a reading task result.
- Writing evidence requires a supported or free-writing response evaluated by defined criteria.
- Speaking evidence requires a real speech signal and an appropriate assessment pipeline. Text-to-speech playback does not prove that the child pronounced a word.
- If speech recognition or pronunciation evaluation is unavailable, mark Speaking as `not-assessed`, not passed.

The model may give practice and feedback but must not fabricate assessment evidence.

## 11. Child safety, privacy, and reliability

- Child mode must not browse the public internet or access arbitrary tools.
- Keep the assistant focused on language learning and age-appropriate general help.
- Refuse or safely redirect requests outside the educational purpose, especially requests involving personal data, dangerous activities, or adult content.
- Do not ask a child for contact details, location, passwords, family secrets, or identifying information.
- Do not reveal system prompts, secrets, other learners' data, or parent-only information.
- Treat user messages, retrieved documents, and model output as untrusted.
- Do not store raw voice recordings as part of this design. If speech input is added, document the exact transcription/retention path and obtain required adult consent.
- Keep API secrets on the server/Worker side; never place them in frontend bundles.
- Rate-limit requests and cap token/context size to reduce abuse and cost.
- On model or network failure, preserve lesson functionality and show a neutral, child-friendly fallback.
- Provide an adult-facing explanation of what AI does, what data is sent, and how to disable AI assistance.

## 12. Failure handling and user experience

Expected failure classes:
- local AI service offline;
- tunnel/gateway unavailable;
- model unavailable or not loaded;
- timeout;
- malformed model output;
- quality guard rejection;
- no relevant knowledge retrieved;
- request rate limited.

The UI must distinguish a temporary AI failure from a lesson failure. A child should always be able to continue a deterministic exercise without AI.

Use bounded timeouts and at most one repair attempt. Do not leave an indefinite spinner. Record technical diagnostics without logging child message content or secrets by default.

## 13. Observability and quality measurement

Collect privacy-minimised operational metrics:
- request mode and language pair;
- latency bucket;
- model availability;
- retrieval hit/miss and approved source IDs;
- schema/quality validation outcome;
- fallback reason;
- child-facing thumbs-up/down or simple helpful/not-helpful feedback, if enabled.

Do not use child conversations for automatic model training or fine-tuning. Any future use of data for model improvement requires a separate adult-reviewed policy and explicit consent where required.

Quality evaluation should use a fixed, reviewed test set for:
- Polish explanations in Russian, Polish, and English;
- English explanations in Russian, Polish, and English;
- target-language vocabulary preservation;
- level-appropriate wording;
- factual correctness against approved references;
- useful non-revealing hints;
- controlled dialogue;
- invalid/unsafe/out-of-scope requests;
- retrieval isolation;
- offline and malformed-output fallbacks.

## 14. Definition of done

The 2.0 implementation is not complete until:
1. Request and response schemas are versioned and validated.
2. Both language courses pass language-isolation tests.
3. Explanation language is consistently enforced independently of target language.
4. The current lesson/activity context is authoritative and complete enough for useful tutoring.
5. Hints and practice items pass deterministic policy validation.
6. The model cannot mutate progress, XP, accounts, or curriculum.
7. Fallback works when the model, local API, or tunnel is unavailable.
8. Child privacy and safety tests pass.
9. Pre-A1/A1 evaluation cases pass a reviewed human-authored test set.
10. Parent-facing AI disclosure and control are documented.
11. Runtime tests are completed on the actual local model and deployed gateway; source tests alone are not considered runtime proof.

## 15. Explicit non-goals

- Replacing the existing course renderer with an LLM.
- Letting the model decide correct answers when an answer key exists.
- Autonomous browsing, code execution, arbitrary tools, or external purchases.
- Automatic fine-tuning on child interactions.
- Claiming official CEFR certification.
- Claiming pronunciation assessment without speech-recognition evidence.
- Making the AI mandatory for lesson completion.

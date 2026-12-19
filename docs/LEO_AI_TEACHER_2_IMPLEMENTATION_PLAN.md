# Leo AI Teacher 2.0 — Implementation Plan

**Status:** Proposed; no runtime code changes in this document-only phase  
**Related specification:** [LEO_AI_TEACHER_2_SPEC.md](./LEO_AI_TEACHER_2_SPEC.md)  
**Implementation principle:** small, testable phases; preserve the current deterministic learning flow and local-AI architecture.

## 1. Baseline and confirmed boundaries

The repository contains a local Node.js AI server, an Ollama integration, a Cloudflare Worker gateway, language-specific retrieval, response-quality checks, Tutor Contract V2, and automated tests for several Leo behaviors. The exact live request path and deployed gateway entry point must be verified from current source and deployment configuration.

The current application also contains deterministic lesson rendering, answer checking, XP/progress handling, lesson navigation, and guided UI behavior. These must remain authoritative.

The current AI knowledge collection is not yet a complete Pre-A1–B1 curriculum reference. The existing quality checks are useful safeguards but do not constitute a formal guarantee of factual correctness. Automated source tests do not prove that the configured local model or live tunnel behaves correctly.

The curriculum metadata proposal in PR #91 is not assumed to be integrated into the runtime. Integration must be handled as a deliberate dependency after the curriculum contract is reviewed.



## 1A. Repository architecture reconciliation (2026-12-19)

This plan is updated against the current `main` branch. It must extend the existing architecture rather than recreate it.

| Existing component | Verified status | Planning consequence |
|---|---|---|
| Tutor Contract V2 and local tutor pipeline | Present in the local AI codebase | Phase 1 begins with contract/code audit and compatibility tests; add or change schemas only where a concrete gap is demonstrated. |
| Leo AI Orchestrator V1 | Pure planning core and tests exist; not wired into `local-ai/server.mjs` | Integration is a separately reviewed runtime change. Until then, do not claim that V1 controls live requests. |
| Leo AI Memory Architecture | Design document only; no transcript persistence enabled by it | Memory implementation remains a later, separately scoped project with child isolation, parent controls and retention/deletion requirements. |
| Local data API | Existing local service is the source of truth for verified progress | Browser-supplied progress is untrusted. Only authenticated internal service responses may be treated as verified evidence. |
| Control Plane foundation | Schema, in-memory SQLite integration coverage, device-authentication primitives and atomic nonce protection exist | No Worker endpoint, D1 database, remote migration, device pairing or Windows Agent integration is active by virtue of these files. |
| Polish/English knowledge retrieval | Language-specific knowledge directories and retrieval tests exist | Preserve isolation; measure actual reviewed coverage instead of creating duplicate retrieval infrastructure. |
| Curriculum metadata proposal (PR #91) | Separate draft work; not assumed to be runtime-integrated | Reconcile IDs/contracts with the live course map before any curriculum runtime migration. Do not couple branches blindly. |

### Updated engineering rules

1. Phase 0 must map the **actual current** browser → gateway/Worker → local Node API → retrieval/model/validator/fallback path, and identify which pieces are active versus isolated prototypes.
2. Phase 1 must audit Tutor Contract V2 first. A new schema module is justified only if it closes a documented contract gap; avoid parallel request/response formats.
3. Phase 2 must distinguish browser hints from trusted progress. Do not label client-provided lesson state as authoritative. A trusted context assembler may use only authenticated local-data snapshots and validated course metadata.
4. Orchestrator V1 wiring, Memory persistence, Control Plane Worker routes, D1 provisioning and Windows Agent work are separate milestones. None is implied by documentation or unit tests, and each requires its own review and explicit deployment decision.
5. The local-first boundary remains: Ollama stays on the home PC; the public static application must not receive model credentials or direct access to local privileged services.

## 2. Workstreams and order

### Phase 0 — Baseline inventory and API contract
**Goal:** establish exactly what the current runtime sends to and receives from the model.

Tasks:
- Trace the frontend tutor call, Worker route, Node.js request handler, retrieval, model call, validators, retry, and fallback.
- Record the actual current request/response fields and normalize them against the 2.0 logical contract.
- Identify all frontend-only values that must not be trusted as authoritative progress.
- Confirm the active Worker implementation and document obsolete/duplicate prototypes.
- Map environment variables and secret ownership without copying secret values into documentation.
- Add a concise architecture diagram and update README claims only after the trace is complete.

Deliverables:
- current-state sequence diagram;
- field-by-field current-to-v2 mapping;
- list of obsolete paths and active deployment entry points;
- baseline tests and known gaps.

Exit criteria:
- every network hop and fallback path is identified from source;
- no uncertainty remains about which Worker code is deployed by the documented workflow;
- no secret values are exposed in logs or docs.

### Phase 1 — Versioned request and response schemas
**Goal:** make the model boundary explicit and machine-validated.

Tasks:
- Add versioned request and response schemas in a dedicated module.
- Normalize target language, explanation language, mode, CEFR stage, lesson context, and allowed actions.
- Reject unsupported language/mode/level values and oversized messages.
- Validate structured model output; do not parse free-form prose as if it were structured data.
- Keep compatibility with the current UI through a small adapter until frontend migration is complete.

Tests:
- missing/invalid fields;
- language pair combinations;
- unknown modes and actions;
- malformed JSON;
- extra forbidden fields;
- overlong message/context;
- schema version mismatch.

Exit criteria:
- every model call receives normalized, validated context;
- every model response is validated before reaching the browser;
- no progress-changing field exists in the AI response contract.

### Phase 2 — Reliable lesson context and language separation
**Goal:** ensure Leo knows exactly what the child is learning now.

Tasks:
- Build a context assembler that explicitly separates untrusted browser lesson hints from verified server-side progress. Use authenticated local-data snapshots for trusted progress; never promote client-supplied state to authoritative evidence.
- Supply target language and explanation language as independent required fields.
- Supply only current lesson objectives, approved vocabulary/grammar, activity type, hint policy, and minimal learner evidence.
- Resolve next-lesson information through the curriculum/progress engine, not model inference.
- Ensure course-isolated retrieval remains in force.
- Add explicit fallback when the current lesson cannot be resolved; do not invent lesson details.

Tests:
- Polish target + Russian explanation;
- English target + Russian explanation;
- Polish target + English explanation;
- English target + Polish explanation;
- no cross-course retrieval;
- invalid or missing lesson IDs;
- completed lesson is never recommended as next;
- stale client progress cannot override server state.

Exit criteria:
- language mixing regression suite passes;
- model receives the same current lesson the UI is showing;
- lesson continuity is grounded in application state.

### Phase 3 — Pedagogical modes and validated action suggestions
**Goal:** turn generic chat into lesson-aware teaching.

Tasks:
- Implement explicit modes: explain, hint, feedback, dialogue, practice, lesson_coach, review_recommendation.
- Make the application choose the mode based on user action and activity state.
- Add per-activity hint policies (for example, do not reveal the answer on the first hint).
- Restrict suggested actions to a server-provided allow-list.
- Validate generated practice against lesson vocabulary, grammar, activity types, and answer-key rules.
- Keep scoring and answer correctness outside the model.
- Add child-friendly fallback templates for each mode.

Tests:
- hints do not reveal answers when prohibited;
- feedback follows evaluator truth;
- practice cannot introduce unapproved vocabulary or unsupported activity types;
- action suggestions cannot contain selectors, URLs, scripts, or unknown actions;
- dialogue stays within the requested level and asks one question at a time;
- AI response cannot award XP or claim completion.

Exit criteria:
- each UI interaction maps to a known tutoring mode;
- invalid generated content is discarded safely;
- lesson completion remains possible with AI disabled.

### Phase 4 — Knowledge base coverage and governance
**Goal:** make explanations dependable and aligned with the actual courses.

Tasks:
- Inventory current knowledge documents and measure topic coverage against the live lesson catalogue.
- Add metadata for language, level, topic, skill, version, reviewer, and child-facing approval.
- Expand reviewed Pre-A1 Polish and English references first.
- Add A1 references after Pre-A1 review; plan A2/B1 only after foundational evaluation is stable.
- Separate factual language references from shared teaching-method guidance.
- Mark unreviewed content as non-authoritative.
- Keep child-mode public internet retrieval disabled.

Priority order:
1. Polish Pre-A1 alphabet, sounds, digraphs, classroom phrases, core vocabulary.
2. English Pre-A1 letter-sounds, blending, classroom phrases, core vocabulary.
3. Polish and English A1 vocabulary, grammar, dialogues, and common error explanations.
4. A2/B1 content after review capacity and test coverage are established.

Tests:
- language/level metadata filters;
- source approval filters;
- retrieval isolation;
- prompt-injection text in retrieved documents is treated as untrusted;
- retrieval miss produces a cautious response or reviewed fallback.

Exit criteria:
- coverage report exists per language, level, topic, and skill;
- every child-facing reference has a review status;
- no claim of full Pre-A1–B1 coverage is made prematurely.

### Phase 5 — Skill evidence and adaptive review
**Goal:** make recommendations evidence-based without delegating assessment to the model.

Tasks:
- Define stable error tags and skill evidence records in the curriculum/progress layer.
- Pass only recent, relevant evidence to Leo.
- Let Leo recommend one review action or one additional practice item.
- Validate recommendations against available curriculum lessons and prerequisites.
- Keep skill mastery and level gates deterministic and assessment-based.
- Mark Speaking as not-assessed until a genuine speech assessment capability exists.

Tests:
- one mistake does not lower a learner's level;
- recommendations reference available lessons only;
- no fabricated Speaking evidence from TTS;
- no automatic mastery from chat messages;
- Polish and English evidence remains independent.

Exit criteria:
- recommendation quality can be evaluated against known evidence;
- curriculum engine, not AI, decides whether a review is valid.

### Phase 6 — Safety, privacy, resilience, and parent controls
**Goal:** make AI assistance safe and optional for a child-facing product.

Tasks:
- Review child-mode boundaries and add out-of-scope request handling.
- Enforce rate limits, payload limits, bounded timeouts, and one repair attempt maximum.
- Redact secrets and minimize child-content logging.
- Ensure no raw voice retention is introduced implicitly.
- Add clear parent-facing explanation of AI use, data flow, and disable control.
- Preserve deterministic lessons when AI or tunnel is offline.
- Confirm no model response can access parent-only information or another learner's data.

Tests:
- unsafe/out-of-scope request handling;
- prompt injection in user and retrieved content;
- rate limiting and oversized payloads;
- offline model, tunnel timeout, and invalid output;
- secret redaction;
- parent/child data boundary tests;
- AI-disabled lesson completion.

Exit criteria:
- AI failure never blocks the course;
- adult-facing AI disclosure and control are available;
- privacy/security tests pass.

### Phase 7 — Evaluation and staged rollout
**Goal:** prove useful quality on the actual configured model, not only in unit tests.

Tasks:
- Create a fixed evaluation set with human-reviewed expected outcomes.
- Evaluate all six target/explanation language pairings that the product supports.
- Test Pre-A1 and A1 before expanding evaluation to A2/B1.
- Measure factual accuracy, language consistency, reading level, hint usefulness, response length, latency, fallback rate, and retrieval grounding.
- Run tests against the actual configured Ollama model and the deployed Worker route.
- Roll out behind a feature flag or parent-controlled setting.
- Compare child task completion with AI enabled and disabled without making AI mandatory.

Suggested initial release gates (to be validated during pilot, not treated as formal CEFR thresholds):
- 100% schema-valid responses after validation/fallback;
- 100% no forbidden progress mutations in tests;
- 100% course-language retrieval isolation;
- at least 95% correct target/explanation language pairing in reviewed evaluation cases;
- at least 95% factual agreement with approved references on tested questions;
- no unresolved critical child-safety or privacy findings;
- AI-off path remains fully functional.

Latency targets should be measured on the real local PC/model and network path before setting a hard product SLO.

## 3. Proposed repository structure

Names are provisional until Phase 0 confirms existing module conventions:

```text
local-ai/
  tutor/
    request-schema.mjs
    response-schema.mjs
    context-builder.mjs
    mode-policy.mjs
    response-validator.mjs
    fallback.mjs
    evaluation/
      cases/
      run-evaluation.mjs
  data/
    knowledge/
      language-school/
        polish/
        english/
      shared-pedagogy/
```

Avoid creating duplicate modules if equivalent functionality already exists. Refactor current code into these boundaries only where it improves separation and testability.

## 4. API and UI integration strategy

1. Preserve the existing endpoint during the transition.
2. Add a versioned internal contract and adapter.
3. Migrate one tutoring mode at a time.
4. Keep current lesson guidance and deterministic exercise behavior intact.
5. Add feature flags for new AI modes.
6. Enable modes first in development/test, then in parent-controlled pilot.
7. Remove compatibility adapters only after telemetry and regression tests show no active dependency.

The browser must never call Ollama directly or receive server secrets.

## 5. Dependencies and sequencing constraints

- Phase 0 must precede code refactoring.
- Phase 1 precedes structured response generation.
- Phase 2 precedes lesson-aware hints and feedback.
- Phase 3 precedes AI-generated practice.
- Phase 4 must precede factual expansion beyond the existing reviewed knowledge.
- Phase 5 depends on stable curriculum/progress evidence contracts.
- Phase 6 is required before child-facing rollout.
- Phase 7 is required before describing the system as a reliable AI teacher.

The Pre-A1/A1 curriculum metadata work in its separate draft PR is a related dependency, not automatically part of this AI specification branch. Reconcile lesson IDs and curriculum contracts before runtime integration; do not merge or couple branches blindly.

## 6. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Model invents facts | Reviewed references, response validation, evaluation set, fallback |
| Language mixing | Separate required language fields, script and language tests |
| Model gives away answers | Activity-specific hint policy and tests |
| Model recommends wrong lesson | Curriculum engine validates every recommendation |
| AI changes progress | No mutation API or progress command in model contract |
| Slow local model/tunnel | Bounded timeout, fallback, AI-optional lessons |
| Knowledge prompt injection | Treat retrieved text as untrusted data |
| Sparse knowledge base | Coverage report and reviewed content backlog |
| False Speaking assessment | Require speech evidence; otherwise not-assessed |
| Confusion over deployed Worker | Identify active deployment workflow before modifying Worker code |

## 7. Immediate next engineering tasks

The first implementation PR after this plan should contain only Phase 0 and Phase 1 foundations:
1. Map current request/response path from the browser through the active Worker to Node/Ollama.
2. Document the actual deployed Worker entry point and obsolete prototype paths.
3. Add versioned request/response schema modules and unit tests without changing lesson behavior.
4. Add a compatibility adapter for the existing UI.
5. Add tests proving that AI output cannot change XP, lesson completion, unlocks, or stored progress.

Do not implement generated exercises, adaptive level changes, speech scoring, or broad knowledge expansion in that first PR.

## 8. Release decision

This plan is a proposal and a safe sequence, not evidence that the features have been implemented. Each phase requires its own code review, automated checks, and—where relevant—runtime validation on the actual local model and gateway. No branch should be merged into `main` until its checks pass and the user approves the merge.

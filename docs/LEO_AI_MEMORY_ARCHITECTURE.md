# Leo AI Memory Architecture

## Status

Design proposal only. This document does not add runtime persistence, change the local database, migrate child data, or enable model-managed memory.

## 1. Goals

Leo's memory should help the tutor resume a lesson, identify learning needs, and recommend a suitable next activity. It must not become an unrestricted transcript archive or a source of authority for scores, lesson completion, XP, stars, or access permissions.

The design must support:
- strict isolation by child profile;
- separate Polish and English learning contexts;
- deterministic, explainable learning summaries;
- parent-visible controls, retention and deletion;
- local-first operation on the home computer;
- recovery and migration without losing the existing progress source of truth.

## 2. Existing data sources

The current local data service in local-data/server.mjs stores a child-scoped progress snapshot in SQLite (progress table), with a revision and JSON payload. Parent/guardian relationships and child-scoped sessions are also represented in that service.

The browser profile module in src/child-profiles.js separately namespaces legacy browser progress keys by profile. This is a compatibility and UI storage layer, not an authority for AI memory.

The repository also contains a Supabase migration defining parent/child relationships and lesson/word progress tables. It must not be assumed to be the active runtime data source for local AI memory. Any future integration must explicitly identify the authoritative deployment and data path.

**Decision:** do not create a second independent progress ledger. The local data API remains the authority for verified progress in the local-first deployment. AI memory is a derived, rebuildable learning context.

## 3. Memory classes

### A. Session context (ephemeral)
- Current conversation turn window.
- Current lesson and activity identifiers.
- Current language and explanation language.
- Pending tutor objective.

Lifetime: current session, with bounded in-memory size. Do not persist raw dialogue by default.

### B. Learning state (durable, structured)
- Per-child, per-course skill states.
- Reviewed lesson outcomes and timestamps.
- Error categories and counts, not unrestricted free-text descriptions.
- Last known learning position.
- Review-due indicators and evidence references.

This state is derived from authenticated progress events or snapshots. It must retain provenance and source revision so it can be rebuilt and audited.

### C. Tutor preferences (minimal and optional)
- Explicitly selected explanation language.
- Voice enabled/disabled and other learning UI preferences already managed by the platform.
- Parent-approved learning preferences, if introduced.

Do not infer sensitive traits, diagnose a child, or create personality labels. Do not infer persistent preferences from a single conversation.

### D. Conversation archive (off by default)
Raw chat transcripts are not required for the initial product. If a future feature proposes transcript retention, it needs a separate product decision, explicit parent control, a documented purpose, strict retention limits, and deletion/export behavior before implementation.

## 4. Data model proposal

A future migration may add a table similar to:

- leo_learning_memory
  - child_id (foreign key to children)
  - course_language (pl or en)
  - skill_id (stable curriculum identifier)
  - state (allowlisted enum such as new, learning, review, mastered)
  - evidence_count
  - correct_count
  - error_count
  - last_evidence_at
  - next_review_at
  - source_progress_revision
  - updated_at

Potentially add a small leo_memory_metadata record for schema version and rebuild status. Avoid storing duplicated names, birth dates, school details, contact details, or raw user messages.

The final schema must be reconciled with the actual local-data service and its existing transaction patterns before any migration is authored.

## 5. Trust and write path

1. The local tutor server authenticates the child session.
2. The server obtains the minimum required progress snapshot from the local data API using the server-side service credential.
3. The snapshot is validated and tied to the correct child ID and revision.
4. A deterministic reducer converts allowlisted progress evidence into skill-state updates.
5. The reducer writes updates transactionally and records the source revision.
6. The orchestrator receives a read-only, minimized memory view.
7. The language model may use that view to explain or recommend; it cannot write memory, award progress, or declare mastery.

Browser-provided lesson context and learner evidence remain untrusted hints. A client must never choose another child's ID or supply a trusted-memory flag.

## 6. Language and profile isolation

The storage key and every read/write query must include both child_id and course_language. Polish memory must never be retrieved for an English lesson, or vice versa, except for explicitly shared pedagogical guidance that contains no child-specific data.

Every request must derive the child identity from an authenticated session. Never trust a profile ID supplied only in the request body.

## 7. Parent controls and lifecycle

Before durable memory is enabled, the parent area must provide:
- a clear explanation of what is stored and why;
- enable/disable control for AI learning memory;
- a view of the structured learning summary;
- deletion of AI-derived memory;
- a way to rebuild memory from authoritative progress where appropriate;
- export or account deletion behavior consistent with the platform's data policy.

Deleting AI memory must not silently delete authoritative lesson progress. Conversely, deleting a child profile must cascade to its AI memory.

Proposed default retention:
- session context: discarded at session end;
- structured learning state: retained while the child profile is active and the feature is enabled;
- diagnostic events: short, documented retention window and no raw dialogue by default.

Final retention periods require a product/privacy decision before implementation.

## 8. Failure and recovery

- Memory is a cache/derived projection, not the source of truth.
- If memory is missing or corrupt, Leo falls back to the verified progress snapshot.
- Rebuilds must be idempotent and bound to a known source revision.
- Partial writes must roll back.
- Schema upgrades must be versioned and tested against in-memory SQLite and a disposable database copy.
- Backups must include the memory schema and data only after the backup/restore process has been validated.

## 9. Safety and capability boundaries

The initial memory implementation must not:
- store raw chat history by default;
- infer or store sensitive personal traits;
- perform web browsing;
- read arbitrary files or execute shell commands;
- mutate authoritative lesson progress, scores, XP, stars, or unlocks;
- combine sibling profiles;
- expose child memory to another child or an unlinked parent.

The orchestrator should receive only the fields needed for the current lesson and selected course.

## 10. Implementation sequence

1. Confirm the authoritative local-data API contract and child-session identity flow.
2. Add a read-only memory projection interface with no persistence.
3. Add deterministic reducer unit tests using synthetic, non-identifying fixtures.
4. Design and review the SQLite migration, foreign keys, indexes, constraints and deletion behavior.
5. Add transactional persistence and revision-based idempotency.
6. Add parent controls and lifecycle behavior.
7. Integrate the minimized memory view into the orchestrator behind a disabled-by-default feature flag.
8. Run regression tests for profile isolation, language isolation, deletion, restore, and lesson continuity.

## 11. Non-goals for this design PR

- No migration is applied to any real database.
- No local Windows files or databases are accessed.
- No Cloudflare D1 database or Worker is created or deployed.
- No Supabase project is provisioned or modified.
- No secrets, credentials, or environment variables are changed.
- No existing child data is read, copied, reset, or deleted.


## 12. Conversation history and speech transcription

Conversation history is a separate, optional product capability. It must not be conflated with the derived learning-memory projection.

### Recommended defaults

- Keep a bounded conversation context in memory while the session is active.
- Do not persist raw audio recordings by default.
- Do not persist full text transcripts by default until a parent-facing control and retention policy exist.
- Allow the speech-to-text pipeline to pass a transcript to the tutor for the current turn without automatically archiving it.
- Store verified learning outcomes and compact, structured learning summaries separately from transcripts.

### Optional parent-enabled transcript history

If transcript history is enabled by a parent, persist only the minimum fields needed:
- conversation ID and child ID;
- sender role (child or Leo);
- text content;
- course language and explanation language;
- timestamp;
- optional lesson/activity reference;
- processing status and retention deadline.

Every query must be scoped by the authenticated child identity. Parent access must be authorized through the parent-child relationship. Sibling profiles must never share transcript records.

The product must explain what is retained, why it is retained, who can view it, and for how long. Provide parent controls to disable transcript history, inspect and delete conversations, and delete all conversation records for a child profile. Retention expiry and deletion must cover backups according to a documented backup lifecycle.

### Speech-to-text and audio

Speech recognition should be a transient processing step:
1. Capture audio only after the user activates the voice interaction.
2. Transcribe it using the configured speech service, preferably locally where practical.
3. Pass the transcript and only the minimum required context to the tutor.
4. Discard the temporary audio buffer after processing unless a separately approved pronunciation exercise requires temporary audio analysis.
5. Persist audio only if a future, narrowly scoped feature has a clear educational purpose, explicit parent controls, access restrictions, and a short retention period.

Pronunciation assessment should preferably store structured results (for example, task ID, assessment outcome, and timestamp), not the original recording. Avoid retaining voiceprints or using children's recordings to train models.

### Conversation summary

A conversation summary may be generated for continuity, but it must be:
- short, structured, and tied to a single child and course language;
- limited to educational context (topic, unresolved question, agreed next step);
- treated as untrusted derived content until validated;
- rebuildable or deletable independently of authoritative progress;
- excluded from sensitive personal inferences.

The model must not be allowed to decide retention, change consent settings, or delete/alter authoritative records. These operations belong to deterministic application services and parent-authorized controls.

### Suggested future tables

If transcript history is approved, consider:
- leo_conversations: child_id, conversation_id, course_language, started_at, ended_at, retention_until;
- leo_messages: conversation_id, child_id, role, content_text, created_at, lesson_id (nullable).

Add indexes for child_id and conversation_id, foreign keys with explicit deletion behavior, bounded message sizes, and retention cleanup. Do not add audio blob storage to the initial schema.

These tables are proposals only. They must be reconciled with the actual local-data service, authentication model, backup design, and parent UI before implementation.

## 13. Conversation implementation sequence

1. Implement bounded, ephemeral conversation context for the active session.
2. Ensure speech-to-text output is treated as user input and validated like typed text.
3. Add structured conversation summaries without storing raw transcripts.
4. Design parent controls and a clear retention/deletion policy.
5. Only then consider opt-in transcript persistence and SQLite integration tests.
6. Keep audio persistence out of scope unless a separately reviewed pronunciation feature requires it.


## 14. Verified integration findings (19 December 2026)

The current `main` branch was inspected before proposing a runtime change.

### Local tutor API

- `local-ai/server.mjs` exposes `POST /api/tutor`.
- The endpoint checks the configured Worker secret, validates the tutor request contract, applies child-safety and response-quality checks, and calls the local model.
- The tutor endpoint does **not** currently verify a child Leo-session token or derive a trusted child ID for the request.
- The tutor endpoint is therefore not yet a safe place to persist child-scoped conversations. A Worker-level secret proves that the request came through the gateway; it does not, by itself, identify which child is speaking.

### Local data API and proxy

- `local-ai/data-proxy.mjs` forwards a fixed allowlist of data API routes and authenticates the gateway with server-side secrets.
- The allowlist currently includes `POST /leo-session/verify`, but has no conversation or message routes.
- `local-data/server.mjs` implements `POST /api/leo-session/verify`. It validates the short-lived Leo session token against the stored session and parent-session records and returns the associated `childId` only when valid.
- Leo-session tokens are issued for a child through the authenticated parent/guardian flow and have a limited lifetime.
- The data API's existing `progress` table is child-scoped. No conversation tables or transcript-retention controls were found in the inspected API.

### Consequence for implementation

Do not add transcript writes to `/api/tutor` yet. Before any persistence is implemented, the gateway-to-tutor request must carry a verifiable child session in a way that does not expose the token to the language model. The local tutor service must resolve the token through the authenticated data-proxy path and use only the returned child ID; it must never trust a child ID supplied in the JSON body.

The first runtime increment should remain non-persistent:
1. Define and test the trusted child-session handoff from the gateway.
2. Add a bounded in-memory conversation context keyed by the verified child session and course language.
3. Enforce maximum turns, message length, expiry, and isolation between child profiles and Polish/English courses.
4. Ensure the context is discarded on expiry, logout/session invalidation, and process restart.
5. Keep transcript persistence disabled until parent controls, retention, inspection, and deletion endpoints are implemented and tested.

This finding updates the implementation order: authentication and identity binding must precede even server-side ephemeral memory. The current stateless tutor request remains the safe fallback until that boundary is established.

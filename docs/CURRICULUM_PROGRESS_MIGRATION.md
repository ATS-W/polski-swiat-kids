# Curriculum Progress Storage Foundation

## Scope

This document defines the first persistence boundary for the new CEFR curriculum. The product is starting from a clean learner database: the site has not been opened to public learners, the production learner database is empty, and there is no browser learner history that needs migration.

The adapter is deliberately not called by application startup and is not yet connected to lesson completion events. Runtime activation will be a separate, reviewed change.

## Storage

The new document is stored under `psk-curriculum-progress-v1`. It is registered in `CHILD_DATA_KEYS`, so the existing child-profile storage wrapper namespaces it per child and the existing allowlisted progress synchronizer can carry it to the parent-managed local data service.

Polish and English remain independent subdocuments. Each language owns its completed curriculum IDs, XP, stars, skill evidence and CEFR level mastery.

## Clean initialization

A new child profile receives an empty progress document through the explicit `initializeCurriculumProgress` operation:

- completed lesson IDs start empty for both languages;
- XP and stars start at zero;
- skill evidence and level mastery use the schema's unassessed initial states;
- repeated initialization returns the existing valid document unchanged;
- malformed existing data is reported as `invalid-existing` and is never silently overwritten.

Initialization does not run automatically at application startup.

## Legacy browser keys

Existing legacy keys are intentionally ignored. They are not imported, deleted, or rewritten:

- Polish: `psk-completed-lessons`, `psk-xp`, `psk-stars`, `psk-course-stars`;
- English: `psk-english-completed`, `psk-english-xp`, `psk-english-stars`;
- other historical fields such as streaks, learned letters and task statistics.

This is not a production-data migration. If legacy test data is encountered during development, it remains untouched and separate from the new curriculum document.

## Runtime activation gates

1. Merge and review the curriculum catalogue foundation.
2. Connect the clean progress document to lesson completion and assessment events in a separate PR.
3. Preserve profile scoping and verify offline/online synchronization behavior.
4. Keep Polish and English progress, XP and stars independent.
5. Publish only lessons passing the catalogue release gate.
6. Test new profile creation, multiple children, malformed storage recovery, sync conflicts and rollback before enabling runtime writes.

The adapter is a clean persistence foundation, not a declaration that the new curriculum is live.

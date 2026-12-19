# Curriculum Progress Migration Contract

## Scope

This document defines the first safe persistence boundary between the existing lesson engine and the CEFR curriculum model. The adapter is deliberately not called by application startup and is not yet connected to lesson completion events.

## Storage

The new document is stored under `psk-curriculum-progress-v1`. It is registered in `CHILD_DATA_KEYS`, so the existing child-profile storage wrapper namespaces it per child and the existing allowlisted progress synchronizer can carry it to the parent-managed local data service.

Polish and English remain independent subdocuments. Each language owns its completed curriculum IDs, XP, stars, skill evidence and CEFR level mastery.

## Legacy data sources

| Language | Completed lessons | XP | Stars |
| --- | --- | --- | --- |
| Polish | `psk-completed-lessons` | `psk-xp` | `psk-stars` |
| English | `psk-english-completed` | `psk-english-xp` | `psk-english-stars` |

The adapter reads these values but never deletes or rewrites them. Other legacy progress fields (for example streaks, letter learning, task statistics and per-course stars) remain in their existing profile-scoped keys until a separately reviewed migration is designed.

## Completion mapping policy

A legacy completion is historical activity, not proof of CEFR mastery. A completion may be migrated only when the caller supplies an explicit old-ID to new-ID mapping whose semantic equivalence has been reviewed.

The adapter enforces that the destination:
- belongs to the same language namespace;
- exists in the current curriculum catalogue; and
- has `publicationStatus: ready`.

Unknown destinations and draft lessons are ignored. No automatic number-to-number mapping is permitted. In particular, the existing Polish course begins with alphabet lessons, while the new authored Pre-A1 communication lessons begin with greetings and classroom language. Those are not equivalent records.

Even a mapped completion does not grant skill evidence or CEFR mastery. Those fields remain `not-started` / `not-assessed` until the learner completes the new assessment flow.

## Idempotence and recovery

- If no curriculum document exists, the explicit migration operation writes one snapshot.
- If a valid curriculum document already exists, migration returns it unchanged.
- If an existing document is malformed, migration reports `invalid-existing` and does not overwrite it.
- Re-running migration never reimports legacy values over newer curriculum progress.
- The old keys remain available for rollback and manual audit.

## Required work before runtime activation

1. Merge the curriculum catalogue foundation only after its own review and checks.
2. Review exact lesson equivalence for every proposed legacy mapping; leave non-equivalent lessons unmapped.
3. Add an explicit parent-approved migration/activation boundary. Do not silently migrate on child app launch.
4. Connect the adapter to the lesson engine through a separate runtime integration change.
5. Test existing child profiles, multiple children, offline progress, remote sync conflicts, XP/stars preservation, and rollback.
6. Publish only lessons passing the catalogue release gate.

This adapter is a persistence foundation, not a declaration that the new curriculum is live.

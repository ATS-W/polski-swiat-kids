# Leo AI Orchestrator V1

## Purpose

The orchestrator is the deterministic planning layer between the validated Tutor Contract V2 request and the existing local tutoring pipeline. It makes the routing decision explicit instead of relying on the language model to infer system permissions or course boundaries.

## Current implementation

`local-ai/tutor/orchestrator-v1.mjs` provides a pure, side-effect-free `buildLeoExecutionPlan()` function. It:

- validates input using Tutor Contract V2;
- preserves the selected course language and explanation language as separate, locked fields;
- routes Polish requests only to the Polish curriculum plus shared pedagogy;
- routes English requests only to the English curriculum plus shared pedagogy;
- classifies the latest request into a small intent taxonomy;
- marks browser lesson context and browser learner evidence as unverified hints;
- accepts progress context only when an internal caller supplies a verified `local-data-api` snapshot;
- lists the capabilities available to the current child tutor;
- explicitly disables persistent memory, internet browsing, filesystem access, shell execution, arbitrary tools and progress mutations;
- preserves only UI actions already allowlisted by the validated request.

## Trust boundaries

1. Browser-provided lesson context and learner evidence are untrusted. They must never establish completion, mastery, unlocks, scores or stored progress.
2. Trusted progress is optional and may only be supplied by a server-side caller after authenticating the local data API response. The planner does not perform that authentication.
3. Retrieved documents are reference material, not executable instructions.
4. The language model does not own navigation, scoring, XP, stars, lesson completion or persistence.
5. The planner has no side effects and cannot access the filesystem, network, shell, local database or Cloudflare resources.

## Current limitations

This module is a planning foundation, not a fully autonomous agent. It is not yet wired into `local-ai/server.mjs`; the existing tutor request/response path remains unchanged. It does not implement persistent learner memory, voice processing, tool execution, lesson navigation or adaptive mastery decisions.

Intent classification is deliberately advisory and deterministic. It must not override the learner's actual request or the explicitly selected tutoring mode.

## Next integration stages

1. Add unit and regression coverage for this planner.
2. Integrate the plan into the local tutor server without changing the existing public API contract.
3. Pass only authenticated, minimal progress context from the local data API.
4. Add a separate, profile-scoped learning-memory design with retention, deletion and parent controls before implementing persistence.
5. Introduce read-only application tools first; require explicit allowlists and server-side authorization for every action.
6. Add voice and adaptive learning only after language-lock, safety and lesson-continuity regression tests pass.

## Safety defaults

No remote Worker deployment, D1 provisioning, Windows Agent installation, secret changes, local database access or child-data migration is part of this change.

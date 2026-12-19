# Leo Orchestrator Runtime Integration V1

## Scope
Connects the deterministic Orchestrator V1 to the local Tutor Contract V2 path. It does not add persistent memory, voice transcription, tool execution, lesson navigation, scoring, XP awards, or progress writes.

## Child-scoped context flow
1. The browser sends its short-lived Leo session token in `X-Child-Code` to the Cloudflare Worker.
2. The Worker verifies the token through the existing private verification route.
3. For the tutor request, the Worker forwards the original supplied child code (session token or configured shared access code) to the loopback-only local AI server.
4. The local AI server requests a minimal context snapshot from the local Data API using the session token and private data-proxy secret.
5. The Data API independently validates the active Leo session and parent session, then returns only allowlisted learning keys for that child.
6. The orchestrator receives a small summary for the requested course language only.

The Worker explicitly blocks both private verification and context routes from browser-originated `/api/data/*` requests. The local AI server calls the context route directly over loopback using the private data-proxy secret.

## Trust semantics
Session identity and child association are authenticated. Stored progress values may originate in browser progress sync. They are continuity hints only, never proof of mastery, completion, unlock eligibility, scores, XP, or stars. Polish and English summaries are isolated. Failure to retrieve the snapshot degrades to safe tutor behavior.

## Compatibility and safety
- Tutor Contract V2 and public `/api/tutor` response shape remain unchanged.
- Legacy requests retain their existing progress-context path.
- The orchestrator plan is server-generated and read-only.
- No progress mutation, lesson unlocking, XP/star award, persistent memory, filesystem access, shell access, or internet research is enabled.
- No Worker deployment, secret change, Windows configuration, database migration, or child-data mutation is performed.

## Validation
Tests cover child-session context retrieval, invalid sessions, proxy allowlisting, language isolation, and forwarding the original scoped session token. Full repository CI remains the release gate.

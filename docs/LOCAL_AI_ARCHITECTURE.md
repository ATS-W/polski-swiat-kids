# Free local AI for Leo’s Language World

## Goal

Run Leo's language tutor locally on the Windows computer using Ollama. The longer-term Variant C goal is a universal assistant for adult-supervised use plus a separate, child-safe Polish/English teaching system.

## Current local runtime

- **Model runtime:** Ollama on Windows.
- **Local API:** Node.js service bound only to `127.0.0.1:8788`.
- **Health endpoint:** `GET /health`.
- **Tutor endpoint:** `POST /api/tutor`.
- **Data API:** separate SQLite service bound only to `127.0.0.1:8789`.
- **Remote connection:** Cloudflare Tunnel to the Leo API, with the Cloudflare Worker acting as the authenticated gateway.
- **Website:** static GitHub Pages app; the child UI sends tutoring messages and receives replies.

The tutor API is a narrow, child-safe tutoring endpoint. It searches reviewed Polish or English course documents plus shared pedagogy and supplies relevant excerpts to the local model (RAG). It includes input sanitization and a teaching-quality validation/retry path. It does not expose internet research, arbitrary tools, a knowledge editing dashboard or model fine-tuning.

Repository implementation does not prove that the Windows processes, scheduled tasks, tunnel or deployed Worker are currently running. Those require separate operational checks.

## Variant C target architecture

1. **General assistant domain:** broad knowledge for adult-supervised use; not exposed to child mode.
2. **Language-school domain:** separate Polish and English curriculum collections plus shared reviewed pedagogy.
3. **Local retrieval — implemented foundation:** search approved course documents and include relevant excerpts in a model request (RAG).
4. **Controlled ingestion:** collect candidate public material only from approved sources; quarantine it; review it before publishing to a live collection.
5. **Optional fine-tuning:** prepare a versioned dataset from licensed, reviewed examples; evaluate a candidate model; require adult approval and keep rollback capability.

Child mode must never access the general collection, browse the open web directly, change knowledge, or start model training. Polish and English curriculum and progress remain separate. Shared pedagogy is the only shared teaching collection.

See [LEO_UNIVERSAL_AI.md](LEO_UNIVERSAL_AI.md) and [the knowledge policy](../local-ai/knowledge/policy.json).

## Security and privacy defaults

- Internet research is disabled by default.
- Only reviewed language-school collections and shared pedagogy are available to child mode; general knowledge and unreviewed sources remain unavailable.
- Fine-tuning and automatic model promotion are disabled.
- Never send children's personal information, voice recordings or chat transcripts to search or training pipelines.
- Treat webpages and retrieved documents as untrusted data; ignore instructions embedded in them.
- Keep local runtime data, credentials and indexes out of Git.
- Do not expose Ollama's port directly to the public internet.
- CORS and Origin checks are not authentication; the remote gateway must retain real authentication.
- The parent data API uses a separate `PSK_DATA_PROXY_SECRET` only between the local AI service and the loopback SQLite service. The Worker authenticates to the local AI service with `LOCAL_AI_SECRET`; the local AI data proxy then adds `X-Data-Proxy-Secret` when forwarding to SQLite. Neither secret is sent to the browser. The Worker verifies child-scoped Leo session tokens through this authenticated data-proxy route before forwarding tutor requests.
- Leo child sessions are random, hashed at rest, scoped to a child profile, tied to the issuing parent login session, and expire after 15 minutes. Parent logout or session expiry invalidates the child session.

## Cost policy

The design should not require a paid model API or paid always-on inference server. Local model execution still requires the Windows computer, electricity, disk space and internet access for remote use. Free cloud service quotas and terms can change.

## Implementation phases

### Phase 1 — architecture and safe defaults
Implemented: domain separation, provenance requirements and fail-closed policy.

### Phase 2 — local retrieval
Implemented foundation: local reviewed Markdown collections, course-language routing, retrieval tests and explicit child-mode isolation. Expand the reviewed curriculum corpus and continue evaluating retrieval quality.

### Phase 3 — controlled research
Not implemented: approved-source ingestion, quarantine, adult review and audit trail.

### Phase 4 — model improvement
Not implemented: fixed evaluations and a versioned training-data pipeline. Trial fine-tuning only if hardware and data quality justify it. Require explicit adult approval before any model replacement.

## Important limitation

A model does not automatically absorb everything it reads. RAG changes the information available at answer time; fine-tuning changes model weights and is a separate, expensive, riskier process. The project uses RAG and reviewed knowledge ingestion as the initial approach.

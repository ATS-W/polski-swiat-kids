# Free local AI for Polski Świat Kids

## Goal

Run Leo's current language tutor locally on the Windows computer using Ollama. Extend it into Variant C: a universal assistant for adult-supervised use plus a separate, child-safe Polish/English teaching system.

## Current local runtime

- **Model runtime:** Ollama on Windows.
- **Local API:** Node.js service bound only to `127.0.0.1:8788`.
- **Health endpoint:** `GET /health`.
- **Tutor endpoint:** `POST /api/tutor`.
- **Model:** the user's currently configured Ollama model; the project previously reported `qwen2.5:3b`.
- **Remote connection:** if used, an adult-managed Cloudflare Tunnel and authenticated Cloudflare Access policy.
- **Website:** static site; the child UI only sends tutoring messages and receives replies.

The current tutor API is a narrow chat proxy. It does not yet include internet research, local document retrieval, a knowledge review dashboard or model fine-tuning.

## Variant C target architecture

1. **General assistant domain:** broad knowledge for adult-supervised use.
2. **Language-school domain:** separate Polish and English curriculum collections plus shared reviewed pedagogy.
3. **Local retrieval:** search approved documents and include relevant excerpts in a model request (RAG).
4. **Controlled ingestion:** collect candidate public material only from approved sources; quarantine it; review it before publishing to a live collection.
5. **Optional fine-tuning:** prepare a versioned dataset from licensed, reviewed examples; evaluate a candidate model; require adult approval and keep rollback capability.

Child mode must never access the general collection, browse the open web directly, change knowledge, or start model training. Polish and English curriculum and progress remain separate. Shared pedagogy is the only shared teaching collection.

See [LEO_UNIVERSAL_AI.md](LEO_UNIVERSAL_AI.md) and [the knowledge policy](../local-ai/knowledge/policy.json).

## Security and privacy defaults

- Internet research is disabled by default.
- All knowledge stores are disabled until retrieval is implemented and tested.
- Fine-tuning and automatic model promotion are disabled.
- Never send children's personal information, voice recordings or chat transcripts to search or training pipelines.
- Treat webpages and retrieved documents as untrusted data; ignore instructions embedded in them.
- Keep local runtime data, credentials and indexes out of Git.
- Do not expose Ollama's port directly to the public internet.
- CORS and Origin checks are not authentication; use real adult-managed authentication at the edge.

## Cost policy

The design should not require a paid model API or paid always-on inference server. Local model execution still requires the Windows computer, electricity, disk space and internet access for remote use. Free cloud service quotas and terms can change.

## Implementation phases

### Phase 1 — architecture and safe defaults
Completed by the current foundation change: domain separation, provenance requirements and fail-closed policy.

### Phase 2 — local retrieval
Implement local document storage, indexing, search and explicit routing by assistant mode/course language.

### Phase 3 — controlled research
Implement approved-source ingestion, quarantine, adult review and audit trail.

### Phase 4 — model improvement
Build fixed evaluations and a versioned training-data pipeline. Trial fine-tuning only if hardware and data quality justify it. Require explicit adult approval before any model replacement.

## Important limitation

A model does not automatically absorb everything it reads. RAG changes the information available at answer time; fine-tuning changes model weights and is a separate, expensive, riskier process. The project will start with RAG and reviewed knowledge ingestion.
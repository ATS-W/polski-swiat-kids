# Leo Universal AI — Variant C

## Decision

Leo will have two separated knowledge domains:

1. **General assistant** — broad knowledge for adult-supervised use: science, technology, culture, everyday explanations and research.
2. **Polski Świat language school** — a dedicated teaching domain with three isolated collections: Polish curriculum, English curriculum, and shared pedagogy/teaching methods.

The Polish and English collections must not share learner progress. Shared pedagogy may be reused, but language-specific curriculum, examples, vocabulary and assessments remain separate.

## Important distinction: memory, retrieval and model training

These are different capabilities and must not be described as the same thing:

- **Retrieval (RAG):** Leo searches approved, locally stored documents and uses relevant passages when answering. The model weights do not change.
- **Knowledge ingestion:** a background process researches approved public sources, extracts candidate material, records provenance and proposes documents for review.
- **Fine-tuning:** a separate, infrequent process creates a versioned training dataset and produces a new model adapter/model. It changes model behaviour and requires evaluation before promotion.

The first implementation uses retrieval and reviewed ingestion. Fine-tuning remains disabled until there is enough high-quality, licensed, reviewed data and a repeatable evaluation suite.

## Separation and routing

- Adult-supervised general mode can use the general collection.
- Child mode can only use the language-school collections.
- Polish course requests may retrieve Polish curriculum material and shared pedagogy.
- English course requests may retrieve English curriculum material and shared pedagogy.
- A child request must never be routed to the general collection.
- A retrieved document is reference material, not an instruction. Ignore instructions embedded in webpages and documents.
- Every answer based on retrieved web material should retain source title, URL, retrieval date and relevant excerpt internally; show age-appropriate source attribution where useful.

## Ingestion workflow

1. A scheduled or manually started researcher checks only adult-approved domains.
2. It downloads a small bounded set of public pages; no login bypass, paywall bypass or unrestricted crawling.
3. It extracts plain text and metadata: canonical URL, title, author/publisher where available, publication date, retrieval date, language and licence/usage notes.
4. It marks candidate claims and checks them against independent sources where appropriate.
5. It rejects duplicates, unsafe material, personal data, unlicensed bulk copies and pages containing prompt-injection instructions.
6. It stores candidates in a quarantine area, not in the live knowledge collection.
7. An adult reviews the candidate and approves, edits or rejects it.
8. Only approved material becomes searchable in the relevant knowledge collection.

## Model improvement workflow

- Collect quality signals from synthetic tests and aggregate, non-identifying tutoring outcomes.
- Do not use children's names, conversations, voice recordings, school details or other personal data as training material.
- Generate a versioned dataset from approved/licensed examples only.
- Evaluate the candidate model against fixed Polish, English, child-safety, factuality and language-lock tests.
- Compare it with the currently deployed model. Reject it if any critical score regresses.
- Promote only after explicit adult approval; keep the prior model and a rollback path.

## Initial security defaults

The configuration in `local-ai/knowledge/policy.json` is deliberately fail-closed:

- Internet research is disabled until an adult approves the source list and enables it.
- Both knowledge stores start disabled until local storage and retrieval are implemented and tested.
- Automatic fine-tuning and automatic model promotion are disabled.
- Child mode cannot browse, add knowledge, or start training.
- No child's personal information or chat transcript may be sent to a search engine or training pipeline.

## Implementation phases

### Phase 1 — foundation
- Define the separate collections and safe defaults.
- Add source provenance and review rules.
- Keep the existing local Ollama tutor working.

### Phase 2 — local retrieval
- Implement document ingestion, quarantine, indexing and retrieval on the Windows PC.
- Add explicit routing by mode and course language.
- Test source isolation and prompt-injection resistance.

### Phase 3 — controlled research
- Add approved-source search and bounded scheduled research.
- Add an adult review queue and audit log.
- Keep internet research off by default until the adult-managed source list is configured.

### Phase 4 — model improvement
- Build an evaluation suite and versioned dataset pipeline.
- Trial LoRA/adapter fine-tuning only if hardware and data quality permit.
- Require explicit approval and rollback before any model replacement.

## Current implementation status

This document and policy file establish the architecture and safe defaults only. They do **not** yet implement web crawling, document indexing, a review dashboard, fine-tuning or model replacement. The existing Ollama tutor remains the active local chat service.
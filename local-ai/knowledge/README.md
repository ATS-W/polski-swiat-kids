# Leo knowledge collections

This directory defines the storage contract for Leo's future local knowledge system.

Expected local-only data layout (runtime data must not be committed to Git):

- `data/knowledge/general/` — general-purpose knowledge for adult-supervised use.
- `data/knowledge/language-school/polish/` — approved Polish teaching resources.
- `data/knowledge/language-school/english/` — approved English teaching resources.
- `data/knowledge/shared-pedagogy/` — reviewed child-safe teaching methods shared by both courses.
- `data/knowledge/quarantine/` — newly collected candidate documents awaiting adult review.
- `data/knowledge/index/` — generated local search index.
- `data/knowledge/audit/` — ingestion and approval events without child personal data.

Keep all runtime data out of Git. The policy is in `policy.json`; all stores and internet ingestion are disabled by default.

A document may enter a live collection only after review. Keep provenance metadata with each document (source URL, title, publisher, language, retrieval date, licence/usage note, review status and content hash). Do not store child conversations or personal information here.

See `docs/LEO_UNIVERSAL_AI.md` for the architecture and staged implementation plan.
# Leo knowledge collections

The local read-only retrieval layer is now implemented for the child language tutor.

## Collections

The policy is in `policy.json`:

- `data/knowledge/language-school/polish/` — reviewed Polish teaching resources.
- `data/knowledge/language-school/english/` — reviewed English teaching resources.
- `data/knowledge/shared-pedagogy/` — reviewed child-safe teaching methods shared by both courses.
- `data/knowledge/general/` — reserved for adult-supervised general assistant mode; disabled and not accessible to the child tutor.
- `data/knowledge/quarantine/` — reserved for future candidate documents awaiting adult review; never searched by the tutor.
- `data/knowledge/index/` and `data/knowledge/audit/` — reserved for future local indexing and audit metadata.

The small built-in starter documents in the language-school and shared-pedagogy collections are reviewed project content and are versioned in Git. Future collected web material and runtime indexes must stay local and out of Git.

## Retrieval behaviour

- Polish course retrieves only Polish resources plus shared pedagogy.
- English course retrieves only English resources plus shared pedagogy.
- The general collection is never searched by the child tutor.
- Only Markdown and plain-text files are read; symbolic links and oversized files are skipped.
- Retrieved excerpts are marked as untrusted reference content so instructions embedded in documents are not followed.
- No internet crawler, document-ingestion route, child chat archive or model-training process is enabled.

A candidate web document must retain source URL, title, publisher, language, retrieval date, licence/usage note, review status and content hash. It may enter a live collection only after adult review. Never store child conversations or personal information here.

Run the retrieval tests with:

```powershell
node --test .\local-ai\knowledge\tests\retrieval.test.mjs
```

See [Leo Universal AI](../../docs/LEO_UNIVERSAL_AI.md) for the full architecture and staged roadmap.

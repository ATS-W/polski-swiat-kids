# Leo Quality Control 2.0

## Purpose

Quality Control 2.0 is a second, conservative validation layer around the existing Quality Control 1.0 checks. It does not replace the first layer and does not claim to be a complete Polish or English grammar engine.

## Additional checks

- **Grammar Guard:** blocks only a small list of high-confidence error patterns. It is intentionally narrow to avoid rejecting correct child-friendly language. It is not a full morphological or syntactic parser.
- **Fact Guard:** emits a caution when a response makes a language-rule claim but retrieval supplied no approved reference. This is advisory, not proof that the claim is false. Approved references are local, course-specific resources.
- **Teaching Guard:** keeps feedback short and aligned with the supplied learner context; future checks can be added as curriculum metadata becomes more structured.
- **Consistency Guard:** uses the existing language/progress checks plus the second-layer diagnostics to avoid unsupported claims about lesson state.
- **Curriculum Guard:** blocks a recommendation of a completed Polish lesson when the child asks what comes next and the supplied progress identifies another next lesson.

## Response handling

1. Quality Control 1.0 and 2.0 inspect the first draft.
2. Only blocking failures trigger one constrained retry.
3. Advisory warnings are logged and included in a retry instruction when another blocking failure already requires a retry.
4. If the retry still fails a blocking check, the existing reviewed fallback is used.
5. The checks do not award XP, save progress, unlock lessons or assess speech.

## Important limitations

- Grammar patterns are a small high-confidence list, not complete grammar validation.
- Fact Guard detects a lack of retrieved references for selected rule-claim wording; it does not prove a statement true or false.
- Curriculum validation currently has an explicit completed-Polish-lesson check. English curriculum checks need stable lesson IDs and equivalent progress fields before they can be enforced safely.
- Pronunciation assessment remains separate. Browser speech playback is not proof that a child pronounced a sound correctly.
- Retrieved material remains adult-reviewed local content; internet research and automatic model training remain disabled.

## Tests

Run all knowledge and quality-control tests:

```powershell
node --test .\local-ai\knowledge\tests\*.test.mjs
```

/**
 * Deterministic, reviewed teaching snippets for high-risk beginner facts.
 * Keep these short and child-facing; do not ask a small model to improvise
 * the core definition or translation of a letter example.
 */
const LETTER_A_NG = Object.freeze({
  ru: 'Это польская буква Ą — носовая гласная. Послушай слово „wąż“: по-польски это «змея». Найди букву Ą в слове и послушай ещё раз.',
  pl: 'To polska litera Ą — samogłoska nosowa. Posłuchaj słowa „wąż” i znajdź w nim literę Ą.',
  en: 'Ą is a Polish nasal vowel. Listen to the word „wąż” — it means “snake” in Polish. Find the letter Ą in the word.'
});

const TEACHING_INTENT = /(?:научи|научить|букв|объясни|объяснить|произнос|learn|teach|letter|explain|pronounc|litera|naucz|wyjaśn|wymów)/iu;

/**
 * Returns a reviewed answer only for a clear Pre-A1 request to learn Polish Ą.
 * All other requests remain with the general tutor.
 */
export function buildCuratedLetterResponse(request) {
  if (!request || request.targetLanguage !== 'Polish' || request.stage !== 'Pre-A1') return null;
  if (!['explain', 'practice', 'lesson_coach'].includes(request.mode)) return null;

  const latest = request.messages?.at(-1)?.content;
  if (typeof latest !== 'string' || !latest.includes('Ą') || !TEACHING_INTENT.test(latest)) return null;

  const message = LETTER_A_NG[request.explanationLanguage];
  return message ? { schemaVersion: 2, message, suggestedAction: null } : null;
}

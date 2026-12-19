const POLISH_HIGH_CONFIDENCE_ERRORS = [
  { pattern: /powiedzieć\s+[a-ząćęłńóśźż]\s+z\s+głosu/iu, label: 'letter-sound calque' },
  { pattern: /\bjestem\s+mieć\b/iu, label: 'incorrect być + mieć construction' },
  { pattern: /\bja\s+ma\b/iu, label: 'incorrect first-person verb form' },
  { pattern: /\bon\s+jest\s+ładna\b/iu, label: 'gender agreement: masculine pronoun with feminine adjective' }
];

const ENGLISH_HIGH_CONFIDENCE_ERRORS = [
  { pattern: /\bI\s+has\b/iu, label: 'subject-verb agreement' },
  { pattern: /\b(?:he|she|it)\s+have\b/iu, label: 'subject-verb agreement' },
  { pattern: /\bthey\s+is\b/iu, label: 'subject-verb agreement' },
  { pattern: /\ba\s+apple\b/iu, label: 'article before vowel sound' }
];

const RULE_CLAIM_MARKERS = {
  Polish: /\b(?:zasad[ayę]|reguł[ayę]|zawsze|nigdy|wyjątk(?:iem|i)|oznacza|wymawia(?:my| się)|głoska|litera)\b/iu,
  English: /\b(?:grammar rule|the rule|always|never|exception|means that|is pronounced|sound of the letter)\b/iu
};

function normaliseIds(value) {
  return Array.isArray(value)
    ? value.map(Number).filter(id => Number.isInteger(id) && id > 0)
    : [];
}

/**
 * Conservative second-layer checks. Only high-confidence patterns block an answer;
 * uncertain grammar/factual concerns are warnings and never presented as proven errors.
 */
export function validateTeachingQuality({
  reply,
  language,
  responseLanguage = language === 'Polish' ? 'pl' : 'en',
  progress = null,
  references = [],
  userMessage = ''
} = {}) {
  const text = String(reply || '');
  const failures = [];
  const warnings = [];
  const grammarPatterns = language === 'Polish'
    ? POLISH_HIGH_CONFIDENCE_ERRORS
    : language === 'English' ? ENGLISH_HIGH_CONFIDENCE_ERRORS : [];

  for (const item of grammarPatterns) {
    if (item.pattern.test(text)) {
      failures.push({
        code: 'grammar-high-confidence',
        detail: 'A high-confidence grammar pattern was detected: ' + item.label + '.'
      });
    }
  }

  const asksNext = /\b(?:what(?:'s| is) next|next lesson|continue|co dalej|jaka następna lekcja|następna lekcja)\b/iu.test(String(userMessage));
  const lessonMentions = [...text.matchAll(/\b(?:lesson|lekcja)\s*#?\s*(\d{1,3})\b/giu)]
    .map(match => Number(match[1]));
  const completed = normaliseIds(language === 'Polish'
    ? progress?.completedPolishLessonIds
    : progress?.completedEnglishLessonIds);
  const nextLessonId = Number(language === 'Polish'
    ? progress?.nextPolishLesson?.id
    : progress?.nextEnglishLesson?.id) || 0;
  const storedHintIds = progress?.source === 'local-data-api' &&
    progress?.evidenceQuality === 'tentative-browser-origin' &&
    progress?.targetLanguage === language &&
    Array.isArray(progress?.completedLessonIds)
      ? normaliseIds(progress.completedLessonIds)
      : [];
  if (asksNext && storedHintIds.length && lessonMentions.some(id => storedHintIds.includes(id))) {
    warnings.push({
      code: 'possible-completed-lesson-from-stored-hint',
      detail: 'The recommendation mentions a lesson listed in stored progress hints. These browser-originated values are not authoritative; verify the next lesson in the application UI.'
    });
  }
  if (asksNext && lessonMentions.some(id => completed.includes(id)) &&
      (!nextLessonId || !lessonMentions.includes(nextLessonId))) {
    failures.push({
      code: language === 'Polish' ? 'curriculum-completed-polish-lesson' : 'curriculum-completed-english-lesson',
      detail: 'The answer appears to recommend a completed ' + language + ' lesson instead of the next available lesson.'
    });
  }

  const ruleMarker = RULE_CLAIM_MARKERS[language];
  if (ruleMarker?.test(text) && (!Array.isArray(references) || references.length === 0)) {
    warnings.push({
      code: 'fact-not-grounded',
      detail: 'The answer explains a language rule without a retrieved approved reference. Avoid absolute claims or state uncertainty.'
    });
  }

  if (progress?.currentPolishLesson?.active === false && /\b(?:we are doing|we are on|pracujemy nad|jesteśmy na lekcji)\s+(?:lesson|lekcj)/iu.test(text)) {
    warnings.push({
      code: 'lesson-state-uncertain',
      detail: 'The answer describes a lesson as active although the progress snapshot does not confirm an active lesson.'
    });
  }

  return {
    ok: failures.length === 0,
    failures,
    warnings,
    checks: ['grammar-guard-v2', 'fact-guard-v2', 'teaching-guard-v2', 'consistency-guard-v2', 'curriculum-guard-v2']
  };
}

export function qualityV2RetryPrompt(failures, warnings = []) {
  const diagnostics = [
    ...failures.map(item => 'BLOCKING ' + item.code + ': ' + item.detail),
    ...warnings.map(item => 'CAUTION ' + item.code + ': ' + item.detail)
  ];
  return [
    'LEO QUALITY CONTROL 2.0: Revise the answer using these diagnostics.',
    'Correct only the identified problems. Do not invent grammar rules or facts.',
    'Use the approved learning references when available. If a rule is not supported, explain only what is certain or say you are not sure.',
    'Respect the child\'s verified learning progress. Never recommend a completed lesson as the next lesson.',
    diagnostics.join('\n')
  ].filter(Boolean).join('\n');
}

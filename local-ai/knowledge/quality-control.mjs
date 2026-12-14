const BANK = {
  Polish: {
    A: [
      { word: 'ananas', meaning: 'Ananas to owoc.' },
      { word: 'auto', meaning: 'Auto to pojazd, którym jeździmy.' },
      { word: 'astronauta', meaning: 'Astronauta podróżuje w kosmos.' }
    ],
    B: [
      { word: 'balon', meaning: 'Balon jest lekki i może latać.' },
      { word: 'banan', meaning: 'Banan to żółty owoc.' },
      { word: 'but', meaning: 'But nosimy na stopie.' }
    ]
  },
  English: {
    A: [
      { word: 'apple', meaning: 'An apple is a fruit.' },
      { word: 'ant', meaning: 'An ant is a small insect.' },
      { word: 'airplane', meaning: 'An airplane can fly.' }
    ],
    B: [
      { word: 'ball', meaning: 'A ball is used for playing.' },
      { word: 'book', meaning: 'A book has pages and words.' },
      { word: 'boy', meaning: 'A boy is a male child.' }
    ]
  }
};

const PL_MARKERS = new Set(['oto', 'jest', 'oraz', 'możesz', 'książka', 'mężczyzna', 'młody', 'twoje', 'bratko', 'to', 'którym', 'żółty', 'owoc', 'podróżuje']);
const EN_MARKERS = new Set(['the', 'and', 'you', 'with', 'this', 'that', 'is', 'are', 'can', 'used', 'small', 'child', 'pages', 'words', 'fruit', 'fly']);

function words(text) {
  return String(text || '').toLocaleLowerCase().normalize('NFC').match(/[\p{L}]+/gu) || [];
}

function requestedList(message) {
  const text = String(message || '');
  const countMatch = text.match(/\b(\d{1,2})\b|\b(one|two|three|four|five|jeden|jedna|dwa|dwie|trzy|cztery|pięć)\b/i);
  const countWords = { one: 1, two: 2, three: 3, four: 4, five: 5, jeden: 1, jedna: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, pięć: 5 };
  const count = countMatch ? Number(countMatch[1] || countWords[countMatch[2]?.toLowerCase()]) : 0;
  const letterMatch = text.match(/(?:letter|litera)\s+([A-ZĄĆĘŁŃÓŚŹŻ])/i);
  const begins = /begin(?:ning)?\s+with|start(?:ing)?\s+with|zaczynaj\w*\s+się\s+na|na\s+literę/i.test(text);
  return count >= 1 && count <= 5 && letterMatch && begins
    ? { count, letter: letterMatch[1].toLocaleUpperCase() }
    : null;
}

function listItems(reply) {
  return String(reply || '').split(/\n+/).map(line => line.trim())
    .filter(line => /^(?:\d+[.)]|[-*•])\s*/.test(line))
    .map(line => line.replace(/^(?:\d+[.)]|[-*•])\s*/, '').split(/[—–:-]/, 2)[0].replace(/\*|_/g, '').trim().toLocaleLowerCase());
}

function languageCheck(reply, language) {
  const tokens = words(reply);
  const own = language === 'Polish' ? PL_MARKERS : EN_MARKERS;
  const other = language === 'Polish' ? EN_MARKERS : PL_MARKERS;
  const otherHits = tokens.filter(token => other.has(token));
  const ownHits = tokens.filter(token => own.has(token));
  // Short vocabulary items may be shared across languages; require a clear cluster of foreign-language markers.
  return otherHits.length >= 2 && ownHits.length === 0
    ? { ok: false, code: 'language-mix', detail: 'The reply contains markers from the wrong course language.' }
    : { ok: true, code: 'language-lock' };
}

function validateReply({ reply, language, userMessage }) {
  const failures = [];
  if (!['Polish', 'English'].includes(language)) {
    failures.push({ code: 'missing-course', detail: 'The target course language is not known.' });
    return { ok: false, failures, checks: ['language-lock', 'spelling-guard', 'vocabulary-guard', 'meaning-guard', 'child-level-guard', 'curriculum-guard'] };
  }

  const languageResult = languageCheck(reply, language);
  if (!languageResult.ok) failures.push(languageResult);

  const request = requestedList(userMessage);
  if (request && BANK[language][request.letter]) {
    const items = listItems(reply);
    const approved = BANK[language][request.letter];
    if (items.length !== request.count) failures.push({ code: 'exact-count', detail: `Expected ${request.count} numbered items; found ${items.length}.` });
    if (items.some(item => !approved.some(entry => entry.word === item))) {
      failures.push({ code: 'spelling-or-vocabulary', detail: `Use only reviewed ${language} words beginning with ${request.letter} from the approved word bank.` });
    }
    const selected = items.map(item => approved.find(entry => entry.word === item)).filter(Boolean);
    if (selected.some(entry => !String(reply).toLocaleLowerCase().includes(entry.meaning.toLocaleLowerCase()))) {
      failures.push({ code: 'meaning-unverified', detail: 'At least one definition does not match the reviewed meaning.' });
    }
  }

  const wordCount = words(reply).length;
  if (wordCount > 55) failures.push({ code: 'too-long', detail: 'Keep the child-facing reply at or below 55 words.' });
  if (/(?:I have|I've|you have)\s+(?:unlocked|awarded|saved)|(?:odblokowałem|przyznałem|zapisałem)\s+(?:lekcj|xp|punk)/i.test(reply)) {
    failures.push({ code: 'progress-claim', detail: 'The tutor must not claim to save progress, award XP, or unlock lessons.' });
  }

  return {
    ok: failures.length === 0,
    failures,
    checks: ['language-lock', 'spelling-guard', 'vocabulary-guard', 'meaning-guard', 'child-level-guard', 'curriculum-guard']
  };
}

function fallbackReply({ language, userMessage }) {
  const request = requestedList(userMessage);
  if (request && BANK[language]?.[request.letter] && request.count <= BANK[language][request.letter].length) {
    const entries = BANK[language][request.letter].slice(0, request.count);
    return entries.map((entry, index) => `${index + 1}. ${entry.word} — ${entry.meaning}`).join('\n');
  }
  return language === 'English'
    ? 'I am not sure I can answer that correctly yet. Let’s try a simpler question.'
    : 'Nie mam pewności, czy odpowiem poprawnie. Spróbujmy prostszego pytania.';
}

function qualityRetryPrompt(failures, language, userMessage) {
  return [
    'QUALITY CONTROL RETRY: Your previous draft failed deterministic checks. Write a completely new answer.',
    `Course language: ${language}. Use only this language.`,
    `Child request: ${String(userMessage || '').slice(0, 400)}`,
    'For a supported alphabet word-list request, use only these reviewed entries and copy each definition exactly:',
    JSON.stringify(BANK[language] || {}),
    `Validation failures: ${failures.map(item => item.code + ': ' + item.detail).join('; ')}`,
    'Follow the requested count and format. Keep the answer under 55 words. Do not claim progress was saved, XP awarded, or lessons unlocked.'
  ].join('\n');
}

export { validateReply, fallbackReply, qualityRetryPrompt };

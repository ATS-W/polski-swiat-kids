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

const PL_MARKERS = new Set(['oto', 'jest', 'oraz', 'możesz', 'książka', 'mężczyzna', 'młody', 'twoje', 'bratko', 'którym', 'żółty', 'owoc', 'podróżuje']);
const EN_MARKERS = new Set(['the', 'and', 'you', 'with', 'this', 'that', 'is', 'are', 'can', 'used', 'small', 'child', 'pages', 'words', 'fruit', 'fly']);
const RU_MARKERS = new Set(['это', 'что', 'как', 'для', 'можно', 'давай', 'тебя', 'твой', 'твоя', 'твои', 'слово', 'слова', 'выбери', 'послушай', 'повтори', 'попробуй', 'вместе', 'сейчас', 'будем', 'учиться', 'помогу']);

function words(text) {
  return String(text || '').toLocaleLowerCase().normalize('NFC').match(/[\p{L}]+/gu) || [];
}

function requestedList(message) {
  const text = String(message || '');
  const countMatch = text.match(/\b(\d{1,2})\b|\b(one|two|three|four|five|jeden|jedna|dwa|dwie|trzy|cztery|pięć)\b/i);
  const countWords = { one: 1, two: 2, three: 3, four: 4, five: 5, jeden: 1, jedna: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, pięć: 5 };
  const count = countMatch ? Number(countMatch[1] || countWords[countMatch[2]?.toLowerCase()]) : 0;
  const letterMatch = text.match(/(?:letter|liter[aeę])\s+([A-ZĄĆĘŁŃÓŚŹŻ])/i);
  const begins = /begin(?:ning)?\s+with|start(?:ing)?\s+with|zaczyn\p{L}*\s+się\s+na|na\s+literę/iu.test(text);
  return count >= 1 && count <= 5 && letterMatch && begins
    ? { count, letter: letterMatch[1].toLocaleUpperCase() }
    : null;
}

function listItems(reply) {
  return String(reply || '').split(/\n+/).map(line => line.trim())
    .filter(line => /^(?:\d+[.)]|[-*•])\s*/.test(line))
    .map(line => line.replace(/^(?:\d+[.)]|[-*•])\s*/, '').split(/[—–:-]/, 2)[0].replace(/\*|_/g, '').trim().toLocaleLowerCase());
}

function languageCheck(reply, responseLanguage) {
  const tokens = words(reply);
  const markers = {
    Polish: PL_MARKERS,
    English: EN_MARKERS,
    Russian: RU_MARKERS
  };
  const selected = responseLanguage === 'ru' ? markers.Russian : responseLanguage === 'pl' ? markers.Polish : markers.English;
  const other = Object.entries(markers).filter(([key]) => key !== (responseLanguage === 'ru' ? 'Russian' : responseLanguage === 'pl' ? 'Polish' : 'English')).flatMap(([, set]) => [...set]);
  const otherHits = tokens.filter(token => other.includes(token));
  const ownHits = tokens.filter(token => selected.has(token));
  const letters = String(reply || '').match(/\p{L}/gu) || [];
  const cyrillic = String(reply || '').match(/\p{Script=Cyrillic}/gu) || [];
  const cyrillicRatio = letters.length ? cyrillic.length / letters.length : 0;
  if (responseLanguage === 'ru' && cyrillicRatio < 0.35) {
    return { ok: false, code: 'wrong-explanation-script', detail: 'A Russian explanation must contain predominantly Cyrillic text.' };
  }
  if (responseLanguage !== 'ru' && cyrillic.length) {
    return { ok: false, code: 'wrong-explanation-script', detail: 'Polish and English explanations must not switch into Cyrillic text.' };
  }
  // Two independent foreign-language markers are enough to reject a short
  // mixed sentence. Ambiguous tokens such as English "to" are excluded from
  // the Polish marker set to reduce false positives.
  return otherHits.length >= 2 && otherHits.length > ownHits.length
    ? { ok: false, code: 'language-mix', detail: 'The explanation contains markers from another language.' }
    : { ok: true, code: 'language-lock' };
}

function validateReply({ reply, language, responseLanguage = (language === 'Polish' ? 'pl' : 'en'), userMessage }) {
  const failures = [];
  if (!['Polish', 'English'].includes(language)) {
    failures.push({ code: 'missing-course', detail: 'The target course language is not known.' });
    return { ok: false, failures, checks: ['language-lock', 'spelling-guard', 'vocabulary-guard', 'meaning-guard', 'child-level-guard', 'curriculum-guard'] };
  }

  if (!['ru', 'pl', 'en'].includes(responseLanguage)) failures.push({ code: 'missing-explanation-language', detail: 'The explanation language is not supported.' });

  const languageResult = languageCheck(reply, responseLanguage);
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
    if (responseLanguage === (language === 'Polish' ? 'pl' : 'en') && selected.some(entry => !String(reply).toLocaleLowerCase().includes(entry.meaning.toLocaleLowerCase()))) {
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

function fallbackReply({ language, responseLanguage = (language === 'Polish' ? 'pl' : 'en'), userMessage }) {
  const request = requestedList(userMessage);
  if (responseLanguage === (language === 'Polish' ? 'pl' : 'en') && request && BANK[language]?.[request.letter] && request.count <= BANK[language][request.letter].length) {
    const entries = BANK[language][request.letter].slice(0, request.count);
    return entries.map((entry, index) => `${index + 1}. ${entry.word} — ${entry.meaning}`).join('\n');
  }
  if (responseLanguage === 'ru') return 'Я пока не уверен в ответе. Давай попробуем более простой вопрос.';
  if (responseLanguage === 'pl') return 'Nie mam jeszcze pewności. Spróbujmy prostszego pytania.';
  return 'I am not sure yet. Let’s try a simpler question.';
}

function qualityRetryPrompt(failures, language, userMessage, responseLanguage = (language === 'Polish' ? 'pl' : 'en')) {
  return [
    'QUALITY CONTROL RETRY: Your previous draft failed deterministic checks. Write a completely new answer.',
    `Target course language: ${language}. Keep taught words and examples in this language.`,
    `Explanation language: ${responseLanguage}. Write every explanation and instruction only in this language.`,
    `Child request: ${String(userMessage || '').slice(0, 400)}`,
    'For a supported alphabet word-list request, use only these reviewed word spellings. Copy the reviewed definition exactly only when the explanation language matches the course language; otherwise explain the meaning in the selected explanation language:',
    JSON.stringify(BANK[language] || {}),
    `Validation failures: ${failures.map(item => item.code + ': ' + item.detail).join('; ')}`,
    'Follow the requested count and format. Keep the answer under 55 words. Do not claim progress was saved, XP awarded, or lessons unlocked.'
  ].join('\n');
}

export { validateReply, fallbackReply, qualityRetryPrompt };

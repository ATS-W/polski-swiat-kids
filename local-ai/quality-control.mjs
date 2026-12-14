const POLISH_WORDS = {
  astronauta: { clues: ['kosmos', 'podróż', 'podróżuje', 'przestrzeń', 'kosmiczn'] },
  ananas: { clues: ['owoc', 'tropikaln', 'słodk'] },
  auto: { clues: ['pojazd', 'samochód', 'droga', 'jeźdz'] },
  aplikacja: { clues: ['program', 'telefon', 'komputer', 'aplikacj'] },
  akt: { clues: ['teatr', 'sztuk', 'część', 'film'] },
  arbuz: { clues: ['owoc', 'zielon', 'czerw', 'soczyst'] },
  balon: { clues: ['powietrz', 'dmucha', 'unosi', 'zabaw'] },
  banan: { clues: ['owoc', 'żółt', 'słodk'] },
  bałwan: { clues: ['śnieg', 'zima', 'śnieżn'] },
  but: { clues: ['stop', 'noga', 'obuw'] }
};

const ENGLISH_WORDS = {
  astronaut: { clues: ['space', 'spaceship', 'travels', 'cosmos'] },
  apple: { clues: ['fruit', 'tree', 'red', 'green', 'sweet'] },
  ant: { clues: ['insect', 'small', 'six', 'legs'] },
  animal: { clues: ['living', 'creature', 'moves', 'breathes'] },
  application: { clues: ['program', 'phone', 'computer', 'software'] },
  ball: { clues: ['round', 'throw', 'catch', 'kick', 'play'] },
  book: { clues: ['pages', 'read', 'story', 'words', 'pictures'] },
  boy: { clues: ['child', 'kid', 'young', 'male'] },
  banana: { clues: ['fruit', 'yellow', 'sweet'] },
  bear: { clues: ['animal', 'forest', 'fur', 'wild'] },
  bird: { clues: ['animal', 'feathers', 'wings', 'fly'] },
  bus: { clues: ['vehicle', 'people', 'passengers', 'road'] }
};

const LANGUAGE_MARKERS = {
  Polish: new Set(['oto', 'trzy', 'słowa', 'zaczynające', 'literę', 'możesz', 'jest', 'to', 'potem', 'posłuchaj', 'spróbuj', 'powtórzyć', 'książka', 'młody', 'mężczyzna', 'dziecko', 'owoc', 'który', 'która', 'oraz', 'żeby', 'można', 'czym', 'mojej', 'twoje', 'bratko']),
  English: new Set(['here', 'three', 'words', 'starting', 'letter', 'beginning', 'you', 'your', 'this', 'that', 'with', 'then', 'listen', 'try', 'repeat', 'book', 'pages', 'young', 'child', 'because', 'which', 'where', 'what', 'it', 'is', 'can', 'the'])
};

function normalize(value) {
  return String(value || '').toLocaleLowerCase().normalize('NFC');
}

function words(value) {
  return normalize(value).match(/[\p{L}]+/gu) || [];
}

function requestedList(message, language) {
  const text = normalize(message);
  const numberWords = language === 'Polish'
    ? { one: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, pięć: 5 }
    : { one: 1, two: 2, three: 3, four: 4, five: 5 };
  const numberMatch = text.match(/\b(\d+|one|two|three|four|five|jeden|jedna|jedno|dwa|dwie|trzy|cztery|pięć)\b/u);
  const count = numberMatch
    ? (/^\d+$/.test(numberMatch[1]) ? Number(numberMatch[1]) : numberWords[numberMatch[1]])
    : null;
  const asksForWords = language === 'Polish'
    ? /\b(słow|wyraz|przykład)/u.test(text)
    : /\b(words?|examples?)\b/u.test(text);
  const letterMatch = language === 'Polish'
    ? text.match(/\b(?:liter(?:ę|a)|na\s+literę)\s+([a-ząćęłńóśźż])/u)
    : (text.match(/\bletter\s+([a-z])\b/u) || text.match(/\bbeginning with\s+([a-z])\b/u));
  return asksForWords && letterMatch
    ? { count: Number.isInteger(count) ? count : null, letter: letterMatch[1] }
    : null;
}

function extractListItems(reply) {
  const lines = String(reply || '').split(/\r?\n/);
  const items = [];
  for (const line of lines) {
    const match = line.match(/^\s*(?:\d+[.)]|[-*])\s+\*{0,2}([\p{L}]+)\*{0,2}\s*(?:[-–:]|$)(.*)$/u);
    if (match) items.push({ word: normalize(match[1]), explanation: normalize(match[2]) });
  }
  return items;
}

function countMarkers(reply, markers) {
  return words(reply).filter(word => markers.has(word)).length;
}

/**
 * Deterministic guardrails for common, structured beginner vocabulary tasks.
 * This intentionally does not claim to be a full grammar checker or semantic verifier.
 */
export function validateTutorReply({ reply, userMessage, language, progressLanguage } = {}) {
  const issues = [];
  if (!['Polish', 'English'].includes(language)) {
    return { ok: false, issues: ['missing_course_language'], checked: ['course-language'] };
  }
  if (progressLanguage && progressLanguage !== language) {
    issues.push('course_progress_language_mismatch');
  }
  const replyWords = words(reply);
  if (!replyWords.length) issues.push('empty_reply');
  if (replyWords.length > 75) issues.push('reply_too_long');

  const ownMarkers = countMarkers(reply, LANGUAGE_MARKERS[language]);
  const otherLanguage = language === 'Polish' ? 'English' : 'Polish';
  const foreignMarkers = countMarkers(reply, LANGUAGE_MARKERS[otherLanguage]);
  if (foreignMarkers >= 2 && foreignMarkers > ownMarkers) issues.push('language_mismatch');
  if (foreignMarkers >= 4) issues.push('mixed_language');

  const task = requestedList(userMessage, language);
  if (task) {
    const items = extractListItems(reply);
    if (task.count !== null && items.length !== task.count) issues.push('wrong_list_count');
    if (items.some(item => !item.word.startsWith(task.letter))) issues.push('wrong_initial_letter');

    const dictionary = language === 'Polish' ? POLISH_WORDS : ENGLISH_WORDS;
    const knownLetter = Object.keys(dictionary).some(word => word.startsWith(task.letter));
    if (knownLetter) {
      for (const item of items) {
        const entry = dictionary[item.word];
        if (!entry) {
          issues.push('unverified_vocabulary');
          continue;
        }
        if (!entry.clues.some(clue => item.explanation.includes(clue))) {
          issues.push('unverified_meaning');
        }
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues: [...new Set(issues)],
    checked: ['course-language', 'reply-length', ...(task ? ['requested-count', 'initial-letter', 'approved-vocabulary', 'meaning-cues'] : [])]
  };
}

export function qualityRetryInstruction(validation, language) {
  const labels = {
    language_mismatch: 'Use ONLY the selected course language; remove every sentence or phrase from the other language.',
    mixed_language: 'The answer mixes languages. Rewrite the entire answer in the selected course language only.',
    wrong_list_count: 'Return exactly the requested number of numbered vocabulary items.',
    wrong_initial_letter: 'Every listed word must begin with the requested letter.',
    unverified_vocabulary: 'Replace every unverified word with a common, correctly spelled word from the requested language.',
    unverified_meaning: 'Correct each definition. Explain the actual, simple meaning of each word; do not invent facts.',
    reply_too_long: 'Use short, child-friendly sentences and fewer than 75 words.',
    empty_reply: 'Provide a complete, helpful answer.'
  };
  return [
    `QUALITY CONTROL RETRY. Course language: ${language}. The previous draft failed these checks: ${validation.issues.join(', ')}.`,
    ...validation.issues.map(issue => labels[issue]).filter(Boolean),
    'Keep the child’s original request and give only the corrected final answer. Do not mention quality checks.'
  ].join(' ');
}

export function safeQualityFallback(language) {
  return language === 'English'
    ? 'I want to make sure the words are correct. Let’s try that again together!'
    : 'Chcę mieć pewność, że podaję poprawne słowa. Spróbujmy jeszcze raz razem!';
}

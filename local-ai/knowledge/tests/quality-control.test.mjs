import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReply, fallbackReply, qualityRetryPrompt } from '../quality-control.mjs';

const plRequest = 'Podaj mi trzy polskie słowa zaczynające się na literę A.';
const enRequest = 'Give me three English words beginning with the letter B.';

test('rejects mixed-language English response and malformed Polish phrase', () => {
  const result = validateReply({
    language: 'English',
    userMessage: enRequest,
    reply: '1. Ball — To coś, co możesz rzucić.\n2. Book — To książka.\n3. Boy — This is your bratko.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'language-mix'));
});

test('rejects the misspelling Astronaat and requires reviewed Polish vocabulary', () => {
  const result = validateReply({
    language: 'Polish',
    userMessage: plRequest,
    reply: '1. Astronaat — Astronauta podróżuje w kosmos.\n2. Ananas — Ananas to owoc.\n3. Auto — Auto to pojazd, którym jeździmy.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'spelling-or-vocabulary'));
});

test('accepts verified Polish A words and definitions', () => {
  const result = validateReply({
    language: 'Polish',
    userMessage: plRequest,
    reply: '1. ananas — Ananas to owoc.\n2. auto — Auto to pojazd, którym jeździmy.\n3. astronauta — Astronauta podróżuje w kosmos.'
  });
  assert.equal(result.ok, true);
});

test('accepts verified English B words and definitions', () => {
  const result = validateReply({
    language: 'English',
    userMessage: enRequest,
    reply: '1. Ball — A ball is used for playing.\n2. Book — A book has pages and words.\n3. Boy — A boy is a male child.'
  });
  assert.equal(result.ok, true);
});

test('rejects incorrect count, unverified meaning, excessive length and false progress claims', () => {
  const result = validateReply({
    language: 'English',
    userMessage: enRequest,
    reply: '1. Ball — A ball is used for playing.\n2. Book — A book is a fruit.\nI have unlocked your next lesson and awarded XP. This is a very long extra explanation that is not suitable for a young beginner because it contains too many details, repeats the same idea several times, uses difficult vocabulary, adds unrelated information, and continues long after the child has already received the simple answer that was requested.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'exact-count'));
  assert.ok(result.failures.some(item => item.code === 'meaning-unverified'));
  assert.ok(result.failures.some(item => item.code === 'too-long'));
  assert.ok(result.failures.some(item => item.code === 'progress-claim'));
});

test('retry prompt includes concrete diagnostics and approved entries', () => {
  const prompt = qualityRetryPrompt([{ code: 'language-mix', detail: 'Use English only.' }], 'English', enRequest);
  assert.match(prompt, /language-mix/);
  assert.match(prompt, /ball/);
});

test('fallback uses reviewed content rather than repeating an invalid model answer', () => {
  assert.match(fallbackReply({ language: 'Polish', userMessage: plRequest }), /astronauta/i);
  assert.match(fallbackReply({ language: 'English', userMessage: enRequest }), /A ball is used for playing/);
});


test('rejects a Polish-only greeting when Russian explanations are selected', () => {
  const result = validateReply({ language: 'Polish', responseLanguage: 'ru', userMessage: 'Cześć!', reply: 'Cześć! Witaj w mojej lekcji. Jak mogę pomóc ci dzisiaj?' });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'wrong-explanation-script'));
});
test('accepts a Russian explanation that includes a Polish target word', () => {
  const result = validateReply({ language: 'Polish', responseLanguage: 'ru', userMessage: 'Что означает kot?', reply: 'Слово „kot” означает «кот». Давай послушаем и повторим это польское слово.' });
  assert.equal(result.ok, true);
});
test('rejects Cyrillic text in Polish and English explanations', () => {
  for (const language of ['pl', 'en']) {
    const result = validateReply({ language: 'Polish', responseLanguage: language, userMessage: 'Cześć!', reply: 'Привет! Jestem Leo.' });
    assert.equal(result.ok, false);
    assert.ok(result.failures.some(item => item.code === 'wrong-explanation-script'));
  }
});

test('rejects short English fragments inside Polish explanations', () => {
  const result = validateReply({
    language: 'Polish',
    responseLanguage: 'pl',
    userMessage: 'Pomóż mi.',
    reply: 'Cześć! This is a cat. Wybierz obrazek.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'language-mix'));
});

test('accepts all four course and explanation language combinations', () => {
  const cases = [
    { language: 'Polish', responseLanguage: 'ru', reply: 'Слово „kot” означает «кот». Давай послушаем это польское слово.' },
    { language: 'English', responseLanguage: 'ru', reply: 'Слово „cat” означает «кошка». Давай повторим английское слово.' },
    { language: 'Polish', responseLanguage: 'en', reply: 'The Polish word kot means cat. Let us repeat it.' },
    { language: 'English', responseLanguage: 'pl', reply: 'Angielskie słowo cat oznacza kota. Posłuchaj i powtórz.' }
  ];
  for (const item of cases) {
    const result = validateReply({
      language: item.language,
      responseLanguage: item.responseLanguage,
      userMessage: 'Help me with this word.',
      reply: item.reply
    });
    assert.equal(result.ok, true, item.language + ' course with ' + item.responseLanguage + ' explanation: ' + JSON.stringify(result.failures));
  }
});

test('rejects mixed Polish and English markers in English explanation', () => {
  const result = validateReply({
    language: 'English',
    responseLanguage: 'en',
    userMessage: 'Help me.',
    reply: 'The word cat jest małe oraz wybierz a picture.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'language-mix'));
});

test('accepts concise English explanation without mistaking the word to for Polish', () => {
  const result = validateReply({
    language: 'English',
    responseLanguage: 'en',
    userMessage: 'What next?',
    reply: 'The next step is to listen and choose a picture.'
  });
  assert.equal(result.ok, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCuratedLetterResponse } from '../../tutor/curated-letter-responses-v2.mjs';

function request(explanationLanguage, overrides = {}) {
  return {
    schemaVersion: 2,
    targetLanguage: 'Polish',
    explanationLanguage,
    mode: 'practice',
    stage: 'Pre-A1',
    messages: [{ role: 'user', content: 'Научи меня букве Ą. Объясни и дай пример.' }],
    ...overrides
  };
}

test('returns a reviewed Russian explanation and the correct meaning of wąż', () => {
  const result = buildCuratedLetterResponse(request('ru'));
  assert.equal(result.schemaVersion, 2);
  assert.match(result.message, /носовая гласная/u);
  assert.match(result.message, /wąż/u);
  assert.match(result.message, /змея/u);
  assert.doesNotMatch(result.message, /черв/u);
  assert.equal(result.suggestedAction, null);
});

test('returns reviewed Polish and English explanations', () => {
  const polish = buildCuratedLetterResponse(request('pl'));
  const english = buildCuratedLetterResponse(request('en'));
  assert.match(polish.message, /samogłoska nosowa/u);
  assert.match(polish.message, /wąż/u);
  assert.match(english.message, /nasal vowel/u);
  assert.match(english.message, /snake/u);
});

test('does not intercept another course, level, mode, or unrelated message', () => {
  assert.equal(buildCuratedLetterResponse(request('ru', { targetLanguage: 'English' })), null);
  assert.equal(buildCuratedLetterResponse(request('ru', { stage: 'A1' })), null);
  assert.equal(buildCuratedLetterResponse(request('ru', { mode: 'dialogue' })), null);
  assert.equal(buildCuratedLetterResponse(request('ru', {
    messages: [{ role: 'user', content: 'Привет!' }]
  })), null);
});

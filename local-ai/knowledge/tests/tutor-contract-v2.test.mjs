import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptLegacyTutorRequest,
  toLegacyTutorResponse,
  validateTutorRequestV2,
  validateTutorResponseV2,
  parseTutorModelResponseV2
} from '../../tutor/contract-v2.mjs';

function validRequest(overrides = {}) {
  return {
    schemaVersion: 2,
    targetLanguage: 'Polish',
    explanationLanguage: 'ru',
    mode: 'hint',
    stage: 'Pre-A1',
    messages: [{ role: 'user', content: 'Помоги с буквой Ą' }],
    lessonContext: null,
    learnerEvidence: [],
    allowedActions: ['show_hint'],
    ...overrides
  };
}

test('accepts a valid Polish lesson request with Russian explanations', () => {
  assert.deepEqual(validateTutorRequestV2(validRequest()), { ok: true, errors: [] });
});

test('keeps target and explanation languages independent', () => {
  for (const [targetLanguage, explanationLanguage] of [
    ['Polish', 'ru'], ['Polish', 'en'], ['English', 'ru'], ['English', 'pl'], ['English', 'en'], ['Polish', 'pl']
  ]) {
    assert.equal(validateTutorRequestV2(validRequest({ targetLanguage, explanationLanguage })).ok, true);
  }
});

test('rejects unsupported language, mode, stage, and schema version', () => {
  const result = validateTutorRequestV2(validRequest({
    schemaVersion: 1,
    targetLanguage: 'Russian',
    explanationLanguage: 'de',
    mode: 'admin',
    stage: 'C2'
  }));
  assert.equal(result.ok, false);
  assert.ok(result.errors.length >= 5);
});

test('rejects missing messages, malformed messages, and a non-user final message', () => {
  assert.equal(validateTutorRequestV2(validRequest({ messages: [] })).ok, false);
  assert.equal(validateTutorRequestV2(validRequest({ messages: [{ role: 'system', content: 'x' }] })).ok, false);
  assert.equal(validateTutorRequestV2(validRequest({ messages: [{ role: 'assistant', content: 'x' }] })).ok, false);
});

test('rejects oversized messages and oversized lesson context', () => {
  assert.equal(validateTutorRequestV2(validRequest({
    messages: [{ role: 'user', content: 'x'.repeat(401) }]
  })).ok, false);
  assert.equal(validateTutorRequestV2(validRequest({
    lessonContext: { lessonId: 'pl-1', objective: 'x'.repeat(241) }
  })).ok, false);
});

test('rejects unknown and forbidden request fields', () => {
  assert.equal(validateTutorRequestV2(validRequest({ xp: 100 })).ok, false);
  assert.equal(validateTutorRequestV2(validRequest({ progressMutation: { completed: true } })).ok, false);
  assert.equal(validateTutorRequestV2(validRequest({ messages: [{ role: 'user', content: 'x', system: true }] })).ok, false);
});

test('rejects unsupported and duplicate actions', () => {
  assert.equal(validateTutorRequestV2(validRequest({ allowedActions: ['delete_progress'] })).ok, false);
  assert.equal(validateTutorRequestV2(validRequest({ allowedActions: ['show_hint', 'show_hint'] })).ok, false);
});

test('adapts the existing browser request without promoting progress to authority', () => {
  const progress = { language: 'English', explanationLanguage: 'pl', page: 'english', completedEnglishLessonIds: [1] };
  const adapted = adaptLegacyTutorRequest({
    messages: [{ role: 'user', content: 'Help me' }],
    progress
  }, progress);
  assert.equal(adapted.ok, true);
  assert.equal(adapted.contract.schemaVersion, 2);
  assert.equal(adapted.contract.targetLanguage, 'English');
  assert.equal(adapted.contract.explanationLanguage, 'pl');
  assert.equal(adapted.contract.mode, 'dialogue');
  assert.deepEqual(adapted.contract.learnerEvidence, []);
  assert.equal(adapted.legacyProgress, progress);
});

test('rejects a legacy request with no usable final user message', () => {
  const adapted = adaptLegacyTutorRequest({ messages: [{ role: 'assistant', content: 'hello' }] }, null);
  assert.equal(adapted.ok, false);
});

test('accepts a response with no action and rejects unrequested actions', () => {
  const request = validRequest();
  const response = { schemaVersion: 2, message: 'Dobrze! Posłuchaj jeszcze raz.', suggestedAction: null };
  assert.equal(validateTutorResponseV2(response, request).ok, true);
  assert.equal(validateTutorResponseV2({
    ...response,
    suggestedAction: { type: 'open_lesson', lessonId: 'pl-2' }
  }, request).ok, false);
});

test('rejects response fields that could mutate XP or progress', () => {
  const request = validRequest();
  const response = { schemaVersion: 2, message: 'Great!', suggestedAction: null, xp: 50, completed: true };
  assert.equal(validateTutorResponseV2(response, request).ok, false);
});

test('legacy UI adapter returns only the existing reply field', () => {
  assert.deepEqual(toLegacyTutorResponse({
    schemaVersion: 2,
    message: 'Cześć!',
    suggestedAction: null
  }), { reply: 'Cześć!' });
});


test('parses and validates a structured model response instead of accepting arbitrary plain text', () => {
  const request = validRequest();
  const parsed = parseTutorModelResponseV2(JSON.stringify({
    schemaVersion: 2,
    message: 'Послушай слово и выбери картинку.',
    suggestedAction: null
  }), request);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.value.message, 'Послушай слово и выбери картинку.');
});

test('rejects malformed JSON and model-generated unrequested actions', () => {
  const request = validRequest();
  assert.equal(parseTutorModelResponseV2('Just a plain text answer', request).ok, false);
  const action = parseTutorModelResponseV2(JSON.stringify({
    schemaVersion: 2,
    message: 'Откроем следующий урок.',
    suggestedAction: { type: 'open_lesson', lessonId: 'pl-2' }
  }), request);
  assert.equal(action.ok, false);
});

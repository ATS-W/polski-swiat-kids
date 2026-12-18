import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorRequestV2, requestTutorV2 } from '../../../src/tutor-api-v2.js';

test('builds a v2 request with independent target and explanation languages', () => {
  const request = createTutorRequestV2({
    targetLanguage: 'English',
    explanationLanguage: 'ru',
    mode: 'lesson_coach',
    stage: 'Pre-A1',
    messages: [{ role: 'user', content: 'Help me with this lesson' }],
    lessonContext: {
      lessonId: 'english-unit-1',
      title: 'Greetings',
      activityType: 'picture-choice',
      objective: 'Recognise and respond to basic greetings.'
    }
  });
  assert.equal(request.schemaVersion, 2);
  assert.equal(request.targetLanguage, 'English');
  assert.equal(request.explanationLanguage, 'ru');
  assert.equal(request.stage, 'Pre-A1');
  assert.equal(request.lessonContext.title, 'Greetings');
  assert.equal(request.lessonContext.activityType, 'picture-choice');
  assert.equal(request.lessonContext.objective, 'Recognise and respond to basic greetings.');
  assert.deepEqual(request.learnerEvidence, []);
  assert.deepEqual(request.allowedActions, []);
  assert.equal(request.lessonContext.lessonId, 'english-unit-1');
});

test('rejects invalid language, mode, message sequence and overlong messages', () => {
  const base = { targetLanguage: 'Polish', explanationLanguage: 'ru', messages: [{ role: 'user', content: 'Cześć' }] };
  assert.throws(() => createTutorRequestV2({ ...base, targetLanguage: 'Russian' }));
  assert.throws(() => createTutorRequestV2({ ...base, mode: 'admin' }));
  assert.throws(() => createTutorRequestV2({ ...base, messages: [{ role: 'assistant', content: 'Hello' }] }));
  assert.throws(() => createTutorRequestV2({ ...base, messages: [{ role: 'user', content: 'x'.repeat(401) }] }));
});

test('sends only the v2 contract and reads the v2 response envelope', async () => {
  let sent;
  const reply = await requestTutorV2({
    apiBase: 'https://example.test/',
    accessCode: 'test-code',
    targetLanguage: 'Polish',
    explanationLanguage: 'en',
    mode: 'dialogue',
    messages: [{ role: 'user', content: 'Explain this' }],
    fetchImpl: async (url, options) => {
      sent = { url, options, body: JSON.parse(options.body) };
      return { ok: true, status: 200, json: async () => ({ schemaVersion: 2, message: 'A short explanation.', suggestedAction: null }) };
    }
  });
  assert.equal(reply, 'A short explanation.');
  assert.equal(sent.url, 'https://example.test/api/tutor');
  assert.equal(sent.options.headers['X-Child-Code'], 'test-code');
  assert.equal(sent.body.schemaVersion, 2);
  assert.equal(sent.body.explanationLanguage, 'en');
  assert.deepEqual(sent.body.learnerEvidence, []);
  assert.equal('progress' in sent.body, false);
});

test('rejects malformed v2 responses and non-success HTTP responses', async () => {
  const base = {
    apiBase: 'https://example.test',
    targetLanguage: 'English',
    explanationLanguage: 'pl',
    messages: [{ role: 'user', content: 'Help' }]
  };
  await assert.rejects(() => requestTutorV2({
    ...base,
    fetchImpl: async () => ({ ok: true, json: async () => ({ reply: 'legacy response' }) })
  }));
  await assert.rejects(() => requestTutorV2({
    ...base,
    fetchImpl: async () => ({ ok: false, json: async () => ({ error: 'Denied' }) })
  }), /Denied/);
});

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildLeoExecutionPlan,
  LEO_INTENT_TYPES,
} from './orchestrator-v1.mjs';

function request(overrides = {}) {
  return {
    schemaVersion: 2,
    targetLanguage: 'Polish',
    explanationLanguage: 'ru',
    mode: 'dialogue',
    stage: 'Pre-A1',
    messages: [{ role: 'user', content: 'Объясни эту букву' }],
    lessonContext: {
      lessonId: 'polish-a1-01',
      title: 'Alphabet',
      activityType: 'picture-choice',
      objective: 'Recognise a letter',
    },
    learnerEvidence: [{ skill: 'letter-recognition', tag: 'letter-a', outcome: 'correct' }],
    allowedActions: ['show_hint', 'continue_lesson'],
    ...overrides,
  };
}

test('planner routes Polish requests only to Polish and shared pedagogy collections', () => {
  const result = buildLeoExecutionPlan({ request: request() });
  assert.equal(result.ok, true);
  assert.deepEqual(result.plan.knowledge.collections, [
    'language-school/polish',
    'shared-pedagogy',
  ]);
  assert.equal(result.plan.language.target, 'Polish');
  assert.equal(result.plan.language.explanation, 'ru');
  assert.equal(result.plan.language.lockExplanationLanguage, true);
});

test('planner routes English requests to the English collection without cross-course retrieval', () => {
  const result = buildLeoExecutionPlan({
    request: request({ targetLanguage: 'English', explanationLanguage: 'pl' }),
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.plan.knowledge.collections, [
    'language-school/english',
    'shared-pedagogy',
  ]);
  assert.equal(result.plan.language.explanation, 'pl');
});

test('planner classifies common Russian, Polish and English intents', () => {
  const cases = [
    ['Как произнести эту букву?', 'pronunciation'],
    ['Назови пять слов про животных', 'vocabulary'],
    ['Что дальше? Куда нажать?', 'navigation'],
    ['Объясни, почему так?', 'explanation'],
    ['Jak wymówić tę literę?', 'pronunciation'],
    ['Podaj trzy słowa', 'vocabulary'],
    ['Co dalej? Otwórz lekcję', 'navigation'],
    ['Explain this word', 'explanation'],
    ['Give me a practice exercise', 'practice'],
    ['Hello, Leo!', 'general'],
  ];

  for (const [message, expected] of cases) {
    const result = buildLeoExecutionPlan({
      request: request({ messages: [{ role: 'user', content: message }] }),
    });
    assert.equal(result.ok, true, message);
    assert.equal(result.plan.intent, expected, message);
  }
});

test('browser lesson context and evidence remain explicitly unverified', () => {
  const result = buildLeoExecutionPlan({ request: request() });
  assert.equal(result.plan.learnerContext.lessonContextIsHintOnly, true);
  assert.equal(result.plan.learnerContext.browserEvidenceIsUnverified, true);
  assert.equal(result.plan.learnerContext.progressAuthority, 'none');
  assert.equal(result.plan.learnerContext.trustedProgress, null);
});

test('only internally verified local data API progress is accepted', () => {
  const result = buildLeoExecutionPlan({
    request: request(),
    trustedProgress: {
      verified: true,
      source: 'local-data-api',
      currentLessonId: 'polish-a1-02',
      completedLessonCount: 4,
      childName: 'must not be copied',
    },
  });
  assert.equal(result.plan.learnerContext.progressAuthority, 'local-data-api');
  assert.deepEqual(result.plan.learnerContext.trustedProgress, {
    targetLanguage: null,
    currentLessonId: 'polish-a1-02',
    completedLessonCount: 4,
    completedLessonIds: [],
    evidenceQuality: 'tentative-browser-origin',
    verified: true,
    source: 'local-data-api',
  });
  assert.equal(result.plan.learnerContext.progressEvidenceQuality, 'tentative-browser-origin');
  assert.equal(result.plan.learnerContext.progressMayGuideContinuityOnly, true);
  assert.equal('childName' in result.plan.learnerContext.trustedProgress, false);
});

test('unverified or malformed progress is ignored', () => {
  for (const trustedProgress of [
    { verified: false, source: 'local-data-api', currentLessonId: 'lesson-1' },
    { verified: true, source: 'browser', currentLessonId: 'lesson-1' },
    { verified: true, source: 'local-data-api', currentLessonId: '../private' },
  ]) {
    const result = buildLeoExecutionPlan({ request: request(), trustedProgress });
    assert.equal(result.plan.learnerContext.progressAuthority, 'none');
    assert.equal(result.plan.learnerContext.trustedProgress, null);
  }
});

test('planner exposes no persistent memory, browsing, filesystem or mutating tools', () => {
  const result = buildLeoExecutionPlan({ request: request() });
  assert.deepEqual(result.plan.capabilities, [
    'retrieve_reviewed_course_knowledge',
    'generate_child_facing_response',
    'validate_response_language_and_safety',
  ]);
  for (const disabled of [
    'persistent_memory',
    'internet_browsing',
    'filesystem_access',
    'shell_execution',
    'arbitrary_tool_execution',
    'progress_mutation',
    'lesson_unlocking',
    'xp_or_star_awards',
  ]) assert.ok(result.plan.disabledCapabilities.includes(disabled));
});

test('planner preserves only UI actions explicitly allowed by the request', () => {
  const result = buildLeoExecutionPlan({ request: request() });
  assert.deepEqual(result.plan.allowedUiActions, ['show_hint', 'continue_lesson']);
});

test('planner rejects malformed requests and invalid latest messages', () => {
  assert.deepEqual(buildLeoExecutionPlan({ request: null }), {
    ok: false,
    reason: 'invalid_tutor_request',
  });
  assert.equal(
    buildLeoExecutionPlan({ request: request({ targetLanguage: 'Russian' }) }).ok,
    false,
  );
  assert.equal(
    buildLeoExecutionPlan({ request: request({ messages: [{ role: 'assistant', content: 'Hi' }] }) }).ok,
    false,
  );
  assert.deepEqual(
    buildLeoExecutionPlan({
      request: request({ messages: [{ role: 'user', content: '   ' }] }),
    }),
    { ok: false, reason: 'invalid_latest_message' },
  );
});

test('intent catalogue is stable and complete', () => {
  assert.deepEqual(LEO_INTENT_TYPES, [
    'pronunciation',
    'vocabulary',
    'practice',
    'navigation',
    'explanation',
    'general',
  ]);
});

test('planner carries only bounded numeric completion hints for the matching course',()=>{
  const result=buildLeoExecutionPlan({
    request:request({targetLanguage:'English'}),
    trustedProgress:{
      verified:true,source:'local-data-api',targetLanguage:'English',
      completedLessonIds:[1,'2',-1,'bad',3,3],completedLessonCount:3
    }
  });
  assert.deepEqual(result.plan.learnerContext.trustedProgress.completedLessonIds,[1,2,3]);
  assert.equal(result.plan.learnerContext.trustedProgress.targetLanguage,'English');
  assert.equal(result.plan.learnerContext.progressMayGuideContinuityOnly,true);
});

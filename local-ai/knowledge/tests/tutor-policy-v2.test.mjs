import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTutorPolicyV2, TUTOR_POLICY_V2_MODES } from '../../tutor/policy-v2.mjs';

test('policy defines behavior for every supported tutoring mode', () => {
  assert.deepEqual(TUTOR_POLICY_V2_MODES, ['explain','hint','feedback','dialogue','practice','lesson_coach','review_recommendation']);
  for (const mode of TUTOR_POLICY_V2_MODES) {
    const policy = buildTutorPolicyV2({ targetLanguage: 'Polish', explanationLanguage: 'ru', mode, stage: 'Pre-A1' });
    assert.match(policy, new RegExp('TUTORING MODE: ' + mode));
    assert.match(policy, /explanation language is Russian.*Every child-facing explanation/s);
  }
});
test('target and explanation languages stay independent for all supported pairs', () => {
  for (const targetLanguage of ['Polish','English']) for (const explanationLanguage of ['ru','pl','en']) {
    const policy = buildTutorPolicyV2({ targetLanguage, explanationLanguage, mode: 'explain', stage: 'A1' });
    assert.match(policy, new RegExp('target course language is ' + targetLanguage));
    assert.match(policy, new RegExp('explanation language is ' + {ru:'Russian',pl:'Polish',en:'English'}[explanationLanguage]));
  }
});
test('Pre-A1 explicitly prohibits typing and prioritizes non-keyboard activities', () => {
  const policy = buildTutorPolicyV2({targetLanguage:'Polish',explanationLanguage:'ru',mode:'practice',stage:'Pre-A1'});
  assert.match(policy,/Never require typing or keyboard input/);
  assert.match(policy,/listening, pictures, pointing, choosing, matching, and simple speaking/);
});
test('hint mode asks for a small clue rather than revealing the full answer', () => {
  const policy = buildTutorPolicyV2({targetLanguage:'English',explanationLanguage:'pl',mode:'hint',stage:'A1'});
  assert.match(policy,/Give one small clue/);
  assert.match(policy,/Do not reveal the complete answer immediately/);
});
test('review recommendations cannot invent next lessons without verified progress', () => {
  const policy = buildTutorPolicyV2({targetLanguage:'English',explanationLanguage:'ru',mode:'review_recommendation',stage:'A1'});
  assert.match(policy,/no server-verified learner progress/i);
  assert.match(policy,/Do not name a next lesson/);
  assert.match(policy,/choose the lesson shown there/);
});
test('missing stage uses conservative beginner-safe instructions', () => {
  const policy = buildTutorPolicyV2({targetLanguage:'Polish',explanationLanguage:'en',mode:'lesson_coach',stage:null});
  assert.match(policy,/formal learning stage was not supplied/);
  assert.match(policy,/Do not assume the learner can type/);
});
test('policy explicitly overrides conflicting language context and forbids progress claims', () => {
  const policy = buildTutorPolicyV2({targetLanguage:'English',explanationLanguage:'pl',mode:'dialogue',stage:'A2'});
  assert.match(policy,/this V2 policy wins/);
  assert.match(policy,/Never claim that the learner completed, unlocked, mastered/);
});

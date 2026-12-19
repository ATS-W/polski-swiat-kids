import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTeachingQuality, qualityV2RetryPrompt } from '../quality-control-v2.mjs';

test('blocks only high-confidence Polish grammar and calque errors', () => {
  const result = validateTeachingQuality({
    language: 'Polish',
    responseLanguage: 'pl',
    reply: 'Możesz powiedzieć A z głosu.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'grammar-high-confidence'));
});

test('blocks common high-confidence English agreement errors', () => {
  const result = validateTeachingQuality({
    language: 'English',
    responseLanguage: 'en',
    reply: 'He have a book.'
  });
  assert.equal(result.ok, false);
});

test('warns when a language rule is not grounded in approved references', () => {
  const result = validateTeachingQuality({
    language: 'Polish',
    reply: 'Zawsze wymawiamy tę literę tak samo.',
    references: []
  });
  assert.equal(result.ok, true);
  assert.ok(result.warnings.some(item => item.code === 'fact-not-grounded'));
});

test('does not warn about a rule when approved references were retrieved', () => {
  const result = validateTeachingQuality({
    language: 'English',
    reply: 'The rule is simple.',
    references: [{ title: 'Reviewed grammar note', source: 'english/grammar.md', excerpt: '...' }]
  });
  assert.equal(result.warnings.some(item => item.code === 'fact-not-grounded'), false);
});

test('rejects recommending a completed Polish lesson as the next lesson', () => {
  const result = validateTeachingQuality({
    language: 'Polish',
    userMessage: 'Co dalej? Jaka następna lekcja?',
    reply: 'Następna lekcja to lekcja 2.',
    progress: {
      completedPolishLessonIds: [1, 2],
      nextPolishLesson: { id: 3, name: 'Samogłoski' }
    }
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'curriculum-completed-polish-lesson'));
});

test('allows an accurate next Polish lesson recommendation', () => {
  const result = validateTeachingQuality({
    language: 'Polish',
    userMessage: 'Co dalej?',
    reply: 'Następna lekcja to lekcja 3.',
    progress: {
      completedPolishLessonIds: [1, 2],
      nextPolishLesson: { id: 3, name: 'Samogłoski' }
    }
  });
  assert.equal(result.ok, true);
});

test('retry prompt distinguishes blocking errors from cautions', () => {
  const prompt = qualityV2RetryPrompt(
    [{ code: 'grammar-high-confidence', detail: 'Fix agreement.' }],
    [{ code: 'fact-not-grounded', detail: 'Use a reviewed reference.' }]
  );
  assert.match(prompt, /BLOCKING grammar-high-confidence/);
  assert.match(prompt, /CAUTION fact-not-grounded/);
});

test('rejects recommending a completed English lesson as the next lesson', () => {
  const result = validateTeachingQuality({
    language: 'English',
    userMessage: 'What is the next lesson?',
    reply: 'Your next lesson is lesson 2.',
    progress: {
      completedEnglishLessonIds: [1, 2],
      nextEnglishLesson: { id: 3, name: 'Animals' }
    }
  });
  assert.equal(result.ok, false);
  assert.ok(result.failures.some(item => item.code === 'curriculum-completed-english-lesson'));
});

test('allows the exact next English lesson recommendation', () => {
  const result = validateTeachingQuality({
    language: 'English',
    userMessage: 'What is next?',
    reply: 'Your next lesson is lesson 3.',
    progress: {
      completedEnglishLessonIds: [1, 2],
      nextEnglishLesson: { id: 3, name: 'Animals' }
    }
  });
  assert.equal(result.ok, true);
});

test('uses stored completion IDs only as advisory warnings, not proof',()=>{
 const result=validateTeachingQuality({
  language:'English',userMessage:'What is the next lesson?',
  reply:'Your next lesson is lesson 2.',
  progress:{source:'local-data-api',evidenceQuality:'tentative-browser-origin',targetLanguage:'English',completedLessonIds:[2]}
 });
 assert.equal(result.ok,true);
 assert.ok(result.warnings.some(item=>item.code==='possible-completed-lesson-from-stored-hint'));
});
test('does not mix Polish stored lesson hints into English quality checks',()=>{
 const result=validateTeachingQuality({
  language:'English',userMessage:'What is the next lesson?',
  reply:'Your next lesson is lesson 2.',
  progress:{source:'local-data-api',evidenceQuality:'tentative-browser-origin',targetLanguage:'Polish',completedLessonIds:[2]}
 });
 assert.equal(result.warnings.some(item=>item.code==='possible-completed-lesson-from-stored-hint'),false);
});

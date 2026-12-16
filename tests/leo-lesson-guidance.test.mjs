import test from 'node:test';
import assert from 'node:assert/strict';
import { getEnglishLessonCoachTarget, getPolishLessonCoachTarget } from '../src/leo-lesson-guidance.js';

test('Polish learn task directs the child to listen before Next', () => {
  assert.deepEqual(getPolishLessonCoachTarget({ hasAudio: true, audioPlayed: false }), {
    selector: '[data-say]', stage: 'listen'
  });
});

test('Polish learn task directs the child to Next only after listening', () => {
  assert.deepEqual(getPolishLessonCoachTarget({ hasAudio: true, audioPlayed: true }), {
    selector: '[data-lesson-next]', stage: 'continue'
  });
});

test('Polish tasks without audio can continue directly', () => {
  assert.deepEqual(getPolishLessonCoachTarget({ hasAudio: false, audioPlayed: false }), {
    selector: '[data-lesson-next]', stage: 'continue'
  });
});

test('English practice starts by directing the child to listen', () => {
  assert.deepEqual(getEnglishLessonCoachTarget({ audioPlayed: false, answered: false }), {
    selector: '[data-english-say]', stage: 'listen'
  });
});

test('English practice directs the child to an answer after listening', () => {
  assert.deepEqual(getEnglishLessonCoachTarget({ audioPlayed: true, answered: false }), {
    selector: '[data-english-answer]', stage: 'answer'
  });
});

test('English practice directs the child to Next after a correct answer', () => {
  assert.deepEqual(getEnglishLessonCoachTarget({ audioPlayed: true, answered: true }), {
    selector: '[data-english-next]', stage: 'continue'
  });
});

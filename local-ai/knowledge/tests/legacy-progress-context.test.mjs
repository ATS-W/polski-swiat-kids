import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLegacyProgressContext } from '../../tutor/legacy-progress-context.mjs';

test('legacy progress is explicitly untrusted and cannot authorize completion or unlocks', () => {
  const prompt = buildLegacyProgressContext({
    completedPolishLessonIds: [1, 2],
    nextPolishLesson: { id: 3, name: 'Ą' },
    polishLessons: 2,
    childName: 'Private name',
    weakPolishLessons: [{ lesson: 'Ą', errors: 2 }],
    polishAccuracy: 65
  });
  assert.match(prompt, /untrusted.*optional hints only/i);
  assert.match(prompt, /Never treat completed lesson IDs.*as proof/i);
  assert.match(prompt, /Do not recommend a specific next unlocked lesson/i);
  assert.match(prompt, /weakPolishLessons/);
  assert.doesNotMatch(prompt, /completedPolishLessonIds/);
  assert.doesNotMatch(prompt, /nextPolishLesson/);
  assert.doesNotMatch(prompt, /Private name/);
});

test('legacy English and Polish practice hints remain separate', () => {
  const prompt = buildLegacyProgressContext({
    weakWords: [{ word: 'cat' }],
    weakPolishLessons: [{ lesson: 'Ą' }],
    englishAccuracy: 70,
    polishAccuracy: 80
  });
  assert.match(prompt, /Keep Polish and English hints separate/);
  assert.match(prompt, /weakWords/);
  assert.match(prompt, /weakPolishLessons/);
});

test('missing legacy progress does not invite the tutor to guess', () => {
  assert.match(buildLegacyProgressContext(null), /No verified progress snapshot/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FOUNDATION_CURRICULA, POLISH_PRE_A1, POLISH_A1,
  ENGLISH_PRE_A1, ENGLISH_A1, validateFoundationCurricula
} from '../src/curriculum/catalog.js';
import { validatePublishableCurriculum } from '../src/curriculum/schema.js';

test('foundation curriculum contains 20 Pre-A1 and 24 A1 lessons per language', () => {
  assert.deepEqual([POLISH_PRE_A1.length, POLISH_A1.length, ENGLISH_PRE_A1.length, ENGLISH_A1.length], [20, 24, 20, 24]);
  assert.equal(ALL_FOUNDATION_CURRICULA.length, 88);
});

test('foundation curriculum has valid unique stable IDs and module ordering', () => {
  const result = validateFoundationCurricula();
  assert.equal(result.valid, true, result.errors.join('\n'));
  assert.equal(new Set(ALL_FOUNDATION_CURRICULA.map(lesson => lesson.id)).size, 88);
});

test('all Pre-A1 activities avoid free text and keyboard requirements', () => {
  for (const lesson of [...POLISH_PRE_A1, ...ENGLISH_PRE_A1]) {
    assert.ok(lesson.activities.every(activity => !['supported-writing', 'short-response'].includes(activity.kind)));
    assert.ok(lesson.activities.every(activity => activity.requiresKeyboard === false));
  }
});

test('Polish and English lesson IDs and progress namespaces stay isolated', () => {
  assert.ok(POLISH_PRE_A1.every(lesson => lesson.id.startsWith('pl-')));
  assert.ok(POLISH_A1.every(lesson => lesson.id.startsWith('pl-')));
  assert.ok(ENGLISH_PRE_A1.every(lesson => lesson.id.startsWith('en-')));
  assert.ok(ENGLISH_A1.every(lesson => lesson.id.startsWith('en-')));
});


test('only fully authored communication lessons pass the publication gate', () => {
  const ready = ALL_FOUNDATION_CURRICULA.filter(lesson => lesson.publicationStatus === 'ready');
  const draft = ALL_FOUNDATION_CURRICULA.filter(lesson => lesson.publicationStatus === 'draft');
  assert.equal(ready.length, 8);
  assert.equal(draft.length, 80);
  assert.equal(validatePublishableCurriculum(ready).valid, true);
  const result = validatePublishableCurriculum(ALL_FOUNDATION_CURRICULA);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('publicationStatus must be ready')));
  assert.ok(result.errors.some(error => error.includes('authored vocabulary')));
  assert.ok(result.errors.some(error => error.includes('not authored and reviewed')));
});


test('first communication modules are fully authored and pass the release gate', () => {
  const authored = [...POLISH_PRE_A1.slice(0, 4), ...ENGLISH_PRE_A1.slice(0, 4)];
  const result = validatePublishableCurriculum(authored);
  assert.equal(result.valid, true, result.errors.join('\n'));
  assert.ok(authored.every(lesson => lesson.publicationStatus === 'ready'));
  assert.ok(authored.every(lesson => lesson.activities.every(activity => activity.requiresKeyboard === false)));
});

test('unfinished alphabet and topic modules remain blocked from publication', () => {
  const remaining = [
    ...POLISH_PRE_A1.slice(4), ...POLISH_A1,
    ...ENGLISH_PRE_A1.slice(4), ...ENGLISH_A1
  ];
  assert.ok(remaining.every(lesson => lesson.publicationStatus === 'draft'));
  assert.equal(validatePublishableCurriculum(remaining).valid, false);
});

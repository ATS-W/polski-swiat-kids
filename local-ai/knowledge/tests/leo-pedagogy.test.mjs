import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../server.mjs', import.meta.url), 'utf8');

test('Leo follows the child request before redirecting to a lesson', () => {
  assert.match(source, /FOLLOW THE CHILD’S REQUEST FIRST/);
  assert.match(source, /answer it directly before offering a lesson/);
  assert.match(source, /Do not redirect a simple request/);
});

test('Leo uses dictionary forms and respects exact example counts', () => {
  assert.match(source, /EXACT LISTS AND WORD FORMS/);
  assert.match(source, /nominative singular for nouns/);
  assert.match(source, /provide exactly that number/);
});

test('Leo keeps the answer format aligned with the request', () => {
  assert.match(source, /KEEP THE ANSWER SHAPED TO THE REQUEST/);
  assert.match(source, /Do not add a greeting or repeat the same question/);
});

test('Leo maintains lesson continuity without hijacking side requests', () => {
  assert.match(source, /LESSON CONTINUITY WITHOUT HIJACKING/);
  assert.match(source, /answer it first and then gently return to the lesson/);
});

test('Leo follows the parent-selected explanation language while preserving course vocabulary', () => {
  assert.match(source, /STRICT EXPLANATION LANGUAGE/);
  assert.match(source, /progress\.explanationLanguage/);
  assert.match(source, /Keep vocabulary being taught, example words, target phrases, and pronunciation in the target course language/);
});

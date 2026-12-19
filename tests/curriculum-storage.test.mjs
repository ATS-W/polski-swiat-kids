import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRICULUM_PROGRESS_KEY,
  initializeCurriculumProgress,
  readCurriculumProgress,
  saveCurriculumProgress
} from '../src/curriculum/storage.js';
import { createProfileStorage, profileStorageKey, CHILD_DATA_KEYS } from '../src/child-profiles.js';

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    snapshot() { return Object.fromEntries(values); }
  };
}

test('curriculum progress is registered as child-profile and sync data', () => {
  assert.ok(CHILD_DATA_KEYS.includes(CURRICULUM_PROGRESS_KEY));
  assert.equal(profileStorageKey('child-12345678', CURRICULUM_PROGRESS_KEY),
    'psk-child-profile:child-12345678:' + CURRICULUM_PROGRESS_KEY);
});

test('a new child receives a clean, language-separated progress document', () => {
  const storage = createStorage();
  const result = initializeCurriculumProgress(storage);

  assert.equal(result.status, 'initialized');
  assert.deepEqual(result.progress.pl.completedLessonIds, []);
  assert.deepEqual(result.progress.en.completedLessonIds, []);
  assert.equal(result.progress.pl.xp, 0);
  assert.equal(result.progress.en.xp, 0);
  assert.equal(result.progress.pl.stars, 0);
  assert.equal(result.progress.en.stars, 0);
  assert.equal(readCurriculumProgress(storage).status, 'stored');
});

test('legacy browser keys are ignored and left byte-for-byte unchanged', () => {
  const legacy = {
    'psk-completed-lessons': '[1,2]',
    'psk-xp': '45',
    'psk-stars': '8',
    'psk-course-stars': '{"1":3}',
    'psk-english-completed': '["unit-1"]',
    'psk-english-xp': '27',
    'psk-english-stars': '5'
  };
  const storage = createStorage(legacy);
  const result = initializeCurriculumProgress(storage);

  assert.equal(result.status, 'initialized');
  for (const [key, value] of Object.entries(legacy)) {
    assert.equal(storage.getItem(key), value);
  }
  assert.deepEqual(result.progress.pl.completedLessonIds, []);
  assert.deepEqual(result.progress.en.completedLessonIds, []);
});

test('initialization is idempotent and never overwrites existing progress', () => {
  const storage = createStorage();
  const first = initializeCurriculumProgress(storage);
  const saved = structuredClone(first.progress);
  saved.pl.xp = 99;
  assert.deepEqual(saveCurriculumProgress(storage, saved), { ok: true });

  const second = initializeCurriculumProgress(storage);
  assert.equal(second.status, 'already-initialized');
  assert.equal(second.progress.pl.xp, 99);
  assert.equal(readCurriculumProgress(storage).status, 'stored');
});

test('corrupt existing curriculum data is not overwritten', () => {
  const storage = createStorage({ [CURRICULUM_PROGRESS_KEY]: '{broken' });
  const result = initializeCurriculumProgress(storage);
  assert.equal(result.status, 'invalid-existing');
  assert.equal(storage.getItem(CURRICULUM_PROGRESS_KEY), '{broken');
});

test('progress is isolated between child profiles', () => {
  const raw = createStorage();
  const firstProfile = createProfileStorage(raw, () => 'child-aaaaaaaa');
  const secondProfile = createProfileStorage(raw, () => 'child-bbbbbbbb');

  initializeCurriculumProgress(firstProfile);
  assert.equal(readCurriculumProgress(firstProfile).status, 'stored');
  assert.equal(readCurriculumProgress(secondProfile).status, 'empty');
  assert.equal(raw.getItem(profileStorageKey('child-aaaaaaaa', CURRICULUM_PROGRESS_KEY)) !== null, true);
  assert.equal(raw.getItem(profileStorageKey('child-bbbbbbbb', CURRICULUM_PROGRESS_KEY)), null);
});

test('invalid snapshots cannot be saved', () => {
  const storage = createStorage();
  assert.deepEqual(saveCurriculumProgress(storage, { pl: {}, en: {} }),
    { ok: false, error: 'invalid-progress' });
  assert.equal(storage.getItem(CURRICULUM_PROGRESS_KEY), null);
});

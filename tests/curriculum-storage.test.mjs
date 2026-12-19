import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRICULUM_PROGRESS_KEY,
  migrateLegacyProgressToCurriculum,
  readCurriculumProgress,
  saveCurriculumProgress
} from '../src/curriculum/storage.js';
import { createProfileStorage, profileStorageKey, CHILD_DATA_KEYS, migrateLegacyProgress } from '../src/child-profiles.js';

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

test('migration preserves language-specific XP and stars and only explicit lesson mappings', () => {
  const storage = createStorage({
    'psk-completed-lessons': '["legacy-greeting-v0","legacy-alphabet-v0"]',
    'psk-xp': '45',
    'psk-stars': '8',
    'psk-english-completed': '["legacy-hello-v0","legacy-numbers-v0"]',
    'psk-english-xp': '27',
    'psk-english-stars': '5'
  });
  const before = storage.snapshot();
  const result = migrateLegacyProgressToCurriculum(storage, {
    pl: { 'legacy-greeting-v0': 'pl-pa-01-greetings' },
    en: { 'legacy-hello-v0': 'en-pa-01-greetings' }
  });

  assert.equal(result.status, 'migrated');
  assert.deepEqual(result.progress.pl.completedLessonIds, ['pl-pa-01-greetings']);
  assert.deepEqual(result.progress.en.completedLessonIds, ['en-pa-01-greetings']);
  assert.equal(result.progress.pl.xp, 45);
  assert.equal(result.progress.pl.stars, 8);
  assert.equal(result.progress.en.xp, 27);
  assert.equal(result.progress.en.stars, 5);
  assert.equal(result.progress.pl.levelMastery['pre-a1'].status, 'not-assessed');
  assert.equal(result.progress.en.skillEvidence.listening.status, 'not-started');

  const after = storage.snapshot();
  for (const [key, value] of Object.entries(before)) assert.equal(after[key], value);
});

test('migration rejects unknown and draft curriculum IDs', () => {
  const storage = createStorage({
    'psk-completed-lessons': '["legacy-alphabet-v0","legacy-future-v0"]'
  });
  const result = migrateLegacyProgressToCurriculum(storage, {
    pl: {
      'legacy-alphabet-v0': 'pl-pa-05-polish-alphabet',
      'legacy-future-v0': 'pl-a1-24-level-check',
      'legacy-greeting-v0': 'pl-pa-01-greetings'
    }
  });
  assert.deepEqual(result.progress.pl.completedLessonIds, []);
});

test('migration is idempotent and never overwrites existing curriculum progress', () => {
  const storage = createStorage({
    'psk-xp': '20',
    'psk-stars': '3',
    'psk-completed-lessons': '["legacy-greeting-v0"]'
  });
  const first = migrateLegacyProgressToCurriculum(storage, {
    pl: { 'legacy-greeting-v0': 'pl-pa-01-greetings' }
  });
  const saved = structuredClone(first.progress);
  saved.pl.xp = 99;
  saveCurriculumProgress(storage, saved);

  const second = migrateLegacyProgressToCurriculum(storage, {});
  assert.equal(second.status, 'already-migrated');
  assert.equal(second.progress.pl.xp, 99);
  assert.equal(readCurriculumProgress(storage).status, 'stored');
});

test('corrupt existing curriculum data is not overwritten during migration', () => {
  const storage = createStorage({
    [CURRICULUM_PROGRESS_KEY]: '{broken',
    'psk-xp': '70'
  });
  const result = migrateLegacyProgressToCurriculum(storage, {});
  assert.equal(result.status, 'invalid-existing');
  assert.equal(storage.getItem(CURRICULUM_PROGRESS_KEY), '{broken');
});

test('profile-scoped migration writes only the selected child profile', () => {
  const raw = createStorage({
    'psk-xp': '12',
    'psk-completed-lessons': '[1]'
  });
  migrateLegacyProgress(raw, 'child-aaaaaaaa');
  const firstProfile = createProfileStorage(raw, () => 'child-aaaaaaaa');
  const secondProfile = createProfileStorage(raw, () => 'child-bbbbbbbb');

  migrateLegacyProgressToCurriculum(firstProfile, {});
  assert.equal(readCurriculumProgress(firstProfile).progress.pl.xp, 12);
  assert.equal(readCurriculumProgress(secondProfile).status, 'empty');
  assert.equal(raw.getItem('psk-xp'), '12');
});

test('invalid snapshots cannot be saved', () => {
  const storage = createStorage();
  assert.deepEqual(saveCurriculumProgress(storage, { pl: {}, en: {} }),
    { ok: false, error: 'invalid-progress' });
  assert.equal(storage.getItem(CURRICULUM_PROGRESS_KEY), null);
});

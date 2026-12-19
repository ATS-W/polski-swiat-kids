import { createEmptyCurriculumProgress, migrateLegacyCurriculumProgress } from './progress.js';

export const CURRICULUM_PROGRESS_KEY = 'psk-curriculum-progress-v1';

const LEGACY_KEYS = Object.freeze({
  pl: { completed: 'psk-completed-lessons', xp: 'psk-xp', stars: 'psk-stars' },
  en: { completed: 'psk-english-completed', xp: 'psk-english-xp', stars: 'psk-english-stars' }
});

function parseJson(value) {
  if (typeof value !== 'string') return null;
  try { return JSON.parse(value); } catch { return null; }
}

function readNonNegativeInteger(storage, key) {
  const value = Number(storage.getItem(key));
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function readLegacySnapshot(storage) {
  const result = {};
  for (const language of ['pl', 'en']) {
    const keys = LEGACY_KEYS[language];
    const completed = parseJson(storage.getItem(keys.completed));
    result[language] = {
      completedLessonIds: Array.isArray(completed) ? completed : [],
      xp: readNonNegativeInteger(storage, keys.xp),
      stars: readNonNegativeInteger(storage, keys.stars)
    };
  }
  return result;
}

function isProgressObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return ['pl', 'en'].every(language => {
    const item = value[language];
    return item && typeof item === 'object' && !Array.isArray(item) &&
      Array.isArray(item.completedLessonIds) &&
      Number.isSafeInteger(item.xp) && item.xp >= 0 &&
      Number.isSafeInteger(item.stars) && item.stars >= 0 &&
      item.skillEvidence && typeof item.skillEvidence === 'object' &&
      item.levelMastery && typeof item.levelMastery === 'object';
  });
}

/**
 * Reads the curriculum progress document without touching legacy progress.
 * A malformed existing document is reported, never silently replaced.
 */
export function readCurriculumProgress(storage) {
  const raw = storage.getItem(CURRICULUM_PROGRESS_KEY);
  if (raw === null) return { status: 'empty', progress: createEmptyCurriculumProgress() };
  const parsed = parseJson(raw);
  if (!isProgressObject(parsed)) return { status: 'invalid-existing', progress: null };
  return { status: 'stored', progress: parsed };
}

/**
 * Performs a one-time, non-destructive migration for the active child storage.
 * Only caller-supplied, content-verified lesson mappings are migrated.
 * Legacy keys are intentionally retained for rollback and audit.
 */
export function migrateLegacyProgressToCurriculum(storage, mapping = {}) {
  const existing = storage.getItem(CURRICULUM_PROGRESS_KEY);
  if (existing !== null) {
    const parsed = parseJson(existing);
    return isProgressObject(parsed)
      ? { status: 'already-migrated', progress: parsed }
      : { status: 'invalid-existing', progress: null };
  }

  const progress = migrateLegacyCurriculumProgress(readLegacySnapshot(storage), mapping);
  storage.setItem(CURRICULUM_PROGRESS_KEY, JSON.stringify(progress));
  return { status: 'migrated', progress };
}

/** Saves a complete curriculum progress snapshot after validating its shape. */
export function saveCurriculumProgress(storage, progress) {
  if (!isProgressObject(progress)) {
    return { ok: false, error: 'invalid-progress' };
  }
  storage.setItem(CURRICULUM_PROGRESS_KEY, JSON.stringify(progress));
  return { ok: true };
}

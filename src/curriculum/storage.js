import { createEmptyCurriculumProgress } from './progress.js';

export const CURRICULUM_PROGRESS_KEY = 'psk-curriculum-progress-v1';

function parseJson(value) {
  if (typeof value !== 'string') return null;
  try { return JSON.parse(value); } catch { return null; }
}

function isProgressObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return ['pl', 'en'].every(language => {
    const item = value[language];
    return item && typeof item === 'object' && !Array.isArray(item) &&
      Array.isArray(item.completedLessonIds) &&
      Number.isSafeInteger(item.xp) && item.xp >= 0 &&
      Number.isSafeInteger(item.stars) && item.stars >= 0 &&
      item.skillEvidence && typeof item.skillEvidence === 'object' && !Array.isArray(item.skillEvidence) &&
      item.levelMastery && typeof item.levelMastery === 'object' && !Array.isArray(item.levelMastery);
  });
}

/** Reads the active child's curriculum document without touching legacy keys. */
export function readCurriculumProgress(storage) {
  const raw = storage.getItem(CURRICULUM_PROGRESS_KEY);
  if (raw === null) return { status: 'empty', progress: createEmptyCurriculumProgress() };
  const parsed = parseJson(raw);
  if (!isProgressObject(parsed)) return { status: 'invalid-existing', progress: null };
  return { status: 'stored', progress: parsed };
}

/**
 * Creates a clean progress document for a new child profile.
 * Existing valid data is returned unchanged; malformed data is never overwritten.
 * Legacy progress keys are deliberately ignored because this product is starting
 * with a clean learner database and has no production learner history to migrate.
 */
export function initializeCurriculumProgress(storage) {
  const existing = storage.getItem(CURRICULUM_PROGRESS_KEY);
  if (existing !== null) {
    const parsed = parseJson(existing);
    return isProgressObject(parsed)
      ? { status: 'already-initialized', progress: parsed }
      : { status: 'invalid-existing', progress: null };
  }

  const progress = createEmptyCurriculumProgress();
  storage.setItem(CURRICULUM_PROGRESS_KEY, JSON.stringify(progress));
  return { status: 'initialized', progress };
}

/** Saves a complete curriculum progress snapshot after validating its shape. */
export function saveCurriculumProgress(storage, progress) {
  if (!isProgressObject(progress)) {
    return { ok: false, error: 'invalid-progress' };
  }
  storage.setItem(CURRICULUM_PROGRESS_KEY, JSON.stringify(progress));
  return { ok: true };
}

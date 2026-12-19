import { ALL_FOUNDATION_CURRICULA } from './catalog.js';
import { createEmptyCurriculumProgress, migrateLegacyCurriculumProgress } from './progress.js';

export const CURRICULUM_PROGRESS_KEY = 'psk-curriculum-progress-v1';

const LEGACY_KEYS = Object.freeze({
  pl: { completed: 'psk-completed-lessons', xp: 'psk-xp', stars: 'psk-stars' },
  en: { completed: 'psk-english-completed', xp: 'psk-english-xp', stars: 'psk-english-stars' }
});
const PUBLISHABLE_IDS = new Set(
  ALL_FOUNDATION_CURRICULA
    .filter(lesson => lesson.publicationStatus === 'ready')
    .map(lesson => lesson.id)
);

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

function sanitizeVerifiedMapping(mapping = {}) {
  const result = { pl: {}, en: {} };
  for (const language of ['pl', 'en']) {
    const entries = mapping?.[language];
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue;
    for (const [legacyId, curriculumId] of Object.entries(entries)) {
      if (typeof curriculumId === 'string' &&
          curriculumId.startsWith(language + '-') &&
          PUBLISHABLE_IDS.has(curriculumId)) {
        result[language][legacyId] = curriculumId;
      }
    }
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
      item.skillEvidence && typeof item.skillEvidence === 'object' && !Array.isArray(item.skillEvidence) &&
      item.levelMastery && typeof item.levelMastery === 'object' && !Array.isArray(item.levelMastery);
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
 * Only explicit mappings to currently publishable lessons are accepted.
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

  const verifiedMapping = sanitizeVerifiedMapping(mapping);
  const progress = migrateLegacyCurriculumProgress(readLegacySnapshot(storage), verifiedMapping);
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

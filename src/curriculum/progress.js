import { CEFR_LEVELS, CURRICULUM_LANGUAGES, createEmptySkillEvidence } from './schema.js';

export function createEmptyLanguageProgress() {
  return {
    completedLessonIds: [],
    activeLessonId: null,
    xp: 0,
    stars: 0,
    skillEvidence: createEmptySkillEvidence(),
    levelMastery: Object.fromEntries(CEFR_LEVELS.map(level => [level, {
      status: 'not-assessed',
      score: null,
      assessedAt: null
    }]))
  };
}

export function createEmptyCurriculumProgress() {
  return Object.fromEntries(CURRICULUM_LANGUAGES.map(language => [language, createEmptyLanguageProgress()]));
}

/**
 * Migrates only explicitly mapped legacy completions.
 * A legacy completion is historical activity, not proof of CEFR mastery.
 * The caller supplies verified mappings after checking lesson equivalence.
 */
export function migrateLegacyCurriculumProgress(legacy, mapping = {}) {
  const result = createEmptyCurriculumProgress();
  const source = legacy && typeof legacy === 'object' ? legacy : {};
  for (const language of CURRICULUM_LANGUAGES) {
    const old = source[language] && typeof source[language] === 'object' ? source[language] : {};
    const mapped = mapping[language] && typeof mapping[language] === 'object' ? mapping[language] : {};
    const legacyCompleted = Array.isArray(old.completedLessonIds) ? old.completedLessonIds : [];
    const migrated = new Set();
    for (const legacyId of legacyCompleted) {
      const newId = mapped[String(legacyId)];
      if (typeof newId === 'string' && newId.startsWith(language + '-')) migrated.add(newId);
    }
    result[language].completedLessonIds = [...migrated];
    result[language].xp = Number.isFinite(old.xp) && old.xp >= 0 ? Math.floor(old.xp) : 0;
    result[language].stars = Number.isFinite(old.stars) && old.stars >= 0 ? Math.floor(old.stars) : 0;
    // Do not infer CEFR mastery or skill scores from old course completion.
  }
  return result;
}

export function getNextCurriculumLesson(lessons, completedLessonIds) {
  if (!Array.isArray(lessons)) return null;
  const completed = new Set(Array.isArray(completedLessonIds) ? completedLessonIds : []);
  return [...lessons]
    .sort((a, b) => a.order - b.order)
    .find(lesson => !completed.has(lesson.id))?.id ?? null;
}

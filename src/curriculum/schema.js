export const CURRICULUM_LANGUAGES = Object.freeze(['pl', 'en']);
export const CEFR_LEVELS = Object.freeze(['pre-a1', 'a1', 'a2', 'b1']);
export const SKILLS = Object.freeze(['listening', 'speaking', 'reading', 'writing']);
export const ACTIVITY_KINDS = Object.freeze([
  'listen-and-select', 'picture-choice', 'match-pairs', 'sort-items',
  'drag-order', 'letter-choice', 'syllable-build', 'word-build',
  'sentence-build', 'read-and-select', 'repeat-after-model',
  'supported-writing', 'short-response'
]);

const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const nonEmptyString = value => typeof value === 'string' && value.trim().length > 0;
const unique = values => new Set(values).size === values.length;

export function createEmptySkillEvidence() {
  return Object.fromEntries(SKILLS.map(skill => [skill, {
    status: 'not-started',
    attempts: 0,
    bestScore: null,
    assessedAt: null
  }]));
}

export function validateCurriculumLesson(lesson) {
  const errors = [];
  if (!isObject(lesson)) return { valid: false, errors: ['lesson must be an object'] };
  const requiredStrings = ['id', 'language', 'cefrLevel', 'moduleId', 'title'];
  for (const key of requiredStrings) if (!nonEmptyString(lesson[key])) errors.push(key + ' must be a non-empty string');
  if (nonEmptyString(lesson.id) && !/^(pl|en)-(pa|a1|a2|b1)-[a-z0-9-]+$/.test(lesson.id)) errors.push('id must be a stable language- and level-prefixed ID');
  if (!CURRICULUM_LANGUAGES.includes(lesson.language)) errors.push('language must be pl or en');
  if (!CEFR_LEVELS.includes(lesson.cefrLevel)) errors.push('cefrLevel must be pre-a1, a1, a2 or b1');
  if (lesson.id && lesson.language && !lesson.id.startsWith(lesson.language + '-')) errors.push('id language prefix does not match language');
  if (lesson.id && lesson.cefrLevel) {
    const prefix = lesson.cefrLevel === 'pre-a1' ? '-pa-' : '-' + lesson.cefrLevel + '-';
    if (!lesson.id.includes(prefix)) errors.push('id level prefix does not match cefrLevel');
  }
  if (!Number.isInteger(lesson.order) || lesson.order < 1) errors.push('order must be a positive integer');
  if (!Array.isArray(lesson.objectives) || lesson.objectives.length === 0 || !lesson.objectives.every(nonEmptyString)) errors.push('objectives must be a non-empty array of strings');
  if (!Array.isArray(lesson.skills) || lesson.skills.length === 0 || lesson.skills.some(skill => !SKILLS.includes(skill)) || !unique(lesson.skills)) errors.push('skills must contain unique supported skill names');
  if (!Array.isArray(lesson.vocabulary)) errors.push('vocabulary must be an array');
  else lesson.vocabulary.forEach((word, index) => {
    if (!isObject(word) || !nonEmptyString(word.word) || !nonEmptyString(word.meaning)) errors.push('vocabulary[' + index + '] requires word and meaning');
  });
  if (!Array.isArray(lesson.grammar)) errors.push('grammar must be an array');
  if (!Array.isArray(lesson.activities) || lesson.activities.length === 0) errors.push('activities must be a non-empty array');
  else lesson.activities.forEach((activity, index) => {
    if (!isObject(activity) || !ACTIVITY_KINDS.includes(activity.kind)) errors.push('activities[' + index + '] has an unsupported kind');
    else if (!Array.isArray(activity.skills) || activity.skills.length === 0 || activity.skills.some(skill => !SKILLS.includes(skill))) errors.push('activities[' + index + '] requires valid skills');
    else if (lesson.cefrLevel === 'pre-a1' && ['supported-writing', 'short-response'].includes(activity.kind)) errors.push('Pre-A1 cannot require free-text writing');
  });
  if (!isObject(lesson.assessment) || !Number.isInteger(lesson.assessment.passPercent) || lesson.assessment.passPercent < 1 || lesson.assessment.passPercent > 100) errors.push('assessment.passPercent must be between 1 and 100');
  if (!isObject(lesson.completionCriteria) || !Number.isInteger(lesson.completionCriteria.minimumAttempts) || lesson.completionCriteria.minimumAttempts < 1) errors.push('completionCriteria.minimumAttempts must be a positive integer');
  if (!Array.isArray(lesson.reviewLinks)) errors.push('reviewLinks must be an array');
  return { valid: errors.length === 0, errors };
}

export function validateCurriculum(lessons) {
  if (!Array.isArray(lessons)) return { valid: false, errors: ['curriculum must be an array'] };
  const errors = [];
  const ids = lessons.map(lesson => lesson?.id).filter(Boolean);
  if (!unique(ids)) errors.push('lesson IDs must be unique');
  const moduleOrders = new Map();
  for (const lesson of lessons) {
    const result = validateCurriculumLesson(lesson);
    for (const error of result.errors) errors.push((lesson?.id || '<unknown>') + ': ' + error);
    if (lesson?.moduleId && Number.isInteger(lesson?.order)) {
      const key = lesson.language + ':' + lesson.cefrLevel + ':' + lesson.moduleId;
      if (!moduleOrders.has(key)) moduleOrders.set(key, new Set());
      const orders = moduleOrders.get(key);
      if (orders.has(lesson.order)) errors.push(key + ': duplicate order ' + lesson.order);
      orders.add(lesson.order);
    }
  }
  return { valid: errors.length === 0, errors };
}


/**
 * Release gate for lesson content. Structural validity is not proof that a
 * lesson is ready for children: draft metadata must never be published as a
 * playable lesson.
 */
export function validatePublishableCurriculum(lessons) {
  const structural = validateCurriculum(lessons);
  const errors = [...structural.errors];
  if (!Array.isArray(lessons)) return { valid: false, errors };

  for (const lesson of lessons) {
    const id = lesson?.id || '<unknown>';
    if (lesson?.publicationStatus !== 'ready') {
      errors.push(id + ': publicationStatus must be ready');
    }
    if (!Array.isArray(lesson?.vocabulary) || lesson.vocabulary.length === 0) {
      errors.push(id + ': publishable lessons require authored vocabulary');
    }
    if (lesson?.cefrLevel !== 'pre-a1' && (!Array.isArray(lesson?.grammar) || lesson.grammar.length === 0)) {
      errors.push(id + ': A1 and above require an authored grammar sequence');
    }
    if (!Array.isArray(lesson?.activities) || lesson.activities.length === 0) {
      errors.push(id + ': publishable lessons require authored activities');
    } else {
      lesson.activities.forEach((activity, index) => {
        if (activity?.contentStatus !== 'ready' ||
            !nonEmptyString(activity?.prompt) ||
            !isObject(activity?.stimulus) ||
            !Object.hasOwn(activity, 'answerKey') ||
            !isObject(activity?.feedback)) {
          errors.push(id + ': activities[' + index + '] is not fully authored');
        }
      });
    }
    if (!isObject(lesson?.assessment) || lesson.assessment.status !== 'ready' ||
        !Array.isArray(lesson.assessment.items) || lesson.assessment.items.length === 0) {
      errors.push(id + ': assessment is not authored and reviewed');
    }
    if (!isObject(lesson?.completionCriteria) || lesson.completionCriteria.status !== 'ready') {
      errors.push(id + ': completion criteria are not calibrated');
    }
  }
  return { valid: errors.length === 0, errors };
}

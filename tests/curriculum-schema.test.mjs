import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCurriculumLesson, validateCurriculum, createEmptySkillEvidence } from '../src/curriculum/schema.js';
import { createEmptyCurriculumProgress, migrateLegacyCurriculumProgress, getNextCurriculumLesson } from '../src/curriculum/progress.js';

const lesson = {
  id: 'pl-pa-01-greetings', language: 'pl', cefrLevel: 'pre-a1',
  moduleId: 'pl-pa-01', order: 1, title: 'Powitania',
  objectives: ['Rozpoznaje proste powitania ze słuchu'],
  vocabulary: [{ word: 'cześć', meaning: 'привет' }],
  grammar: [],
  skills: ['listening', 'reading'],
  activities: [{ kind: 'picture-choice', skills: ['listening'], choices: ['cześć', 'pa'] }],
  assessment: { passPercent: 80 },
  completionCriteria: { minimumAttempts: 1 },
  reviewLinks: []
};

test('valid curriculum lesson passes schema validation', () => {
  assert.deepEqual(validateCurriculumLesson(lesson), { valid: true, errors: [] });
  assert.equal(validateCurriculum([lesson]).valid, true);
});

test('schema rejects unstable IDs, unknown skills and unsupported activities', () => {
  const invalid = { ...lesson, id: 'greetings', skills: ['listening', 'magic'], activities: [{ kind: 'free-typing', skills: ['writing'] }] };
  const result = validateCurriculumLesson(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('stable')));
  assert.ok(result.errors.some(error => error.includes('skills')));
  assert.ok(result.errors.some(error => error.includes('unsupported kind')));
});

test('Pre-A1 cannot include free text response activities', () => {
  const invalid = { ...lesson, activities: [{ kind: 'supported-writing', skills: ['writing'] }] };
  assert.ok(validateCurriculumLesson(invalid).errors.some(error => error.includes('cannot require free-text')));
});

test('curriculum rejects duplicate IDs and duplicate order within a module', () => {
  const second = { ...lesson, title: 'Drugi', order: 1 };
  const result = validateCurriculum([lesson, second]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('unique')));
  assert.ok(result.errors.some(error => error.includes('duplicate order')));
});

test('empty progress keeps Polish and English independent', () => {
  const progress = createEmptyCurriculumProgress();
  assert.deepEqual(progress.pl.completedLessonIds, []);
  assert.deepEqual(progress.en.completedLessonIds, []);
  assert.deepEqual(progress.pl.skillEvidence, createEmptySkillEvidence());
  progress.pl.xp = 10;
  assert.equal(progress.en.xp, 0);
});

test('migration preserves only explicitly mapped completions and never grants CEFR mastery', () => {
  const legacy = {
    pl: { completedLessonIds: [1, 2, 3], xp: 40, stars: 6 },
    en: { completedLessonIds: ['hello'], xp: 20, stars: 3 }
  };
  const migrated = migrateLegacyCurriculumProgress(legacy, {
    pl: { '1': 'pl-pa-01-greetings', '2': 'pl-pa-02-classroom' },
    en: { hello: 'en-pa-01-greetings' }
  });
  assert.deepEqual(migrated.pl.completedLessonIds, ['pl-pa-01-greetings', 'pl-pa-02-classroom']);
  assert.deepEqual(migrated.en.completedLessonIds, ['en-pa-01-greetings']);
  assert.equal(migrated.pl.xp, 40);
  assert.equal(migrated.en.stars, 3);
  assert.equal(migrated.pl.levelMastery['pre-a1'].status, 'not-assessed');
  assert.equal(migrated.pl.skillEvidence.listening.status, 'not-started');
});

test('next lesson uses stable IDs and order rather than hard-coded lesson one', () => {
  const lessons = [
    { id: 'pl-pa-02-classroom', order: 2 },
    { id: 'pl-pa-01-greetings', order: 1 }
  ];
  assert.equal(getNextCurriculumLesson(lessons, ['pl-pa-01-greetings']), 'pl-pa-02-classroom');
  assert.equal(getNextCurriculumLesson(lessons, ['pl-pa-01-greetings', 'pl-pa-02-classroom']), null);
});

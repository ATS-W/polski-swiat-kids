import test from 'node:test';
import assert from 'node:assert/strict';
import { getLeoSpeechLanguage, getLeoTutorLessonContext, getLeoTutorLessonStage, getLeoTutorTargetLanguage } from './leo-tutor-context.js';

test('keeps an active Polish lesson only on the Polish lesson page', () => {
  const state = { page: 'lessons', lessonActive: true, lessonId: 7, englishUnitId: 'colors' };
  assert.deepEqual(getLeoTutorLessonContext(state), { lessonId: 'polish-7', activityType: 'lesson' });
});

test('keeps an active English unit only on the English course page', () => {
  const state = { page: 'english', lessonActive: true, lessonId: 7, englishUnitId: 'colors' };
  assert.deepEqual(getLeoTutorLessonContext(state), { lessonId: 'english-colors', activityType: 'lesson' });
});

test('does not leak a retained English unit into Polish, home, games, or videos', () => {
  for (const page of ['lessons', 'home', 'english-games', 'english-videos', 'games']) {
    assert.equal(getLeoTutorLessonContext({
      page, lessonActive: false, lessonId: 7, englishUnitId: 'colors'
    }), null);
  }
});

test('does not attach the English review deck as a formal lesson', () => {
  assert.equal(getLeoTutorLessonContext({ page: 'english', englishUnitId: '__review__' }), null);
});

test('selects the target language from the current page rather than retained lesson state', () => {
  assert.equal(getLeoTutorTargetLanguage('english'), 'English');
  assert.equal(getLeoTutorTargetLanguage('english-games'), 'English');
  assert.equal(getLeoTutorTargetLanguage('lessons'), 'Polish');
  assert.equal(getLeoTutorTargetLanguage('home'), 'Polish');
});

test('does not retain an English CEFR stage after leaving the English course page', () => {
  const state = { page: 'lessons', lessonActive: false, englishUnitId: 'colors' };
  assert.equal(getLeoTutorLessonStage(state, { englishUnit: { cefrStage: 'A1' } }), null);
});

test('returns the CEFR stage only for the active course page', () => {
  assert.equal(getLeoTutorLessonStage(
    { page: 'english', englishUnitId: 'colors' },
    { englishUnit: { cefrStage: 'Pre-A1' } }
  ), 'Pre-A1');
  assert.equal(getLeoTutorLessonStage(
    { page: 'lessons', lessonActive: true, lessonId: 2 },
    { polishCourse: { cefrLevel: 'A1' } }
  ), 'A1');
});


test('includes the active Polish lesson title and objective supplied by the UI', () => {
  const state = { page: 'lessons', lessonActive: true, lessonId: 4, lessonStep: 1 };
  assert.deepEqual(getLeoTutorLessonContext(state, {
    polishCourse: { id: 4, cefrStage: 'A1' },
    polishTask: { kind: 'pictureQuiz' },
    polishTitle: 'Kolory',
    polishObjective: 'Posłuchaj słowa i wybierz obrazek.'
  }), {
    lessonId: 'polish-4',
    activityType: 'pictureQuiz',
    title: 'Kolory',
    objective: 'Posłuchaj słowa i wybierz obrazek.'
  });
});

test('includes the active English unit title and objective without using retained review state', () => {
  const state = { page: 'english', englishUnitId: 'colors' };
  assert.deepEqual(getLeoTutorLessonContext(state, {
    englishUnit: { cefrStage: 'Pre-A1' },
    englishTitle: 'Цвета',
    englishObjective: 'Научись узнавать основные цвета.'
  }), {
    lessonId: 'english-colors',
    activityType: 'picture-choice',
    title: 'Цвета',
    objective: 'Научись узнавать основные цвета.'
  });
});

test('returns the active course CEFR stage when the matching course data is supplied',()=>{
  assert.equal(getLeoTutorLessonStage(
    {page:'lessons',lessonActive:true,lessonId:3},
    {polishCourse:{cefrStage:'Pre-A1'}}
  ),'Pre-A1');
  assert.equal(getLeoTutorLessonStage(
    {page:'english',englishUnitId:'colors'},
    {englishUnit:{cefrLevel:'A1'}}
  ),'A1');
});

test('uses the explanation language for Leo speech while respecting Russian text',()=>{
  assert.equal(getLeoSpeechLanguage('Hello! Let us learn.', 'en'),'en-US');
  assert.equal(getLeoSpeechLanguage('Cześć! Uczmy się.', 'pl'),'pl-PL');
  assert.equal(getLeoSpeechLanguage('Привет! Учимся.', 'en'),'ru-RU');
});

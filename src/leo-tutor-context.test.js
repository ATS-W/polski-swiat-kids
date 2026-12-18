import test from 'node:test';
import assert from 'node:assert/strict';
import { getLeoTutorLessonContext, getLeoTutorTargetLanguage } from './leo-tutor-context.js';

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

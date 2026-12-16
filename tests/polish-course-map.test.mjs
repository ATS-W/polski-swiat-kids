import test from 'node:test';
import assert from 'node:assert/strict';
import { createPolishThemeCourses } from '../src/lesson-expansion.js';
import { getPolishCourseStages, getPolishCourseRows, getPolishCourseProgress, canStartPolishLesson, getNextPolishLessonId, isBeginnerFriendlyPolishCourse } from '../src/polish-course-map.js';

const alphabet = Array.from({ length: 32 }, (_, index) => ({
  id: index + 1,
  tasks: [{ kind: 'learn', word: 'litera', speak: 'litera' }, { choices: ['A', 'B', 'C'] }]
}));
const themes = createPolishThemeCourses(33);
const course = [...alphabet, ...themes];

test('the full Polish path contains 32 alphabet lessons and all 19 thematic lessons', () => {
  const stages = getPolishCourseStages(course);
  assert.deepEqual(stages.map(stage => [stage.id, stage.lessons.length]), [['alphabet', 32], ['themes', 19]]);
  assert.equal(stages.flatMap(stage => stage.lessons).length, 51);
  assert.deepEqual(stages[1].lessons.map(item => item.id), Array.from({ length: 19 }, (_, i) => i + 33));
});

test('course map rows include every lesson, including an incomplete final row', () => {
  const stages = getPolishCourseStages(course);
  const rows = stages.flatMap(stage => getPolishCourseRows(stage.lessons, 4));
  assert.equal(rows.flat().length, 51);
  assert.equal(rows.at(-1).length, 3);
});

test('progress counts unique valid completions against all 51 lessons', () => {
  assert.deepEqual(getPolishCourseProgress([1, 2, 2, 33, 51, 52, 'bad'], 51), {
    completedIds: [1, 2, 33, 51], completedCount: 4, total: 51, percent: 8
  });
});

test('lesson unlocking continues across the alphabet-to-themes boundary', () => {
  assert.equal(canStartPolishLesson(1, []), true);
  assert.equal(canStartPolishLesson(32, [31]), true);
  assert.equal(canStartPolishLesson(33, [32]), true);
  assert.equal(canStartPolishLesson(34, [32]), false);
  assert.equal(canStartPolishLesson(51, [50]), true);
});

test('beginner Polish lessons use listening, pictures and prepared choices without free typing', () => {
  assert.equal(isBeginnerFriendlyPolishCourse(course), true);
  const unsafe = [...course, { id: 52, tasks: [{ kind: 'textInput', prompt: 'Type the answer' }] }];
  assert.equal(isBeginnerFriendlyPolishCourse(unsafe), false);
  assert.equal(isBeginnerFriendlyPolishCourse([{ id: 1, tasks: [{ kind: 'learn', word: 'kot', speak: 'kot', requiresTyping: true }] }]), false);
});

test('next lesson transition crosses into themes and stops after lesson 51', () => {
  assert.equal(getNextPolishLessonId(31, 51), 32);
  assert.equal(getNextPolishLessonId(32, 51), 33);
  assert.equal(getNextPolishLessonId(50, 51), 51);
  assert.equal(getNextPolishLessonId(51, 51), null);
});
test('all generated thematic beginner lessons remain non-typing activities', () => {
  assert.equal(isBeginnerFriendlyPolishCourse(themes), true);
  assert.ok(themes.every(lesson => lesson.tasks.every(task =>
    task.kind === 'learn' ? Boolean(task.word && task.speak) : Array.isArray(task.choices) && task.choices.length >= 2
  )));
});

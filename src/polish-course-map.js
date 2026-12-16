export const POLISH_ALPHABET_LESSON_COUNT = 32;

export function getPolishCourseStages(courses, alphabetCount = POLISH_ALPHABET_LESSON_COUNT) {
  const ordered = [...courses].sort((a, b) => a.id - b.id);
  return [
    { id: 'alphabet', titleRu: 'Алфавит', titlePl: 'Alfabet', lessons: ordered.filter(item => item.id <= alphabetCount) },
    { id: 'themes', titleRu: 'Первые слова и темы', titlePl: 'Pierwsze słowa i tematy', lessons: ordered.filter(item => item.id > alphabetCount) }
  ].filter(stage => stage.lessons.length > 0);
}

export function getPolishCourseRows(lessons, rowSize = 4) {
  if (!Number.isInteger(rowSize) || rowSize < 1) throw new RangeError('rowSize must be a positive integer');
  const rows = [];
  for (let index = 0; index < lessons.length; index += rowSize) rows.push(lessons.slice(index, index + rowSize));
  return rows;
}

export function getPolishCourseProgress(completedIds, totalLessons) {
  const validIds = new Set((Array.isArray(completedIds) ? completedIds : [])
    .map(Number)
    .filter(id => Number.isInteger(id) && id >= 1 && id <= totalLessons));
  const completedCount = validIds.size;
  return {
    completedIds: [...validIds],
    completedCount,
    total: totalLessons,
    percent: totalLessons > 0 ? Math.round(completedCount / totalLessons * 100) : 0
  };
}

export function canStartPolishLesson(lessonId, completedIds) {
  return lessonId === 1 || (Array.isArray(completedIds) && completedIds.map(Number).includes(lessonId - 1));
}

export function isBeginnerFriendlyPolishCourse(courses) {
  if (!Array.isArray(courses) || !courses.length) return false;
  return courses.every(course => Array.isArray(course.tasks) && course.tasks.length > 0 &&
    course.tasks.every(task => {
      if (!task || typeof task !== 'object') return false;
      if (['textInput', 'freeText', 'typing', 'writtenAnswer'].includes(task.kind)) return false;
      if (task.requiresTyping === true || task.freeResponse === true) return false;
      if (task.kind === 'learn') return Boolean(task.word && task.speak);
      return Array.isArray(task.choices) && task.choices.length >= 2;
    }));
}

export function getNextPolishLessonId(lessonId, totalLessons) {
  return Number.isInteger(lessonId) && lessonId >= 1 && lessonId < totalLessons ? lessonId + 1 : null;
}

export function getLeoTutorTargetLanguage(page) {
  return typeof page === 'string' && page.startsWith('english') ? 'English' : 'Polish';
}

export function getLeoTutorLessonContext(state = {}) {
  const page = typeof state.page === 'string' ? state.page : '';

  if (page === 'lessons' && state.lessonActive === true && state.lessonId !== undefined && state.lessonId !== null) {
    return { lessonId: 'polish-' + String(state.lessonId), activityType: 'lesson' };
  }

  // English lesson state is retained in memory during navigation. Only attach it
  // while the actual English course page is active, never on games/videos/home.
  if (page === 'english' && typeof state.englishUnitId === 'string' &&
      state.englishUnitId && state.englishUnitId !== '__review__') {
    return { lessonId: 'english-' + state.englishUnitId, activityType: 'lesson' };
  }

  return null;
}

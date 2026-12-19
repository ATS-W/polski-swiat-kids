export function getLeoTutorTargetLanguage(page) {
  return typeof page === 'string' && page.startsWith('english') ? 'English' : 'Polish';
}

function stageName(value) {
  const stages = { 'pre-a1': 'Pre-A1', 'a1': 'A1', 'a2': 'A2', 'b1': 'B1', 'Pre-A1': 'Pre-A1', 'A1': 'A1', 'A2': 'A2', 'B1': 'B1' };
  return stages[value] || null;
}

export function getLeoTutorLessonContext(state = {}, options = {}) {
  const page = typeof state.page === 'string' ? state.page : '';

  if (page === 'lessons' && state.lessonActive === true && state.lessonId !== undefined && state.lessonId !== null) {
    const course = options.polishCourse || null;
    const context = { lessonId: 'polish-' + String(course?.id ?? state.lessonId), activityType: options.polishTask?.kind || 'lesson' };
    if (options.polishTitle) context.title = options.polishTitle;
    if (options.polishObjective) context.objective = options.polishObjective;
    return context;
  }

  // English lesson state is retained in memory during navigation. Only attach it
  // while the actual English course page is active, never on games/videos/home.
  if (page === 'english' && typeof state.englishUnitId === 'string' &&
      state.englishUnitId && state.englishUnitId !== '__review__') {
    const unit = options.englishUnit || null;
    const context = { lessonId: 'english-' + state.englishUnitId, activityType: unit ? 'picture-choice' : 'lesson' };
    if (options.englishTitle) context.title = options.englishTitle;
    if (options.englishObjective) context.objective = options.englishObjective;
    return context;
  }

  return null;
}

export function getLeoTutorLessonStage(state = {}, options = {}) {
  const page = typeof state.page === 'string' ? state.page : '';
  const declared = page === 'lessons' && state.lessonActive === true
    ? options.polishCourse?.cefrStage || options.polishCourse?.cefrLevel
    : page === 'english' && state.englishUnitId && state.englishUnitId !== '__review__'
      ? options.englishUnit?.cefrStage || options.englishUnit?.cefrLevel
      : null;
  return stageName(declared);
}

 
export function getLeoSpeechLanguage(text, preferredLanguage = 'ru') {
  if (/[А-Яа-яЁё]/.test(String(text || ''))) return 'ru-RU';
  if (preferredLanguage === 'en') return 'en-US';
  if (preferredLanguage === 'pl') return 'pl-PL';
  return 'ru-RU';
}

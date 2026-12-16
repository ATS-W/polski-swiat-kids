export function getPolishLessonCoachTarget({ hasAudio = false, audioPlayed = false } = {}) {
  if (hasAudio && !audioPlayed) return { selector: '[data-say]', stage: 'listen' };
  return { selector: '[data-lesson-next]', stage: 'continue' };
}

export function getEnglishLessonCoachTarget({ audioPlayed = false, answered = false } = {}) {
  if (answered) return { selector: '[data-english-next]', stage: 'continue' };
  if (!audioPlayed) return { selector: '[data-english-say]', stage: 'listen' };
  return { selector: '[data-english-answer]', stage: 'answer' };
}

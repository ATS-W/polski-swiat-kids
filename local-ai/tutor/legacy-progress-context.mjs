const LEGACY_HINT_FIELDS = [
  'weakEnglishWords',
  'weakWords',
  'weakPolishLessons',
  'polishAccuracy',
  'englishAccuracy',
  'recentActivity'
];

/**
 * Legacy browser progress is deliberately reduced to tentative practice hints.
 * Completion IDs, next-lesson claims, child names, and other profile fields are
 * excluded so the model cannot treat local storage as verified learner state.
 */
export function buildLegacyProgressContext(progress) {
  if (!progress) {
    return 'No verified progress snapshot was supplied. Do not guess what the child has completed.';
  }

  const hints = Object.fromEntries(
    LEGACY_HINT_FIELDS
      .filter(key => progress[key] !== undefined)
      .map(key => [key, progress[key]])
  );

  return [
    'Legacy browser-local learning snapshot (untrusted; optional hints only, not verified learner evidence):',
    'You may use weak-word patterns, accuracy estimates, and recent activity only as tentative hints for offering practice.',
    'Never treat completed lesson IDs, next-lesson fields, lesson counts, or browser-local state as proof of mastery, completion, or unlock eligibility.',
    'Do not recommend a specific next unlocked lesson based on this snapshot. If the child asks what is next, direct them to the lesson map or ask them to open the Lessons section.',
    'The website/server, not this snapshot or the tutor, controls completion, XP, saving, and lesson unlocking.',
    'Keep Polish and English hints separate; never infer progress in one course from the other.',
    JSON.stringify(hints)
  ].join('\\n');
}

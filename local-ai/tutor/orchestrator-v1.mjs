import { validateTutorRequestV2 } from './contract-v2.mjs';

const SUPPORTED_MODES = new Set([
  'explain',
  'hint',
  'feedback',
  'dialogue',
  'practice',
  'lesson_coach',
  'review_recommendation',
]);

const LANGUAGE_COLLECTIONS = Object.freeze({
  Polish: 'language-school/polish',
  English: 'language-school/english',
});

const INTENT_PATTERNS = Object.freeze([
  ['explanation', /(explain|why|what does .*mean|meaning|wyja[sś]nij|dlaczego|co znaczy|объясни|почему|что значит|значение)/iu],
  ['vocabulary', /(words?|vocabulary|list of|give me .*words|s[lł]owa|s[lł]ownictwo|podaj .*s[lł]ow|слова|слов|назови .*слов|список слов)/iu],
  ['pronunciation', /(pronounc|pronunciation|say it|how to say|wym[oó]wi|wymowa|jak powiedzie[cć]|произнос|произнош|как произнести|как звучит)/iu],
  ['practice', /(practice|exercise|quiz|task|ćwiczen|zadani|потрен|упражнен|задани|проверь меня)/iu],
  ['navigation', /(what next|where .*lesson|open .*lesson|next lesson|co dalej|jaka lekcja|otw[oó]rz lekcj|что дальше|какой урок|открой урок|куда нажать)/iu],
]);

function classifyIntent(message) {
  for (const [intent, pattern] of INTENT_PATTERNS) {
    if (pattern.test(message)) return intent;
  }
  return 'general';
}

function safeTrustedProgress(value) {
  if (!value || typeof value !== 'object' || value.verified !== true ||
      value.source !== 'local-data-api') return null;

  const lessonId = typeof value.currentLessonId === 'string' &&
    /^[a-zA-Z0-9._:-]{1,80}$/.test(value.currentLessonId)
    ? value.currentLessonId
    : null;

  const completedLessonCount = Number.isInteger(value.completedLessonCount) &&
    value.completedLessonCount >= 0 && value.completedLessonCount <= 10000
    ? value.completedLessonCount
    : null;
  const completedLessonIds = Array.isArray(value.completedLessonIds)
    ? [...new Set(value.completedLessonIds.map(Number).filter(id =>
        Number.isSafeInteger(id) && id > 0
      ))].slice(0, 100)
    : [];

  if (!lessonId && completedLessonCount === null && completedLessonIds.length === 0) return null;

  return Object.freeze({
    targetLanguage: ['Polish', 'English'].includes(value.targetLanguage) ? value.targetLanguage : null,
    currentLessonId: lessonId,
    completedLessonCount,
    completedLessonIds: Object.freeze(completedLessonIds),
    evidenceQuality: 'tentative-browser-origin',
    verified: true,
    source: 'local-data-api',
  });
}

/**
 * Builds a deterministic, side-effect-free execution plan for Leo.
 *
 * The request must already satisfy Tutor Contract V2. Any progress supplied
 * by the browser is treated as untrusted. Only an internal server caller may
 * provide trustedProgress after authenticating it against the local data API.
 *
 * This planner does not execute tools, persist memory, change progress, or
 * navigate the UI. It only describes the bounded work the tutor may perform.
 */
export function buildLeoExecutionPlan({ request, trustedProgress = null } = {}) {
  const latestCandidate = request?.messages?.at?.(-1);
  if (latestCandidate?.role === 'user' && typeof latestCandidate.content === 'string' &&
      !latestCandidate.content.trim()) {
    return { ok: false, reason: 'invalid_latest_message' };
  }
  if (!validateTutorRequestV2(request).ok || request.schemaVersion !== 2 ||
      !['Polish', 'English'].includes(request.targetLanguage) ||
      !['ru', 'pl', 'en'].includes(request.explanationLanguage) ||
      !SUPPORTED_MODES.has(request.mode) ||
      !Array.isArray(request.messages) ||
      request.messages.length < 1 ||
      request.messages.at(-1)?.role !== 'user' ||
      typeof request.messages.at(-1)?.content !== 'string') {
    return { ok: false, reason: 'invalid_tutor_request' };
  }

  const latestMessage = request.messages.at(-1).content.trim();
  if (!latestMessage || latestMessage.length > 400) {
    return { ok: false, reason: 'invalid_latest_message' };
  }

  const progress = safeTrustedProgress(trustedProgress);
  const targetCollection = LANGUAGE_COLLECTIONS[request.targetLanguage];

  const plan = {
    schemaVersion: 1,
    mode: request.mode,
    intent: classifyIntent(latestMessage),
    language: Object.freeze({
      target: request.targetLanguage,
      explanation: request.explanationLanguage,
      lockExplanationLanguage: true,
    }),
    knowledge: Object.freeze({
      collections: Object.freeze([targetCollection, 'shared-pedagogy']),
      internetResearch: false,
      childGeneralKnowledge: false,
    }),
    learnerContext: Object.freeze({
      lessonContextIsHintOnly: true,
      browserEvidenceIsUnverified: true,
      trustedProgress: progress,
      progressAuthority: progress ? 'local-data-api' : 'none',
      progressEvidenceQuality: progress?.evidenceQuality || 'unavailable',
      progressMayGuideContinuityOnly: Boolean(progress),
    }),
    capabilities: Object.freeze([
      'retrieve_reviewed_course_knowledge',
      'generate_child_facing_response',
      'validate_response_language_and_safety',
    ]),
    disabledCapabilities: Object.freeze([
      'persistent_memory',
      'internet_browsing',
      'filesystem_access',
      'shell_execution',
      'arbitrary_tool_execution',
      'progress_mutation',
      'lesson_unlocking',
      'xp_or_star_awards',
    ]),
    allowedUiActions: Object.freeze([...request.allowedActions]),
    latestMessage,
  };

  return { ok: true, plan: Object.freeze(plan) };
}

export const LEO_INTENT_TYPES = Object.freeze([
  'pronunciation',
  'vocabulary',
  'practice',
  'navigation',
  'explanation',
  'general',
]);

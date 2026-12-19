const SUPPORTED_TARGET_LANGUAGES = ['Polish', 'English'];
const SUPPORTED_EXPLANATION_LANGUAGES = ['ru', 'pl', 'en'];
const SUPPORTED_MODES = ['explain', 'hint', 'feedback', 'dialogue', 'practice', 'lesson_coach', 'review_recommendation'];

export function createTutorRequestV2({
  targetLanguage,
  explanationLanguage,
  mode = 'dialogue',
  stage = null,
  messages,
  lessonContext = null
}) {
  if (!SUPPORTED_TARGET_LANGUAGES.includes(targetLanguage)) throw new Error('Unsupported tutor target language');
  if (!SUPPORTED_EXPLANATION_LANGUAGES.includes(explanationLanguage)) throw new Error('Unsupported tutor explanation language');
  if (!SUPPORTED_MODES.includes(mode)) throw new Error('Unsupported tutor mode');
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 8) throw new Error('Tutor messages must contain 1 to 8 items');
  const normalizedMessages = messages.map(item => {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string' || !item.content.trim() || item.content.length > 400) {
      throw new Error('Invalid tutor message');
    }
    return { role: item.role, content: item.content.trim() };
  });
  if (normalizedMessages.at(-1).role !== 'user') throw new Error('The final tutor message must be from the user');
  if (stage !== null && !['Pre-A1', 'A1', 'A2', 'B1'].includes(stage)) throw new Error('Unsupported tutor stage');
  let safeLessonContext = null;
  if (lessonContext !== null) {
    if (!lessonContext || typeof lessonContext.lessonId !== 'string' || !lessonContext.lessonId.trim()) throw new Error('Invalid lesson context');
    safeLessonContext = { lessonId: lessonContext.lessonId.slice(0, 80) };
    for (const key of ['title', 'activityType', 'objective']) {
      if (typeof lessonContext[key] === 'string') safeLessonContext[key] = lessonContext[key].slice(0, 240);
    }
  }
  return {
    schemaVersion: 2,
    targetLanguage,
    explanationLanguage,
    mode,
    stage,
    messages: normalizedMessages,
    lessonContext: safeLessonContext,
    learnerEvidence: [],
    allowedActions: []
  };
}

export async function requestTutorV2({
  apiBase,
  accessCode,
  targetLanguage,
  explanationLanguage,
  mode = 'dialogue',
  stage = null,
  messages,
  lessonContext = null,
  timeoutMs = 20000,
  fetchImpl = globalThis.fetch
}) {
  if (typeof apiBase !== 'string' || !apiBase.trim()) throw new Error('Tutor API is not configured');
  if (typeof fetchImpl !== 'function') throw new Error('Fetch is unavailable');
  const request = createTutorRequestV2({ targetLanguage, explanationLanguage, mode, stage, messages, lessonContext });
  const base = apiBase.replace(/\/$/, '');
  const response = await fetchImpl(base + '/api/tutor', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessCode ? { 'X-Child-Code': accessCode } : {})
    },
    body: JSON.stringify(request),
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Tutor request failed'), { status: response.status });
  if (!data || data.schemaVersion !== 2 || typeof data.message !== 'string' || !data.message.trim() ||
      data.message.length > 1400 || data.suggestedAction !== null) {
    throw new Error('Invalid tutor API v2 response');
  }
  return data.message.trim();
}

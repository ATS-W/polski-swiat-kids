const LANGUAGES = ['Polish', 'English'];
const EXPLANATION_LANGUAGES = ['ru', 'pl', 'en'];
const MODES = ['explain', 'hint', 'feedback', 'dialogue', 'practice', 'lesson_coach', 'review_recommendation'];
const STAGES = ['Pre-A1', 'A1', 'A2', 'B1'];
const ACTIONS = ['open_lesson', 'repeat_activity', 'show_hint', 'continue_lesson'];
const REQUEST_KEYS = ['schemaVersion', 'targetLanguage', 'explanationLanguage', 'mode', 'stage', 'messages', 'lessonContext', 'learnerEvidence', 'allowedActions'];
const MESSAGE_ROLES = ['user', 'assistant'];
const MAX_MESSAGES = 8;
const MAX_MESSAGE_LENGTH = 400;
const MAX_CONTEXT_TEXT = 240;

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyKeys(value, keys) {
  return Object.keys(value).every(key => keys.includes(key));
}

function validateMessageList(messages, errors) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES) {
    errors.push('messages must contain between 1 and 8 items');
    return;
  }
  for (const [index, item] of messages.entries()) {
    if (!isRecord(item) || !hasOnlyKeys(item, ['role', 'content'])) {
      errors.push(`messages[${index}] has an invalid shape`);
      continue;
    }
    if (!MESSAGE_ROLES.includes(item.role)) errors.push(`messages[${index}].role is unsupported`);
    if (typeof item.content !== 'string' || !item.content.trim() || item.content.length > MAX_MESSAGE_LENGTH) {
      errors.push(`messages[${index}].content must be 1–${MAX_MESSAGE_LENGTH} characters`);
    }
  }
  if (messages.at(-1)?.role !== 'user') errors.push('the last message must be from the user');
}

export function validateTutorRequestV2(value) {
  const errors = [];
  if (!isRecord(value) || !hasOnlyKeys(value, REQUEST_KEYS)) {
    return { ok: false, errors: ['request must be an object with only supported fields'] };
  }
  if (value.schemaVersion !== 2) errors.push('schemaVersion must equal 2');
  if (!LANGUAGES.includes(value.targetLanguage)) errors.push('targetLanguage is unsupported');
  if (!EXPLANATION_LANGUAGES.includes(value.explanationLanguage)) errors.push('explanationLanguage is unsupported');
  if (!MODES.includes(value.mode)) errors.push('mode is unsupported');
  if (value.stage !== null && !STAGES.includes(value.stage)) errors.push('stage must be a supported CEFR stage or null');
  validateMessageList(value.messages, errors);

  if (value.lessonContext !== null) {
    const lesson = value.lessonContext;
    if (!isRecord(lesson) || !hasOnlyKeys(lesson, ['lessonId', 'title', 'activityType', 'objective'])) {
      errors.push('lessonContext has an invalid shape');
    } else {
      if (typeof lesson.lessonId !== 'string' || !lesson.lessonId.trim() || lesson.lessonId.length > 80) errors.push('lessonContext.lessonId is invalid');
      for (const key of ['title', 'activityType', 'objective']) {
        if (lesson[key] !== undefined && (typeof lesson[key] !== 'string' || lesson[key].length > MAX_CONTEXT_TEXT)) {
          errors.push(`lessonContext.${key} is invalid`);
        }
      }
    }
  }

  if (!Array.isArray(value.learnerEvidence) || value.learnerEvidence.length > 12) {
    errors.push('learnerEvidence must be an array with at most 12 items');
  } else {
    for (const [index, evidence] of value.learnerEvidence.entries()) {
      if (!isRecord(evidence) || !hasOnlyKeys(evidence, ['skill', 'tag', 'outcome'])) {
        errors.push(`learnerEvidence[${index}] has an invalid shape`);
        continue;
      }
      if (typeof evidence.skill !== 'string' || evidence.skill.length > 40 ||
          typeof evidence.tag !== 'string' || evidence.tag.length > 60 ||
          !['correct', 'incorrect', 'observed'].includes(evidence.outcome)) {
        errors.push(`learnerEvidence[${index}] contains invalid values`);
      }
    }
  }

  if (!Array.isArray(value.allowedActions) || value.allowedActions.length > ACTIONS.length ||
      value.allowedActions.some(action => !ACTIONS.includes(action)) ||
      new Set(value.allowedActions).size !== value.allowedActions.length) {
    errors.push('allowedActions contains an unsupported or duplicate action');
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Compatibility boundary for the existing browser payload.
 * The old progress snapshot is kept separate from the v2 contract and must
 * remain explicitly untrusted; it is not promoted to authoritative evidence.
 */
export function adaptLegacyTutorRequest(body, sanitizedProgress) {
  const rawMessages = Array.isArray(body?.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  const messages = rawMessages
    .filter(item => isRecord(item) && MESSAGE_ROLES.includes(item.role) && typeof item.content === 'string')
    .map(item => ({ role: item.role, content: item.content.trim().slice(0, MAX_MESSAGE_LENGTH) }))
    .filter(item => item.content);
  const contract = {
    schemaVersion: 2,
    targetLanguage: sanitizedProgress?.targetLanguage || sanitizedProgress?.language || 'Polish',
    explanationLanguage: sanitizedProgress?.explanationLanguage || 'ru',
    mode: 'dialogue',
    stage: null,
    messages,
    lessonContext: null,
    learnerEvidence: [],
    allowedActions: []
  };
  const validation = validateTutorRequestV2(contract);
  return {
    ok: validation.ok,
    errors: validation.errors,
    contract: validation.ok ? contract : null,
    legacyProgress: sanitizedProgress || null
  };
}

export function validateTutorResponseV2(value, request) {
  const errors = [];
  if (!isRecord(value) || !hasOnlyKeys(value, ['schemaVersion', 'message', 'suggestedAction'])) {
    return { ok: false, errors: ['response must contain only schemaVersion, message, and suggestedAction'] };
  }
  if (value.schemaVersion !== 2) errors.push('response schemaVersion must equal 2');
  if (typeof value.message !== 'string' || !value.message.trim() || value.message.length > 1400) {
    errors.push('message must be 1–1400 characters');
  }
  if (value.suggestedAction !== null) {
    const action = value.suggestedAction;
    if (!isRecord(action) || !hasOnlyKeys(action, ['type', 'lessonId']) ||
        !ACTIONS.includes(action.type) ||
        !Array.isArray(request?.allowedActions) || !request.allowedActions.includes(action.type) ||
        (action.lessonId !== undefined && (typeof action.lessonId !== 'string' || action.lessonId.length > 80))) {
      errors.push('suggestedAction is not permitted by the request');
    }
  }
  return { ok: errors.length === 0, errors };
}

export function parseTutorModelResponseV2(raw, request) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, errors: ['model response is empty'], value: null };
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ['model response is not valid JSON'], value: null };
  }
  const validation = validateTutorResponseV2(value, request);
  return {
    ok: validation.ok,
    errors: validation.errors,
    value: validation.ok ? value : null
  };
}

export function toLegacyTutorResponse(response) {
  return { reply: response.message };
}

export const TUTOR_CONTRACT_LIMITS = Object.freeze({
  maxMessages: MAX_MESSAGES,
  maxMessageLength: MAX_MESSAGE_LENGTH,
  maxContextText: MAX_CONTEXT_TEXT,
  maxResponseLength: 1400
});

export const CHILD_PROFILES_KEY = 'psk-child-profiles-v1';
export const ACTIVE_CHILD_PROFILE_KEY = 'psk-active-child-profile-v1';
export const CHILD_DATA_KEYS = Object.freeze([
  'psk-english-adventure-step',
  'psk-english-xp',
  'psk-english-stars',
  'psk-english-learned-letters',
  'psk-english-completed',
  'psk-english-stats',
  'psk-polish-stats',
  'psk-curriculum-progress-v1',
  'psk-xp',
  'psk-completed-lessons',
  'psk-current-lesson',
  'psk-lesson-step',
  'psk-lesson-active',
  'psk-streak',
  'psk-last-study-day',
  'psk-learned',
  'psk-quest',
  'psk-stars',
  'psk-course-stars',
  'psk-leo-activity',
  'psk-leo-learning-mode',
  'psk-leo-guided-welcome',
  'psk-leo-intro-seen',
  'psk-leo-voice',
  'psk-leo-explanation-language',
  'psk-reminder-last',
  'psk-reminder-settings'
]);

const CHILD_DATA_KEY_SET = new Set(CHILD_DATA_KEYS);
const PROFILE_PREFIX = 'psk-child-profile:';

export function normalizeChildName(value) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 24 || !/^[\p{L}][\p{L}'’ -]*$/u.test(name)) return '';
  if (name.split(' ').length > 2) return '';
  return name;
}

export function readChildProfiles(storage) {
  try {
    const raw = JSON.parse(storage.getItem(CHILD_PROFILES_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter(profile =>
      profile && typeof profile.id === 'string' &&
      /^[a-zA-Z0-9-]{8,80}$/.test(profile.id) &&
      normalizeChildName(profile.name)
    ).map(profile => ({
      id: profile.id,
      name: normalizeChildName(profile.name),
      createdAt: typeof profile.createdAt === 'string' ? profile.createdAt : ''
    }));
  } catch {
    return [];
  }
}

export function resolveActiveProfileId(storage, profiles = readChildProfiles(storage)) {
  const stored = storage.getItem(ACTIVE_CHILD_PROFILE_KEY);
  if (stored && profiles.some(profile => profile.id === stored)) return stored;
  return profiles[0]?.id || 'legacy';
}

export function shouldReloadForProfileChange(event, activeProfileId) {
  if (!event || !event.key) return false;
  if (event.key === ACTIVE_CHILD_PROFILE_KEY) {
    return event.newValue !== activeProfileId;
  }
  if (event.key === CHILD_PROFILES_KEY) {
    return event.oldValue !== event.newValue;
  }
  return false;
}

export function profileStorageKey(profileId, key) {
  return CHILD_DATA_KEY_SET.has(key) && profileId && profileId !== 'legacy'
    ? PROFILE_PREFIX + profileId + ':' + key
    : key;
}

function notifyProgressChange(profileId, key) {
  if (!CHILD_DATA_KEY_SET.has(key)) return;
  if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
    globalThis.dispatchEvent(new CustomEvent('psk:progress-changed', { detail: { profileId, key } }));
  }
}

export function createProfileStorage(storage, getProfileId) {
  return {
    getItem(key) {
      return storage.getItem(profileStorageKey(getProfileId(), key));
    },
    setItem(key, value) {
      const profileId = getProfileId();
      const result = storage.setItem(profileStorageKey(profileId, key), value);
      notifyProgressChange(profileId, key);
      return result;
    },
    removeItem(key) {
      const profileId = getProfileId();
      const result = storage.removeItem(profileStorageKey(profileId, key));
      notifyProgressChange(profileId, key);
      return result;
    }
  };
}

export function migrateLegacyProgress(storage, profileId) {
  if (!profileId || profileId === 'legacy') return;
  for (const key of CHILD_DATA_KEYS) {
    const oldValue = storage.getItem(key);
    const newKey = profileStorageKey(profileId, key);
    if (oldValue !== null && storage.getItem(newKey) === null) {
      storage.setItem(newKey, oldValue);
    }
  }
}


export function renameChildProfile(storage, profileId, value) {
  const name = normalizeChildName(value);
  if (!name) return { ok: false, error: 'invalid-name' };
  const profiles = readChildProfiles(storage);
  const target = profiles.find(profile => profile.id === profileId);
  if (!target) return { ok: false, error: 'profile-not-found' };
  if (profiles.some(profile => profile.id !== profileId &&
    profile.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    return { ok: false, error: 'duplicate-name' };
  }
  const updated = profiles.map(profile => profile.id === profileId
    ? { ...profile, name }
    : profile);
  storage.setItem(CHILD_PROFILES_KEY, JSON.stringify(updated));
  return { ok: true, profiles: updated };
}

export function deleteChildProfile(storage, profileId, activeProfileId = resolveActiveProfileId(storage)) {
  const profiles = readChildProfiles(storage);
  if (!profiles.some(profile => profile.id === profileId)) {
    return { ok: false, error: 'profile-not-found', profiles, activeProfileId };
  }
  if (profiles.length <= 1) {
    return { ok: false, error: 'last-profile', profiles, activeProfileId };
  }

  for (const key of CHILD_DATA_KEYS) {
    storage.removeItem(profileStorageKey(profileId, key));
  }

  const remaining = profiles.filter(profile => profile.id !== profileId);
  const nextActiveProfileId = activeProfileId === profileId
    ? remaining[0].id
    : activeProfileId;

  storage.setItem(CHILD_PROFILES_KEY, JSON.stringify(remaining));
  if (activeProfileId === profileId) {
    storage.setItem(ACTIVE_CHILD_PROFILE_KEY, nextActiveProfileId);
  }
  return { ok: true, profiles: remaining, activeProfileId: nextActiveProfileId };
}

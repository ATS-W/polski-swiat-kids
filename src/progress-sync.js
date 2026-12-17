import { CHILD_DATA_KEYS, profileStorageKey, readChildProfiles, ACTIVE_CHILD_PROFILE_KEY } from './child-profiles.js';
import { createDataSyncClient, DataSyncError } from './data-sync.js';

export const PROGRESS_SYNC_MAP_KEY = 'psk-parent-remote-child-map-v1';
const REMOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCAL_ID = /^[a-zA-Z0-9-]{8,80}$/;

function readMappings(storage) {
  try {
    const value = JSON.parse(storage.getItem(PROGRESS_SYNC_MAP_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result = {};
    const used = new Set();
    for (const [localId, remoteId] of Object.entries(value)) {
      if (!LOCAL_ID.test(localId) || typeof remoteId !== 'string' || !REMOTE_ID.test(remoteId) || used.has(remoteId)) continue;
      result[localId] = remoteId;
      used.add(remoteId);
    }
    return result;
  } catch { return {}; }
}

function parseJson(value) {
  if (typeof value !== 'string' || !/^[\[{]/.test(value.trim())) return null;
  try { return JSON.parse(value); } catch { return null; }
}

function mergeJsonValue(local, remote) {
  if (Array.isArray(local) && Array.isArray(remote)) {
    const values = new Map();
    for (const item of [...remote, ...local]) values.set(JSON.stringify(item), item);
    return [...values.values()];
  }
  if (local && remote && typeof local === 'object' && typeof remote === 'object' &&
      !Array.isArray(local) && !Array.isArray(remote)) {
    const result = { ...remote };
    for (const [key, value] of Object.entries(local)) {
      if (!(key in result)) result[key] = value;
      else result[key] = mergeJsonValue(value, result[key]);
    }
    return result;
  }
  if (typeof local === 'number' && typeof remote === 'number') return Math.max(local, remote);
  if (typeof local === 'string' && typeof remote === 'string') {
    if (/^(?:\d{4}-\d{2}-\d{2}|\d{4}-\d{2}-\d{2}T)/.test(local) &&
        /^(?:\d{4}-\d{2}-\d{2}|\d{4}-\d{2}-\d{2}T)/.test(remote)) {
      return local > remote ? local : remote;
    }
    return local || remote;
  }
  return local ?? remote;
}

const MAX_KEYS = new Set([
  'psk-english-adventure-step','psk-english-xp','psk-english-stars','psk-xp',
  'psk-streak','psk-quest','psk-stars','psk-lesson-step'
]);

export function mergeProgressSnapshots(local = {}, remote = {}) {
  const merged = {};
  const keys = new Set([...Object.keys(remote || {}), ...Object.keys(local || {})]);
  for (const key of keys) {
    const localValue = local?.[key];
    const remoteValue = remote?.[key];
    if (localValue == null || localValue === '') {
      if (remoteValue != null) merged[key] = remoteValue;
      continue;
    }
    if (remoteValue == null || remoteValue === '') {
      merged[key] = localValue;
      continue;
    }
    if (MAX_KEYS.has(key)) {
      const a = Number(localValue), b = Number(remoteValue);
      merged[key] = Number.isFinite(a) && Number.isFinite(b) ? String(Math.max(a, b)) : localValue;
      continue;
    }
    const a = parseJson(localValue), b = parseJson(remoteValue);
    if (a !== null && b !== null) {
      merged[key] = JSON.stringify(mergeJsonValue(a, b));
      continue;
    }
    if (key === 'psk-last-study-day' || key === 'psk-reminder-last') {
      merged[key] = String(localValue) > String(remoteValue) ? localValue : remoteValue;
      continue;
    }
    merged[key] = localValue;
  }
  return merged;
}

function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function readLocalSnapshot(storage, profileId) {
  const result = {};
  for (const key of CHILD_DATA_KEYS) {
    const value = storage.getItem(profileStorageKey(profileId, key));
    if (typeof value === 'string') result[key] = value;
  }
  return result;
}

function writeLocalSnapshot(storage, profileId, data) {
  for (const key of CHILD_DATA_KEYS) {
    if (typeof data?.[key] === 'string') storage.setItem(profileStorageKey(profileId, key), data[key]);
  }
}

export function createProgressSync({ apiBase, storage = globalThis.localStorage, sessionStore, fetchImpl } = {}) {
  const client = createDataSyncClient({ apiBase, sessionStore, fetchImpl });

  async function syncProfile(profileId) {
    if (!client.isAuthenticated) return { status: 'not-authenticated' };
    if (!LOCAL_ID.test(String(profileId || ''))) return { status: 'no-profile' };
    const remoteId = readMappings(storage)[profileId];
    if (!remoteId) return { status: 'not-linked' };

    let local = readLocalSnapshot(storage, profileId);
    let remote = await client.getProgress(remoteId);
    for (let attempt = 0; attempt < 4; attempt++) {
      local = mergeProgressSnapshots(readLocalSnapshot(storage, profileId), local);
      const merged = mergeProgressSnapshots(local, remote.data);
      if (stable(merged) === stable(remote.data)) {
        const latestLocal = mergeProgressSnapshots(readLocalSnapshot(storage, profileId), merged);
        if (stable(latestLocal) !== stable(merged)) {
          local = latestLocal;
          continue;
        }
        writeLocalSnapshot(storage, profileId, latestLocal);
        return { status: 'restored-or-current', revision: remote.revision };
      }
      try {
        const saved = await client.putProgress(remoteId, {
          baseRevision: remote.revision,
          operationId: globalThis.crypto?.randomUUID?.() || ('sync-' + Date.now() + '-' + Math.random().toString(36).slice(2)),
          data: merged
        });
        const latestLocal = mergeProgressSnapshots(readLocalSnapshot(storage, profileId), merged);
        writeLocalSnapshot(storage, profileId, latestLocal);
        if (stable(latestLocal) !== stable(merged)) {
          local = latestLocal;
          remote = { revision: saved.revision, data: merged };
          continue;
        }
        return { status: 'uploaded-and-merged', revision: saved.revision };
      } catch (error) {
        if (!(error instanceof DataSyncError) || error.status !== 409) throw error;
        if (Number.isSafeInteger(error.details?.revision) && error.details?.data &&
            typeof error.details.data === 'object' && !Array.isArray(error.details.data)) {
          remote = { revision: error.details.revision, data: error.details.data };
        } else {
          remote = await client.getProgress(remoteId);
        }
      }
    }
    throw new DataSyncError('Progress changed repeatedly on another device. Retry when the connection is stable.', {
      status: 409, code: 'sync_conflict'
    });
  }

  return Object.freeze({ syncProfile, isAuthenticated: () => client.isAuthenticated });
}

export function installProgressSync({ apiBase, storage = globalThis.localStorage, sessionStore, fetchImpl } = {}) {
  const sync = createProgressSync({ apiBase, storage, sessionStore, fetchImpl });
  let timer = null;
  let running = null;
  const activeProfileId = () => {
    const profiles = readChildProfiles(storage);
    const stored = storage.getItem(ACTIVE_CHILD_PROFILE_KEY);
    return profiles.some(profile => profile.id === stored) ? stored : profiles[0]?.id || '';
  };
  const run = profileId => {
    if (running) return running;
    running = sync.syncProfile(profileId || activeProfileId())
      .catch(error => {
        if (error?.code !== 'network_error' && error?.code !== 'timeout') {
          console.warn('[progress-sync] Sync deferred:', error?.code || error?.message || 'unknown_error');
        }
        return { status: 'deferred' };
      })
      .finally(() => { running = null; });
    return running;
  };
  const schedule = profileId => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void run(profileId); }, 300);
  };

  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('psk:progress-changed', event => schedule(event.detail?.profileId));
    globalThis.addEventListener('psk:progress-sync', () => schedule());
    globalThis.addEventListener('online', () => schedule());
    globalThis.addEventListener('storage', event => {
      if (event.key === PROGRESS_SYNC_MAP_KEY || event.key === ACTIVE_CHILD_PROFILE_KEY ||
          event.key === 'psk-child-profiles-v1' || String(event.key || '').startsWith('psk-child-profile:')) schedule();
    });
  }
  schedule();
  return Object.freeze({ ...sync, syncActiveProfile: () => run(activeProfileId()) });
}

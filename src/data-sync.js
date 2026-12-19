import { CHILD_DATA_KEYS } from './child-profiles.js';

export const DATA_SESSION_KEY = 'psk-parent-session-v1';
const CHILD_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPERATION_ID_PATTERN = /^[a-zA-Z0-9-]{8,80}$/;
const MAX_PROGRESS_BYTES = 160 * 1024;

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

function defaultSessionStorage() {
  try {
    if (globalThis.sessionStorage) {
      const probe = '__psk_session_probe__';
      globalThis.sessionStorage.setItem(probe, '1');
      globalThis.sessionStorage.removeItem(probe);
      return globalThis.sessionStorage;
    }
  } catch {}
  return memoryStorage();
}

function normalizeBaseUrl(value) {
  const url = new URL(value);
  const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!['https:', 'http:'].includes(url.protocol)) ||
      (url.protocol !== 'https:' && !isLoopback) ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new TypeError('apiBase must use HTTPS (HTTP is allowed only for loopback development) and contain no credentials, path, query, or fragment.');
  }
  return url.origin;
}

function childId(value) {
  const id = String(value || '');
  if (!CHILD_ID_PATTERN.test(id)) throw new TypeError('Invalid server child ID.');
  return id;
}

function jsonSize(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

export class DataSyncError extends Error {
  constructor(message, { status = 0, code = 'request_failed', details = null } = {}) {
    super(message);
    this.name = 'DataSyncError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Explicit parent-data API client. It is intentionally not wired into app startup:
 * callers must opt in after parent authentication and local-profile mapping are ready.
 * Session tokens are kept in sessionStorage by default, never in localStorage.
 */
export function createDataSyncClient({
  apiBase,
  fetchImpl = globalThis.fetch,
  sessionStore = defaultSessionStorage(),
  sessionKey = DATA_SESSION_KEY,
  timeoutMs = 20000
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  if (!sessionStore || typeof sessionStore.getItem !== 'function' ||
      typeof sessionStore.setItem !== 'function' || typeof sessionStore.removeItem !== 'function') {
    throw new TypeError('sessionStore must implement getItem, setItem, and removeItem.');
  }
  const base = normalizeBaseUrl(apiBase);
  const endpoint = path => base + '/api/data' + path;
  const token = () => sessionStore.getItem(sessionKey) || '';

  async function request(path, { method = 'GET', body, authenticated = true } = {}) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (authenticated && token()) headers.Authorization = 'Bearer ' + token();

    let response;
    try {
      response = await fetchImpl(endpoint(path), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        credentials: 'omit',
        cache: 'no-store'
      });
    } catch (error) {
      throw new DataSyncError('Data service is unavailable.', {
        code: error?.name === 'TimeoutError' ? 'timeout' : 'network_error'
      });
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new DataSyncError(payload.error || 'Data request failed.', {
        status: response.status,
        code: payload.error || 'request_failed',
        details: payload
      });
    }
    return payload;
  }

  return Object.freeze({
    get isAuthenticated() { return Boolean(token()); },

    async register({ username, password, inviteToken, ownerSetupToken, setupToken } = {}) {
      const bootstrapOrInvite = setupToken || ownerSetupToken || inviteToken || '';
      const payload = await request('/auth/register', {
        method: 'POST',
        authenticated: false,
        body: {
          username,
          password,
          ...(bootstrapOrInvite ? { ownerSetupToken: bootstrapOrInvite, inviteToken: bootstrapOrInvite } : {})
        }
      });
      if (typeof payload.token !== 'string' || !payload.user?.id) {
        throw new DataSyncError('The server returned an invalid session.', { code: 'invalid_response' });
      }
      sessionStore.setItem(sessionKey, payload.token);
      return payload;
    },

    async login({ username, password } = {}) {
      const payload = await request('/auth/login', {
        method: 'POST',
        authenticated: false,
        body: { username, password }
      });
      if (typeof payload.token !== 'string' || !payload.user?.id) {
        throw new DataSyncError('The server returned an invalid session.', { code: 'invalid_response' });
      }
      sessionStore.setItem(sessionKey, payload.token);
      return payload;
    },

    async me() {
      return request('/auth/me');
    },

    async logout() {
      try {
        if (token()) await request('/auth/logout', { method: 'POST' });
      } finally {
        sessionStore.removeItem(sessionKey);
      }
    },

    async listChildren() {
      const payload = await request('/children');
      if (!Array.isArray(payload.children)) {
        throw new DataSyncError('The server returned an invalid child list.', { code: 'invalid_response' });
      }
      return payload.children;
    },

    async createChild(name) {
      const payload = await request('/children', { method: 'POST', body: { name } });
      if (!payload.child?.id || !CHILD_ID_PATTERN.test(payload.child.id)) {
        throw new DataSyncError('The server returned an invalid child profile.', { code: 'invalid_response' });
      }
      return payload.child;
    },

    async createLeoSession(id) {
      const payload = await request('/children/' + encodeURIComponent(childId(id)) + '/leo-session', {
        method: 'POST',
        body: {}
      });
      if (typeof payload.token !== 'string' || !/^[A-Za-z0-9_-]{40,100}$/.test(payload.token) ||
          !Number.isSafeInteger(payload.expiresAt) || payload.expiresAt <= Date.now()) {
        throw new DataSyncError('The server returned an invalid Leo session.', { code: 'invalid_response' });
      }
      return payload;
    },

    async getProgress(id) {
      const payload = await request('/children/' + encodeURIComponent(childId(id)) + '/progress');
      if (!Number.isSafeInteger(payload.revision) || payload.revision < 0 ||
          !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
        throw new DataSyncError('The server returned an invalid progress snapshot.', { code: 'invalid_response' });
      }
      return payload;
    },

    async putProgress(id, { baseRevision, operationId, data } = {}) {
      childId(id);
      if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) {
        throw new TypeError('baseRevision must be a non-negative safe integer.');
      }
      if (!OPERATION_ID_PATTERN.test(String(operationId || ''))) {
        throw new TypeError('operationId must contain 8–80 letters, digits, or hyphens.');
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new TypeError('data must be a progress snapshot object.');
      }
      for (const key of Object.keys(data)) {
        if (!CHILD_DATA_KEYS.includes(key)) throw new TypeError('Unsupported progress key: ' + key);
        if (typeof data[key] !== 'string') throw new TypeError('Progress values must be strings.');
      }
      if (jsonSize({ baseRevision, operationId, data }) > MAX_PROGRESS_BYTES) {
        throw new RangeError('Progress snapshot exceeds the 160 KiB limit.');
      }
      return request('/children/' + encodeURIComponent(id) + '/progress', {
        method: 'PUT',
        body: { baseRevision, operationId, data }
      });
    }
  });
}

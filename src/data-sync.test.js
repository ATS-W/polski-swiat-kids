import test from 'node:test';
import assert from 'node:assert/strict';
import { createDataSyncClient, DATA_SESSION_KEY, DataSyncError } from './data-sync.js';

const childId = 'c0ffee00-0000-4000-8000-000000000001';
function store() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}
function response(status, payload) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

test('login stores bearer session only in the injected session store', async () => {
  const sessionStore = store();
  let request;
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response(200, { token: 'session-token', user: { id: 'parent-id', username: 'parent_one' } });
    }
  });
  const result = await client.login({ username: 'parent_one', password: 'a-long-password' });
  assert.equal(result.user.username, 'parent_one');
  assert.equal(client.isAuthenticated, true);
  assert.equal(sessionStore.getItem(DATA_SESSION_KEY), 'session-token');
  assert.equal(request.url, 'https://gateway.example/api/data/auth/login');
  assert.equal(request.options.headers.Authorization, undefined);
  assert.equal(request.options.credentials, 'omit');
});

test('authenticated requests forward bearer token and keep browser secrets out', async () => {
  const sessionStore = store();
  sessionStore.setItem(DATA_SESSION_KEY, 'parent-session-token');
  let request;
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore,
    fetchImpl: async (url, options) => {
      request = { url, options };
      return response(200, { user: { id: 'parent-id', username: 'parent_one' } });
    }
  });
  await client.me();
  assert.equal(request.options.headers.Authorization, 'Bearer parent-session-token');
  assert.equal(request.options.headers['X-Worker-Secret'], undefined);
  assert.equal(request.options.headers['X-Data-Proxy-Secret'], undefined);
});

test('child and progress methods use the server child ID and full snapshot contract', async () => {
  const sessionStore = store();
  sessionStore.setItem(DATA_SESSION_KEY, 'parent-session-token');
  const calls = [];
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith('/children') && options.method === 'GET') return response(200, { children: [] });
      if (options.method === 'POST') return response(201, { child: { id: childId, name: 'Artur' } });
      if (options.method === 'GET') return response(200, { revision: 2, data: { 'psk-xp': '42' } });
      return response(200, { revision: 3, data: { 'psk-xp': '43' } });
    }
  });
  assert.deepEqual(await client.listChildren(), []);
  assert.equal((await client.createChild('Artur')).id, childId);
  assert.equal((await client.getProgress(childId)).revision, 2);
  const saved = await client.putProgress(childId, {
    baseRevision: 2, operationId: 'operation-12345678', data: { 'psk-xp': '43' }
  });
  assert.equal(saved.revision, 3);
  assert.equal(calls[3].options.method, 'PUT');
  assert.deepEqual(JSON.parse(calls[3].options.body), {
    baseRevision: 2, operationId: 'operation-12345678', data: { 'psk-xp': '43' }
  });
});

test('invalid child IDs, progress keys, and revisions are rejected before network access', async () => {
  let calls = 0;
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore: store(),
    fetchImpl: async () => { calls++; return response(200, {}); }
  });
  await assert.rejects(() => client.getProgress('not-a-server-id'), TypeError);
  await assert.rejects(() => client.putProgress(childId, {
    baseRevision: -1, operationId: 'operation-12345678', data: {}
  }), TypeError);
  await assert.rejects(() => client.putProgress(childId, {
    baseRevision: 0, operationId: 'operation-12345678', data: { 'psk-parent-pin-v1': '123456' }
  }), /Unsupported progress key/);
  assert.equal(calls, 0);
});

test('server errors preserve status and conflict code', async () => {
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore: store(),
    fetchImpl: async () => response(409, { error: 'revision_conflict', revision: 4, data: {} })
  });
  await assert.rejects(() => client.me(), error => {
    assert.ok(error instanceof DataSyncError);
    assert.equal(error.status, 409);
    assert.equal(error.code, 'revision_conflict');
    return true;
  });
});

test('logout clears the local session even if the server is unavailable', async () => {
  const sessionStore = store();
  sessionStore.setItem(DATA_SESSION_KEY, 'session-token');
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore,
    fetchImpl: async () => { throw new Error('offline'); }
  });
  await assert.rejects(() => client.logout(), DataSyncError);
  assert.equal(sessionStore.getItem(DATA_SESSION_KEY), null);
  assert.equal(client.isAuthenticated, false);
});

test('API base must be a secure origin; plain HTTP is limited to loopback development', () => {
  assert.throws(() => createDataSyncClient({ apiBase: 'https://user:pass@gateway.example' }), TypeError);
  assert.throws(() => createDataSyncClient({ apiBase: 'https://gateway.example/api' }), TypeError);
  assert.throws(() => createDataSyncClient({ apiBase: 'http://gateway.example' }), TypeError);
  assert.doesNotThrow(() => createDataSyncClient({ apiBase: 'http://127.0.0.1:8788' }));
  assert.doesNotThrow(() => createDataSyncClient({ apiBase: 'http://localhost:8788' }));
  assert.doesNotThrow(() => createDataSyncClient({ apiBase: 'https://gateway.example' }));
});

test('registration forwards the one-time setup or invitation code without storing it in the session', async () => {
  const sessionStore = store();
  let body;
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore,
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return response(201, { token: 'new-session-token', user: { id: 'parent-id', username: 'owner_parent' } });
    }
  });
  await client.register({
    username: 'owner_parent',
    password: 'a-long-test-password',
    setupToken: 'one-time-local-owner-code'
  });
  assert.equal(body.ownerSetupToken, 'one-time-local-owner-code');
  assert.equal(body.inviteToken, 'one-time-local-owner-code');
  assert.equal(sessionStore.getItem(DATA_SESSION_KEY), 'new-session-token');
  assert.equal(sessionStore.getItem('psk-owner-setup-code'), null);
});

test('creates a short-lived Leo session only through an authenticated parent request', async () => {
  const sessionStore = store();
  sessionStore.setItem(DATA_SESSION_KEY, 'parent-session-token');
  let captured;
  const client = createDataSyncClient({
    apiBase: 'https://gateway.example',
    sessionStore,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return response(201, {
        token: 'A'.repeat(43),
        expiresAt: Date.now() + 15 * 60 * 1000
      });
    }
  });
  const result = await client.createLeoSession(childId);
  assert.equal(result.token, 'A'.repeat(43));
  assert.equal(captured.url, 'https://gateway.example/api/data/children/' + childId + '/leo-session');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers.Authorization, 'Bearer parent-session-token');
  assert.deepEqual(JSON.parse(captured.options.body), {});
});

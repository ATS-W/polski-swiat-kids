import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgressSync, mergeProgressSnapshots } from '../src/progress-sync.js';
import { profileStorageKey } from '../src/child-profiles.js';
import { DATA_SESSION_KEY } from '../src/data-sync.js';

const LOCAL_ID = 'child-local-0001';
const REMOTE_ID = '123e4567-e89b-42d3-a456-426614174000';

function makeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

function response(status, payload) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function linkedStorage(progress = {}) {
  const storage = makeStorage({
    'psk-parent-remote-child-map-v1': JSON.stringify({ [LOCAL_ID]: REMOTE_ID })
  });
  for (const [key, value] of Object.entries(progress)) {
    storage.setItem(profileStorageKey(LOCAL_ID, key), value);
  }
  return storage;
}

function authenticatedSession() {
  const session = makeStorage();
  session.setItem(DATA_SESSION_KEY, 'parent-session-token');
  return session;
}

test('merges monotonic totals, completed lesson sets, and nested word statistics', () => {
  const local = {
    'psk-xp': '12',
    'psk-completed-lessons': '[1,2]',
    'psk-english-stats': JSON.stringify({
      words: { cat: { seen: 2, errors: 1 } },
      sessions: 1,
      lastStudy: '2026-12-01'
    })
  };
  const remote = {
    'psk-xp': '15',
    'psk-completed-lessons': '[2,3]',
    'psk-english-stats': JSON.stringify({
      words: { cat: { seen: 4, firstTry: 3 } },
      sessions: 2,
      lastStudy: '2026-12-02'
    })
  };
  const merged = mergeProgressSnapshots(local, remote);
  assert.equal(merged['psk-xp'], '15');
  assert.deepEqual(JSON.parse(merged['psk-completed-lessons']), [2, 3, 1]);
  const stats = JSON.parse(merged['psk-english-stats']);
  assert.deepEqual(stats.words.cat, { seen: 4, firstTry: 3, errors: 1 });
  assert.equal(stats.sessions, 2);
  assert.equal(stats.lastStudy, '2026-12-02');
});

test('two-device synchronization preserves local and remote changes through a revision conflict', async () => {
  const server = {
    revision: 1,
    data: {
      'psk-xp': '5',
      'psk-completed-lessons': '[1]'
    }
  };
  let injectedConflict = false;
  const fetchImpl = async (url, options) => {
    assert.match(url, /\/api\/data\/children\//);
    if (options.method === 'GET') return response(200, { ...server, data: { ...server.data } });
    const body = JSON.parse(options.body);
    if (!injectedConflict) {
      injectedConflict = true;
      server.revision += 1;
      server.data = { ...server.data, 'psk-english-xp': '8' };
      return response(409, { error: 'revision_conflict', ...server, data: { ...server.data } });
    }
    if (body.baseRevision !== server.revision) {
      return response(409, { error: 'revision_conflict', ...server, data: { ...server.data } });
    }
    server.revision += 1;
    server.data = body.data;
    return response(200, { revision: server.revision, data: server.data });
  };

  const deviceA = linkedStorage({
    'psk-xp': '12',
    'psk-completed-lessons': '[2]'
  });
  const syncA = createProgressSync({
    apiBase: 'https://gateway.example',
    storage: deviceA,
    sessionStore: authenticatedSession(),
    fetchImpl
  });
  const resultA = await syncA.syncProfile(LOCAL_ID);
  assert.equal(resultA.status, 'uploaded-and-merged');
  assert.equal(server.revision, 3);
  assert.equal(server.data['psk-xp'], '12');
  assert.equal(server.data['psk-english-xp'], '8');
  assert.deepEqual(JSON.parse(server.data['psk-completed-lessons']), [1, 2]);
  assert.equal(deviceA.getItem(profileStorageKey(LOCAL_ID, 'psk-english-xp')), '8');

  const deviceB = linkedStorage();
  const syncB = createProgressSync({
    apiBase: 'https://gateway.example',
    storage: deviceB,
    sessionStore: authenticatedSession(),
    fetchImpl
  });
  const resultB = await syncB.syncProfile(LOCAL_ID);
  assert.equal(resultB.status, 'restored-or-current');
  assert.equal(deviceB.getItem(profileStorageKey(LOCAL_ID, 'psk-xp')), '12');
  assert.equal(deviceB.getItem(profileStorageKey(LOCAL_ID, 'psk-english-xp')), '8');
  assert.deepEqual(
    JSON.parse(deviceB.getItem(profileStorageKey(LOCAL_ID, 'psk-completed-lessons'))),
    [1, 2]
  );
});

test('sync does not contact the server until the parent is authenticated and the profile is linked', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return response(200, { revision: 0, data: {} }); };
  const storage = makeStorage();
  const sync = createProgressSync({
    apiBase: 'https://gateway.example',
    storage,
    sessionStore: makeStorage(),
    fetchImpl
  });
  assert.equal((await sync.syncProfile(LOCAL_ID)).status, 'not-authenticated');

  const linked = createProgressSync({
    apiBase: 'https://gateway.example',
    storage: linkedStorage(),
    sessionStore: authenticatedSession(),
    fetchImpl
  });
  assert.equal((await linked.syncProfile(LOCAL_ID)).status, 'restored-or-current');
  assert.equal(calls, 1);
});

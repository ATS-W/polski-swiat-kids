import test from 'node:test';
import assert from 'node:assert/strict';
import { readRemoteChildMappings, saveRemoteChildMapping, REMOTE_CHILD_MAP_KEY } from './parent-account.js';

function storage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

const localId = 'child-local-12345';
const remoteId = 'c0ffee00-0000-4000-8000-000000000001';

test('remote profile mapping is stored separately from child progress', () => {
  const store = storage();
  const result = saveRemoteChildMapping(localId, remoteId, store);
  assert.equal(result[localId], remoteId);
  assert.deepEqual(readRemoteChildMappings(store), { [localId]: remoteId });
  assert.equal(store.getItem('psk-xp'), null);
});

test('invalid local or remote IDs are rejected', () => {
  const store = storage();
  assert.throws(() => saveRemoteChildMapping('bad', remoteId, store), /Invalid/);
  assert.throws(() => saveRemoteChildMapping(localId, 'not-a-uuid', store), /Invalid/);
});

test('corrupt and invalid mappings are ignored', () => {
  const store = storage({ [REMOTE_CHILD_MAP_KEY]: JSON.stringify({ bad: remoteId, [localId]: 'bad' }) });
  assert.deepEqual(readRemoteChildMappings(store), {});
});

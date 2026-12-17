import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REMOTE_CHILD_MAP_KEY,
  readRemoteChildMappings,
  saveRemoteChildMapping
} from './parent-account.js';

const REMOTE_A = '123e4567-e89b-42d3-a456-426614174000';
const REMOTE_B = '123e4567-e89b-42d3-a456-426614174001';
const REMOTE_C = '123e4567-e89b-42d3-a456-426614174002';
const LOCAL_A = 'child-local-0001';
const LOCAL_B = 'child-local-0002';

function makeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    snapshot(key = REMOTE_CHILD_MAP_KEY) { return values.get(key) ?? null; }
  };
}

test('reads an empty mapping when storage has no entry', () => {
  assert.deepEqual(readRemoteChildMappings(makeStorage()), {});
});

test('ignores malformed JSON and invalid mapping entries', () => {
  const malformed = makeStorage({ [REMOTE_CHILD_MAP_KEY]: '{not-json' });
  assert.deepEqual(readRemoteChildMappings(malformed), {});

  const invalid = makeStorage({
    [REMOTE_CHILD_MAP_KEY]: JSON.stringify({
      'bad local id': REMOTE_A,
      [LOCAL_A]: 'not-a-uuid',
      [LOCAL_B]: REMOTE_A
    })
  });
  assert.deepEqual(readRemoteChildMappings(invalid), { [LOCAL_B]: REMOTE_A });
});

test('keeps only the first local mapping when legacy data reuses a remote ID', () => {
  const storage = makeStorage({
    [REMOTE_CHILD_MAP_KEY]: JSON.stringify({
      [LOCAL_A]: REMOTE_A,
      [LOCAL_B]: REMOTE_A
    })
  });
  assert.deepEqual(readRemoteChildMappings(storage), { [LOCAL_A]: REMOTE_A });
});

test('rejects invalid local or remote IDs without writing storage', () => {
  const storage = makeStorage();
  assert.throws(() => saveRemoteChildMapping('bad id', REMOTE_A, storage), TypeError);
  assert.throws(() => saveRemoteChildMapping(LOCAL_A, 'bad uuid', storage), TypeError);
  assert.equal(storage.snapshot(), null);
});

test('prevents assigning one remote profile to two local profiles', () => {
  const storage = makeStorage({
    [REMOTE_CHILD_MAP_KEY]: JSON.stringify({ [LOCAL_A]: REMOTE_A })
  });
  assert.throws(
    () => saveRemoteChildMapping(LOCAL_B, REMOTE_A, storage),
    error => error?.message === 'REMOTE_CHILD_ALREADY_LINKED'
  );
  assert.deepEqual(readRemoteChildMappings(storage), { [LOCAL_A]: REMOTE_A });
});

test('allows the same local profile to be explicitly relinked', () => {
  const storage = makeStorage({
    [REMOTE_CHILD_MAP_KEY]: JSON.stringify({ [LOCAL_A]: REMOTE_A, [LOCAL_B]: REMOTE_B })
  });
  assert.deepEqual(
    saveRemoteChildMapping(LOCAL_A, REMOTE_C, storage),
    { [LOCAL_A]: REMOTE_C, [LOCAL_B]: REMOTE_B }
  );
});

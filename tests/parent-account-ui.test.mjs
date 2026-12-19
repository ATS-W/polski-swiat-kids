import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const account = await readFile(new URL('../src/parent-account.js', import.meta.url), 'utf8');
const client = await readFile(new URL('../src/data-sync.js', import.meta.url), 'utf8');
const { ensureRemoteChildProfile, REMOTE_CHILD_MAP_KEY } = await import('../src/parent-account.js');

test('parent registration form accepts the local one-time owner code or an invitation', () => {
  assert.match(account, /name="setupToken"/);
  assert.match(account, /Одноразовый код владельца или приглашение/);
  assert.match(account, /Jednorazowy kod właściciela lub zaproszenie/);
  assert.match(account, /register\(\{ username, password, setupToken \}\)/);
  assert.match(client, /ownerSetupToken: bootstrapOrInvite, inviteToken: bootstrapOrInvite/);
});

test('first-run flow offers existing unlinked child profiles and a separate create-child form', () => {
  assert.match(account, /options\.firstRun/);
  assert.match(account, /data-parent-first-run-link-form/);
  assert.match(account, /data-parent-first-run-create-form/);
  assert.match(account, /Object\.values\(mappings\)/);
  assert.match(account, /firstRunTitle/);
});

test('first-run child selection and creation complete through the parent-provided callback', () => {
  assert.match(account, /getOptions\(\)\.onChildReady\(child\)/);
  assert.match(account, /current\.client\.createChild\(name\)/);
  assert.match(account, /current\.children\.find\(item => item\.id === remoteId\)/);
});

test('linking or creating a remote child profile triggers progress synchronization', () => {
  assert.match(account, /saveRemoteChildMapping\(profile\.id, remoteId\); notifyProgressSync\(\)/);
  assert.match(account, /saveRemoteChildMapping\(profile\.id, child\.id\);\s*notifyProgressSync\(\)/);
  assert.match(account, /new Event\('psk:progress-sync'\)/);
});

test('a stale browser mapping left by a server reset is replaced with a valid child mapping', async () => {
  const values = new Map();
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  const localId = 'child-legacy-profile-123';
  const staleRemoteId = '00000000-0000-4000-8000-000000000001';
  const newRemoteId = '00000000-0000-4000-8000-000000000002';
  storage.setItem(REMOTE_CHILD_MAP_KEY, JSON.stringify({ [localId]: staleRemoteId }));
  let createCalls = 0;
  const result = await ensureRemoteChildProfile({
    storage,
    profile: { id: localId, name: 'Artur' },
    children: [],
    client: { async createChild(name) {
      createCalls += 1;
      return { id: newRemoteId, name };
    } }
  });
  assert.equal(result.status, 'created');
  assert.equal(result.child.id, newRemoteId);
  assert.equal(createCalls, 1);
  assert.deepEqual(JSON.parse(storage.getItem(REMOTE_CHILD_MAP_KEY)), { [localId]: newRemoteId });
});

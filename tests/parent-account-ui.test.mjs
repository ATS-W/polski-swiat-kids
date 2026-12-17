import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const account = await readFile(new URL('../src/parent-account.js', import.meta.url), 'utf8');
const client = await readFile(new URL('../src/data-sync.js', import.meta.url), 'utf8');

test('parent registration form accepts the local one-time owner code or an invitation', () => {
  assert.match(account, /name="setupToken"/);
  assert.match(account, /Одноразовый код владельца или приглашение/);
  assert.match(account, /Jednorazowy kod właściciela lub zaproszenie/);
  assert.match(account, /register\(\{ username, password, setupToken \}\)/);
  assert.match(client, /ownerSetupToken: bootstrapOrInvite, inviteToken: bootstrapOrInvite/);
});

test('linking or creating a remote child profile triggers progress synchronization', () => {
  assert.match(account, /saveRemoteChildMapping\(profile\.id, remoteId\); notifyProgressSync\(\)/);
  assert.match(account, /saveRemoteChildMapping\(profile\.id, child\.id\);\s*notifyProgressSync\(\)/);
  assert.match(account, /new Event\('psk:progress-sync'\)/);
});

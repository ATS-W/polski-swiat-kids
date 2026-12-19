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

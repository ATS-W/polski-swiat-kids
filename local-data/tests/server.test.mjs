import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { mkdtemp, rm, readdir, readFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDataService } from '../server.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(os.tmpdir(), 'psk-data-test-'));
  const service = await createDataService({
    dataDir: root,
    proxySecret: 'test-proxy-secret',
    allowedOrigins: ['https://ats-w.github.io'],
    backupIntervalMs: 60 * 60 * 1000
  });
  const address = await service.listen(0, '127.0.0.1');
  const base = 'http://127.0.0.1:' + address.port;
  async function call(path, { method = 'GET', token, body, secret = 'test-proxy-secret' } = {}) {
    const headers = { 'X-Data-Proxy-Secret': secret };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  }
  t.after(async () => {
    await service.close();
    await rm(root, { recursive: true, force: true });
  });
  return { service, call, root };
}

test('data API fails closed without the gateway secret and reports local health', async t => {
  const { call } = await fixture(t);
  const health = await call('/health', { secret: '' });
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.database, 'sqlite');
  const denied = await call('/api/children', { secret: 'wrong-secret' });
  assert.equal(denied.status, 401);
});

test('first parent requires the local one-time setup code and creates an isolated child progress record', async t => {
  const { call, root } = await fixture(t);
  const denied = await call('/api/auth/register', {
    method: 'POST',
    body: { username: 'attacker_one', password: 'a-long-test-password-2026' }
  });
  assert.equal(denied.status, 403);
  assert.equal(denied.data.error, 'owner_setup_code_required');
  const setupCode = (await readFile(join(root, 'owner-setup-code.txt'), 'utf8')).trim();
  assert.ok(setupCode.length >= 40);
  const registration = await call('/api/auth/register', {
    method: 'POST',
    body: { username: 'parent+one!', password: 'a-long-test-password-2026!@#$%', ownerSetupToken: setupCode }
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.data.user.username, 'parent+one!');
  const login = await call('/api/auth/login', {
    method: 'POST',
    body: { username: 'PARENT+ONE!', password: 'a-long-test-password-2026!@#$%' }
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.username, 'parent+one!');
  await assert.rejects(() => readFile(join(root, 'owner-setup-code.txt'), 'utf8'));
  const token = registration.data.token;
  assert.ok(token);

  const created = await call('/api/children', {
    method: 'POST', token, body: { name: 'Artur' }
  });
  assert.equal(created.status, 201);
  const childId = created.data.child.id;
  assert.equal(created.data.child.name, 'Artur');

  const leoSession = await call('/api/children/' + childId + '/leo-session', {
    method: 'POST', token, body: {}
  });
  assert.equal(leoSession.status, 201);
  assert.match(leoSession.data.token, /^[A-Za-z0-9_-]{40,100}$/);
  assert.ok(leoSession.data.expiresAt > Date.now());
  const verifiedLeoSession = await call('/api/leo-session/verify', {
    method: 'POST', body: { token: leoSession.data.token }
  });
  assert.equal(verifiedLeoSession.status, 200);
  assert.equal(verifiedLeoSession.data.valid, true);
  assert.equal(verifiedLeoSession.data.childId, childId);
  const emptyLeoContext = await call('/api/leo-session/context', { method: 'POST', body: { token: leoSession.data.token } });
  assert.equal(emptyLeoContext.status, 200);
  assert.equal(emptyLeoContext.data.valid, true);
  assert.equal(emptyLeoContext.data.childId, childId);
  assert.deepEqual(emptyLeoContext.data.data, {});
  const rejectedLeoSession = await call('/api/leo-session/verify', {
    method: 'POST', body: { token: 'not-a-valid-session' }
  });
  assert.deepEqual(rejectedLeoSession.data, { valid: false });
  const rejectedLeoContext = await call('/api/leo-session/context', { method: 'POST', body: { token: 'not-a-valid-session' } });
  assert.equal(rejectedLeoContext.status, 401);
  assert.equal(rejectedLeoContext.data.error, 'leo_session_invalid');
  const deniedLeoSession = await call('/api/children/' + childId + '/leo-session', {
    method: 'POST', body: {}
  });
  assert.equal(deniedLeoSession.status, 401);

  const empty = await call('/api/children/' + childId + '/progress', { token });
  assert.equal(empty.status, 200);
  assert.equal(empty.data.revision, 0);
  assert.deepEqual(empty.data.data, {});

  const operationId = 'operation-12345678';
  const data = {
    'psk-xp': '42',
    'psk-english-xp': '15',
    'psk-completed-lessons': '[1,2]',
    'psk-english-stats': '{"words":{},"sessions":2,"lastStudy":"2026-12-17"}'
  };
  const saved = await call('/api/children/' + childId + '/progress', {
    method: 'PUT', token, body: { baseRevision: 0, operationId, data }
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.revision, 1);
  assert.deepEqual(saved.data.data, data);
  const storedLeoContext = await call('/api/leo-session/context', { method: 'POST', body: { token: leoSession.data.token } });
  assert.equal(storedLeoContext.status, 200);
  assert.equal(storedLeoContext.data.revision, 1);
  assert.deepEqual(storedLeoContext.data.data, { 'psk-completed-lessons': '[1,2]' });

  const duplicate = await call('/api/children/' + childId + '/progress', {
    method: 'PUT', token, body: { baseRevision: 0, operationId, data }
  });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.data.duplicate, true);
  assert.equal(duplicate.data.revision, 1);

  const conflict = await call('/api/children/' + childId + '/progress', {
    method: 'PUT', token,
    body: { baseRevision: 0, operationId: 'operation-87654321', data: { 'psk-xp': '43' } }
  });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.data.error, 'revision_conflict');
  assert.equal(conflict.data.revision, 1);

  const unsupported = await call('/api/children/' + childId + '/progress', {
    method: 'PUT', token,
    body: { baseRevision: 1, operationId: 'operation-unsupported', data: { 'psk-leo-access-code-v1': 'nope' } }
  });
  assert.equal(unsupported.status, 400);

  await call('/api/auth/logout', { method: 'POST', token });
  const afterLogout = await call('/api/leo-session/verify', {
    method: 'POST', body: { token: leoSession.data.token }
  });
  assert.deepEqual(afterLogout.data, { valid: false });
  const contextAfterLogout = await call('/api/leo-session/context', {
    method: 'POST', body: { token: leoSession.data.token }
  });
  assert.equal(contextAfterLogout.status, 401);
});

test('one-time invitation links a second parent as guardian with limited permissions', async t => {
  const { call, root } = await fixture(t);
  const setupCode = (await readFile(join(root, 'owner-setup-code.txt'), 'utf8')).trim();
  const first = await call('/api/auth/register', {
    method: 'POST', body: { username: 'owner_parent', password: 'owner-password-long-enough', ownerSetupToken: setupCode }
  });
  const ownerToken = first.data.token;
  const created = await call('/api/children', {
    method: 'POST', token: ownerToken, body: { name: 'Leo' }
  });
  const childId = created.data.child.id;
  const invitation = await call('/api/children/' + childId + '/invitations', {
    method: 'POST', token: ownerToken
  });
  assert.equal(invitation.status, 201);
  assert.ok(invitation.data.token);

  const guardian = await call('/api/auth/register', {
    method: 'POST',
    body: {
      username: 'second_parent',
      password: 'guardian-password-long-enough',
      inviteToken: invitation.data.token
    }
  });
  assert.equal(guardian.status, 201);
  const guardianToken = guardian.data.token;
  const children = await call('/api/children', { token: guardianToken });
  assert.equal(children.status, 200);
  assert.equal(children.data.children.length, 1);
  assert.equal(children.data.children[0].role, 'guardian');

  const rename = await call('/api/children/' + childId, {
    method: 'PATCH', token: guardianToken, body: { name: 'Renamed' }
  });
  assert.equal(rename.status, 403);
  const remove = await call('/api/children/' + childId, {
    method: 'DELETE', token: guardianToken
  });
  assert.equal(remove.status, 403);
});

test('database backup preserves progress in a separate integrity-checked SQLite file', async t => {
  const { service, root } = await fixture(t);
  const childId = 'c0ffee00-0000-4000-8000-000000000001';
  const time = Date.now();
  service.db.prepare('INSERT INTO children(id,name,created_at,updated_at) VALUES(?,?,?,?)')
    .run(childId, 'Test', time, time);
  service.db.prepare('INSERT INTO progress(child_id,revision,data_json,updated_at) VALUES(?,?,?,?)')
    .run(childId, 7, JSON.stringify({ 'psk-xp': '42', 'psk-english-xp': '15' }), time);

  const backup = await service.backupNow();
  assert.equal(backup.integrity, 'ok');
  const names = await readdir(join(root, 'backups'));
  assert.ok(names.length >= 1);
  const copy = new DatabaseSync(backup.file, { readOnly: true });
  try {
    assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    const saved = copy.prepare('SELECT revision,data_json FROM progress WHERE child_id=?').get(childId);
    assert.equal(saved.revision, 7);
    assert.deepEqual(JSON.parse(saved.data_json), { 'psk-xp': '42', 'psk-english-xp': '15' });
  } finally {
    copy.close();
  }

  // Restore drill: copy the closed snapshot to a new database path, open it,
  // and verify both SQLite integrity and the expected application record.
  const restoredFile = join(root, 'restore-drill.sqlite');
  await copyFile(backup.file, restoredFile);
  const restored = new DatabaseSync(restoredFile);
  try {
    assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    const recovered = restored.prepare('SELECT revision,data_json FROM progress WHERE child_id=?').get(childId);
    assert.equal(recovered.revision, 7);
    assert.deepEqual(JSON.parse(recovered.data_json), { 'psk-xp': '42', 'psk-english-xp': '15' });
  } finally {
    restored.close();
  }
});


test('graceful shutdown requires the private secret and verifies a fresh backup first', async t => {
  const { service, call, root } = await fixture(t);
  const denied = await call('/admin/shutdown', { method: 'POST', secret: 'wrong-secret' });
  assert.equal(denied.status, 401);

  const health = await call('/health');
  assert.equal(health.status, 200);

  const shutdown = await call('/admin/shutdown', { method: 'POST' });
  assert.equal(shutdown.status, 202);
  assert.equal(shutdown.data.ok, true);
  assert.equal(shutdown.data.backupIntegrity, 'ok');

  await service.close();
  const names = await readdir(join(root, 'backups'));
  assert.ok(names.length >= 2, 'startup and shutdown backups should both be retained');
});

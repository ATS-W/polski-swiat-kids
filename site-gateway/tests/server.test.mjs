import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createSiteGateway } from '../server.mjs';
const CODE = 'family-code-for-tests-that-is-at-least-32-bytes-long';
async function start(server) {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return 'http://127.0.0.1:' + server.address().port;
}
async function fixture(t, options = {}) {
  const upstream = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('upstream:' + req.url + ';cookie=' + (req.headers.cookie || '')); });
  const upstreamUrl = await start(upstream);
  const gateway = await createSiteGateway({ accessCode: CODE, upstream: upstreamUrl, ...options });
  const base = await start(gateway.server);
  t.after(async () => { await gateway.close(); await new Promise(resolve => upstream.close(resolve)); });
  return { base };
}
const formHeaders = base => ({ Origin: base, 'X-Forwarded-Proto': 'http', 'Content-Type': 'application/x-www-form-urlencoded' });
test('gateway fails closed when the family access code is missing or weak', async () => {
  await assert.rejects(() => createSiteGateway({ accessCode: '' }), /missing or too short/);
  await assert.rejects(() => createSiteGateway({ accessCode: 'short' }), /missing or too short/);
});
test('gateway refuses non-loopback listen addresses', async () => {
  const gateway = await createSiteGateway({ accessCode: CODE });
  await assert.rejects(() => gateway.listen(0, '0.0.0.0'), /loopback address only/);
  await assert.rejects(() => gateway.listen(0, '::'), /loopback address only/);
});
test('unauthenticated visitors receive the family gate instead of the application', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/polski-swiat-kids/');
  const body = await response.text();
  assert.equal(response.status, 401);
  assert.match(body, /семейный код доступа/i);
  assert.doesNotMatch(body, /upstream:/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
test('invalid family code does not issue a cookie', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/polski-swiat-kids/__site-access/login', {
    method: 'POST', headers: formHeaders(base), body: 'code=incorrect'
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
});
test('valid family code issues a signed HttpOnly Secure SameSite cookie', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/polski-swiat-kids/__site-access/login', {
    method: 'POST', headers: { ...formHeaders(base), Origin: base.replace(/^http:/, 'https:'), 'X-Forwarded-Proto': 'https' },
    body: 'code=' + encodeURIComponent(CODE), redirect: 'manual'
  });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/polski-swiat-kids/');
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Path=\/polski-swiat-kids\//i);
});
test('valid cookie allows the application request', async t => {
  const { base } = await fixture(t);
  const login = await fetch(base + '/polski-swiat-kids/__site-access/login', {
    method: 'POST', headers: formHeaders(base), body: 'code=' + encodeURIComponent(CODE), redirect: 'manual'
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const response = await fetch(base + '/polski-swiat-kids/assets/app.js', { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'upstream:/polski-swiat-kids/assets/app.js;cookie=');
});
test('tampered access tickets are rejected', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/polski-swiat-kids/', { headers: { Cookie: 'psk_family_access=invalid.ticket' } });
  assert.equal(response.status, 401);
});
test('cross-origin login attempts are rejected', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/polski-swiat-kids/__site-access/login', {
    method: 'POST', headers: { ...formHeaders(base), Origin: 'https://attacker.example' }, body: 'code=' + encodeURIComponent(CODE)
  });
  assert.equal(response.status, 403);
});
test('paths outside the application base path are not proxied', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/robots.txt');
  assert.equal(response.status, 404);
});
test('encoded traversal cannot escape the application base path', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/polski-swiat-kids/%2e%2e/private.txt');
  assert.equal(response.status, 404);
});
test('failed login attempts are rate limited', async t => {
  const { base } = await fixture(t, { loginLimit: 2 });
  for (let i = 0; i < 2; i++) {
    const response = await fetch(base + '/polski-swiat-kids/__site-access/login', {
      method: 'POST', headers: formHeaders(base), body: 'code=wrong'
    });
    assert.equal(response.status, 401);
  }
  const blocked = await fetch(base + '/polski-swiat-kids/__site-access/login', {
    method: 'POST', headers: formHeaders(base), body: 'code=wrong'
  });
  assert.equal(blocked.status, 429);
});

test('family access cookie expires after its bounded lifetime', async t => {
  let clock = Date.now();
  const { base } = await fixture(t, { now: () => clock });
  const login = await fetch(base + '/polski-swiat-kids/__site-access/login', {
    method: 'POST', headers: formHeaders(base), body: 'code=' + encodeURIComponent(CODE), redirect: 'manual'
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  clock += 31 * 24 * 60 * 60 * 1000;
  const response = await fetch(base + '/polski-swiat-kids/', { headers: { Cookie: cookie } });
  assert.equal(response.status, 401);
});

test('gateway rejects non-authentication write methods instead of proxying them', async t => {
  const { base } = await fixture(t);
  const response = await fetch(base + '/polski-swiat-kids/api/anything', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET, HEAD');
});

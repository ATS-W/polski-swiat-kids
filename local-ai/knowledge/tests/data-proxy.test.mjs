import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDataProxy } from '../../data-proxy.mjs';

async function startServer(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return {
    server,
    url: 'http://127.0.0.1:' + address.port,
    close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  };
}

test('data proxy authenticates the Worker and never forwards browser-supplied proxy secrets', async t => {
  let upstreamRequest = null;
  const upstream = await startServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    upstreamRequest = {
      method: req.method,
      url: req.url,
      authorization: req.headers.authorization,
      proxySecret: req.headers['x-data-proxy-secret'],
      workerSecret: req.headers['x-worker-secret'],
      body: Buffer.concat(chunks).toString('utf8')
    };
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
  t.after(() => upstream.close());

  const proxyHandler = createDataProxy({
    workerSecret: 'worker-only-secret',
    dataProxySecret: 'server-only-secret',
    dataApiUrl: upstream.url
  });
  const proxy = await startServer((req, res) => void proxyHandler(req, res));
  t.after(() => proxy.close());

  const denied = await fetch(proxy.url + '/api/data/auth/me', {
    headers: { 'X-Worker-Secret': 'wrong' }
  });
  assert.equal(denied.status, 401);
  assert.equal(upstreamRequest, null);

  const response = await fetch(proxy.url + '/api/data/auth/login', {
    method: 'POST',
    headers: {
      'X-Worker-Secret': 'worker-only-secret',
      Authorization: 'Bearer parent-session-token',
      'Content-Type': 'application/json',
      'X-Data-Proxy-Secret': 'attacker-value'
    },
    body: JSON.stringify({ username: 'parent_one', password: 'not-a-real-password' })
  });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(upstreamRequest.method, 'POST');
  assert.equal(upstreamRequest.url, '/api/auth/login');
  assert.equal(upstreamRequest.authorization, 'Bearer parent-session-token');
  assert.equal(upstreamRequest.proxySecret, 'server-only-secret');
  assert.equal(upstreamRequest.workerSecret, undefined);
  assert.match(upstreamRequest.body, /parent_one/);
});

test('data proxy only permits the data API route and supported methods', async t => {
  const proxyHandler = createDataProxy({
    workerSecret: 'worker-secret',
    dataProxySecret: 'data-secret',
    fetchImpl: async () => { throw new Error('upstream should not be called'); }
  });
  const proxy = await startServer((req, res) => void proxyHandler(req, res));
  t.after(() => proxy.close());

  const unsupportedPath = await fetch(proxy.url + '/api/data/admin/export', {
    headers: { 'X-Worker-Secret': 'worker-secret' }
  });
  assert.equal(unsupportedPath.status, 404);

  const unsupportedMethod = await fetch(proxy.url + '/api/data/auth/login', {
    method: 'DELETE',
    headers: { 'X-Worker-Secret': 'worker-secret' }
  });
  assert.equal(unsupportedMethod.status, 404);

  const invalidChildId = await fetch(proxy.url + '/api/data/children/not-a-uuid/progress', {
    headers: { 'X-Worker-Secret': 'worker-secret' }
  });
  assert.equal(invalidChildId.status, 404);
});

test('data proxy fails closed when the data proxy secret is not configured', async t => {
  const proxyHandler = createDataProxy({
    workerSecret: 'worker-secret',
    dataProxySecret: '',
    fetchImpl: async () => { throw new Error('upstream should not be called'); }
  });
  const proxy = await startServer((req, res) => void proxyHandler(req, res));
  t.after(() => proxy.close());

  const response = await fetch(proxy.url + '/api/data/auth/me', {
    headers: { 'X-Worker-Secret': 'worker-secret' }
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'data_proxy_secret_not_configured');
});

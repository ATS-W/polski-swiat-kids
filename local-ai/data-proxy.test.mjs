import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createDataProxy } from './data-proxy.mjs';

const childId = '123e4567-e89b-42d3-a456-426614174000';

function request(path, body = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.url = '/api/data' + path;
  req.method = 'POST';
  req.headers = {
    'x-worker-secret': 'worker-secret',
    'content-type': 'application/json'
  };
  return req;
}

function responseCapture() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(body) { this.body = String(body || ''); }
  };
}

test('proxies authenticated child Leo session issuance to the SQLite data API', async () => {
  let captured;
  const proxy = createDataProxy({
    workerSecret: 'worker-secret',
    dataProxySecret: 'data-proxy-secret',
    dataApiUrl: 'http://127.0.0.1:8789',
    fetchImpl: async (url, init) => {
      captured = { url: String(url), init };
      return new Response('{"token":"scoped-token"}', { status: 201 });
    }
  });
  const res = responseCapture();
  await proxy(request('/children/' + childId + '/leo-session'), res);
  assert.equal(res.status, 201);
  assert.equal(captured.url, 'http://127.0.0.1:8789/api/children/' + childId + '/leo-session');
  assert.equal(captured.init.headers['X-Data-Proxy-Secret'], 'data-proxy-secret');
});

test('proxies Worker-only child Leo session verification to the SQLite data API', async () => {
  let captured;
  const proxy = createDataProxy({
    workerSecret: 'worker-secret',
    dataProxySecret: 'data-proxy-secret',
    dataApiUrl: 'http://127.0.0.1:8789',
    fetchImpl: async (url, init) => {
      captured = { url: String(url), init };
      return new Response('{"valid":true}', { status: 200 });
    }
  });
  const res = responseCapture();
  await proxy(request('/leo-session/verify', { token: 'a'.repeat(43) }), res);
  assert.equal(res.status, 200);
  assert.equal(captured.url, 'http://127.0.0.1:8789/api/leo-session/verify');
  assert.equal(captured.init.headers['X-Data-Proxy-Secret'], 'data-proxy-secret');
});

test('proxies child-scoped Leo learning context to the SQLite data API', async () => {
  let captured;
  const proxy = createDataProxy({
    workerSecret: 'worker-secret', dataProxySecret: 'data-proxy-secret', dataApiUrl: 'http://127.0.0.1:8789',
    fetchImpl: async (url, init) => { captured = { url: String(url), init }; return new Response('{"valid":true,"revision":0,"data":{}}', { status: 200 }); }
  });
  const res = responseCapture();
  await proxy(request('/leo-session/context', { token: 'a'.repeat(43) }), res);
  assert.equal(res.status, 200);
  assert.equal(captured.url, 'http://127.0.0.1:8789/api/leo-session/context');
  assert.equal(captured.init.headers['X-Data-Proxy-Secret'], 'data-proxy-secret');
});

test('rejects a request without the Worker secret before reaching SQLite', async () => {
  let calls = 0;
  const proxy = createDataProxy({
    workerSecret: 'worker-secret',
    dataProxySecret: 'data-proxy-secret',
    fetchImpl: async () => { calls++; throw new Error('must not fetch'); }
  });
  const req = request('/leo-session/verify');
  req.headers['x-worker-secret'] = 'wrong-secret';
  const res = responseCapture();
  await proxy(req, res);
  assert.equal(res.status, 401);
  assert.equal(calls, 0);
});

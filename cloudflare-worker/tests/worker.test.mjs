import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const origin = 'https://family-site-example.trycloudflare.com';
const env = {
  LOCAL_AI_ORIGIN: 'https://local-ai.example',
  SITE_ORIGIN: origin,
  LOCAL_AI_SECRET: 'worker-shared-secret',
  CHILD_ACCESS_CODE: 'parent-configured-test-code'
};

test('parent data login is proxied without the child access code', async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init };
    return new Response('{"token":"test-session"}', {
      status: 201,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try {
    const request = new Request('https://worker.example/api/data/auth/login', {
      method: 'POST',
      headers: {
        Origin: origin,
        Authorization: 'Bearer should-not-be-needed-for-login',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ username: 'parent_one', password: 'not-a-real-password' })
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { token: 'test-session' });
    assert.equal(captured.url, 'https://local-ai.example/api/data/auth/login');
    assert.equal(captured.init.method, 'POST');
    assert.equal(captured.init.headers['X-Worker-Secret'], env.LOCAL_AI_SECRET);
    assert.equal(captured.init.headers.Authorization, 'Bearer should-not-be-needed-for-login');
    assert.equal(captured.init.headers['X-Data-Proxy-Secret'], undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('data API CORS preflight permits authenticated cross-origin sync methods', async () => {
  const request = new Request('https://worker.example/api/data/children/example/progress', {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'PUT',
      'Access-Control-Request-Headers': 'authorization,content-type'
    }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /GET/);
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /POST/);
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /PUT/);
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /PATCH/);
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /DELETE/);
  assert.match(response.headers.get('Access-Control-Allow-Headers'), /Authorization/i);
  assert.match(response.headers.get('Access-Control-Allow-Headers'), /Content-Type/i);
});

test('only the configured Cloudflare Quick Tunnel origin is accepted for sync preflight', async () => {
  const tunnelOrigin = origin;
  const request = new Request('https://worker.example/api/data/auth/register', {
    method: 'OPTIONS',
    headers: {
      Origin: tunnelOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type'
    }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), tunnelOrigin);
  const otherTunnel = new Request('https://worker.example/api/data/auth/register', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://another-random-tunnel.trycloudflare.com',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type'
    }
  });
  assert.equal((await worker.fetch(otherTunnel, env)).status, 403);
});

test('local Vite preview on the IPv4 loopback address is accepted for parent account CORS', async () => {
  for (const localOrigin of ['http://127.0.0.1:4173', 'http://127.0.0.1:5173']) {
    const request = new Request('https://worker.example/api/data/auth/register', {
      method: 'OPTIONS',
      headers: {
        Origin: localOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type'
      }
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 204, localOrigin);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), localOrigin);
  }
});

test('gateway rejects missing site origin configuration for production browser requests', async () => {
  const unconfigured = { ...env, SITE_ORIGIN: '' };
  const request = new Request('https://worker.example/api/data/auth/me', {
    headers: { Origin: origin }
  });
  assert.equal((await worker.fetch(request, unconfigured)).status, 403);
});

test('data API gateway rejects unapproved browser origins', async () => {
  const request = new Request('https://worker.example/api/data/auth/me', {
    headers: { Origin: 'https://untrusted.example' }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 403);
});

test('data API gateway rejects lookalike Quick Tunnel origins', async () => {
  const request = new Request('https://worker.example/api/data/auth/me', {
    headers: { Origin: 'https://msgid-applicant-provisions-looked.trycloudflare.com.attacker.example' }
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 403);
});

test('data API gateway rejects oversized payloads before contacting the local server', async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error('must not call upstream'); };
  try {
    const request = new Request('https://worker.example/api/data/auth/register', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: 'x'.repeat(256 * 1024 + 1)
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 413);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('failed child access attempts are rate-limited independently', async () => {
  const ip = '198.51.100.77';
  for (let attempt = 0; attempt < 5; attempt++) {
    const request = new Request('https://worker.example/api/connect', {
      method: 'POST',
      headers: { Origin: origin, 'CF-Connecting-IP': ip, 'X-Child-Code': 'wrong-code' }
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 401);
  }
  const blocked = await worker.fetch(new Request('https://worker.example/api/connect', {
    method: 'POST',
    headers: { Origin: origin, 'CF-Connecting-IP': ip, 'X-Child-Code': 'wrong-code' }
  }), env);
  assert.equal(blocked.status, 429);
});

test('connect health probe refuses a configured model that is not installed', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({
    ok: true, modelConfigured: true, modelAvailable: false, ollamaAvailable: true
  });
  try {
    const request = new Request('https://worker.example/api/connect', {
      method: 'POST',
      headers: {
        Origin: origin,
        'CF-Connecting-IP': '198.51.100.81',
        'X-Child-Code': env.CHILD_ACCESS_CODE
      }
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: 'Сервер Лео доступен не полностью. Проверь модель и локальный AI-сервер.'
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('connect health probe authenticates to the local API with the worker secret', async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, init) => {
    captured = { url: String(url), init };
    return Response.json({ ok: true, modelConfigured: true, modelAvailable: true, ollamaAvailable: true });
  };
  try {
    const request = new Request('https://worker.example/api/connect', {
      method: 'POST',
      headers: {
        Origin: origin,
        'CF-Connecting-IP': '198.51.100.78',
        'X-Child-Code': env.CHILD_ACCESS_CODE
      }
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { connected: true });
    assert.equal(captured.url, 'https://local-ai.example/health');
    assert.equal(captured.init.headers['X-Worker-Secret'], env.LOCAL_AI_SECRET);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('gateway rejects a weakly configured child access code before authentication', async () => {
  const weakEnv = { ...env, CHILD_ACCESS_CODE: '1234' };
  const request = new Request('https://worker.example/api/connect', {
    method: 'POST',
    headers: {
      Origin: origin,
      'CF-Connecting-IP': '198.51.100.79',
      'X-Child-Code': '1234'
    }
  });
  const response = await worker.fetch(request, weakEnv);
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /at least 16 characters/);
});

test('scoped child session is verified through the authenticated local data proxy before tutor access', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/api/data/leo-session/verify')) {
      return Response.json({ valid: true, childId: '123e4567-e89b-42d3-a456-426614174000' });
    }
    return Response.json({ schemaVersion: 2, message: 'Cześć!', suggestedAction: null });
  };
  try {
    const request = new Request('https://worker.example/api/tutor', {
      method: 'POST',
      headers: {
        Origin: origin,
        'CF-Connecting-IP': '198.51.100.91',
        'X-Child-Code': 'a'.repeat(43),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ schemaVersion: 2, messages: [{ role: 'user', content: 'Cześć' }] })
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, 'https://local-ai.example/api/data/leo-session/verify');
    assert.equal(calls[0].init.headers['X-Worker-Secret'], env.LOCAL_AI_SECRET);
    assert.equal(calls[1].url, 'https://local-ai.example/api/tutor');
    assert.equal(calls[1].init.headers['X-Child-Code'], 'a'.repeat(43));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Worker-only Leo session verification and context endpoints are not exposed to browsers', async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error('must not fetch'); };
  try {
    for (const pathname of ['/api/data/leo-session/verify', '/api/data/leo-session/context']) {
      const request = new Request('https://worker.example' + pathname, {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'a'.repeat(43) })
      });
      const response = await worker.fetch(request, env);
      assert.equal(response.status, 404, pathname);
    }
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const gateway = await readFile(new URL('../cloudflare-worker/src/index.js', import.meta.url), 'utf8');
const { default: gatewayWorker } = await import('../cloudflare-worker/src/index.js');

test('Leo access code is no longer requested with a browser prompt', () => {
  assert.match(app, /const LEO_ACCESS_CODE_KEY='psk-leo-access-code-v1'/);
  assert.match(app, /function leoAccessCode\(\)\{let code=window\.localStorage\.getItem\(LEO_ACCESS_CODE_KEY\)\|\|'';if\(!code\)\{code=sessionStorage\.getItem\('psk-leo-access-code'\)\|\|'';if\(code\)window\.localStorage\.setItem\(LEO_ACCESS_CODE_KEY,code\);\}return code;\}/);
  assert.doesNotMatch(app, /window\.prompt\(s\.lang==='ru'\?'Введите код доступа Лео/);
});

test('Parents section contains a dedicated Leo connection code control', () => {
  assert.match(app, /function leoConnectionSettingsPanel\(\)/);
  assert.match(app, /id="leo-connection-code"/);
  assert.match(app, /data-leo-connection-save/);
  assert.match(app, /data-leo-connection-clear/);
  assert.match(app, /leoConnectionSettingsPanel\(\)/);
});

test('Leo connection code requires a 16-character family access code', () => {
  assert.match(app, /id="leo-connection-code" type="password" minlength="16" maxlength="128"/);
  assert.match(app, /if\(code\.length<16\|\|code\.length>128\)/);
  assert.match(app, /Код должен содержать от 16 до 128 символов\./);
});

test('Leo connection code is verified before it is saved', () => {
  assert.match(app, /await requestLeoConnection\(code\);window\.localStorage\.setItem\(LEO_ACCESS_CODE_KEY,code\)/);
  assert.match(app, /data-leo-connection-clear/);
});

test('saved Leo connection is checked automatically when the app starts', () => {
  assert.match(app, /async function autoConnectLeo\(\)/);
  assert.match(app, /void autoConnectLeo\(\);/);
  assert.match(app, /fetch\(apiBase\+'\/api\/connect'/);
});

test('gateway authenticates the connection check and probes the local AI health endpoint', () => {
  assert.match(gateway, /\['\/api\/tutor', '\/api\/connect'\]/);
  assert.match(gateway, /X-Child-Code/);
  assert.match(gateway, /pathname === '\/api\/connect'/);
  assert.match(gateway, /env\.LOCAL_AI_ORIGIN\.replace/);
  assert.match(gateway, /health\.modelConfigured/);
  assert.match(gateway, /health\.modelAvailable/);
  assert.match(gateway, /health\.ollamaAvailable/);
});

test('connection endpoint rejects an incorrect family code', async () => {
  const request = new Request('https://leo.example/api/connect', {
    method: 'POST',
    headers: { Origin: 'https://ats-w.github.io', 'X-Child-Code': 'wrong-code' }
  });
  const response = await gatewayWorker.fetch(request, {
    CHILD_ACCESS_CODE: 'correct-family-code',
    LOCAL_AI_SECRET: 'test-secret',
    LOCAL_AI_ORIGIN: 'https://local-ai.example'
  });
  assert.equal(response.status, 401);
});

test('connection endpoint confirms the local model is ready without exposing secrets', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
    return Response.json({ ok: true, modelConfigured: true, modelAvailable: true, ollamaAvailable: true });
  };
  try {
    const request = new Request('https://leo.example/api/connect', {
      method: 'POST',
      headers: { Origin: 'https://ats-w.github.io', 'X-Child-Code': 'correct-family-code' }
    });
    const response = await gatewayWorker.fetch(request, {
      CHILD_ACCESS_CODE: 'correct-family-code',
      LOCAL_AI_SECRET: 'test-secret',
      LOCAL_AI_ORIGIN: 'https://local-ai.example/'
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { connected: true });
    assert.equal(requestedUrl, 'https://local-ai.example/health');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('connection endpoint reports unavailable when the local model is not ready', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, modelConfigured: true, ollamaAvailable: false });
  try {
    const request = new Request('https://leo.example/api/connect', {
      method: 'POST',
      headers: { Origin: 'https://ats-w.github.io', 'X-Child-Code': 'correct-family-code' }
    });
    const response = await gatewayWorker.fetch(request, {
      CHILD_ACCESS_CODE: 'correct-family-code',
      LOCAL_AI_SECRET: 'test-secret',
      LOCAL_AI_ORIGIN: 'https://local-ai.example'
    });
    assert.equal(response.status, 503);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

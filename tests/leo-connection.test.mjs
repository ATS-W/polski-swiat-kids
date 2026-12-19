import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const parentAccount = await readFile(new URL('../src/parent-account.js', import.meta.url), 'utf8');
const dataSync = await readFile(new URL('../src/data-sync.js', import.meta.url), 'utf8');
const gateway = await readFile(new URL('../cloudflare-worker/src/index.js', import.meta.url), 'utf8');
const { default: gatewayWorker } = await import('../cloudflare-worker/src/index.js');

test('Leo does not require the family access PIN to be entered in the browser', () => {
  assert.match(app, /const LEO_SESSION_KEY='psk-leo-child-session-v1'/);
  assert.match(app, /async function ensureLeoAccessCode\(\)/);
  assert.match(app, /sessionStorage\.setItem\(LEO_SESSION_KEY,session\.token\)/);
  assert.doesNotMatch(app, /id="leo-connection-code"/);
  assert.doesNotMatch(app, /data-leo-connection-save/);
  assert.doesNotMatch(app, /window\.prompt\(s\.lang==='ru'\?'Введите код доступа Лео/);
});

test('parent login automatically links or creates the active child server profile', () => {
  assert.match(parentAccount, /client\.createChild\(profile\.name\)/);
  assert.match(parentAccount, /ensureRemoteChildProfile/);
  assert.match(parentAccount, /saveRemoteChildMapping\(profile\.id, child\.id\)/);
  assert.match(parentAccount, /psk:leo-session-refresh/);
});

test('Leo session issuance requires the authenticated parent data client and a mapped child', () => {
  assert.match(dataSync, /async createLeoSession\(id\)/);
  assert.match(dataSync, /\/leo-session/);
  assert.match(app, /readRemoteChildMappings\(\)\[profile\.id\]/);
  assert.match(app, /await client\.createLeoSession\(remoteId\)/);
  assert.match(app, /sessionStorage\.setItem\(LEO_SESSION_EXPIRY_KEY/);
  assert.match(app, /const LEO_SESSION_CHILD_KEY='psk-leo-child-session-child-v1'/);
  assert.match(app, /cachedChild===remoteId/);
  assert.match(app, /sessionStorage\.setItem\(LEO_SESSION_CHILD_KEY,remoteId\)/);
  assert.match(app, /clearLeoChildSession\(\)/);
});

test('saved child session is refreshed automatically when the app starts or parent linking completes', () => {
  assert.match(app, /async function autoConnectLeo\(\)/);
  assert.match(app, /void autoConnectLeo\(\);/);
  assert.match(app, /psk:leo-session-refresh/);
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
    SITE_ORIGIN: 'https://ats-w.github.io',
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
      SITE_ORIGIN: 'https://ats-w.github.io',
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
      SITE_ORIGIN: 'https://ats-w.github.io',
      CHILD_ACCESS_CODE: 'correct-family-code',
      LOCAL_AI_SECRET: 'test-secret',
      LOCAL_AI_ORIGIN: 'https://local-ai.example'
    });
    assert.equal(response.status, 503);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

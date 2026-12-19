import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';

const sharedSecret = 'test-worker-secret-for-health';
let child;
let baseUrl;

async function freePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => probe.listen(0, '127.0.0.1', resolve).once('error', reject));
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return port;
}

before(async () => {
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['local-ai/server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      AI_PROXY_SECRET: sharedSecret,
      OLLAMA_MODEL: 'test-model',
      OLLAMA_URL: 'http://127.0.0.1:11434'
    },
    stdio: 'ignore'
  });

  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch(baseUrl + '/health', { signal: AbortSignal.timeout(300) });
      if (response.status === 401) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error('Local AI test server did not start');
});

after(async () => {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    once(child, 'exit'),
    new Promise(resolve => setTimeout(resolve, 2000))
  ]);
});

test('health endpoint rejects requests without the Worker secret', async () => {
  const response = await fetch(baseUrl + '/health');
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Unauthorized' });
});

test('health endpoint rejects an incorrect Worker secret', async () => {
  const response = await fetch(baseUrl + '/health', {
    headers: { 'X-Worker-Secret': 'incorrect-secret' }
  });
  assert.equal(response.status, 401);
});

test('health endpoint responds only after authenticating the Worker', async () => {
  const response = await fetch(baseUrl + '/health', {
    headers: { 'X-Worker-Secret': sharedSecret },
    signal: AbortSignal.timeout(4000)
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, 'polski-swiat-kids-local-ai');
});

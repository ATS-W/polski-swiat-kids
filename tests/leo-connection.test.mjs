import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const gateway = await readFile(new URL('../cloudflare-worker/src/index.js', import.meta.url), 'utf8');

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
  assert.match(gateway, /health\.ollamaAvailable/);
});

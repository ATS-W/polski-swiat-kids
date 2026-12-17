import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('production gateway deploy config targets the parent-data Worker entrypoint', async () => {
  const config = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.match(config, /^name = "leo-ai-gateway"$/m);
  assert.match(config, /^main = "src\/index\.js"$/m);
  assert.match(config, /^keep_vars = true$/m);
  assert.doesNotMatch(config, /^\[vars\]/m);
});

test('legacy tutor Worker config is not the production data gateway target', async () => {
  const legacy = await readFile(new URL('../../worker/wrangler.toml', import.meta.url), 'utf8');
  assert.match(legacy, /^name = "polski-swiat-kids-ai"$/m);
  assert.doesNotMatch(legacy, /leo-ai-gateway/);
});

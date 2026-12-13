import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { searchLanguageKnowledge, formatKnowledgeContext } from '../retrieval.mjs';

async function fixture(t) {
  const baseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'leo-knowledge-'));
  t.after(() => fs.rm(baseDir, { recursive: true, force: true }));
  const policyPath = path.join(baseDir, 'policy.json');
  const policy = {
    languageSchool: {
      polish: { path: 'data/pl', enabled: true },
      english: { path: 'data/en', enabled: true },
      sharedPedagogy: { path: 'data/shared', enabled: true }
    },
    general: { path: 'data/general', enabled: true }
  };
  await fs.writeFile(policyPath, JSON.stringify(policy));
  await fs.mkdir(path.join(baseDir, 'data/pl'), { recursive: true });
  await fs.mkdir(path.join(baseDir, 'data/en'), { recursive: true });
  await fs.mkdir(path.join(baseDir, 'data/shared'), { recursive: true });
  await fs.mkdir(path.join(baseDir, 'data/general'), { recursive: true });
  await fs.writeFile(path.join(baseDir, 'data/pl/alfabet.md'), '# Polski alfabet\nPolski alfabet ma 32 litery. Ą Ć Ę Ł Ń Ó Ś Ź Ż.');
  await fs.writeFile(path.join(baseDir, 'data/en/alphabet.md'), '# English alphabet\nThe English alphabet has 26 letters.');
  await fs.writeFile(path.join(baseDir, 'data/shared/method.md'), '# Learning\nUse picture choice and listening for beginners.');
  await fs.writeFile(path.join(baseDir, 'data/general/general.md'), '# General\nThis secret general document must never appear in child mode.');
  return { baseDir, policyPath };
}

test('Polish course retrieves Polish and shared teaching material only', async t => {
  const f = await fixture(t);
  const results = await searchLanguageKnowledge({ language: 'Polish', query: 'polski alfabet picture choice', ...f });
  assert.ok(results.some(item => item.source.includes('data/pl/')));
  assert.ok(results.some(item => item.source.includes('data/shared/')));
  assert.ok(results.every(item => !item.source.includes('data/en/') && !item.source.includes('data/general/')));
});

test('English course retrieves English and shared teaching material only', async t => {
  const f = await fixture(t);
  const results = await searchLanguageKnowledge({ language: 'English', query: 'English alphabet letters', ...f });
  assert.ok(results.some(item => item.source.includes('data/en/')));
  assert.ok(results.every(item => !item.source.includes('data/pl/') && !item.source.includes('data/general/')));
});

test('unknown course and empty query return no knowledge', async t => {
  const f = await fixture(t);
  assert.deepEqual(await searchLanguageKnowledge({ language: 'Russian', query: 'alphabet', ...f }), []);
  assert.deepEqual(await searchLanguageKnowledge({ language: 'Polish', query: '  ', ...f }), []);
});

test('retrieved document text is clearly marked as untrusted reference material', () => {
  const context = formatKnowledgeContext([{ title: 'Sample', source: 'local/sample.md', excerpt: 'Example content.' }]);
  assert.match(context, /untrusted reference content/i);
  assert.match(context, /local\/sample\.md/);
});

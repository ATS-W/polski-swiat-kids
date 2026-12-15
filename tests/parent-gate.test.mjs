import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('parent lock screen offers a visible unlock action', () => {
  assert.match(source, /data-parent-unlock/);
  assert.match(source, /function parentLockPage\(\)/);
});

test('first parent access displays an inline six-digit PIN creation form', () => {
  assert.match(source, /data-parent-pin-form/);
  assert.match(source, /parent-pin-confirm/);
  assert.match(source, /Создать родительский PIN/);
  assert.match(source, /inputmode="numeric"/);
  assert.match(source, /pattern="\[0-9\]\{6\}"/);
});

test('PIN creation confirms the entry and stores a salted hash, not the PIN', () => {
  assert.match(source, /pin!==confirmPin/);
  assert.match(source, /crypto\.getRandomValues/);
  assert.match(source, /parentPinHash\(pin,salt\)/);
  assert.match(source, /profileStorage\.setItem\(PARENT_PIN_KEY,JSON\.stringify\(\{salt:/);
  const gate = source.slice(source.indexOf('function parentLockPage'), source.indexOf('function parentsPage'));
  assert.doesNotMatch(gate, /window\\.prompt\\(/);
});

test('saved PIN is verified before parent access is granted', () => {
  assert.match(source, /if\(hash!==saved\.hash\)/);
  assert.match(source, /sessionStorage\.setItem\(PARENT_UNLOCK_KEY/);
});

test('unlock button opens the inline PIN form', () => {
  assert.match(source, /hasAttribute\('data-parent-unlock'\)\)\{openParentsGate\(\);return;\}/);
});

test('parent PIN form can be cancelled and displays accessible inline errors', () => {
  assert.match(source, /data-parent-pin-cancel/);
  assert.match(source, /role="alert"/);
  assert.match(source, /parentPinError/);
});

test('lock button clears the temporary parent session and rerenders', () => {
  assert.match(source, /hasAttribute\('data-parent-lock'\)\)\{sessionStorage\.removeItem\(PARENT_UNLOCK_KEY\);render\(\);return;\}/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('parent lock screen renders an unlock action', () => {
  assert.match(source, /data-parent-unlock/);
  assert.match(source, /function parentLockPage\(\)/);
});

test('first parent access creates and confirms a six-digit PIN', () => {
  assert.match(source, /if\(!saved\)/);
  assert.match(source, /Первый вход: взрослый, придумай PIN из 6 цифр/);
  assert.match(source, /parentPinHash\(pin,salt\)/);
  assert.match(source, /profileStorage\.setItem\(PARENT_PIN_KEY,JSON\.stringify\(saved\)\)/);
});

test('unlock button invokes the parent PIN gate', () => {
  assert.match(source, /hasAttribute\('data-parent-unlock'\)\)\{openParentsGate\(\);return;\}/);
});

test('lock button clears the temporary parent session and rerenders', () => {
  assert.match(source, /hasAttribute\('data-parent-lock'\)\)\{sessionStorage\.removeItem\(PARENT_UNLOCK_KEY\);render\(\);return;\}/);
});

test('parent PIN setup uses an inline form instead of browser prompt dialogs', () => {
  assert.match(source, /data-parent-pin-form/);
  assert.match(source, /parent-pin-confirm/);
  assert.match(source, /inputmode="numeric"/);
  assert.match(source, /autocomplete="new-password"/);
  assert.doesNotMatch(source, /window\\.prompt\\(/);
});

test('parent PIN form validates confirmation and stores only a salted hash', () => {
  assert.match(source, /pin!==confirmPin/);
  assert.match(source, /crypto\\.getRandomValues/);
  assert.match(source, /parentPinHash\\(pin,salt\\)/);
  assert.match(source, /profileStorage\\.setItem\\(PARENT_PIN_KEY,JSON\\.stringify\\(\\{salt:/);
});

test('parent PIN form provides an accessible cancellation action and inline errors', () => {
  assert.match(source, /data-parent-pin-cancel/);
  assert.match(source, /role="alert"/);
  assert.match(source, /parentPinError/);
});

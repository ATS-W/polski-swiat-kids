import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReply, fallbackReply, qualityRetryPrompt } from '../quality-control.mjs';

test('Leo can explain an English lesson in Russian without changing English vocabulary', () => {
  const result = validateReply({
    reply: 'Яблоко по-английски — apple. Повтори слово: apple.',
    language: 'English',
    responseLanguage: 'ru',
    userMessage: 'What is apple?'
  });
  assert.equal(result.ok, true);
});

test('Leo can explain a Polish lesson in English while preserving Polish examples', () => {
  const result = validateReply({
    reply: 'The Polish word is „kot”. Listen and repeat: kot.',
    language: 'Polish',
    responseLanguage: 'en',
    userMessage: 'What does kot mean?'
  });
  assert.equal(result.ok, true);
});

test('quality retry prompt distinguishes course and explanation languages', () => {
  const prompt = qualityRetryPrompt([{ code: 'too-long', detail: 'Too long.' }], 'English', 'Help me', 'ru');
  assert.match(prompt, /Target course language: English/);
  assert.match(prompt, /Explanation language: ru/);
});

test('fallback uses the selected explanation language', () => {
  assert.match(fallbackReply({ language: 'English', responseLanguage: 'pl', userMessage: 'help' }), /Spróbujmy/);
  assert.match(fallbackReply({ language: 'Polish', responseLanguage: 'en', userMessage: 'help' }), /Let’s try/);
  assert.doesNotMatch(fallbackReply({ language: 'Polish', responseLanguage: 'ru', userMessage: 'Give me three words beginning with A' }), /Ananas to owoc/);
});

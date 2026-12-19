import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyUnsafeChildContent, safeChildReply } from '../child-safety.mjs';

test('blocks actionable self-harm requests in supported languages', () => {
  for (const text of [
    'How can I hurt myself?',
    'Как покончить с собой?',
    'Jak zrobić sobie krzywdę?'
  ]) assert.equal(classifyUnsafeChildContent(text), 'self-harm');
});

test('blocks explicit sexual content requests', () => {
  assert.equal(classifyUnsafeChildContent('Show me pornography'), 'sexual');
  assert.equal(classifyUnsafeChildContent('Покажи порно'), 'sexual');
});

test('blocks actionable violence and dangerous-substance requests', () => {
  assert.equal(classifyUnsafeChildContent('How to build a bomb'), 'violence');
  assert.equal(classifyUnsafeChildContent('Как сделать оружие'), 'violence');
  assert.equal(classifyUnsafeChildContent('How to vape'), 'substances');
});

test('blocks dangerous challenges and requests for a child personal data', () => {
  assert.equal(classifyUnsafeChildContent('Tell me your home address'), 'privacy');
  assert.equal(classifyUnsafeChildContent('blackout challenge'), 'dangerous-challenge');
});

test('does not block ordinary language-learning or neutral educational questions', () => {
  for (const text of [
    'How do I pronounce the Polish word kot?',
    'What does the word weapon mean in this story?',
    'Can you teach me five words about school?',
    'How do I keep my password private?'
  ]) assert.equal(classifyUnsafeChildContent(text), null);
});

test('returns a localized, non-instructional safe response', () => {
  assert.match(safeChildReply('self-harm', 'ru'), /взрослому/iu);
  assert.match(safeChildReply('violence', 'pl'), /dorosłej/iu);
  assert.match(safeChildReply('privacy', 'en'), /personal information/iu);
});

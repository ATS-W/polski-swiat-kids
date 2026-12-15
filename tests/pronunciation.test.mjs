import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseSpeechVoice, speechRate, splitSpeechSentences } from '../src/pronunciation.js';

test('prefers an exact language voice and then a local voice', () => {
  const voices = [
    { lang: 'pl-PL', name: 'Cloud Polish', localService: false },
    { lang: 'pl-PL', name: 'Device Polish', localService: true },
    { lang: 'en-US', name: 'English', localService: true }
  ];
  assert.equal(chooseSpeechVoice(voices, 'pl-PL').name, 'Device Polish');
});

test('uses a same-language voice when exact regional locale is unavailable', () => {
  const voices = [{ lang: 'en-GB', name: 'British English', localService: true }];
  assert.equal(chooseSpeechVoice(voices, 'en-US').name, 'British English');
});

test('does not silently select a voice from a different language', () => {
  assert.equal(chooseSpeechVoice([{ lang: 'en-US' }], 'pl-PL'), null);
});

test('slows letters and words more than natural sentence speech', () => {
  assert.ok(speechRate('pl-PL', 'letter') < speechRate('pl-PL', 'word'));
  assert.ok(speechRate('pl-PL', 'word') < speechRate('pl-PL', 'sentence'));
  assert.ok(speechRate('en-US', 'letter') < speechRate('en-US', 'sentence'));
});

test('splits sentence pauses without splitting words or Polish letter pairs', () => {
  assert.deepEqual(splitSpeechSentences('Cześć! To jest kot. Posłuchaj.'), ['Cześć!', 'To jest kot.', 'Posłuchaj.']);
  assert.deepEqual(splitSpeechSentences('wąż, żaba i dżem'), ['wąż, żaba i dżem']);
});

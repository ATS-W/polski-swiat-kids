import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseSpeechVoice,
  speechRate,
  speechVoiceDiagnostics,
  splitSpeechSentences
} from './pronunciation.js';

test('chooseSpeechVoice prefers an exact locale over a different regional locale', () => {
  const voices = [
    { name: 'Polish Natural Online', lang: 'pl', localService: false },
    { name: 'Polski', lang: 'pl-PL', localService: true }
  ];
  assert.equal(chooseSpeechVoice(voices, 'pl-PL').name, 'Polski');
});

test('chooseSpeechVoice prefers a voice marked natural within the exact locale', () => {
  const voices = [
    { name: 'Polski Desktop', lang: 'pl-PL', localService: true },
    { name: 'Polish Neural Online', lang: 'pl-PL', localService: false }
  ];
  assert.equal(chooseSpeechVoice(voices, 'pl-PL').name, 'Polish Neural Online');
});

test('chooseSpeechVoice falls back to the same language when exact locale is unavailable', () => {
  const voices = [{ name: 'English UK', lang: 'en-GB' }];
  assert.equal(chooseSpeechVoice(voices, 'en-US').name, 'English UK');
});

test('chooseSpeechVoice returns null when no voice matches the language', () => {
  assert.equal(chooseSpeechVoice([{ name: 'English', lang: 'en-US' }], 'pl-PL'), null);
  assert.equal(chooseSpeechVoice([], 'pl-PL'), null);
  assert.equal(chooseSpeechVoice([], ''), null);
});

test('speechVoiceDiagnostics reports matching voices and selected voice only', () => {
  const report = speechVoiceDiagnostics([
    { name: 'Polski Neural', lang: 'pl-PL', localService: false },
    { name: 'English', lang: 'en-US', localService: true }
  ], 'pl-PL');
  assert.equal(report.selected, 'Polski Neural');
  assert.equal(report.exactLocaleAvailable, true);
  assert.deepEqual(report.available, [
    { name: 'Polski Neural', lang: 'pl-PL', localService: false }
  ]);
});

test('speechRate uses slower pacing for letters and words', () => {
  assert.ok(speechRate('pl-PL', 'letter') < speechRate('pl-PL', 'word'));
  assert.ok(speechRate('pl-PL', 'word') < speechRate('pl-PL', 'sentence'));
});

test('splitSpeechSentences preserves Polish words and separates complete sentences', () => {
  assert.deepEqual(splitSpeechSentences('Żaba śpiewa. Ąka rośnie!'), ['Żaba śpiewa.', 'Ąka rośnie!']);
  assert.deepEqual(splitSpeechSentences('  '), []);
});

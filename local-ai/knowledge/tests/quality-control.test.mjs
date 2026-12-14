import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateTutorReply,
  qualityRetryInstruction,
  safeQualityFallback
} from '../../quality-control.mjs';

test('accepts a correct Polish beginner vocabulary list', () => {
  const result = validateTutorReply({
    language: 'Polish',
    progressLanguage: 'Polish',
    userMessage: 'Podaj trzy polskie słowa zaczynające się na literę A.',
    reply: 'Oto trzy słowa:\n1. **Astronauta** - osoba, która podróżuje w kosmos.\n2. **Ananas** - słodki owoc tropikalny.\n3. **Auto** - pojazd, którym jeździmy po drogach.'
  });
  assert.equal(result.ok, true);
});

test('rejects misspelled Polish vocabulary and incorrect list items', () => {
  const result = validateTutorReply({
    language: 'Polish',
    progressLanguage: 'Polish',
    userMessage: 'Podaj trzy słowa na literę A.',
    reply: '1. **Astronaat** - osoba w kosmosie.\n2. **Akt** - część sztuki teatralnej.\n3. **Aplikacja** - program na telefonie.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.includes('unverified_vocabulary'));
});

test('rejects an English-course answer that switches into Polish', () => {
  const result = validateTutorReply({
    language: 'English',
    progressLanguage: 'English',
    userMessage: 'Give me three English words beginning with the letter B.',
    reply: 'Hello! Oto trzy słowa zaczynające się na literę B:\n1. **Ball** - To coś, co możesz rzucić i zatrzymać.\n2. **Book** - To książka z literami i obrazkami.\n3. **Boy** - To młody mężczyzna.'
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.includes('language_mismatch'));
});

test('accepts a correct English beginner vocabulary list', () => {
  const result = validateTutorReply({
    language: 'English',
    progressLanguage: 'English',
    userMessage: 'Give me three English words beginning with the letter B.',
    reply: 'Here are three words:\n1. **Ball** - A round toy you can throw and catch.\n2. **Book** - Pages with words and pictures that you can read.\n3. **Boy** - A male child.'
  });
  assert.equal(result.ok, true);
});

test('detects a mismatch between the active course and progress snapshot', () => {
  const result = validateTutorReply({
    language: 'English',
    progressLanguage: 'Polish',
    userMessage: 'Hello!',
    reply: 'Hello! I can help you learn.'
  });
  assert.ok(result.issues.includes('course_progress_language_mismatch'));
});

test('provides a retry instruction and course-language fallback', () => {
  const instruction = qualityRetryInstruction({ issues: ['language_mismatch', 'wrong_list_count'] }, 'English');
  assert.match(instruction, /ONLY the selected course language/);
  assert.match(instruction, /exactly the requested number/);
  assert.match(safeQualityFallback('Polish'), /poprawne słowa/);
  assert.match(safeQualityFallback('English'), /words are correct/);
});


test('local tutor API applies quality validation and one correction attempt', async () => {
  const server = await readFile(new URL('../../server.mjs', import.meta.url), 'utf8');
  assert.match(server, /validateTutorReply/);
  assert.match(server, /qualityRetryInstruction/);
  assert.match(server, /safeQualityFallback/);
  assert.match(server, /retryResponse/);
});

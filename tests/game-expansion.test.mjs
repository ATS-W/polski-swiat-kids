import test from 'node:test';
import assert from 'node:assert/strict';
import { createOddOneOutRound, createSentenceRound, createRhymeRound, evaluateSentence } from '../src/game-expansion.js';

for (const language of ['Polish', 'English']) {
  test(language + ' odd-one-out round has three category items and one distractor', () => {
    const round = createOddOneOutRound(language);
    assert.equal(round.options.length, 4);
    assert.ok(round.options.includes(round.odd));
    assert.equal(round.items.length, 3);
  });
  test(language + ' sentence puzzle preserves a valid prepared answer', () => {
    const round = createSentenceRound(language);
    assert.equal(round.tiles.length, round.words.length);
    assert.equal(evaluateSentence(round, round.words.map((_, index) => index)), true);
  });
  test(language + ' rhyme round has one target and three choices', () => {
    const round = createRhymeRound(language);
    assert.equal(round.options.length, 3);
    assert.ok(round.options.includes(round.answer));
  });
}

test('sentence puzzle rejects a wrong order and incomplete attempt', () => {
  const round = { words: ['This', 'is', 'a cat.'], answer: 'This is a cat.' };
  assert.equal(evaluateSentence(round, [1, 0, 2]), false);
  assert.equal(evaluateSentence(round, [0, 1]), false);
});

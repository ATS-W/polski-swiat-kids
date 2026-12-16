import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isEnglishWordMastered,
  isEnglishWordDueForReview,
  selectEnglishReviewWords
} from '../src/english-review.js';

test('a new word is not sent to review before it has been practised', () => {
  assert.equal(isEnglishWordDueForReview({ seen: 0, errors: 0, streak: 0 }), false);
});

test('one mistake alone does not repeatedly send a word to review', () => {
  assert.equal(isEnglishWordDueForReview({ seen: 1, errors: 1, streak: 0 }), false);
});

test('a word with repeated mistakes is eligible for review', () => {
  assert.equal(isEnglishWordDueForReview({ seen: 3, errors: 2, streak: 0 }), true);
});

test('three consecutive clean answers mark a word as mastered', () => {
  const stat = { seen: 5, errors: 2, streak: 3 };
  assert.equal(isEnglishWordMastered(stat), true);
  assert.equal(isEnglishWordDueForReview(stat), false);
});

test('a new mistake makes a previously mastered word eligible again', () => {
  assert.equal(isEnglishWordDueForReview({ seen: 6, errors: 3, streak: 0 }), true);
});

test('review list contains only due words, prioritizes harder words and is capped', () => {
  const words = [
    ['apple', 'яблоко', 'jabłko', '🍎'],
    ['book', 'книга', 'książka', '📘'],
    ['cat', 'кот', 'kot', '🐈'],
    ['dog', 'собака', 'pies', '🐕'],
    ['milk', 'молоко', 'mleko', '🥛'],
    ['sun', 'солнце', 'słońce', '☀️']
  ];
  const stats = {
    apple: { seen: 4, errors: 2, streak: 0 },
    book: { seen: 5, errors: 4, streak: 0 },
    cat: { seen: 6, errors: 3, streak: 3 },
    dog: { seen: 2, errors: 1, streak: 0 },
    milk: { seen: 3, errors: 2, streak: 1 },
    sun: { seen: 4, errors: 3, streak: 0 }
  };
  assert.deepEqual(
    selectEnglishReviewWords(words, stats, 2).map(word => word[0]),
    ['book', 'sun']
  );
  assert.equal(selectEnglishReviewWords(words, stats, 5).length, 4);
});

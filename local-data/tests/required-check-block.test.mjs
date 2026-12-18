import test from 'node:test';
import assert from 'node:assert/strict';

test('temporary required-check enforcement probe fails validation', () => {
  assert.equal(true, false, 'intentional failure for branch protection test');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeChildName } from '../child-name.mjs';

test('accepts a parent-provided first name or short nickname', () => {
  assert.equal(sanitizeChildName(' Łucja '), 'Łucja');
  assert.equal(sanitizeChildName('Jean-Luc'), 'Jean-Luc');
  assert.equal(sanitizeChildName('Mary Jane'), 'Mary Jane');
});

test('rejects empty, long, markup-like and multi-part identifying input', () => {
  assert.equal(sanitizeChildName(''), '');
  assert.equal(sanitizeChildName('A Very Long Full Name'), '');
  assert.equal(sanitizeChildName('Alex<script>'), '');
  assert.equal(sanitizeChildName('A'.repeat(25)), '');
});

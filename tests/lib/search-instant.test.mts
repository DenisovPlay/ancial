import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateSearchInstant } from '../../app/lib/search-instant.ts';

test('search calculator applies powers before a leading sign', () => {
  const evaluate = (input: string) => evaluateSearchInstant(input, null)?.rawResult;
  assert.equal(evaluate('-2^2'), '-4');
  assert.equal(evaluate('(-2)^2'), '4');
  assert.equal(evaluate('2^-2'), '0.25');
  assert.equal(evaluate('2^3^2'), '512');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNewCards } from './new-cards';

test('처음엔 가진 카드를 모두 본 것으로 기록하고, 그 뒤 새로 얻은 카드만 NEW', () => {
  const first = computeNewCards(['a', 'b'], null);
  assert.equal(first.fresh.size, 0);
  assert.deepEqual(first.seen, ['a', 'b']);
  const later = computeNewCards(['a', 'b', 'c'], first.seen);
  assert.deepEqual([...later.fresh], ['c']);
});

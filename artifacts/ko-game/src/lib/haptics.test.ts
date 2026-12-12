import test from 'node:test';
import assert from 'node:assert/strict';
import { iosTapCount } from './haptics';

test('아이폰 진동은 패턴의 굵은 박자 수만큼(1~3번) 톡톡', () => {
  assert.equal(iosTapCount(18), 1);
  assert.equal(iosTapCount([70, 30, 45]), 1);
  assert.equal(iosTapCount([60, 50, 110]), 2);
  assert.equal(iosTapCount([110, 40, 70, 40, 40]), 2);
  assert.equal(iosTapCount([90, 520, 30, 300, 35, 220, 40, 150, 45, 110, 50, 270, 400, 60, 160, 60, 80]), 3);
});

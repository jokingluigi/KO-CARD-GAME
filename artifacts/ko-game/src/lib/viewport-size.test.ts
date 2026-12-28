import test from 'node:test';
import assert from 'node:assert/strict';
import { keepInside } from './viewport-size.ts';

test('floating battle text stays inside the phone screen at both edge slots', () => {
  // 폰(390): 맨 오른쪽 칸 중심 345, 맨 왼쪽 칸 중심 45, 글자 폭 177
  const right = keepInside(345, 177, 390), left = keepInside(45, 177, 390);
  assert.ok(right + 177 / 2 <= 390 && left - 177 / 2 >= 0);
  assert.equal(keepInside(195, 177, 390), 195);
  assert.equal(keepInside(345, 60, 390), 345);
  assert.equal(keepInside(20, 500, 390), 195);
});

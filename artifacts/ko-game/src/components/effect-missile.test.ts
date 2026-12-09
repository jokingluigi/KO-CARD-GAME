import test from 'node:test';
import assert from 'node:assert/strict';
import { missilePath, missileSize, missileTravelMs } from './effect-missile-model';

const base = { kind: 'DAMAGE', value: 3, left: 400, top: 100, sourceLeft: 400, sourceTop: 600 };
test('효과 데미지에만 투사체: 전투·자기 피해·출처 없음·가까움·움직임 줄이기는 제외', () => {
  assert.ok(missileTravelMs(base) >= 220);
  assert.equal(missileTravelMs({ ...base, combat: true }), 0);
  assert.equal(missileTravelMs({ ...base, selfDamage: true }), 0);
  assert.equal(missileTravelMs({ ...base, sourceLeft: undefined }), 0);
  assert.equal(missileTravelMs({ ...base, sourceLeft: 410, sourceTop: 110 }), 0);
  assert.equal(missileTravelMs({ ...base, kind: 'HEAL' }), 0);
  assert.equal(missileTravelMs({ ...base, quiet: true }), 0);
  assert.equal(missileTravelMs(base, true), 0);
  assert.ok(missileTravelMs({ ...base, sourceTop: 5000 }) <= 460, '아주 멀어도 0.46초 안');
});
test('크기는 데미지에 비례하되 범위 안, 경로는 가운데에서 옆으로 휜다', () => {
  assert.equal(missileSize(1), 18);
  assert.equal(missileSize(50), 34);
  const { mid } = missilePath(0, 500, 0, 0);
  assert.notEqual(mid.x, 0);
  assert.equal(mid.y, 250);
});

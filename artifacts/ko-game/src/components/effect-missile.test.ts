import test from 'node:test';
import assert from 'node:assert/strict';
import { missilePath, missileSize, missileTravelMs } from './effect-missile-model';

const base = { kind: 'DAMAGE', value: 3, left: 400, top: 100, sourceLeft: 400, sourceTop: 600 };
test('효과 투사체: 전투·자기 피해·출처 없음·가까움·움직임 줄이기는 제외', () => {
  assert.ok(missileTravelMs(base) >= 220);
  assert.equal(missileTravelMs({ ...base, combat: true }), 0);
  assert.equal(missileTravelMs({ ...base, selfDamage: true }), 0);
  assert.equal(missileTravelMs({ ...base, sourceLeft: undefined }), 0);
  assert.equal(missileTravelMs({ ...base, sourceLeft: 410, sourceTop: 110 }), 0);
  assert.equal(missileTravelMs({ ...base, kind: 'GOLD' }), 0);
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

import { missileVariant, waveDelays } from './effect-missile-model';
test('회복·강화·약화·침묵도 출처가 있으면 날아간다, 금화·드로우 등은 아니다', () => {
  assert.equal(missileVariant('HEAL'), 'HEAL');
  assert.equal(missileVariant('BUFF'), 'BUFF');
  assert.equal(missileVariant('SILENCE'), 'DEBUFF');
  assert.equal(missileVariant('GOLD'), null);
  assert.ok(missileTravelMs({ ...base, kind: 'HEAL', value: 0 }) > 0, '회복은 수치 없이도');
  assert.equal(missileTravelMs({ ...base, kind: 'DAMAGE', value: 0 }), 0);
});
test('광역 물결: 같은 출처·같은 순간이면 가까운 카드부터 0.07초씩, 하나면 지연 없음', () => {
  const src = { sourceLeft: 0, sourceTop: 0, sourceCardInstanceId: 's', group: 'g', kind: 'DAMAGE', value: 2 };
  const d = waveDelays([{ ...src, id: 'far', left: 300, top: 0 }, { ...src, id: 'near', left: 100, top: 0 }, { ...src, id: 'mid', left: 200, top: 0 }]);
  assert.deepEqual([d.get('near'), d.get('mid'), d.get('far')], [0, 70, 140]);
  assert.equal(waveDelays([{ ...src, id: 'one', left: 100, top: 0 }]).size, 0);
});

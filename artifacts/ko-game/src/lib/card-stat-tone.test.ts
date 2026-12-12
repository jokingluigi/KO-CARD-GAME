import test from 'node:test';
import assert from 'node:assert/strict';
import { cardStatTones } from './card-stat-tone';

const card = (o: Record<string, number>) => ({ currentCost: 3, currentAttack: 2, currentHealth: 4, maxHealth: 4, baseCost: 3, baseAttack: 2, baseHealth: 4, ...o });

test('원래 값과 같으면 색을 바꾸지 않는다', () => {
  assert.deepEqual(cardStatTones(card({})), {});
});
test('깎인 체력은 damaged, 강화된 공격력·체력은 buff, 싸진 비용은 buff', () => {
  assert.deepEqual(cardStatTones(card({ currentHealth: 2 })), { health: 'damaged' });
  assert.deepEqual(cardStatTones(card({ currentAttack: 4, currentHealth: 6, maxHealth: 6 })), { attack: 'buff', health: 'buff' });
  assert.deepEqual(cardStatTones(card({ currentCost: 1 })), { cost: 'buff' });
  assert.deepEqual(cardStatTones(card({ currentCost: 5, currentAttack: 1 })), { cost: 'debuff', attack: 'debuff' });
});
test('강화 후 데미지를 입으면 체력은 damaged가 우선', () => {
  assert.deepEqual(cardStatTones(card({ currentHealth: 5, maxHealth: 7 })), { health: 'damaged' });
});
test('원래 값을 모르면 카드 정의 값으로, 그것도 없으면 그대로', () => {
  assert.deepEqual(cardStatTones({ currentCost: 2, currentAttack: 3, currentHealth: 3, maxHealth: 3 }, { cost: 4, attack: 3, health: 3 }), { cost: 'buff' });
  assert.deepEqual(cardStatTones({ currentCost: 2, currentAttack: 3, currentHealth: 3, maxHealth: 3 }, null), {});
});

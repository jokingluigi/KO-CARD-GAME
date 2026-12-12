import test from 'node:test';
import assert from 'node:assert/strict';
import { attackKoIds } from './attack-ko-preview';

const c = (id: string, atk: number, hp: number, o: { armor?: number; keywords?: string[] } = {}) => ({ instanceId: id, currentAttack: atk, currentHealth: hp, armor: o.armor, keywords: o.keywords ?? [] });

test('확실히 쓰러뜨릴 수 있는 대상만 K.O. 표시(아머·회피·무적이면 표시 안 함)', () => {
  const ids = attackKoIds(c('me', 5, 3), [c('a', 1, 5), c('b', 1, 4, { armor: 1 }), c('d', 1, 4, { armor: 2 }), c('e', 1, 2, { keywords: ['DODGE'] }), c('f', 1, 3), c('g', 1, 1)], new Set(['a', 'b', 'd', 'e', 'f']));
  assert.deepEqual([...ids].sort(), ['a', 'b', 'f']);
  assert.equal(attackKoIds(c('me', 0, 3), [c('f', 1, 1)], new Set(['f'])).size, 0);
  assert.equal(attackKoIds(null, [c('f', 1, 1)], new Set(['f'])).size, 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import type { CardDefinition, CardInstance } from '../cards/types';
import { createInitialGameState } from './create-initial-game-state';
import { generateCardInstance } from '../cards/generation';
import { enterField } from './enter-field';
import { applyEffect } from '../effects/effect-engine';
import { getActiveCardKeywords } from '../cards/granted-text';

// 퍼플레인(선수): 등장 시 모든 적 선수 공격력 -2, 필드에 있는 동안 공격력이 0이 된 적 선수는 침묵
const purple: CardDefinition = { id: 'pr', name: '퍼플레인', cardType: 'WRESTLER', cost: 4, attack: 3, health: 4, keywords: [], tags: [], rulesText: '', isToken: false, isChampionToken: false,
  abilities: [
    { trigger: 'ENTER_FIELD', effects: [{ type: 'STRUCTURED', action: 'WEAKEN_TO_STUN_SILENCE', target: { zone: 'BOARD', owner: 'ENEMY', cardType: 'WRESTLER', selection: 'ALL', count: 20 }, values: { amount: 2, silenceOnly: true } }] },
    { trigger: 'SELF_ENTERED', effects: [], silenceZeroAttackEnemies: true } as never,
  ] };
const dodger: CardDefinition = { id: 'dg', name: '회피 선수', cardType: 'WRESTLER', cost: 2, attack: 2, health: 3, keywords: ['DODGE', 'TAUNT'], tags: [], rulesText: '', abilities: [], isToken: false, isChampionToken: false };
const setup = (foeAttack: number) => {
  const s = createInitialGameState(); s.status = 'IN_PROGRESS'; s.activePlayerId = 'player-1'; s.cardPool = [purple, dodger];
  s.players[1].board = [{ ...generateCardInstance(dodger, { instanceId: 'foe' }), currentAttack: foeAttack, boardSlot: 0, enteredThisTurn: false }, null, null, null];
  return s;
};
const foe = (s: ReturnType<typeof setup>) => s.players[1].board[0] as CardInstance;

test('공격력이 0이 된 적 선수는 진짜로 침묵된다: 도발·회피까지 사라지고 공격력은 0 유지', () => {
  const s = enterField(setup(2), 'player-1', generateCardInstance(purple, { instanceId: 'p' }), 0);
  const f = foe(s);
  assert.equal(f.currentAttack, 0);
  assert.equal(f.isSilenced, true);
  assert.deepEqual(f.keywords, [], '저장된 키워드까지 지워져야 화면·판정이 같다');
  assert.deepEqual(getActiveCardKeywords(f), []);
  assert.equal(f.dodgeAvailable, false, '침묵된 카드는 회피하지 못한다');
  assert.equal(f.dodgeCharges, 0);
});

test('공격력이 남으면 침묵되지 않는다', () => {
  const f = foe(enterField(setup(5), 'player-1', generateCardInstance(purple, { instanceId: 'p' }), 0));
  assert.equal(f.currentAttack, 3);
  assert.notEqual(f.isSilenced, true);
  assert.ok(f.keywords.includes('DODGE'));
});

test('퍼플레인이 필드에 있는 동안 나중에 공격력이 0이 돼도 진짜 침묵, 공격력은 0 유지', () => {
  let s = enterField(setup(5), 'player-1', generateCardInstance(purple, { instanceId: 'p' }), 0);
  s = applyEffect(s, 'player-1', s.players[0].board[0]!, { type: 'STRUCTURED', action: 'BUFF', target: { zone: 'BOARD', owner: 'ENEMY', cardType: 'WRESTLER', selection: 'ALL', count: 20 }, values: { attack: -3 } });
  const f = foe(s);
  assert.equal(f.isSilenced, true);
  assert.equal(f.currentAttack, 0);
  assert.equal(f.dodgeAvailable, false);
});

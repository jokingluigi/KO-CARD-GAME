import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { generateCardInstance } from '../cards/generation';
import { resolveTriggeredAbilities } from '../effects/effect-engine';
import { createInitialGameState } from './create-initial-game-state';
import { upgradeGoldCost } from './balance-effects';
import type { CardDefinition } from '../cards/types';

const record = JSON.parse(readFileSync(new URL('../qa/fixtures/natomato-ally-only-20261218.json', import.meta.url), 'utf8')) as PublishedCardRecord;
const text = "이 카드가 내 필드에 있다면 아군의 업그레이드 효과가 발동할 때 비용이 들지 않습니다.\n이 카드가 '빌런' 태그를 가진 카드를 공격하면 내 필드에 있는 모든 '히어로' 태그를 가진 아군 선수에게 +1/+1을 부여합니다.";
const unit: CardDefinition = { id: 'scope-unit', name: '범위 검사 선수', cardType: 'WRESTLER', cost: 1, attack: 2, health: 10, keywords: [], abilities: [], rulesText: '' };
const hero = { ...unit, id: 'hero', tags: ['히어로'] }, villain = { ...unit, id: 'villain', tags: ['히어로', '빌런'] };

for (const wording of [record.text, text]) {
  for (const ownerIndex of [0, 1]) {
    test(`${wording === text ? '새' : '기존'} 설명 / 플레이어 ${ownerIndex + 1}: 빌런 공격 시 아군 히어로만 강화한다`, () => {
      const definition = cardRecordToDefinition({ ...record, text: wording });
      const state = createInitialGameState(undefined, [definition, unit, hero, villain]);
      state.status = 'IN_PROGRESS'; state.turn = 5;
      for (const player of state.players) { player.board = [null, null, null, null]; player.hand = []; player.deck = []; }
      const owner = state.players[ownerIndex], enemy = state.players[1 - ownerIndex];
      state.activePlayerId = owner.id;
      const source = { ...generateCardInstance(definition, { instanceId: 'natomato' }), boardSlot: 0 as const };
      owner.board[0] = source;
      owner.board[1] = { ...generateCardInstance(hero, { instanceId: 'ally-hero' }), boardSlot: 1 };
      owner.board[2] = { ...generateCardInstance(unit, { instanceId: 'ally-plain' }), boardSlot: 2 };
      enemy.board[0] = { ...generateCardInstance(hero, { instanceId: 'enemy-hero' }), boardSlot: 0 };
      enemy.board[1] = { ...generateCardInstance(villain, { instanceId: 'target' }), boardSlot: 1 };
      const next = resolveTriggeredAbilities(state, owner.id, source, 'BEFORE_ATTACK', { chosenTargetInstanceIds: ['target'] });
      const allies = next.players[ownerIndex].board, enemies = next.players[1 - ownerIndex].board;
      assert.deepEqual([allies[1]!.currentAttack, allies[1]!.currentHealth, allies[1]!.maxHealth], [3, 11, 11]);
      assert.deepEqual([allies[2]!.currentAttack, allies[2]!.currentHealth], [2, 10]);
      for (const card of enemies.filter(card => card !== null)) assert.deepEqual([card.currentAttack, card.currentHealth, card.maxHealth], [2, 10, 10]);
      assert.equal(definition.rulesText, text);
      assert.equal(upgradeGoldCost(next, owner.id), 0);
      assert.equal(upgradeGoldCost(next, enemy.id), 1);
    });
  }
}

test('빌런이 아닌 선수를 공격하면 히어로 강화가 발동하지 않는다', () => {
  const definition = cardRecordToDefinition(record), state = createInitialGameState(undefined, [definition, unit, hero]);
  state.status = 'IN_PROGRESS'; state.players[0].board = [null, null, null, null]; state.players[1].board = [null, null, null, null];
  const source = { ...generateCardInstance(definition, { instanceId: 'natomato' }), boardSlot: 0 as const };
  state.players[0].board[0] = source;
  state.players[0].board[1] = { ...generateCardInstance(hero, { instanceId: 'ally-hero' }), boardSlot: 1 };
  state.players[1].board[0] = { ...generateCardInstance(unit, { instanceId: 'target' }), boardSlot: 0 };
  const next = resolveTriggeredAbilities(state, 'player-1', source, 'BEFORE_ATTACK', { chosenTargetInstanceIds: ['target'] });
  assert.equal(next.players[0].board[1]!.currentAttack, 2);
  assert.equal(next.players[0].board[1]!.maxHealth, 10);
});

test('관리자가 별도로 저장한 명시적 효과는 새 범위 구현으로 덮어쓰지 않는다', () => {
  const definition = cardRecordToDefinition({ ...record, effectId: 'STRUCTURED_EFFECTS_V1', effectConfig: { effects: [{ trigger: 'ENTER_FIELD', action: 'DRAW', values: { amount: 2 } }] } });
  assert.deepEqual(definition.abilities, [{ trigger: 'ENTER_FIELD', effects: [{ type: 'STRUCTURED', action: 'DRAW', target: undefined, values: { amount: 2 } }] }]);
  assert.equal(definition.rulesText, record.text);
});

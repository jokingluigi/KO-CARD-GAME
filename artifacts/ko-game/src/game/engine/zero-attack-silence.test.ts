import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import type { CardDefinition, CardInstance } from '../cards/types';
import { createInitialGameState } from './create-initial-game-state';
import { generateCardInstance } from '../cards/generation';
import { enterField } from './enter-field';
import { applyEffect } from '../effects/effect-engine';
import { getActiveCardAbilities, getActiveCardKeywords } from '../cards/granted-text';
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { executeAction } from '../actions/engine-actions';

const records = JSON.parse(readFileSync(new URL('../qa/fixtures/purple-rain-entry-only-20261218.json', import.meta.url), 'utf8')) as PublishedCardRecord[];
const definitions = records.map(cardRecordToDefinition);
// 대표님 확정: 감소와 침묵은 등장 시 한 번만 판정하며, 지속 효과가 아니다.
const purple = definitions.find(card => card.name === '퍼플레인')!;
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

test('등장 효과가 끝난 뒤 다른 효과로 공격력이 0이 되어도 침묵되지 않는다', () => {
  let s = enterField(setup(5), 'player-1', generateCardInstance(purple, { instanceId: 'p' }), 0);
  s = applyEffect(s, 'player-1', s.players[0].board[0]!, { type: 'STRUCTURED', action: 'BUFF', target: { zone: 'BOARD', owner: 'ENEMY', cardType: 'WRESTLER', selection: 'ALL', count: 20 }, values: { attack: -3 } });
  const f = foe(s);
  assert.notEqual(f.isSilenced, true);
  assert.equal(f.currentAttack, 0);
  assert.ok(getActiveCardKeywords(f).includes('DODGE'));
  assert.ok(getActiveCardKeywords(f).includes('TAUNT'));
});

for (const ownerIndex of [0, 1]) {
  for (const sameSide of [true, false]) {
    for (const pain of definitions.filter(card => card.name !== '퍼플레인')) {
      test(`${pain.name}: 플레이어 ${ownerIndex + 1}, ${sameSide ? '아군' : '상대'} 퍼플레인 이후 내도 침묵되지 않는다`, () => {
        const s = createInitialGameState(undefined, definitions);
        s.status = 'IN_PROGRESS'; s.turn = 5; s.openingMulligan = undefined;
        for (const player of s.players) {
          player.board = [null, null, null, null]; player.hand = []; player.deck = [];
          player.currentGold = 20;
        }
        const owner = s.players[ownerIndex];
        s.activePlayerId = owner.id;
        const purpleOwner = s.players[sameSide ? ownerIndex : 1 - ownerIndex];
        purpleOwner.board[0] = { ...generateCardInstance(purple, { instanceId: 'purple' }), boardSlot: 0 };
        owner.hand = [generateCardInstance(pain, { instanceId: 'pain' })];
        const result = executeAction(s, { type: 'PLAY_WRESTLER', playerId: owner.id, cardInstanceId: 'pain', boardSlot: sameSide ? 1 : 0 });
        assert.ok(result.success, result.message);
        const entered = result.state.players[ownerIndex].board.find(card => card?.instanceId === 'pain')!;
        assert.equal(entered.currentAttack, 0);
        assert.notEqual(entered.isSilenced, true);
        assert.equal(getActiveCardAbilities(entered).length, pain.abilities.length);
      });
    }
  }
}

test('나중에 효과로 소환된 공격력 0 선수의 키워드도 유지된다', () => {
  const s = enterField(setup(5), 'player-1', generateCardInstance(purple, { instanceId: 'p' }), 0);
  const summoned = enterField(s, 'player-2', { ...generateCardInstance(dodger, { instanceId: 'summoned' }), currentAttack: 0 }, 1, undefined, undefined, 'SUMMON');
  const card = summoned.players[1].board[1]!;
  assert.notEqual(card.isSilenced, true);
  assert.ok(getActiveCardKeywords(card).includes('DODGE'));
  assert.ok(getActiveCardKeywords(card).includes('TAUNT'));
});

test('두 번째 퍼플레인이 등장하면 그때 존재하는 상대 선수에게 새로 감소와 침묵을 적용한다', () => {
  const first = enterField(setup(5), 'player-1', generateCardInstance(purple, { instanceId: 'first' }), 0);
  assert.equal(foe(first).currentAttack, 3);
  const zero = enterField(first, 'player-2', { ...generateCardInstance(dodger, { instanceId: 'later' }), currentAttack: 0 }, 1);
  assert.notEqual(zero.players[1].board[1]!.isSilenced, true);
  const second = enterField(zero, 'player-1', generateCardInstance(purple, { instanceId: 'second' }), 1);
  assert.equal(foe(second).currentAttack, 1);
  assert.notEqual(foe(second).isSilenced, true);
  assert.equal(second.players[1].board[1]!.isSilenced, true);
  assert.equal(second.players[1].board[1]!.currentAttack, 0);
});

test('저장된 이전 경기의 잘못된 지속 속성이 남아 있어도 새 선수는 침묵되지 않는다', () => {
  const s = enterField(setup(5), 'player-1', generateCardInstance(purple, { instanceId: 'p' }), 0);
  const legacyAura = { trigger: 'SELF_ENTERED' as const, effects: [], silenceZeroAttackEnemies: true };
  s.players[0].board[0]!.abilities.push(legacyAura);
  const restored = JSON.parse(JSON.stringify(s));
  const next = enterField(restored, 'player-2', { ...generateCardInstance(dodger, { instanceId: 'restored-new' }), currentAttack: 0 }, 1);
  assert.notEqual(next.players[1].board[1]!.isSilenced, true);
  assert.ok(getActiveCardKeywords(next.players[1].board[1]!).includes('DODGE'));
});

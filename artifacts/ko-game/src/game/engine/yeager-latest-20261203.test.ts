import test from 'node:test';
import assert from 'node:assert/strict';
import records from '../qa/fixtures/yeager-joker-2026-12-03-public.json' with { type: 'json' };
import legacyRecords from '../qa/fixtures/cards-2026-12-02-public.json' with { type: 'json' };
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { reviewedDecember2Abilities } from '../cards/reviewed-admin-content-20261202';
import { generateCardInstance } from '../cards/generation';
import { createInitialGameState } from './create-initial-game-state';
import { enterField } from './enter-field';
import { executeAction } from '../actions/engine-actions';
import { silenceCard } from './card-status';
import type { CardDefinition } from '../cards/types';

const record = records.find(c => c.name === '예거')! as PublishedCardRecord;
const yeager = cardRecordToDefinition(record);
const unit: CardDefinition = {
  id: 'yeager-test-unit', name: '검증 선수', cardType: 'WRESTLER',
  cost: 1, attack: 2, health: 3, rulesText: '', keywords: [], abilities: [],
  isToken: false, isChampionToken: false,
};
function setup(tags: string[]) {
  const ally = { ...unit, tags };
  const s = createInitialGameState(undefined, [yeager, ally]);
  s.status = 'IN_PROGRESS'; s.activePlayerId = 'player-1'; s.turn = 3; s.events = [];
  for (const p of s.players) {
    p.board = [null, null, null, null]; p.hand = []; p.deck = []; p.graveyard = [];
    p.currentGold = 20; p.champion!.quest = null;
  }
  s.players[0].board[0] = { ...generateCardInstance(yeager, { instanceId: 'yeager' }), boardSlot: 0 };
  return { s, ally };
}

test('current Yeager uses both tags without mutating the published record or its stats/keywords', () => {
  const before = structuredClone(record);
  const d = cardRecordToDefinition(record);
  assert.deepEqual(record, before);
  assert.equal(d.rulesText, record.text);
  assert.deepEqual([d.cost, d.attack, d.health], [record.cost, record.attack, record.health]);
  assert.deepEqual(d.keywords, record.keywords);
  assert.equal(d.abilities.length, 1);
});

for (const cause of ['PLAY_FROM_HAND', 'SUMMON'] as const) {
  for (const tags of [['솔져'], ['용병'], ['솔져', '용병'], ['빌런'], []]) {
    test(`Yeager ${cause} buffs only the new tagged ally once: ${tags.join('+') || 'untagged'}`, () => {
      const { s, ally } = setup(tags);
      // Another already-present tagged ally must not receive the entry buff.
      s.players[0].board[2] = { ...generateCardInstance(ally, { instanceId: 'existing' }), boardSlot: 2 };
      const n = enterField(JSON.parse(JSON.stringify(s)), 'player-1', generateCardInstance(ally, { instanceId: 'new' }), 1, undefined, undefined, cause);
      // 현재 글은 '소환' 한정이다. 손패에서 직접 낸 '등장'은 강화하지 않는다.
      const amount = cause === 'SUMMON' && tags.some(t => ['솔져', '용병'].includes(t)) ? 1 : 0;
      const entered = n.players[0].board[1]!;
      assert.deepEqual([entered.currentAttack, entered.currentHealth, entered.maxHealth], [2 + amount, 3 + amount, 3 + amount]);
      assert.equal(n.players[0].board[2]!.currentAttack, 2);
      assert.equal(n.players[0].board[0]!.currentAttack, record.attack);
    });
  }
}

test('실제 손패에서 낸 용병은 소환 강화 없이 기본 비용만 지불한다', () => {
  const { s, ally } = setup(['용병']);
  s.players[0].hand = [generateCardInstance(ally, { instanceId: 'played' })];
  const result = executeAction(s, { type: 'PLAY_WRESTLER', playerId: 'player-1', cardInstanceId: 'played', boardSlot: 1 });
  assert.ok(result.success);
  assert.equal(result.state.players[0].currentGold, 19);
  assert.equal(result.state.players[0].board[1]!.currentAttack, 2);
  assert.equal(result.state.players[0].board[1]!.maxHealth, 3);
});

test('enemy entries, a silenced Yeager and an absent Yeager grant no buff', () => {
  for (const mode of ['enemy', 'silenced', 'absent'] as const) {
    const { s: initial, ally } = setup(['솔져', '용병']);
    const s = mode === 'silenced' ? silenceCard(initial, 'yeager') : initial;
    if (mode === 'absent') s.players[0].board[0] = null;
    const owner = mode === 'enemy' ? 'player-2' : 'player-1';
    const n = enterField(s, owner, generateCardInstance(ally, { instanceId: 'new' }), 1, undefined, undefined, 'SUMMON');
    const entered = n.players.find(p => p.id === owner)!.board[1]!;
    assert.deepEqual([entered.currentAttack, entered.maxHealth], [2, 3]);
  }
});

test('two active Yeagers each apply one buff, including an entering Yeager with both tags', () => {
  const { s } = setup(['용병']);
  s.players[0].board[1] = { ...generateCardInstance(yeager, { instanceId: 'second' }), boardSlot: 1 };
  const n = enterField(s, 'player-1', generateCardInstance(yeager, { instanceId: 'third' }), 2, undefined, undefined, 'SUMMON');
  assert.equal(n.players[0].board[2]!.currentAttack, record.attack! + 2);
  assert.equal(n.players[0].board[2]!.maxHealth, record.health! + 2);
  assert.equal(n.players[0].board[0]!.currentAttack, record.attack);
});

test('a later effect edit or unreviewed text is not overwritten; older Yeager retains its own rule', () => {
  const edited = { ...record, effectConfig: { effects: [{ trigger: 'ENTER_FIELD', action: 'DRAW', values: { amount: 2 } }] } };
  assert.equal(reviewedDecember2Abilities(edited), null);
  assert.equal((cardRecordToDefinition(edited).abilities[0].effects[0] as any).action, 'DRAW');
  assert.equal(reviewedDecember2Abilities({ ...record, text: record.text.replace('+1/+1', '+2/+2') }), null);
  const old = legacyRecords.find(c => c.name === '예거')! as PublishedCardRecord;
  assert.deepEqual((cardRecordToDefinition(old).abilities[0].effects[0] as any).target.filter.tagsAny, ['솔져']);
});

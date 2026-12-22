import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { generateCardInstance } from '../cards/generation';
import type { CardDefinition } from '../cards/types';
import { createInitialGameState } from './create-initial-game-state';
import { attack } from './combat';

// 하늘을 떨구는 자(각성): '직접 타격을 당할 때' 상대 선수 전체에 2 데미지.
// 대표님 결정 (2026-12-23): 이 반격으로 공격자가 쓰러져도 공격은 무효가 아니다.
const [record] = JSON.parse(readFileSync(new URL('../qa/fixtures/card-sky-dropper-awakened-2026-12-23.json', import.meta.url), 'utf8')) as PublishedCardRecord[];
const tank = cardRecordToDefinition(record!);
const unit = (id: string, attackValue: number, health: number): CardDefinition => ({ id, name: id, cardType: 'WRESTLER', cost: 0, attack: attackValue, health, rulesText: '', keywords: [], abilities: [], isToken: false, isChampionToken: false });

function setup(attackerAttack: number, attackerHealth: number) {
  const a = unit('attacker', attackerAttack, attackerHealth);
  const s = createInitialGameState(undefined, [tank, a]);
  Object.assign(s, { status: 'IN_PROGRESS', turn: 5, activePlayerId: 'player-1', events: [], openingMulligan: undefined });
  for (const p of s.players) { p.board = [null, null, null, null]; p.hand = []; p.deck = []; p.graveyard = []; p.health = 25; p.champion!.quest = null; }
  s.players[0]!.board[0] = { ...generateCardInstance(a, { instanceId: 'a1' }), boardSlot: 0, canAttack: true, attacksRemaining: 1, summonedThisTurn: false } as never;
  s.players[1]!.board[0] = { ...generateCardInstance(tank, { instanceId: 't1' }), boardSlot: 0 } as never;
  return s;
}

test('반격으로 쓰러진 공격자의 타격도 그대로 들어간다', () => {
  const result = attack(setup(4, 2), 'player-1', 'a1', { type: 'WRESTLER', playerId: 'player-2', cardInstanceId: 't1' });
  assert.equal(result.success, true);
  const s = result.state;
  assert.equal(s.players[1]!.board[0]?.currentHealth, 6 - 4, '공격 데미지 4가 들어감');
  assert.equal(s.players[0]!.board[0], null, '공격자는 반격으로 쓰러짐');
  const types = s.events.map(e => e.type);
  const declared = types.indexOf('ATTACK_DECLARED');
  const retired = types.indexOf('CARD_RETIRED');
  assert.ok(declared >= 0 && declared < retired, '공격 → 쓰러짐 순서로 기록');
});

test('반격을 버틴 공격자는 평소처럼 전투한다', () => {
  const result = attack(setup(3, 5), 'player-1', 'a1', { type: 'WRESTLER', playerId: 'player-2', cardInstanceId: 't1' });
  assert.equal(result.success, true);
  assert.equal(result.state.players[1]!.board[0]?.currentHealth, 6 - 3);
  assert.equal(result.state.players[0]!.board[0]?.currentHealth, 5 - 2 - 1, '반격 2 + 맞받아친 1');
});

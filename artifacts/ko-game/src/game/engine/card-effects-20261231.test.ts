import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { CARD_TEXTS_20261231, reviewedDecember31Abilities } from '../cards/reviewed-admin-content-20261231';
import { generateCardInstance } from '../cards/generation';
import { getActiveCardKeywords } from '../cards/granted-text';
import type { CardDefinition, CardInstance } from '../cards/types';
import { executeAction } from '../actions/engine-actions';
import { createInitialGameState } from './create-initial-game-state';

const records: PublishedCardRecord[] = JSON.parse(readFileSync(new URL('../qa/fixtures/card-effects-20261231.json', import.meta.url), 'utf8')).cards;
const definitions = records.map(cardRecordToDefinition);
const named = (name: string) => {
  const definition = definitions.find(card => card.name === name);
  assert.ok(definition, name);
  return definition;
};
const plain: CardDefinition = { id: 'dec31-plain', name: '검증 선수', cardType: 'WRESTLER', rarity: 'NORMAL', cost: 2, attack: 0, health: 10, rulesText: '', keywords: [], abilities: [], status: 'PUBLISHED' };
function setup(owner = 0) {
  const state = createInitialGameState(undefined, [...definitions, plain], undefined, undefined, { gameId: 'dec31-effects', randomSeed: 13 });
  Object.assign(state, { status: 'IN_PROGRESS', activePlayerId: state.players[owner].id, turn: 5, openingMulligan: undefined, events: [] });
  for (const player of state.players) {
    Object.assign(player, { board: [null, null, null, null], hand: [], deck: [], graveyard: [], removedFromGame: [], currentGold: 30, maxGold: 30, mulliganUsed: true, health: 30, maxHealth: 30 });
    if (player.champion) player.champion.quest = null;
  }
  return state;
}
type State = ReturnType<typeof setup>;
function put(state: State, owner: number, slot: number, definition = plain, extra: Partial<CardInstance> = {}) {
  const card = { ...generateCardInstance(definition, { instanceId: `${owner}:${slot}` }), boardSlot: slot as 0 | 1 | 2 | 3, enteredThisTurn: false, ...extra };
  state.players[owner].board[slot] = card;
  return card;
}
function play(state: State, owner: number, definition: CardDefinition, slot = 0) {
  const card = generateCardInstance(definition, { instanceId: 'played' });
  state.players[owner].hand.push(card);
  const result = executeAction(state, { type: 'PLAY_WRESTLER', playerId: state.players[owner].id, cardInstanceId: card.instanceId, boardSlot: slot });
  assert.ok(result.success, result.message);
  return result.state;
}

for (const owner of [0, 1]) test(`가람 최신 등장: 플레이어 ${owner + 1}의 상대에게만 1 데미지, 새 수배는 부여하지 않는다`, () => {
  const state = setup(owner), enemy = 1 - owner;
  put(state, owner, 1);
  put(state, enemy, 0);
  put(state, enemy, 2, plain, { keywords: ['WANTED'] });
  state.players[enemy].hand = [generateCardInstance(plain, { instanceId: 'enemy-hand' })];
  const next = play(state, owner, named('가람 바르케인'));
  assert.equal(next.players[enemy].health, 29);
  assert.equal(next.players[owner].health, 30);
  assert.equal(next.players[enemy].board[0]?.currentHealth, 9);
  assert.equal(next.players[enemy].board[2]?.currentHealth, 9);
  assert.equal(next.players[owner].board[1]?.currentHealth, 10);
  assert.equal(getActiveCardKeywords(next.players[enemy].board[0]!).includes('WANTED'), false);
  assert.equal(getActiveCardKeywords(next.players[enemy].board[2]!).includes('WANTED'), true);
  assert.equal(getActiveCardKeywords(next.players[enemy].hand[0]!).includes('WANTED'), false);
  assert.equal(next.events.filter(event => event.type === 'DAMAGE_DEALT').length, 3);
});

for (const owner of [0, 1]) for (const cost of [1, 2, 5]) test(`가람 핀폴: 플레이어 ${owner + 1}, 비용 ${cost}에서 ${Math.max(1, cost - 1)}로 손패 복귀`, () => {
  const state = setup(owner), enemy = 1 - owner;
  const source = put(state, owner, 0, named('가람 바르케인'), { currentCost: cost });
  const target = put(state, enemy, 0, plain, { currentHealth: source.currentAttack, maxHealth: source.currentAttack });
  const result = executeAction(state, { type: 'ATTACK', playerId: state.players[owner].id, attackerInstanceId: source.instanceId, target: { type: 'WRESTLER', playerId: state.players[enemy].id, cardInstanceId: target.instanceId } });
  assert.ok(result.success, result.message);
  const next = result.state, returned = next.players[owner].hand.find(card => card.instanceId === source.instanceId);
  assert.ok(returned);
  assert.equal(returned.currentCost, Math.max(1, cost - 1));
  assert.equal(next.players[owner].board[0], null);
  assert.equal(next.players[enemy].graveyard.some(card => card.instanceId === target.instanceId), true);
  assert.equal(next.players[owner].hand.filter(card => card.instanceId === source.instanceId).length, 1);
});

test('가람은 초과 데미지로 처치하면 핀폴 복귀·비용 감소가 발생하지 않는다', () => {
  const state = setup(), source = put(state, 0, 0, named('가람 바르케인'));
  const target = put(state, 1, 0, plain, { currentHealth: 1, maxHealth: 1 });
  const result = executeAction(state, { type: 'ATTACK', playerId: 'player-1', attackerInstanceId: source.instanceId, target: { type: 'WRESTLER', playerId: 'player-2', cardInstanceId: target.instanceId } });
  assert.ok(result.success, result.message);
  assert.equal(result.state.players[0].board[0]?.currentCost, source.currentCost);
  assert.equal(result.state.players[0].hand.length, 0);
});

test('디 오리진은 내 묘지의 선수 두 장당 공격력만 증가하고 체력은 유지한다', () => {
  const state = setup(), definition = named('디 오리진');
  const spell = { ...plain, id: 'dec31-spell', cardType: 'TECHNIQUE' as const };
  state.players[0].graveyard = [...Array.from({ length: 5 }, (_, i) => generateCardInstance(plain, { instanceId: 'grave-' + i })), generateCardInstance(spell, { instanceId: 'grave-spell' })];
  state.players[1].graveyard = Array.from({ length: 8 }, (_, i) => generateCardInstance(plain, { instanceId: 'enemy-grave-' + i }));
  const next = play(state, 0, definition), card = next.players[0].board[0]!;
  assert.equal(card.currentAttack, definition.attack! + 2);
  assert.equal(card.currentHealth, definition.health);
  assert.equal(card.maxHealth, definition.health);
});

for (const owner of [0, 1]) test(`카피캣은 플레이어 ${owner + 1}의 최저 비용 상대 텍스트만 복제하고 등장 효과를 한 번 발동한다`, () => {
  const state = setup(owner);
  const donor = (id: string, cost: number, gold: number): CardDefinition => ({ ...plain, id, name: id, cost, rulesText: `등장:골드 ${gold} 획득`, abilities: [{ trigger: 'ENTER_FIELD', effects: [{ type: 'GAIN_GOLD', amount: gold }] }] });
  const ally = donor('ally', 1, 11), cheap = donor('cheap-enemy', 2, 3), expensive = donor('expensive-enemy', 5, 7);
  state.cardPool!.push(ally, cheap, expensive);
  put(state, owner, 1, ally);
  put(state, 1 - owner, 0, cheap);
  put(state, 1 - owner, 2, expensive);
  const definition = named('루나 MK. 카피캣'), next = play(state, owner, definition);
  assert.equal(next.players[owner].currentGold, 30 - definition.cost + 3);
  const grants = next.events.filter(event => event.type === 'CARD_TEXT_GRANTED');
  assert.equal(grants.length, 1);
  assert.equal(grants[0].grantedFromDefinitionId, cheap.id);
  assert.equal(next.players[1 - owner].currentGold, 30);
});

test('카피캣은 상대 필드가 비면 아군 텍스트를 대신 복제하지 않는다', () => {
  const state = setup();
  put(state, 0, 1);
  const next = play(state, 0, named('루나 MK. 카피캣'));
  assert.equal(next.events.filter(event => event.type === 'CARD_TEXT_GRANTED').length, 0);
});

test('관리자에서 바뀐 비용·능력치는 현재 기록으로 읽고 공개·비활성 상태는 보존한다', () => {
  assert.equal(named('루돌프 판도라').cost, 3);
  assert.equal(named('루돌프 판도라').health, 4);
  assert.equal(named('산타 로지양').cost, 4);
  assert.equal(named('엄청난 현상수배서').cost, 5);
  for (const name of ['루돌프 판도라', '산타 로지양', '산타 퍼플레인']) assert.equal(named(name).status, 'PUBLISHED');
  for (const name of ['선물 상자', '석탄']) assert.equal(named(name).status, 'DISABLED');
  assert.equal(named('루나 MK. 카피캣').status, 'DRAFT');
});

test('검토한 글의 공백 차이는 허용하고, 새 글이나 관리자가 작성한 효과는 덮어쓰지 않는다', () => {
  for (const id of Object.keys(CARD_TEXTS_20261231)) {
    const card = records.find(record => record.id === id)!;
    assert.ok(reviewedDecember31Abilities({ ...card, text: card.text.replace(/\s/gu, '') }));
    assert.equal(reviewedDecember31Abilities({ ...card, text: card.text + ' 다음 개정' }), null);
    assert.equal(reviewedDecember31Abilities({ ...card, effectId: 'STRUCTURED_EFFECTS_V1' }), null);
    assert.equal(reviewedDecember31Abilities({ ...card, effectConfig: { effects: [] } }), null);
  }
});

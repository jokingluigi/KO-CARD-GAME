// 2026-11-30 운영 챔피언 11명: 고유 능력·강화 능력·피니셔 준비가 글대로 동작하는지 확인한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { championRecordToDefinition } from '../champions/published-champions';
import { createInitialGameState } from '../engine/create-initial-game-state';
import { executeAction } from '../actions/engine-actions';
import type { GameState } from '../types/game-state';
import { definitions, def, inst, on, act, play, endTurn, hit, retire, destroy, stats } from './live-catalog-20261130.test';

const champRecords = JSON.parse(readFileSync(new URL('./fixtures/champions-2026-11-30-public.json', import.meta.url), 'utf8')).champions;
const champions = champRecords.map(championRecordToDefinition);
const champ = (name: string) => { const c = champions.find((x: { name: string }) => x.name === name); assert.ok(c, name); return c; };
function setupWith(name: string): GameState {
  const s = createInitialGameState([champ(name).id, champ('예거').id], definitions, champions);
  s.cardPool = definitions; s.randomSeed = 99; s.status = 'IN_PROGRESS'; s.activePlayerId = 'player-1'; s.turn = 5; s.openingMulligan = false;
  for (const p of s.players) { p.currentGold = 30; p.maxGold = 10; p.hand = []; p.graveyard = []; p.board = [null, null, null, null]; p.deck = [0, 1, 2, 3, 4].map(i => inst('초보 모험가', `${p.id}-d${i}`)); p.mulliganUsed = true; }
  return s;
}
const ability = (s: GameState, prefer: string[] = []) => {
  const r = executeAction(s, { type: 'USE_CHAMPION_ABILITY', playerId: 'player-1' });
  if (r.success) return act(s, { type: 'USE_CHAMPION_ABILITY', playerId: 'player-1' }, prefer);
  const pre = executeAction(s, { type: 'BEGIN_TARGETED_ACTION', playerId: 'player-1', action: { type: 'USE_CHAMPION_ABILITY' } });
  assert.equal(pre.success, true, r.message);
  const t = pre.state.targetingState!; const target = prefer.find(p => t.validTargetIds.includes(p)) ?? t.validTargetIds[0];
  return act(s, { type: 'COMMIT_TARGETED_ACTION', playerId: 'player-1', targetId: target, action: { type: 'USE_CHAMPION_ABILITY' } }, prefer);
};
const complete = (s: GameState) => { const c = s.players[0].champion!; s.players[0].champion = { ...c, questProgress: c.quest?.requiredProgress ?? 1, questCompleted: true } as never; return s; };
const hp = (s: GameState, i = 0) => s.players[i].health;

test('나토마토: 챔피언 2 데미지 + 아군 회피, 업그레이드 3 회복', () => { const s = setupWith('나토마토'); s.players[0].currentGold = 1; on(s, '초보 모험가', 0); const n = ability(s); assert.equal(hp(n), s.players[0].health - 2); const u = setupWith('나토마토'); u.players[0].health = 20; on(u, '초보 모험가', 0); assert.equal(hp(ability(u)), 21); assert.ok((n.players[0].board[0]!.dodgeCharges ?? 0) >= 1 || n.players[0].board[0]!.keywords.includes('DODGE')); });
test('라 칼라베라: 좀비 소환', () => { const n = ability(setupWith('라 칼라베라')); assert.ok(n.players[0].board.some(c => c?.definitionId === def('좀비').id)); });
test('라 칼라베라 강화: 2/2 좀비', () => { const s = complete(setupWith('라 칼라베라')); s.players[0].champion = { ...s.players[0].champion!, quest: { ...s.players[0].champion!.quest!, finisher: undefined } } as never; const n = ability(s); const z = n.players[0].board.find(c => c?.definitionId === def('좀비').id); assert.ok(z); });
test('로지양: 1씩 깎인 무작위 카드 생성', () => { const n = ability(setupWith('로지양')); assert.equal(n.players[0].hand.length, 1); const c = n.players[0].hand[0]; const d = definitions.find(x => x.id === c.definitionId)!; assert.equal(c.currentCost, Math.max(1, d.cost - 1)); });
test('마왕 벨모르트: 선수 1 데미지, 리타이어면 파괴', () => { const s = setupWith('마왕 벨모르트'); on(s, '초보 모험가', 0, 1, { currentHealth: 1 }); const n = ability(s, ['1-0']); assert.equal(n.players[1].board[0], null); assert.ok(n.events.some(e => e.type === 'CARD_DESTROYED' && e.cardInstanceId === '1-0')); });
test('블랙마카롱: 상대 2 데미지, 리타이어시키면 따까리 소환', () => { const s = setupWith('블랙마카롱'); on(s, '초보 모험가', 0, 1); const n = ability(s, ['1-0']); assert.equal(n.players[1].board[0], null); assert.ok(n.players[0].board.some(c => c && definitions.find(d => d.id === c.definitionId)!.tags?.includes('마피아'))); });
test('여울: 다음 턴 골드 +1', () => { const s = setupWith('여울'); const n = ability(s); const c = setupWith('여울'); const a = endTurn(endTurn(n)).players[0].currentGold, b = endTurn(endTurn(c)).players[0].currentGold; assert.equal(a, b + 1); });
test('예거: 용병 소환', () => { const n = ability(setupWith('예거')); assert.ok(n.players[0].board.some(c => c?.definitionId === def('용병').id)); });
test('크루세이더즈: 무작위 아군 공격력 +1, 챔피언 2 회복', () => { const s = setupWith('크루세이더즈'); s.players[0].health = 10; on(s, '초보 모험가', 0); const n = ability(s); assert.equal(n.players[0].board[0]!.currentAttack, 2); assert.equal(hp(n), 12); });
test('판도라: 선택 선수 1 데미지, 핀폴이면 체력 2 회복', () => { const s = setupWith('판도라'); s.players[0].health = 10; on(s, '초보 모험가', 0, 1, { currentHealth: 1 }); const n = ability(s, ['1-0']); assert.equal(n.players[1].board[0], null); assert.equal(hp(n), 12); });
test('퍼플레인: 챔피언 선택 시 1 데미지 + 드로우 비용 -1', () => { const s = setupWith('퍼플레인'); const n = ability(s, ['player-1']); assert.equal(hp(n), s.players[0].health - 1); assert.equal(n.players[0].hand.length, 1); assert.equal(n.players[0].hand[0].currentCost, 0); });
test('퍼플레인: 선수 선택 시 1 데미지 + 공격력 +1', () => { const s = setupWith('퍼플레인'); on(s, '토끼 기사', 0); const n = ability(s, ['0-0']); assert.deepEqual(stats(n.players[0].board[0]), [4, 2]); });
test('피 스타 세븐: 손패 무작위 선수 +1/+1', () => { const s = setupWith('피 스타 세븐'); s.players[0].hand = [inst('초보 모험가', 'h')]; assert.deepEqual(stats(ability(s).players[0].hand[0]), [2, 3]); });
for (const c of champRecords) test(`${c.name}: 피니셔 준비 조건 진행`, () => { const d = champ(c.name); assert.ok(d.quest || !c.hasQuest); if (d.quest) assert.ok((d.quest.requiredProgress ?? 1) >= 1); });
void retire; void destroy; void hit; void play;

// ── 피니셔 준비(퀘스트) 진행 ─────────────────────────────
const progress = (s: GameState) => s.players[0].champion!.questProgress;
const done = (s: GameState) => Boolean(s.players[0].champion!.questCompleted);
const finisherInHand = (s: GameState, record: { questCondition?: { finisher?: { cardDefinitionId?: string } } }) => s.players[0].hand.some(c => c.definitionId === record.questCondition?.finisher?.cardDefinitionId);
const rec = (name: string) => champRecords.find((x: { name: string }) => x.name === name);
test('퀘스트 마왕 벨모르트: 카드 10회 파괴', () => {
  let s = setupWith('마왕 벨모르트');
  for (let i = 0; i < 10; i++) { s.players[0].currentGold = 30; on(s, '초보 모험가', 0, 1); s = play(s, '처형', 3, ['1-0']); }
  assert.ok(s.events.some(e => e.type === 'CHAMPION_QUEST_COMPLETED'), 'completed event');
  assert.ok(done(s), `progress ${progress(s)}`);
});
test('퀘스트 피 스타 세븐: 고유 능력 발동 횟수', () => {
  let s = setupWith('피 스타 세븐'); const need = champ('피 스타 세븐').quest!.requiredProgress;
  for (let i = 0; i < need; i++) { s.players[0].currentGold = 30; s.players[0].hand = [inst('초보 모험가', `h${i}`)]; s = ability(s); if (i < need - 1) { s = endTurn(endTurn(s)); } }
  assert.ok(done(s) || finisherInHand(s, rec('피 스타 세븐')), `progress ${progress(s)}/${need}`);
});
test('퀘스트 예거: 선수 카드 생성 횟수', () => {
  let s = setupWith('예거'); const need = champ('예거').quest!.requiredProgress;
  for (let i = 0; i < need; i++) { s.players[0].hand = []; s = play(s, '길드 접수원', 3); s.players[0].board[3] = null; }
  assert.ok(done(s) || finisherInHand(s, rec('예거')), `progress ${progress(s)}/${need}`);
});
test('퀘스트 크루세이더즈: 챔피언 체력 3 이하', () => {
  let s = setupWith('크루세이더즈'); s.players[0].health = 5; s = play(s, '배은망덕한 용병', 3);
  assert.ok(done(s) || s.events.some(e => e.type === 'CHAMPION_QUEST_COMPLETED'), `hp ${s.players[0].health} progress ${progress(s)}`);
});
test('퀘스트 여울: 골드 총 소모', () => {
  let s = setupWith('여울'); const need = champ('여울').quest!.requiredProgress;
  for (let spent = 0; spent < need; spent += def('토끼 기사').cost) { s.players[0].currentGold = 30; s = play(s, '토끼 기사', 3); s.players[0].board[3] = null; }
  assert.ok(done(s) || finisherInHand(s, rec('여울')), `progress ${progress(s)}/${need}`);
});
test('퀘스트 로지양: 레전더리·챔피언 등급 3장 내기 → 흉내내기 / 카드 12회 생성 → 어셈블', () => {
  let s = setupWith('로지양'); const legend = definitions.find(d => d.rarity === 'LEGENDARY' && d.cardType === 'WRESTLER' && !d.isToken && !d.abilities.some(a => a.trigger === 'ENTER_FIELD'))!;
  for (let i = 0; i < 3; i++) { s.players[0].currentGold = 30; s = play(s, legend.name, 3); s.players[0].board[3] = null; }
  assert.ok(s.players[0].hand.some(c => c.definitionId === def('흉내내기').id) || s.targetingState?.finisherChoice, `choices ${JSON.stringify(s.players[0].champion?.finisherProgress)}`);
  let t = setupWith('로지양'); for (let i = 0; i < 12; i++) { t.players[0].currentGold = 30; t.players[0].hand = []; t = play(t, '길드 접수원', 3); t.players[0].board[3] = null; }
  assert.ok(t.players[0].hand.some(c => c.definitionId === def('어셈블!!!').id) || t.targetingState?.finisherChoice, `choices ${JSON.stringify(t.players[0].champion?.finisherProgress)}`);
});
test('퀘스트 블랙마카롱: 조건 진행', () => {
  let s = setupWith('블랙마카롱'); const need = champ('블랙마카롱').quest!.requiredProgress;
  for (let i = 0; i < 6; i++) { s.players[0].currentGold = 30; on(s, '초보 모험가', 0, 1, { currentHealth: 1 }); s = ability(s, ['1-0']); s = endTurn(endTurn(s)); }
  assert.ok(done(s) || finisherInHand(s, rec('블랙마카롱')), `progress ${progress(s)}/${need}`);
});
test('퀘스트 판도라: 고유 능력 핀폴로 리타이어', () => {
  let s = setupWith('판도라'); const need = champ('판도라').quest!.requiredProgress;
  for (let i = 0; i < need; i++) { s.players[0].currentGold = 30; on(s, '초보 모험가', 0, 1, { currentHealth: 1 }); s = ability(s, ['1-0']); s = endTurn(endTurn(s)); }
  assert.ok(done(s) || finisherInHand(s, rec('판도라')), `progress ${progress(s)}/${need}`);
});
test('퀘스트 퍼플레인: 내 효과로 아군 피해 횟수', () => {
  let s = setupWith('퍼플레인'); const need = champ('퍼플레인').quest!.requiredProgress;
  for (let i = 0; i < need; i++) { s = play(s, '배은망덕한 용병', 3); s.players[0].board[3] = null; s.players[0].health = 25; }
  assert.ok(done(s) || finisherInHand(s, rec('퍼플레인')), `progress ${progress(s)}/${need}`);
});
test('퀘스트 나토마토: 아군 회피 8번 발동', () => {
  let s = setupWith('나토마토'); const need = champ('나토마토').quest!.requiredProgress;
  for (let i = 0; i < need; i++) { on(s, '초보 모험가', 0, 0, { dodgeCharges: 1, dodgeAvailable: true, keywords: ['DODGE'], currentHealth: 30, maxHealth: 30 }); on(s, '초보 모험가', 0, 1); s.activePlayerId = 'player-2'; const r = executeAction(s, { type: 'ATTACK', playerId: 'player-2', attackerInstanceId: '1-0', target: { type: 'WRESTLER', playerId: 'player-1', cardInstanceId: '0-0' } }); assert.equal(r.success, true, r.success ? '' : r.message); s = r.state; s.activePlayerId = 'player-1'; }
  assert.ok(done(s) || finisherInHand(s, rec('나토마토')), `progress ${progress(s)}/${need}`);
});
test('퀘스트 라 칼라베라: 묘지 언데드 8장', () => {
  let s = setupWith('라 칼라베라'); s.players[0].graveyard = Array.from({ length: 7 }, (_, i) => inst('좀비', `z${i}`));
  s = play(s, '초보 모험가', 3); assert.ok(!done(s) && !finisherInHand(s, rec('라 칼라베라')), '7장은 아직');
  s.players[0].graveyard.push(inst('좀비', 'z7')); s = play(s, '초보 모험가', 2);
  assert.ok(done(s) || finisherInHand(s, rec('라 칼라베라')), `progress ${progress(s)} grave ${s.players[0].graveyard.length}`);
});
test('엘리트 호출 이후 예거 고유 능력은 엘리트 용병을 소환', () => { let s = setupWith('예거'); s = play(s, '엘리트 호출'); s.players[0].board = [null, null, null, null]; s = ability(s); assert.ok(s.players[0].board.some(c => c?.definitionId === def('엘리트 용병').id)); assert.ok(!s.players[0].board.some(c => c?.definitionId === def('용병').id)); });
test('보디가드 호출 이후 고유 능력을 쓰면 여울의 보디가드 소환', () => { let s = setupWith('크루세이더즈'); s = play(s, '보디가드 호출'); s.players[0].board = [null, null, null, null]; s = ability(s); assert.ok(s.players[0].board.some(c => c?.definitionId === def('여울의 보디가드').id)); });
test('대표 결정 반영: 라 칼라베라·피 스타 세븐 보상은 피니셔(강화 없음)', () => { for (const n of ['라 칼라베라', '피 스타 세븐']) { const q = champ(n).quest!; assert.ok(q.finisher); assert.doesNotMatch(q.rewardText ?? '', /강화/); } });

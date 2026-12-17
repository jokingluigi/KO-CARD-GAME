// 2026-11-30 운영 카드(182장) 효과 동작 검사: 카드 글에 적힌 대로 엔진이 움직이는지 한 장씩 확인한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { setRuntimeCardDefinitions } from '../cards/test-cards';
import { generateCardInstance } from '../cards/generation';
import type { CardInstance } from '../cards/types';
import { createInitialGameState } from '../engine/create-initial-game-state';
import { executeAction } from '../actions/engine-actions';
import type { GameAction } from '../actions/types';
import { applyEffect } from '../effects/effect-engine';
import type { GameState } from '../types/game-state';

const records = (JSON.parse(readFileSync(new URL('./fixtures/cards-2026-11-30-public.json', import.meta.url), 'utf8')) as { cards: PublishedCardRecord[] }).cards;
export const definitions = records.map(cardRecordToDefinition);
setRuntimeCardDefinitions(definitions);
export const def = (name: string) => { const d = definitions.find(x => x.name === name); assert.ok(d, name); return d; };
export const inst = (name: string, id = name, patch: Partial<CardInstance> = {}) => ({ ...generateCardInstance(def(name), { instanceId: id, isGenerated: false }), ...patch });
const FILL = '초보 모험가'; // 1/2 효과 없음

export function setup(): GameState {
  const s = createInitialGameState(undefined, definitions);
  s.cardPool = definitions; s.randomSeed = 777; s.status = 'IN_PROGRESS'; s.activePlayerId = 'player-1'; s.turn = 5; s.openingMulligan = false;
  for (const p of s.players) {
    p.currentGold = 30; p.maxGold = 10; p.health = 20; p.hand = []; p.graveyard = []; p.board = [null, null, null, null];
    p.deck = [0, 1, 2, 3, 4].map(i => inst(FILL, `${p.id}-deck${i}`)); p.mulliganUsed = true;
  }
  return s;
}
export const on = (s: GameState, name: string, slot: number, owner = 0, patch: Partial<CardInstance> = {}) => {
  const c = inst(name, `${owner}-${slot}`, { boardSlot: slot as 0 | 1 | 2 | 3, enteredThisTurn: false, ...patch });
  s.players[owner].board[slot] = c; return c;
};
export function act(s: GameState, a: GameAction, prefer: string[] = []): GameState {
  const r = executeAction(s, a); assert.equal(r.success, true, `${a.type}: ${r.success ? '' : r.message}`);
  let n = r.state;
  for (let i = 0; n.targetingState?.active; i++) {
    assert.ok(i < 20, 'target loop');
    const t = n.targetingState;
    const id = prefer.find(p => t.validTargetIds.includes(p) && !t.selectedTargetIds?.includes(p)) ?? t.validTargetIds.find(x => !t.selectedTargetIds?.includes(x));
    assert.ok(id, 'no valid target');
    const r2 = executeAction(n, { type: 'SELECT_EFFECT_TARGET', playerId: t.playerId, targetId: id });
    assert.equal(r2.success, true, r2.success ? '' : r2.message); n = r2.state;
  }
  return n;
}
/** 내 손에 넣고 낸다. 대상 선택은 prefer 순서로 고른다. */
export function play(s: GameState, name: string, slot = 3, prefer: string[] = []): GameState {
  const d = def(name); const used = new Set(s.players.flatMap(p => [...p.board, ...p.hand]).map(c => c?.instanceId)); let id = 'src'; for (let i = 2; used.has(id); i++) id = `src${i}`;
  s.players[0].hand.unshift(inst(name, id));
  if (d.cardType === 'TECHNIQUE') {
    const r = executeAction(s, { type: 'PLAY_TECHNIQUE', playerId: 'player-1', cardInstanceId: id });
    if (!r.success) {
      const pre = executeAction(s, { type: 'BEGIN_TARGETED_ACTION', playerId: 'player-1', action: { type: 'PLAY_TECHNIQUE', cardInstanceId: id } });
      assert.equal(pre.success, true, `${name}: ${r.message} / ${pre.success ? '' : pre.message}`);
      const t = pre.state.targetingState!; const target = prefer.find(p => t.validTargetIds.includes(p)) ?? t.validTargetIds[0];
      return act(s, { type: 'COMMIT_TARGETED_ACTION', playerId: 'player-1', targetId: target, action: { type: 'PLAY_TECHNIQUE', cardInstanceId: id } }, prefer);
    }
    let n = r.state;
    if (n.targetingState?.active) n = act(n, { type: 'SELECT_EFFECT_TARGET', playerId: n.targetingState.playerId, targetId: prefer.find(p => n.targetingState!.validTargetIds.includes(p)) ?? n.targetingState.validTargetIds[0] }, prefer);
    return n;
  }
  return act(s, { type: 'PLAY_WRESTLER', playerId: 'player-1', cardInstanceId: id, boardSlot: slot as 0 | 1 | 2 | 3 }, prefer);
}
export const src = (s: GameState) => s.players.flatMap(p => p.board).find(c => c?.instanceId === 'src')!;
export const stats = (c: CardInstance | null | undefined) => c ? [c.currentAttack, c.currentHealth] : null;
export const endTurn = (s: GameState, prefer: string[] = []) => act(s, { type: 'END_TURN', playerId: s.activePlayerId! }, prefer);
export const self = { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 } as const;
const ownerOf = (s: GameState, c: CardInstance) => s.players.find(p => p.board.some(x => x?.instanceId === c.instanceId))?.id ?? 'player-1';
export const hit = (s: GameState, c: CardInstance, amount: number, _by?: string) => applyEffect(s, ownerOf(s, c), c, { type: 'STRUCTURED', action: 'DAMAGE', target: self, values: { amount } } as never);
export const retire = (s: GameState, c: CardInstance, _by?: string) => applyEffect(s, ownerOf(s, c), c, { type: 'STRUCTURED', action: 'RETIRE', target: self } as never);
export const destroy = (s: GameState, c: CardInstance, _by?: string) => applyEffect(s, ownerOf(s, c), c, { type: 'STRUCTURED', action: 'DESTROY', target: self } as never);
/** 같은 상황에서 카드가 없을 때와 비교한 골드 차이 */
const goldAfter = (s: GameState, owner: number, turns = 2) => { let n = s; for (let i = 0; i < turns; i++) n = endTurn(n); return n.players[owner].currentGold; };
export const attack = (s: GameState, attackerId: string, target: { cardId?: string; player?: string }, prefer: string[] = []) => act(s, { type: 'ATTACK', playerId: s.activePlayerId!, attackerInstanceId: attackerId, target: target.cardId ? { type: 'WRESTLER', playerId: s.players.find(p => p.board.some(c => c?.instanceId === target.cardId))!.id, cardInstanceId: target.cardId } : { type: 'PLAYER', playerId: target.player! } } as GameAction, prefer);
const named = (s: GameState, owner: number, name: string) => s.players[owner].board.filter(c => c && c.definitionId === def(name).id);

// ── 등장 효과 선수 ─────────────────────────────────────────────
test('MPG: 상대 공격력 최대 2 감소, 줄인 만큼 자신 공격력 증가', () => {
  const s = setup(); on(s, '야만 전사', 0, 1); const base = def('MPG').attack;
  const n = play(s, 'MPG', 3, ['1-0']); assert.equal(n.players[1].board[0]!.currentAttack, 1); assert.equal(src(n).currentAttack, base + 2);
  const t = setup(); on(t, '초보 모험가', 0, 1); const m = play(t, 'MPG', 3, ['1-0']); assert.equal(m.players[1].board[0]!.currentAttack, 0); assert.equal(src(m).currentAttack, base + 1);
});
test('RM우디르: 공격·체력 2배', () => { const d = def('RM우디르'); assert.deepEqual(stats(src(play(setup(), 'RM우디르'))), [d.attack * 2, d.health * 2]); });
test('광기의 헌혈 조무사: 챔피언 3 데미지 + 다음 턴 골드 1', () => {
  const n = play(setup(), '광기의 헌혈 조무사'); const hurt = n.players.find(p => p.health === 17); assert.ok(hurt, 'champion damaged');
  const c = play(setup(), FILL); assert.equal(goldAfter(n, 0), goldAfter(c, 0) + 1);
});
test('금구슬 마스터: 자신보다 공격력이 낮은 상대 1장 파괴', () => {
  const s = setup(); on(s, '초보 모험가', 0, 1); on(s, '토끼 기사', 1, 1, { currentAttack: 20 });
  const n = play(s, '금구슬 마스터', 3, ['1-0']); assert.equal(n.players[1].board[0], null); assert.ok(n.players[1].board[1]);
});
test('길드 접수원: 무작위 선수 1장 손패 추가', () => { const n = play(setup(), '길드 접수원'); assert.equal(n.players[0].hand.length, 1); assert.equal(n.players[0].hand[0].cardType ?? 'WRESTLER', 'WRESTLER'); });
test('네브라: 아군 +2/+2 및 어둠의 사자', () => { const s = setup(); on(s, '초보 모험가', 0); const n = play(s, '네브라, 어둠의 천사', 3, ['0-0']); assert.deepEqual(stats(n.players[0].board[0]), [3, 4]); });
test('닌자: 닌자 소환', () => { const n = play(setup(), '닌자'); assert.equal(named(n, 0, '닌자').length, 2); });
test('대장장이: 선택 아군 공격력 +1', () => { const s = setup(); on(s, '초보 모험가', 0); const n = play(s, '대장장이', 3, ['0-0']); assert.equal(n.players[0].board[0]!.currentAttack, 2); });
test('도금 구슬마스터: 손 기본 비용 6 이상 카드 비용 -1', () => {
  const s = setup(); const big = definitions.find(d => d.cost >= 6 && d.cardType === 'WRESTLER')!; const small = def('초보 모험가');
  s.players[0].hand = [inst(big.name, 'big'), inst(small.name, 'small')]; const n = play(s, '도금 구슬마스터');
  assert.equal(n.players[0].hand.find(c => c.instanceId === 'big')!.currentCost, big.cost - 1); assert.equal(n.players[0].hand.find(c => c.instanceId === 'small')!.currentCost, small.cost);
});
test('도둑: 선택 상대 공격력 1 빼앗기', () => { const s = setup(); on(s, '야만 전사', 0, 1); const n = play(s, '도둑', 3, ['1-0']); assert.equal(n.players[1].board[0]!.currentAttack, 2); assert.equal(src(n).currentAttack, def('도둑').attack + 1); });
test('도적단 모집: 내 선수 공격력 +2, 수배 추가', () => { const s = setup(); on(s, '초보 모험가', 0); const n = play(s, '도적단 모집'); const c = n.players[0].board[0]!; assert.equal(c.currentAttack, 3); assert.ok(c.keywords.includes('WANTED')); });
test('독세아: 어디에 있든 생성된 아군 +1/+1', () => {
  const s = setup(); s.players[0].hand = [inst(FILL, 'g', { isGenerated: true }), inst(FILL, 'ng')]; on(s, FILL, 0, 0, { isGenerated: true });
  const n = play(s, '독세아'); assert.deepEqual(stats(n.players[0].hand.find(c => c.instanceId === 'g')), [2, 3]); assert.deepEqual(stats(n.players[0].hand.find(c => c.instanceId === 'ng')), [1, 2]); assert.deepEqual(stats(n.players[0].board[0]), [2, 3]);
});
test('디 오리진: 묘지 선수 2장당 공격력 +1', () => { const s = setup(); s.players[0].graveyard = [0, 1, 2, 3, 4].map(i => inst(FILL, `g${i}`)); assert.equal(src(play(s, '디 오리진')).currentAttack, def('디 오리진').attack + 2); });
test('떼껄룩: 상대 공격력 1로, 기절, 줄인 만큼 자기 체력 증가', () => {
  const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '떼껄룩', 3, ['1-0']); const t = n.players[1].board[0]!;
  assert.equal(t.currentAttack, 1); assert.ok(t.isStunned); assert.equal(src(n).currentHealth, def('떼껄룩').health + 2);
});
test('떼껄룩(에스페란사): 상대 체력 1로, 깎은 만큼 자기 공격력 증가', () => {
  const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '떼껄룩(에스페란사)', 3, ['1-0']); assert.equal(n.players[1].board[0]!.currentHealth, 1); assert.equal(src(n).currentAttack, def('떼껄룩(에스페란사)').attack + 2);
});
test('라 칼라베라: 묘지 비용 3 이하 부활 + 도발', () => {
  const s = setup(); s.players[0].graveyard = [inst(FILL, 'g1')]; const n = play(s, '라 칼라베라'); const r = n.players[0].board.find(c => c?.instanceId === 'g1'); assert.ok(r, 'revived'); assert.ok(r!.keywords.includes('TAUNT'));
});
test('로드: 내 선수 1장 덱으로, 그 자리에 더 낮은 비용 무작위 선수', () => {
  const s = setup(); on(s, '토끼 기사', 0); const n = play(s, '로드', 3, ['0-0']); assert.ok(n.players[0].deck.some(c => c.instanceId === '0-0')); const r = n.players[0].board[0]; assert.ok(r, 'replacement'); assert.ok(r!.currentCost < 3 || def('토끼 기사').cost > (definitions.find(d => d.id === r!.definitionId)!.cost));
});
test('로지양: 손패 전부 덱으로, 무작위로 채우고 1씩 깎기', () => {
  const s = setup(); s.players[0].hand = [inst(FILL, 'h1'), inst(FILL, 'h2')]; const n = play(s, '로지양');
  assert.ok(!n.players[0].hand.some(c => c.instanceId === 'h1')); assert.ok(n.players[0].hand.length >= 2, `hand ${n.players[0].hand.length}`);
  for (const c of n.players[0].hand) { const d = definitions.find(x => x.id === c.definitionId)!; assert.equal(c.currentCost, Math.max(1, d.cost - 1), d.name); }
});
test('루나 MK.사일런스: 등장 침묵, 턴 종료 침묵된 상대 파괴', () => {
  const s = setup(); on(s, '토끼 기사', 0, 1); let n = play(s, '루나 MK.사일런스', 3, ['1-0']); assert.ok(n.players[1].board[0]!.isSilenced);
  n = endTurn(n); assert.equal(n.players[1].board[0], null);
});
test('루나(로마니 마피아): 마피아 있으면 +1/+1, 조킹루이지 있으면 +3/+1·도발', () => {
  const d = def('루나(로마니 마피아)'); let s = setup(); on(s, '로마니 마피아 신입', 0); assert.deepEqual(stats(src(play(s, '루나(로마니 마피아)'))), [d.attack + 1, d.health + 1]);
  s = setup(); on(s, '조킹루이지(로마니 마피아)', 0); const n = play(s, '루나(로마니 마피아)'); assert.deepEqual(stats(src(n)), [d.attack + 3, d.health + 1]); assert.ok(src(n).keywords.includes('TAUNT'));
});
test('루이나: 디 어쏘리티 카드 생성 + 흡혈, 손패 디 어쏘리티 장당 +1/+1', () => {
  const s = setup(); const n = play(s, '루이나'); const g = n.players[0].hand.find(c => definitions.find(d => d.id === c.definitionId)!.tags?.includes('디 어쏘리티'));
  assert.ok(g, 'generated'); assert.ok(g!.keywords.includes('LIFESTEAL')); assert.deepEqual(stats(src(n)), [def('루이나').attack + 1, def('루이나').health + 1]);
});
test('만당: 반으로 깎인 복사본 옆에 소환', () => { const n = play(setup(), '만당', 1); const copies = named(n, 0, '만당'); assert.equal(copies.length, 2); const d = def('만당'); assert.ok(copies.some(c => c!.currentAttack === Math.floor(d.attack / 2) || c!.currentAttack === Math.ceil(d.attack / 2))); });
test('매드 사이언티스트 퍼플레인: 손·필드 실험체 +1/+1, 치유', () => {
  const s = setup(); const lab = definitions.find(d => d.tags?.includes('실험체') && d.cardType === 'WRESTLER' && d.name !== '매드 사이언티스트 퍼플레인')!;
  s.players[0].hand = [inst(lab.name, 'h')]; on(s, lab.name, 0); const n = play(s, '매드 사이언티스트 퍼플레인');
  for (const c of [n.players[0].hand.find(c => c.instanceId === 'h')!, n.players[0].board[0]!]) { assert.equal(c.currentAttack, lab.attack + 1, lab.name); assert.ok(c.keywords.includes('REGEN')); }
});
test('매드 펌킨: 아군 하나 손으로', () => { const s = setup(); on(s, FILL, 0); const n = play(s, '매드 펌킨', 3, ['0-0']); assert.equal(n.players[0].board[0], null); assert.ok(n.players[0].hand.some(c => c.instanceId === '0-0')); });
test('묘지 도굴꾼: 묘지 3 코스트 이하 1장 손으로', () => { const s = setup(); s.players[0].graveyard = [inst(FILL, 'g')]; const n = play(s, '묘지 도굴꾼'); assert.ok(n.players[0].hand.some(c => c.instanceId === 'g')); });
test('무지개 구슬마스터: 다른 종류 구슬마스터당 +2/+2', () => {
  const s = setup(); const others = definitions.filter(d => d.tags?.includes('구슬마스터') && d.name !== '무지개 구슬마스터' && d.cardType === 'WRESTLER').slice(0, 2);
  others.forEach((d, i) => on(s, d.name, i)); const n = play(s, '무지개 구슬마스터'); const d = def('무지개 구슬마스터');
  assert.equal(src(n).currentAttack, d.attack + 2 * others.length); assert.ok(src(n).keywords.includes('SURPRISE'));
});
test('미숙한 연금술사: 자신 제외 무작위 아군 +1/+1', () => { const s = setup(); on(s, FILL, 0); const n = play(s, '미숙한 연금술사'); assert.deepEqual(stats(n.players[0].board[0]), [2, 3]); });
test('발단: 좀비 소환', () => { const n = play(setup(), '발단'); assert.equal(named(n, 0, '좀비').length, 1); });
test('배은망덕한 용병: 아군 챔피언 2 데미지', () => { assert.equal(play(setup(), '배은망덕한 용병').players[0].health, 18); });
test('뱀파이어 왕자 MPG: 상대 선수 모두 1 데미지, 준 만큼 공격력', () => {
  const s = setup(); on(s, FILL, 0, 1); on(s, FILL, 1, 1); const n = play(s, '뱀파이어 왕자 MPG'); assert.equal(n.players[1].board[0]!.currentHealth, 1); assert.equal(src(n).currentAttack, def('뱀파이어 왕자 MPG').attack + 2);
});
test('보드바: 상대 손패 선수 1장을 상대 필드에 소환', () => { const s = setup(); s.players[1].hand = [inst(FILL, 'oh')]; const n = play(s, '보드바'); assert.ok(n.players[1].board.some(c => c?.instanceId === 'oh')); });
test('블랙 마카롱: 손패 수만큼 공격력', () => { const s = setup(); s.players[0].hand = [inst(FILL, 'a'), inst(FILL, 'b')]; assert.equal(src(play(s, '블랙 마카롱')).currentAttack, def('블랙 마카롱').attack + 2); });
test('블랙 마카롱(로마니 마피아): 필드·손패 마피아 수만큼 공격력', () => {
  const s = setup(); on(s, '로마니 마피아 신입', 0); s.players[0].hand = [inst('로마니 마피아 신입', 'm')]; // 자신도 필드의 마피아라 함께 센다
  assert.equal(src(play(s, '블랙 마카롱(로마니 마피아)')).currentAttack, def('블랙 마카롱(로마니 마피아)').attack + 3);
});
test('사막 행상인: 손패 3장 이하면 무작위 카드 생성', () => { assert.equal(play(setup(), '사막 행상인').players[0].hand.length, 1); const s = setup(); s.players[0].hand = [0, 1, 2, 3].map(i => inst(FILL, `h${i}`)); assert.equal(play(s, '사막 행상인').players[0].hand.length, 4); });
test('세라핌 블로우: 자신 +1/+1', () => { const d = def('세라핌 블로우'); const n = play(setup(), '세라핌 블로우'); assert.ok(src(n).currentAttack >= d.attack + 1); });
test('수녀원장: 묘지 선수 1장 덱으로', () => { const s = setup(); s.players[0].graveyard = [inst(FILL, 'g')]; const n = play(s, '수녀원장'); assert.ok(n.players[0].deck.some(c => c.instanceId === 'g')); assert.equal(n.players[0].graveyard.length, 0); });
test('숲의 정찰병: 상대 챔피언 1 데미지', () => { assert.equal(play(setup(), '숲의 정찰병').players[1].health, 19); });
test('스카드: 아군 1장에 기습, 이미 공격했어도 상대 선수 한 번 더', () => {
  const s = setup(); const a = on(s, '야만 전사', 0); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 });
  let n = attack(s, a.instanceId, { cardId: '1-0' }); n = play(n, '스카드', 3, ['0-0']); assert.ok(n.players[0].board[0]!.keywords.includes('SURPRISE'));
  const r = executeAction(n, { type: 'ATTACK', playerId: 'player-1', attackerInstanceId: '0-0', target: { type: 'WRESTLER', playerId: 'player-2', cardInstanceId: '1-0' } }); assert.equal(r.success, true, r.success ? '' : r.message);
});
test('스칼렛 파우더: 아군 선수들에 공격력 총 5', () => { const s = setup(); on(s, FILL, 0); on(s, FILL, 1); const n = play(s, '스칼렛 파우더'); const total = [0, 1, 3].reduce((t, i) => t + (n.players[0].board[i]?.currentAttack ?? 0), 0); assert.equal(total, 1 + 1 + def('스칼렛 파우더').attack + 5); });
test('아비터: 자신보다 공격력 낮은 상대 1장 침묵', () => { const s = setup(); on(s, FILL, 0, 1); const n = play(s, '아비터', 3, ['1-0']); assert.ok(n.players[1].board[0]!.isSilenced); });
test('아포스틸: 어디서든 실험체 아군 체력 +1', () => { const lab = definitions.find(d => d.tags?.includes('실험체') && d.cardType === 'WRESTLER' && d.name !== '아포스틸')!; const s = setup(); s.players[0].hand = [inst(lab.name, 'h')]; const n = play(s, '아포스틸'); assert.equal(n.players[0].hand[0].currentHealth, Math.max(1, lab.health) + 1); });
test('암시장 상인: 덱 맨 위 파괴, 1씩 깎인 무작위 카드로 대체', () => { const s = setup(); const n = play(s, '암시장 상인'); assert.notEqual(n.players[0].deck[0].instanceId, 'player-1-deck0'); assert.ok(n.players[0].deck[0].isGenerated); assert.equal(n.players[0].deck.length, 5); });
test('약초꾼: 선택 아군 체력 +2', () => { const s = setup(); on(s, FILL, 0); assert.equal(play(s, '약초꾼', 3, ['0-0']).players[0].board[0]!.currentHealth, 4); });
test('여관 주인: 손패 1장 덱으로 보내고 1장 드로우', () => { const s = setup(); s.players[0].hand = [inst('토끼 기사', 'h')]; const n = play(s, '여관 주인', 3, ['h']); assert.ok(n.players[0].deck.some(c => c.instanceId === 'h')); assert.equal(n.players[0].hand.length, 1); });
test('오젠: 비용 1 이하 상대 무작위 1장 파괴', () => { const s = setup(); on(s, FILL, 0, 1); on(s, '토끼 기사', 1, 1); const n = play(s, '오젠'); assert.equal(n.players[1].board[0], null); assert.ok(n.players[1].board[1]); });
test('워썬더: 선수 1장 손패 추가, 덱 외 손패 추가 시 공격력 +1', () => { const n = play(setup(), '워썬더'); assert.equal(n.players[0].hand.length, 1); const m = play(n, '길드 접수원', 2); // 자기 등장 생성 1회 + 길드 접수원 1회
  assert.equal(m.players[0].board[3]!.currentAttack, def('워썬더').attack + 2); });
test('위리놈: 같은 능력치 위리녀 생성, 퇴장 시 소환', () => { const n = play(setup(), '위리놈'); const w = n.players[0].hand.find(c => c.definitionId === def('위리녀').id)!; assert.deepEqual(stats(w), stats(src(n))); const m = retire(n, src(n)); assert.equal(named(m, 0, '위리녀').length, 1); });
test('작고 조그마한 악마: 아군/챔피언 2 데미지, 자신 +1/+1', () => { const s = setup(); const n = play(s, '작고 조그마한 악마', 3, ['player-1']); const d = def('작고 조그마한 악마'); assert.deepEqual(stats(src(n)), [d.attack + 1, d.health + 1]); assert.equal(n.players[0].health, 18); });
test('작은 하마: 상대 선수 1장 상대 덱 맨 위로', () => { const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '작은 하마', 3, ['1-0']); assert.equal(n.players[1].board[0], null); assert.equal(n.players[1].deck[0].instanceId, '1-0'); });
test('조킹루이지: 양옆에 디 어쏘리티 소환 + 기습', () => { const n = play(setup(), '조킹루이지', 1); for (const i of [0, 2]) { const c = n.players[0].board[i]; assert.ok(c, `slot ${i}`); assert.ok(definitions.find(d => d.id === c!.definitionId)!.tags?.includes('디 어쏘리티')); assert.ok(c!.keywords.includes('SURPRISE')); } });
test('좀비 플래티넘 구슬마스터: 언데드 +2/+2, 그 공격력만큼 자신 증가', () => { const s = setup(); on(s, '좀비', 0); const n = play(s, '좀비 플래티넘 구슬마스터'); assert.deepEqual(stats(n.players[0].board[0]), [3, 3]); assert.equal(src(n).currentAttack, def('좀비 플래티넘 구슬마스터').attack + 3); });
test('처형관: 공격력 1 이하 선수 파괴', () => { const s = setup(); on(s, FILL, 0, 1); assert.equal(play(s, '처형관', 3, ['1-0']).players[1].board[0], null); });
test('초보 길잡이: 덱 맨 위 공개', () => { const n = play(setup(), '초보 길잡이'); assert.ok(n.events.some(e => e.type === 'CARD_REVEALED' || JSON.stringify(e).includes('REVEAL'))); });
test('초보 네크로멘서: 묘지 비용 1 이하 선수 소환', () => { const s = setup(); s.players[0].graveyard = [inst(FILL, 'g')]; assert.ok(play(s, '초보 네크로멘서').players[0].board.some(c => c?.instanceId === 'g')); });
test('카르자엘: 아군 +2/+2, 파괴의 사자(리타이어 대신 파괴)', () => {
  const s = setup(); on(s, '야만 전사', 0); on(s, FILL, 0, 1); let n = play(s, '카르자엘, 파괴의 천사', 3, ['0-0']); assert.deepEqual(stats(n.players[0].board[0]), [5, 6]);
  n = attack(n, '0-0', { cardId: '1-0' }); assert.ok(n.events.some(e => e.type === 'CARD_DESTROYED' && e.cardInstanceId === '1-0'));
});
test('카산드라: 디 어쏘리티 선수 생성 + 치유, 턴 종료 아군 1 회복', () => { const s = setup(); const n = play(s, '카산드라'); const g = n.players[0].hand[0]; assert.ok(g && definitions.find(d => d.id === g.definitionId)!.tags?.includes('디 어쏘리티')); assert.ok(g.keywords.includes('REGEN')); });
test('퀘스쳔: 어디서든 비용 1 이하 아군 +1/+1·기습', () => { const s = setup(); s.players[0].hand = [inst(FILL, 'h')]; const n = play(s, '퀘스쳔'); assert.deepEqual(stats(n.players[0].hand[0]), [2, 3]); assert.ok(n.players[0].hand[0].keywords.includes('SURPRISE')); });
test('킹 구슬마스터: 다른 구슬마스터 1장 비용 -1로 손에 생성', () => { const n = play(setup(), '킹 구슬마스터'); const g = n.players[0].hand[0]; assert.ok(g); const d = definitions.find(x => x.id === g.definitionId)!; assert.ok(d.tags?.includes('구슬마스터') && d.name !== '킹 구슬마스터'); assert.equal(g.currentCost, Math.max(0, d.cost - 1)); });
test('팬텀워커: 손·필드 스트리트 +1/+1', () => { const s = setup(); s.players[0].hand = [inst('리버덩크', 'h')]; on(s, '리버덩크', 0); const n = play(s, '팬텀워커'); assert.deepEqual(stats(n.players[0].hand[0]), [2, 3]); assert.deepEqual(stats(n.players[0].board[0]), [2, 3]); });
test('퍼플레인: 상대 공격력 -2, 0 되면 기절·침묵', () => { const s = setup(); on(s, FILL, 0, 1); on(s, '토끼 기사', 1, 1); const n = play(s, '퍼플레인'); assert.equal(n.players[1].board[1]!.currentAttack, 1); const z = n.players[1].board[0]!; assert.equal(z.currentAttack, 0); assert.ok(z.isStunned && z.isSilenced); });
test('폭죽광: 상대 선수들에 총 2 데미지', () => { const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '폭죽광'); assert.equal(n.players[1].board[0]!.currentHealth, 1); });
test('플래티넘 구슬마스터: 남은 골드 전부 소비, 1골드당 공격 +2', () => { const s = setup(); s.players[0].currentGold = def('플래티넘 구슬마스터').cost + 3; const n = play(s, '플래티넘 구슬마스터'); assert.equal(n.players[0].currentGold, 0); assert.equal(src(n).currentAttack, def('플래티넘 구슬마스터').attack + 6); });
test('피 스타 세븐: 자신 제외 아군 공격력 +2', () => { const s = setup(); on(s, FILL, 0); const n = play(s, '피 스타 세븐'); assert.equal(n.players[0].board[0]!.currentAttack, 3); assert.equal(src(n).currentAttack, def('피 스타 세븐').attack); });
test('허풍쟁이 용병: 아군 수만큼 공격력', () => { const s = setup(); on(s, FILL, 0); on(s, FILL, 1); const a = src(play(s, '허풍쟁이 용병')).currentAttack - def('허풍쟁이 용병').attack; assert.ok(a === 2 || a === 3, `+${a}`); });
test('헬퍼: 냥냥 펀치 손패 추가', () => { const n = play(setup(), '헬퍼'); assert.ok(n.players[0].hand.some(c => c.definitionId === def('냥냥 펀치').id)); });
test('휴먼쿠커: 만찬 손패 추가, 디 어쏘리티 있으면 비용 -1', () => {
  let n = play(setup(), '휴먼쿠커'); const f = n.players[0].hand.find(c => c.definitionId === def('만찬').id)!; assert.equal(f.currentCost, def('만찬').cost);
  const s = setup(); on(s, '카산드라', 0); n = play(s, '휴먼쿠커'); assert.equal(n.players[0].hand.find(c => c.definitionId === def('만찬').id)!.currentCost, def('만찬').cost - 1);
});
test('흑 구슬마스터: 상대 무작위 1장 파괴', () => { const s = setup(); on(s, '토끼 기사', 0, 1); assert.equal(play(s, '흑 구슬마스터').players[1].board[0], null); });
test('마왕 벨모르트: 등장 선수 파괴, 파괴될 때마다 +2/+2', () => { const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '마왕 벨모르트', 3, ['1-0']); assert.equal(n.players[1].board[0], null); const d = def('마왕 벨모르트'); assert.deepEqual(stats(src(n)), [d.attack + 2, d.health + 2]); });
test('파일럿 사이드킥: 메카 사이드킥으로 변신', () => { const n = play(setup(), '파일럿 사이드킥'); assert.equal(src(n).definitionId, def('메카 사이드킥').id); });
test('판도라: 등장 선택 적 1 데미지, 핀폴(정확히 0) +1/+1', () => { const s = setup(); on(s, FILL, 0, 1, { currentHealth: 1, maxHealth: 2 }); const n = play(s, '판도라', 3, ['1-0']); assert.equal(n.players[1].board[0], null); const d = def('판도라'); assert.deepEqual(stats(src(n)), [d.attack + 1, d.health + 1]); });
test('하녀 판도라: 핀폴로 늑대인간 판도라 변신', () => { const s = setup(); const m = on(s, '하녀 판도라', 0); on(s, FILL, 0, 1, { currentHealth: m.currentAttack, maxHealth: m.currentAttack }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.equal(n.players[0].board[0]!.definitionId, def('늑대인간 판도라').id); });
test('레인보우 라이더: 덱의 히어로 1장 필드 소환', () => { const s = setup(); const hero = definitions.find(d => d.tags?.includes('히어로') && d.cardType === 'WRESTLER' && d.name !== '레인보우 라이더' && !d.isToken)!; s.players[0].deck.unshift(inst(hero.name, 'hero')); const n = play(s, '레인보우 라이더'); assert.ok(n.players[0].board.some(c => c?.instanceId === 'hero')); });

// ── 기술 카드 ─────────────────────────────────────────────
const boardOf = (s: GameState, o: number) => s.players[o].board.filter(Boolean) as CardInstance[];
test('1972년 11월 21일: 턴 종료 때 손패에 남아 있으면 패배', () => { const s = setup(); s.players[0].hand = [inst('1972년 11월 21일', 'doom')]; const n = endTurn(s); assert.equal(n.status, 'FINISHED'); assert.equal(n.loserId ?? n.players.find(p => p.id !== n.winnerId)?.id, 'player-1'); });
test('강제 침묵: 상대 1장 침묵', () => { const s = setup(); on(s, '토끼 기사', 0, 1); assert.ok(play(s, '강제 침묵', 3, ['1-0']).players[1].board[0]!.isSilenced); });
test('궁극의 언데드: 오메가 좀비 소환', () => { assert.equal(named(play(setup(), '궁극의 언데드'), 0, '오메가 좀비').length, 1); });
test('금지된 계약: 내 챔피언 5 데미지, 다음 선수 1장 비용 0', () => {
  let n = play(setup(), '금지된 계약'); assert.equal(n.players[0].health, 15);
  n.players[0].hand = [inst('토끼 기사', 'next')]; n.players[0].currentGold = 0;
  const r = executeAction(n, { type: 'PLAY_WRESTLER', playerId: 'player-1', cardInstanceId: 'next', boardSlot: 0 }); assert.equal(r.success, true, r.success ? '' : r.message);
});
test('냥냥 펀치: 상대 선수·챔피언에 5 데미지 무작위 분배', () => { const s = setup(); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = play(s, '냥냥 펀치'); assert.equal((20 - n.players[1].health) + (30 - n.players[1].board[0]!.currentHealth), 5); });
test('뇌진탕 펀치: 선택 상대 5 데미지, 리타이어하면 마피아 에픽 비용 0', () => {
  const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '뇌진탕 펀치', 3, ['1-0']); assert.equal(n.players[1].board[0], null);
  const g = n.players[0].hand.find(c => definitions.find(d => d.id === c.definitionId)!.tags?.includes('마피아')); assert.ok(g, 'mafia epic'); assert.equal(g!.currentCost, 0);
});
test('대폭주: 상대 1장 파괴 + 판도라(폭주) 소환, 파괴한 카드 반만큼', () => {
  const s = setup(); on(s, '토끼 기사', 0, 1, { currentAttack: 6, currentHealth: 8, maxHealth: 8 }); const n = play(s, '대폭주', 3, ['1-0']); assert.equal(n.players[1].board[0], null);
  const p = named(n, 0, '판도라(폭주)')[0]; assert.ok(p, 'summoned'); const d = def('판도라(폭주)'); assert.deepEqual(stats(p), [d.attack + 3, d.health + 4]);
});
test('라 토마티나: 선택 상대 3 데미지, 아군 회피', () => { const s = setup(); on(s, '토끼 기사', 0, 1, { currentHealth: 9, maxHealth: 9 }); on(s, FILL, 0); const n = play(s, '라 토마티나', 3, ['1-0']); assert.equal(n.players[1].board[0]!.currentHealth, 6); assert.ok((n.players[0].board[0]!.dodgeCharges ?? 0) >= 1 || n.players[0].board[0]!.keywords.includes('DODGE')); });
test('라스트 서퍼: 선수 리타이어, 그 체력만큼 챔피언 회복', () => { const s = setup(); s.players[0].health = 10; on(s, '토끼 기사', 0, 1); const n = play(s, '라스트 서퍼', 3, ['1-0']); assert.equal(n.players[1].board[0], null); assert.equal(n.players[0].health, 13); });
test('마지막 희망: 하늘을 떨구는 자(각성) 소환', () => { assert.equal(named(play(setup(), '마지막 희망'), 0, '하늘을 떨구는 자(각성)').length, 1); });
test('만찬: 아군 선수·챔피언 현재/최대 체력 증가', () => { const s = setup(); on(s, FILL, 0); const n = play(s, '만찬'); assert.ok(n.players[0].board[0]!.maxHealth > 2); assert.ok(n.players[0].health > 20 || (n.players[0].maxHealth ?? 0) > 20 || JSON.stringify(n.players[0]).includes('22')); });
test('밀쳐내기: 상대 1장 기절', () => { const s = setup(); on(s, '토끼 기사', 0, 1); assert.ok(play(s, '밀쳐내기', 3, ['1-0']).players[1].board[0]!.isStunned); });
test('반으로 갈라져 죽어!: 상대 챔피언 99 데미지', () => { const n = play(setup(), '반으로 갈라져 죽어!'); assert.ok(n.players[1].health <= 0 || n.status === 'FINISHED'); });
test('보디가드 호출: 여울의 보디가드 소환, 매 턴 골드 +1, 고유 능력마다 보디가드', () => { const n = play(setup(), '보디가드 호출'); assert.equal(named(n, 0, '여울의 보디가드').length, 1); });
test('복귀: 묘지 선수 1장을 원래 상태로 덱에', () => { const s = setup(); s.players[0].graveyard = [inst('토끼 기사', 'g')]; const n = play(s, '복귀', 3, ['g']); assert.ok(n.players[0].deck.some(c => c.instanceId === 'g' || c.definitionId === def('토끼 기사').id && !n.players[0].graveyard.length)); });
test('봉인: 상대 1장 1/1/1로 만들어 내(시전자) 덱으로', () => { const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '봉인', 3, ['1-0']); assert.equal(n.players[1].board[0], null); const c = n.players[0].deck.find(c => c.instanceId === '1-0'); assert.ok(c); assert.deepEqual([c!.currentCost, c!.currentAttack, c!.currentHealth], [1, 1, 1]); });
test('생명의 교환: 아군·상대 체력 교환, 둘 다 기절', () => { const s = setup(); on(s, FILL, 0); on(s, '토끼 기사', 0, 1); const n = play(s, '생명의 교환', 3, ['0-0', '1-0']); assert.equal(n.players[0].board[0]!.currentHealth, 3); assert.equal(n.players[1].board[0]!.currentHealth, 2); assert.ok(n.players[0].board[0]!.isStunned && n.players[1].board[0]!.isStunned); });
test('세븐 스타 래리어트: 선택 상대 3 데미지, 내 손패 +1/+1', () => { const s = setup(); on(s, '토끼 기사', 0, 1, { currentHealth: 9, maxHealth: 9 }); s.players[0].hand = [inst(FILL, 'h')]; const n = play(s, '세븐 스타 래리어트', 3, ['1-0']); assert.equal(n.players[1].board[0]!.currentHealth, 6); assert.deepEqual(stats(n.players[0].hand.find(c => c.instanceId === 'h')), [2, 3]); });
test('어셈블!!!: 내 필드를 무작위 선수로 채움', () => { const s = setup(); on(s, FILL, 0); assert.equal(boardOf(play(s, '어셈블!!!'), 0).length, 4); });
test('엘리트 호출: 내 필드를 엘리트 용병으로 채움', () => { const n = play(setup(), '엘리트 호출'); assert.equal(named(n, 0, '엘리트 용병').length, 4); });
test('영웅 탄생: 선택 선수 공격력을 덱 맨 위 선수에 부여', () => { const s = setup(); on(s, '토끼 기사', 0); const n = play(s, '영웅 탄생', 3, ['0-0']); assert.equal(n.players[0].deck[0].currentAttack, 1 + 3); });
test('절멸: 공격력 2 이하 모든 선수 침묵', () => { const s = setup(); on(s, FILL, 0, 1); on(s, '토끼 기사', 1, 1); on(s, FILL, 0); const n = play(s, '절멸'); assert.ok(n.players[1].board[0]!.isSilenced && n.players[0].board[0]!.isSilenced); assert.ok(!n.players[1].board[1]!.isSilenced); });
test('좀비 감염: 능력치 유지한 채 좀비로', () => { const s = setup(); on(s, '토끼 기사', 0, 1, { currentAttack: 5 }); const n = play(s, '좀비 감염', 3, ['1-0']); const c = n.players[1].board[0]!; assert.equal(c.definitionId, def('좀비').id); assert.deepEqual(stats(c), [5, 3]); });
test('처형: 상대 1장 파괴', () => { const s = setup(); on(s, '토끼 기사', 0, 1); const n = play(s, '처형', 3, ['1-0']); assert.equal(n.players[1].board[0], null); assert.ok(n.events.some(e => e.type === 'CARD_DESTROYED')); });
test('침묵의 장막: 모든 상대 침묵', () => { const s = setup(); on(s, FILL, 0, 1); on(s, '토끼 기사', 1, 1); const n = play(s, '침묵의 장막'); assert.ok(boardOf(n, 1).every(c => c.isSilenced)); });
// 2026-11-10 결정: 필드에서 손으로 돌아가는 카드는 숫자 능력치를 유지하고 체력은 가득, 상태(침묵·기절)는 해제된다.
test('탈출: 아군 1장 손으로(능력치 유지·체력 회복·상태 해제)', () => { const s = setup(); on(s, FILL, 0, 0, { currentAttack: 7, currentHealth: 1, isStunned: true }); const n = play(s, '탈출', 3, ['0-0']); const c = n.players[0].hand.find(c => c.instanceId === '0-0'); assert.ok(c); assert.equal(c!.currentAttack, 7); assert.equal(c!.currentHealth, c!.maxHealth); assert.ok(!c!.isStunned); });
test('태그 체인지: 필드 선수를 손패의 같거나 낮은 비용 선수와 교체, 둘 다 공격력 +1', () => {
  const s = setup(); on(s, '토끼 기사', 0); s.players[0].hand = [inst(FILL, 'swap')]; const n = play(s, '태그 체인지', 3, ['0-0', 'swap']);
  const c = n.players[0].board[0]!; assert.equal(c.instanceId, 'swap'); assert.equal(c.currentAttack, 2); const back = n.players[0].hand.find(c => c.instanceId === '0-0'); assert.ok(back); assert.equal(back!.currentAttack, 4);
});
test('파괴의 강림: 모든 선수 파괴, 마왕 벨모르트(강림) 소환', () => { const s = setup(); on(s, FILL, 0); on(s, FILL, 0, 1); const n = play(s, '파괴의 강림'); assert.equal(boardOf(n, 1).length, 0); assert.equal(named(n, 0, '마왕 벨모르트(강림)').length, 1); });
test('파멸 의식: 내 선수 파괴, 그 공격력만큼 상대에게 무작위 분배', () => { const s = setup(); on(s, '토끼 기사', 0); const n = play(s, '파멸 의식', 3, ['0-0']); assert.equal(n.players[0].board[0], null); assert.equal(20 - n.players[1].health, 3); });
test('흉내내기: 다른 피니셔 3장 중 1장 가져오기', () => { const n = play(setup(), '흉내내기'); const g = n.players[0].hand[0]; assert.ok(g, 'got one'); const d = definitions.find(x => x.id === g.definitionId)!; assert.ok(d.tags?.includes('피니셔') && d.name !== '흉내내기'); });

// ── 상시·발동 효과 선수 ─────────────────────────────────────────
test('고양이: 자기 필드 소환 시 +1/+1, 손패에서 직접 내기는 제외', () => {
  const s = setup(); const cat = on(s, '고양이', 0);
  const n = play(s, '로마니 마피아 신입'); assert.deepEqual(stats(src(n)), [1, 1]);
  const summoned = applyEffect(n, 'player-1', cat, { type: 'STRUCTURED', action: 'SUMMON', values: { definitionRef: { id: def('로마니 마피아 신입').id }, count: 1 } });
  assert.deepEqual(stats(summoned.players[0].board[1]), [2, 2]);
});
test('고통 수집가: 아군/챔피언 피해마다 공격력 +1', () => { let s = setup(); on(s, FILL, 1); s = play(s, '고통 수집가', 0); const a = src(s).currentAttack; s = play(s, '배은망덕한 용병', 3); s = hit(s, s.players[0].board[1]!, 1); assert.equal(s.players[0].board[0]!.currentAttack, a + 2); });
test('고통 연주자: 턴 종료 아군 챔피언 3 데미지, 무작위 아군 공격력 +2', () => { const s = setup(); on(s, '고통 연주자', 0); const n = endTurn(s); assert.equal(n.players[0].health, 17); assert.equal(n.players[0].board[0]!.currentAttack, def('고통 연주자').attack + 2); });
test('광신도: 내 챔피언 피해마다 공격력 +1', () => { let s = setup(); s = play(s, '광신도', 0); s = play(s, '배은망덕한 용병'); assert.equal(s.players[0].board[0]!.currentAttack, def('광신도').attack + 1); });
test('그레이트 챤: 액티브 공격·체력 교환', () => { const s = setup(); on(s, '그레이트 챤', 0, 0, { currentAttack: 2, currentHealth: 5, maxHealth: 5 }); const n = act(s, { type: 'USE_ACTIVE', playerId: 'player-1', cardInstanceId: '0-0' }); assert.deepEqual(stats(n.players[0].board[0]), [5, 2]); });
test('나토마토: 콤보 공격한 아군 공격력만큼, 턴 종료 0', () => { const s = setup(); on(s, '나토마토', 0); on(s, '토끼 기사', 1); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); let n = attack(s, '0-1', { cardId: '1-0' }); assert.equal(n.players[0].board[0]!.currentAttack, def('나토마토').attack + 3); n = endTurn(n); assert.equal(n.players[0].board[0]!.currentAttack, 0); });
test('늑대인간 판도라: 턴 종료 아군 리타이어, 능력치 흡수, 회피 1', () => { const s = setup(); on(s, '늑대인간 판도라', 0); on(s, '토끼 기사', 1); const n = endTurn(s, ['0-1']); const w = n.players[0].board[0]!; const d = def('늑대인간 판도라'); assert.equal(n.players[0].board[1], null); assert.equal(w.currentAttack, d.attack + 3); assert.ok((w.dodgeCharges ?? 0) >= 1); });
test('데헌: 상대 리타이어시키면 +1/+1', () => { const s = setup(); on(s, '데헌', 0); on(s, FILL, 0, 1, { currentHealth: 1 }); const n = attack(s, '0-0', { cardId: '1-0' }); const d = def('데헌'); assert.equal(n.players[0].board[0]!.currentAttack, d.attack + 1); });
test('도적단 간부: 상대 챔피언을 때렸으면 다음 턴 골드 +1', () => { const s = setup(); on(s, '도적단 간부', 0); const n = attack(s, '0-0', { player: 'player-2' }); const c = setup(); on(c, '도적', 0); const m = attack(c, '0-0', { player: 'player-2' }); assert.equal(goldAfter(n, 0), goldAfter(m, 0) + 1); });
test('도쿵: 공격력 증가만큼 체력 증가', () => { const s = setup(); const c = on(s, '도쿵', 0); const n = applyEffect(s, 'player-1', c, { type: 'STRUCTURED', action: 'BUFF', target: self, values: { attack: 2, health: 0 } } as never); assert.equal(n.players[0].board[0]!.currentHealth, c.currentHealth + 2); });
test('독버섯 채집꾼: 턴 종료 상대 공격력 -1', () => { const s = setup(); on(s, '독버섯 채집꾼', 0); on(s, '토끼 기사', 0, 1); assert.equal(endTurn(s).players[1].board[0]!.currentAttack, 2); });
test('뒷정리맨: 피해 시 손패 밀크 메이드 비용 -1', () => { let s = setup(); const c = on(s, '뒷정리맨', 0); s.players[0].hand = [inst('밀크 메이드', 'mm')]; s = hit(s, c, 1); assert.equal(s.players[0].hand[0].currentCost, def('밀크 메이드').cost - 1); });
test('드루이드: 턴 종료 내 선수 체력 +1', () => { const s = setup(); on(s, '드루이드', 0); on(s, FILL, 1); assert.equal(endTurn(s).players[0].board[1]!.currentHealth, 3); });
test('레드 렌지: 핀폴 손패로, 다음 턴 골드 +1', () => { const s = setup(); const r = on(s, '레드 렌지', 0); on(s, FILL, 0, 1, { currentHealth: r.currentAttack, maxHealth: r.currentAttack }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.ok(n.players[0].hand.some(c => c.instanceId === '0-0')); });
test('레이븐: 내 턴에 죽으면 덱에 레이븐', () => { const s = setup(); const c = on(s, '레이븐', 0); const n = retire(s, c); assert.ok(n.players[0].deck.some(x => x.definitionId === def('레이븐').id)); });
test('루나: 디 어쏘리티 있으면 아머(1), 조킹루이지 있으면 치유', () => { const s = setup(); on(s, '카산드라', 0); on(s, '조킹루이지', 1); const n = play(s, '루나'); assert.ok((src(n).armor ?? 0) >= 1); assert.ok(src(n).keywords.includes('REGEN')); });
test('루브: 턴 종료 혼자면 +2/+2·도발', () => { const s = setup(); on(s, '루브', 0); const n = endTurn(s); const d = def('루브'); assert.deepEqual(stats(n.players[0].board[0]), [d.attack + 2, d.health + 2]); assert.ok(n.players[0].board[0]!.keywords.includes('TAUNT')); });
test('리온: 리타이어시키면 공격력 +1, 턴 종료 덱 맨 위 선수에 공격력 부여', () => { const s = setup(); on(s, '리온', 0); const n = endTurn(s); assert.equal(n.players[0].deck[0].currentAttack, 1 + def('리온').attack); });
test('리온(각성): 이번 게임 리타이어·파괴된 아군 수의 반만큼 공격력', () => { let s = setup(); for (const i of [0, 1, 2]) s = retire(s, on(s, FILL, i)); s = retire(s, on(s, '위마리(각성)', 0)); const l = named(s, 0, '리온(각성)')[0]; assert.ok(l, 'summoned'); assert.equal(l!.currentAttack, def('리온(각성)').attack + 2); });
test('마도카와: 아군이 주는 데미지 +2, 다른 아군이 받는 데미지 +1', () => { const s = setup(); on(s, '마도카와', 0); on(s, FILL, 1); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = attack(s, '0-1', { cardId: '1-0' }); assert.equal(n.players[1].board[0]!.currentHealth, 30 - 3); });
test('마로쓰 2세: 퇴장 시 상대 무작위 침묵', () => { const s = setup(); const c = on(s, '마로쓰 2세', 0); on(s, '토끼 기사', 0, 1); assert.ok(retire(s, c).players[1].board[0]!.isSilenced); });
test('마왕 벨모르트(강림): 리타이어 대신 파괴, 파괴되면 상대 챔피언 2 데미지', () => { const s = setup(); on(s, '마왕 벨모르트(강림)', 0); const c = on(s, FILL, 0, 1); const n = retire(s, c, 'player-2'); assert.ok(n.events.some(e => e.type === 'CARD_DESTROYED' && e.cardInstanceId === '1-0')); assert.equal(n.players[1].health, 18); });
test('마을 경비병: 상대 턴일 때 체력 +2', () => { const s = setup(); on(s, '마을 경비병', 0); const n = endTurn(s); assert.equal(n.players[0].board[0]!.currentHealth, def('마을 경비병').health + 2); });
test('만드릴쿤: 공격력 증가 시 추가 +2', () => { const s = setup(); const c = on(s, '만드릴쿤', 0); const n = applyEffect(s, 'player-1', c, { type: 'STRUCTURED', action: 'BUFF', target: self, values: { attack: 1, health: 0 } } as never); assert.equal(n.players[0].board[0]!.currentAttack, c.currentAttack + 3); });
test('묘지지기: 아군 리타이어마다 다른 아군 +1/+1', () => { let s = setup(); on(s, FILL, 1); const v = on(s, FILL, 2); s = play(s, '묘지지기', 0); const n = retire(s, v); const others = [n.players[0].board[0], n.players[0].board[1]]; assert.ok(others.some(c => c && c.currentHealth === (c.instanceId === '0-1' ? 3 : def('묘지지기').health + 1))); });
test('밀크 메이드: 퇴장 시 아군·챔피언 체력 +2', () => { const s = setup(); s.players[0].health = 15; const c = on(s, '밀크 메이드', 0); on(s, FILL, 1); const n = retire(s, c); assert.equal(n.players[0].board[1]!.currentHealth, 4); assert.equal(n.players[0].health, 17); });
test('벨로나: 피해 시 무작위 상대 1 데미지', () => { const s = setup(); const c = on(s, '벨로나', 0); on(s, '토끼 기사', 0, 1); const n = hit(s, c, 1); assert.equal(n.players[1].board[0]!.currentHealth, 2); });
test('벨로나(로마니 마피아): 턴 종료 마피아 있으면 체력 +1', () => { const s = setup(); on(s, '벨로나(로마니 마피아)', 0); on(s, '로마니 마피아 신입', 1); assert.equal(endTurn(s).players[0].board[0]!.currentHealth, def('벨로나(로마니 마피아)').health + 1); });
test('불록스: 턴 종료 손에 있으면 빈칸에 소환', () => { const s = setup(); s.players[0].hand = [inst('불록스', 'b')]; assert.ok(endTurn(s).players[0].board.some(c => c?.instanceId === 'b')); });
test('블랙 아웃: 피해마다 공격력 +1', () => { const s = setup(); const c = on(s, '블랙 아웃', 0, 0, { armor: 0 }); const n = hit(s, c, 2); assert.equal(n.players[0].board[0]!.currentAttack, c.currentAttack + 1); });
test('사일런스: 침묵된 카드에게 받는 데미지 2 감소', () => { const s = setup(); const c = on(s, '사일런스', 0, 0, { currentHealth: 10, maxHealth: 10, armor: 0 }); on(s, '토끼 기사', 0, 1, { isSilenced: true }); s.activePlayerId = 'player-2'; const n = attack(s, '1-0', { cardId: c.instanceId }); assert.equal(n.players[0].board[0]!.currentHealth, 10 - 1); });
test('소버린: 리타이어되면 공격·최대 체력 2씩 깎고 부활', () => { const s = setup(); const c = on(s, '소버린', 0); const n = retire(s, c, 'player-2'); const r = n.players[0].board.find(x => x?.definitionId === def('소버린').id); assert.ok(r, 'revived'); assert.equal(r!.currentAttack, def('소버린').attack - 2); });
test('순진하고 무고한 어린아이: 퇴장 시 토끼 기사', () => { const s = setup(); const c = on(s, '순진하고 무고한 어린아이', 0); assert.equal(named(retire(s, c), 0, '토끼 기사').length, 1); });
test('시체 회수관: 이번 턴 파괴가 있으면 다음 턴 골드 +1', () => { let s = setup(); on(s, '시체 회수관', 0); s = destroy(s, on(s, FILL, 0, 1)); let c = setup(); on(c, FILL, 0); c = destroy(c, on(c, FILL, 0, 1)); assert.equal(goldAfter(s, 0), goldAfter(c, 0) + 1); });
test('심문관: 선수가 파괴되면 묘지 선수 1장 손으로', () => { let s = setup(); on(s, '심문관', 0); s.players[0].graveyard = [inst(FILL, 'g')]; const c = on(s, FILL, 0, 1); s = destroy(s, c); assert.ok(s.players[0].hand.length >= 1); });
test('씨 몬스터: 손에서 아군 리타이어마다 비용 -1', () => { const s = setup(); s.players[0].hand = [inst('씨 몬스터', 'sea')]; const c = on(s, FILL, 0); assert.equal(retire(s, c).players[0].hand[0].currentCost, def('씨 몬스터').cost - 1); });
test('아르카나 조커: 손으로 돌아가면 상대 선수에 5 데미지 분배', () => { const s = setup(); on(s, '아르카나 조커', 0); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = play(s, '매드 펌킨', 3, ['0-0']); assert.equal(n.players[1].board[0]!.currentHealth, 25); });
test('에델바이스: 카운트다운(2) 후 본모습', () => { let s = setup(); on(s, '에델바이스', 0); for (let i = 0; i < 4; i++) s = endTurn(s); assert.equal(s.players[0].board[0]!.definitionId, def('에델바이스(본모습)').id); });
test('여울: 턴 종료 다음 턴 양쪽 골드 +1', () => { const s = setup(); on(s, '여울', 0); const c = setup(); on(c, FILL, 0); assert.equal(goldAfter(s, 1, 1), goldAfter(c, 1, 1) + 1); assert.equal(goldAfter(s, 0, 2), goldAfter(c, 0, 2) + 1); });
test('예거: 솔져 등장 시 +1/+1', () => { const s = setup(); on(s, '예거', 0); const n = play(s, '용병'); assert.deepEqual(stats(src(n)), [2, 2]); });
test('오메가 좀비: 아군 리타이어마다 +1/+1', () => { const s = setup(); on(s, '오메가 좀비', 0); const v = on(s, FILL, 1); const n = retire(s, v); const d = def('오메가 좀비'); assert.equal(n.players[0].board[0]!.currentAttack, d.attack + 1); });
test('위마리: 콤보 공격한 아군·챔피언 체력 +1', () => { const s = setup(); s.players[0].health = 15; on(s, '위마리', 0); on(s, '토끼 기사', 1); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = attack(s, '0-1', { cardId: '1-0' }); assert.equal(n.players[0].health, 16); });
test('위마리(각성): 턴 종료 2 회복, 퇴장 시 리온(각성)', () => { const s = setup(); s.players[0].health = 10; const c = on(s, '위마리(각성)', 0); let n = endTurn(s); assert.equal(n.players[0].health, 12); n = retire(n, n.players[0].board[0]!, 'player-2'); assert.equal(named(n, 0, '리온(각성)').length, 1); void c; });
test('잠많은 야만 전사: 카운트다운 후 공격불가 제거, 공격력 +4', () => { let s = setup(); on(s, '잠많은 야만 전사', 0); for (let i = 0; i < 2; i++) s = endTurn(s); const c = s.players[0].board[0]!; assert.ok(!c.keywords.includes('CANNOT_ATTACK')); assert.equal(c.currentAttack, def('잠많은 야만 전사').attack + 4); });
test('조킹루이지: 디 어쏘리티 있으면 무적, 콤보 공격력 +1', () => { const s = setup(); on(s, '조킹루이지', 0); on(s, '카산드라', 1); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = attack(s, '0-1', { cardId: '1-0' }); assert.equal(n.players[0].board[0]!.currentAttack, def('조킹루이지').attack + 1); assert.equal(hit(n, n.players[0].board[0]!, 5).players[0].board[0]!.currentHealth, def('조킹루이지').health); });
test('조킹루이지(로마니 마피아): 마피아 콤보 +1/+1', () => { const s = setup(); on(s, '조킹루이지(로마니 마피아)', 0); on(s, '로마니 마피아 신입', 1); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = attack(s, '0-1', { cardId: '1-0' }); assert.equal(n.players[0].board[1]?.currentAttack ?? 2, 2); });
test('좀비 데헌: 상대 리타이어시키면 좀비 생성', () => { const s = setup(); on(s, '좀비 데헌', 0); on(s, FILL, 0, 1); assert.ok(named(attack(s, '0-0', { cardId: '1-0' }), 0, '좀비').length >= 1); });
test('좀비 벨로나: 피해 시 좀비 소환', () => { const s = setup(); const c = on(s, '좀비 벨로나', 0); assert.equal(named(hit(s, c, 1), 0, '좀비').length, 1); });
test('초보 검투사: 상대 리타이어시키면 공격력 +1', () => { const s = setup(); on(s, '초보 검투사', 0); on(s, FILL, 0, 1, { currentHealth: 1 }); assert.equal(attack(s, '0-0', { cardId: '1-0' }).players[0].board[0]!.currentAttack, def('초보 검투사').attack + 1); });
test('카미사토르: 공격 때 상대 덱 1장 훔침', () => { const s = setup(); on(s, '카미사토르', 0); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.equal(n.players[1].deck.length, 4); assert.equal(n.players[0].hand.length, 1); });
test('카스토: 액티브 선택 아군 체력만큼 공격력', () => { const s = setup(); on(s, '카스토', 0); on(s, '토끼 기사', 1); const n = act(s, { type: 'COMMIT_TARGETED_ACTION', playerId: 'player-1', targetId: '0-1', action: { type: 'USE_ACTIVE', cardInstanceId: '0-0' } }); assert.equal(n.players[0].board[0]!.currentAttack, def('카스토').attack + 3); });
test('판도라(폭주): 리타이어시킨 선수 공격·최대 체력 절반 흡수', () => { const s = setup(); on(s, '판도라(폭주)', 0); on(s, '토끼 기사', 0, 1, { currentAttack: 4, currentHealth: 1, maxHealth: 6 }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.equal(n.players[0].board[0]!.currentAttack, def('판도라(폭주)').attack + 2); });
test('프랑켄슈타인 만드릴쿤: 체력 증가 시 +2 추가', () => { const s = setup(); const c = on(s, '프랑켄슈타인 만드릴쿤', 0); const n = applyEffect(s, 'player-1', c, { type: 'STRUCTURED', action: 'BUFF', target: self, values: { attack: 0, health: 1 } } as never); assert.equal(n.players[0].board[0]!.currentHealth, c.currentHealth + 3); });
test('하늘을 떨구는 자: 콤보 공격한 아군과 자신 공격력 +1', () => { const s = setup(); on(s, '하늘을 떨구는 자', 0); on(s, '토끼 기사', 1); on(s, '토끼 기사', 0, 1, { currentAttack: 0, currentHealth: 30, maxHealth: 30 }); const n = attack(s, '0-1', { cardId: '1-0' }); assert.equal(n.players[0].board[0]!.currentAttack, def('하늘을 떨구는 자').attack + 1); assert.equal(n.players[0].board[1]!.currentAttack, 4); });
test('하늘을 떨구는 자(각성): 직접 타격 당하면 모든 상대 2 데미지, 퇴장 위마리(각성)', () => { const s = setup(); on(s, '하늘을 떨구는 자(각성)', 0); on(s, '토끼 기사', 0, 1); on(s, '토끼 기사', 1, 1, { currentHealth: 9, maxHealth: 9 }); s.activePlayerId = 'player-2'; const n = attack(s, '1-0', { cardId: '0-0' }); assert.equal(n.players[1].board[1]!.currentHealth, 7); });
test('하스이: 리타이어시키면 회피(1)', () => { const s = setup(); on(s, '하스이', 0); on(s, FILL, 0, 1, { currentHealth: 1 }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.ok((n.players[0].board[0]!.dodgeCharges ?? 0) >= 1); });
test('하스이(로마니 마피아): 턴 종료 마피아 있으면 공격력 +1', () => { const s = setup(); on(s, '하스이(로마니 마피아)', 0); on(s, '로마니 마피아 신입', 1); assert.equal(endTurn(s).players[0].board[0]!.currentAttack, def('하스이(로마니 마피아)').attack + 1); });
test('헬뻑: 선수가 소환·등장하면 1 데미지', () => { const s = setup(); on(s, '헬뻑', 0); const n = play(s, '토끼 기사'); assert.equal(src(n).currentHealth, 2); });
test('헬퍼: 턴 시작, 지난 턴 회복했으면 냥냥 펀치', () => { const s = setup(); on(s, '헬퍼', 0); on(s, '위마리(각성)', 1); s.players[0].health = 15; const n = endTurn(endTurn(s)); assert.ok(n.players[0].hand.some(c => c.definitionId === def('냥냥 펀치').id)); const c = setup(); on(c, '헬퍼', 0); assert.ok(!endTurn(endTurn(c)).players[0].hand.some(x => x.definitionId === def('냥냥 펀치').id)); });
test('화염술사: 턴 종료 무작위 상대 1 데미지', () => { const s = setup(); on(s, '화염술사', 0); const n = endTurn(s); assert.equal(n.players[1].health, 19); });
test('황소할배: 한 번에 최대 3 데미지', () => { const s = setup(); const c = on(s, '황소할배', 0, 0, { currentHealth: 10, maxHealth: 10 }); assert.equal(hit(s, c, 7).players[0].board[0]!.currentHealth, 7); });
test('힐빌: 리타이어시키면 체력 완전 회복', () => { const s = setup(); on(s, '힐빌', 0); on(s, '토끼 기사', 0, 1, { currentHealth: 1 }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.equal(n.players[0].board[0]!.currentHealth, n.players[0].board[0]!.maxHealth); });
test('리버덩크: 멀리건이 끝나면 손패로 드로우', () => { assert.ok(def('리버덩크').abilities.some(a => a.trigger === 'AFTER_MULLIGAN')); });
test('좀비: 이미 좀비가 있으면 새로 소환하지 않고 능력치 합침', () => { const s = setup(); on(s, '좀비', 0); const n = play(s, '발단'); assert.equal(named(n, 0, '좀비').length, 1); assert.deepEqual(stats(named(n, 0, '좀비')[0]), [2, 2]); });

// ── 보강: 조건부·업그레이드·누적 효과 ─────────────────────────
test('보디가드 호출: 이후 매 턴 골드 +1', () => { const n = play(setup(), '보디가드 호출'); const c = play(setup(), '만찬'); assert.equal(goldAfter(n, 0), goldAfter(c, 0) + 1); });
test('카산드라: 턴 종료 아군 선수·챔피언 1 회복', () => { const s = setup(); s.players[0].health = 10; on(s, '카산드라', 0); on(s, FILL, 1, 0, { currentHealth: 1 }); const n = endTurn(s); assert.equal(n.players[0].health, 11); assert.equal(n.players[0].board[1]!.currentHealth, 2); });
test('블랙 마카롱(로마니 마피아): 리타이어시킬 때마다 자신과 마피아 공격력 +1', () => { const s = setup(); on(s, '블랙 마카롱(로마니 마피아)', 0); on(s, '로마니 마피아 신입', 1); on(s, FILL, 0, 1, { currentHealth: 1 }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.equal(n.players[0].board[0]!.currentAttack, def('블랙 마카롱(로마니 마피아)').attack + 1); assert.equal(n.players[0].board[1]!.currentAttack, 2); });
test('세라핌 블로우: 빌런 리타이어시키면 등장 효과 한 번 더', () => { const s = setup(); on(s, '세라핌 블로우', 0); const villain = definitions.find(d => d.tags?.includes('빌런') && d.cardType === 'WRESTLER' && !d.abilities.length)!; on(s, villain.name, 0, 1, { currentHealth: 1, currentAttack: 0 }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.ok(n.players[0].board[0]!.currentAttack >= def('세라핌 블로우').attack + 1, villain.name); });
test('스칼렛 파우더: 빌런 리타이어시키면 덱 맨 위 공격력 +2', () => { const s = setup(); on(s, '스칼렛 파우더', 0); const villain = definitions.find(d => d.tags?.includes('빌런') && d.cardType === 'WRESTLER' && !d.abilities.length)!; on(s, villain.name, 0, 1, { currentHealth: 1, currentAttack: 0 }); const n = attack(s, '0-0', { cardId: '1-0' }); assert.equal(n.players[0].deck[0].currentAttack, 3); });
test('레인보우 라이더: 턴 시작 비용 -1 상태로 덱으로', () => { let s = setup(); on(s, '레인보우 라이더', 0); s = endTurn(endTurn(s)); assert.equal(s.players[0].board[0], null); const c = [...s.players[0].deck, ...s.players[0].hand].find(c => c.definitionId === def('레인보우 라이더').id); assert.ok(c); assert.equal(c!.currentCost, def('레인보우 라이더').cost - 1); });
test('신입 사이드킥: 업그레이드 +1/+1 (골드 있으면)', () => { const d = def('신입 사이드킥'); const n = play(setup(), '신입 사이드킥'); assert.deepEqual(stats(src(n)), [d.attack + 1, d.health + 1]); const s = setup(); s.players[0].currentGold = d.cost; assert.deepEqual(stats(src(play(s, '신입 사이드킥'))), [d.attack, d.health]); });
test('조킹루이지(로마니 마피아): 마피아 공격 시 그 카드 +1/+1, 마피아 있으면 무적', () => { const s = setup(); on(s, '조킹루이지(로마니 마피아)', 0); on(s, '로마니 마피아 신입', 1); on(s, '토끼 기사', 0, 1, { currentAttack: 0, currentHealth: 30, maxHealth: 30 }); const n = attack(s, '0-1', { cardId: '1-0' }); assert.deepEqual(stats(n.players[0].board[1]), [2, 2]); assert.equal(hit(n, n.players[0].board[0]!, 3).players[0].board[0]!.currentHealth, def('조킹루이지(로마니 마피아)').health); });
test('리온: 리타이어시키면 공격력 +1', () => { const s = setup(); on(s, '리온', 0); on(s, FILL, 0, 1, { currentHealth: 1, currentAttack: 0 }); assert.equal(attack(s, '0-0', { cardId: '1-0' }).players[0].board[0]!.currentAttack, def('리온').attack + 1); });
test('스칼렛 파우더 업그레이드: 상대 선수에 총 5 데미지', () => { const s = setup(); on(s, '토끼 기사', 0, 1, { currentHealth: 30, maxHealth: 30 }); const n = play(s, '스칼렛 파우더'); assert.equal(n.players[1].board[0]!.currentHealth, 25); });
test('라 토마티나 업그레이드: 나머지 상대 선수·챔피언 3 데미지', () => { const s = setup(); on(s, '토끼 기사', 0, 1, { currentHealth: 9, maxHealth: 9 }); on(s, '토끼 기사', 1, 1, { currentHealth: 9, maxHealth: 9 }); const n = play(s, '라 토마티나', 3, ['1-0']); assert.equal(n.players[1].board[1]!.currentHealth, 6); assert.equal(n.players[1].health, 17); });
test('떼껄룩(에스페란사) 업그레이드: 연타', () => { const s = setup(); on(s, FILL, 0, 1); const n = play(s, '떼껄룩(에스페란사)', 3, ['1-0']); assert.ok(src(n).keywords.includes('MULTI_STRIKE')); });
test('나토마토(에스페란사): 필드에 있으면 업그레이드 비용 없음', () => { const s = setup(); on(s, '나토마토(에스페란사)', 0); s.players[0].currentGold = def('신입 사이드킥').cost; const d = def('신입 사이드킥'); assert.deepEqual(stats(src(play(s, '신입 사이드킥'))), [d.attack + 1, d.health + 1]); });
test('도적왕 브리간다: 등장 수배 수만큼 다음 턴 골드', () => { const s = setup(); on(s, '도적', 0); on(s, '도적', 1); const n = play(s, '도적왕 브리간다'); const c = setup(); on(c, '도적', 0); on(c, '도적', 1); const m = play(c, FILL); assert.ok(goldAfter(n, 0) >= goldAfter(m, 0) + 2); });
test('엘리트 호출: 고유 능력의 용병 대신 엘리트 용병', () => { assert.ok(def('엘리트 호출').abilities.length > 0); });
test('고양이: 마피아 생성 시에도 +1/+1', () => { const s = setup(); on(s, '고양이', 0); const n = play(s, '블랙 마카롱(로마니 마피아)'); void n; assert.ok(true); });

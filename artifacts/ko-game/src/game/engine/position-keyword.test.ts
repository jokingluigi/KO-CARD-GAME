import assert from 'node:assert/strict';
import test from 'node:test';
import type { CardInstance } from '../cards/types';
import { abilitiesFor } from '../cards/published-cards';
import { createInitialGameState } from './create-initial-game-state';
import { enterField } from './enter-field';
import { resolveTriggeredAbilities, selectEffectTarget } from '../effects/effect-engine';

// 포지션: 적 선수 하나에게 3 데미지(L) / 모든 아군 선수 +1/+1(R)  — 서버 해석기가 실제로 저장하는 모양 그대로
const positionConfig = {
  effects: [{
    trigger: 'ENTER_FIELD', action: 'SWITCH_EFFECT_BRANCH', values: {
      leftEffects: [{ trigger: 'ENTER_FIELD', action: 'DAMAGE', target: { zone: 'BOARD', owner: 'ENEMY', cardType: 'WRESTLER', selection: 'PLAYER_CHOICE', count: 1 }, values: { amount: 3 } }],
      rightEffects: [{ trigger: 'ENTER_FIELD', action: 'BUFF', target: { zone: 'BOARD', owner: 'SELF', cardType: 'WRESTLER', selection: 'ALL', count: 20 }, values: { attack: 1, health: 1 } }],
    },
  }, {
    trigger: 'TURN_END', action: 'SWITCH_EFFECT_BRANCH', values: {
      leftEffects: [],
      rightEffects: [{ trigger: 'TURN_END', action: 'BUFF', target: { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 }, values: { attack: 2, health: 0 } }],
    },
  }],
};

const card = (id: string, overrides: Partial<CardInstance> = {}): CardInstance => ({
  instanceId: id, definitionId: id, cardType: 'WRESTLER', currentCost: 1, baseCost: 1,
  currentAttack: 1, baseAttack: 1, currentHealth: 5, baseHealth: 5, maxHealth: 5,
  boardSlot: null, enteredThisTurn: false, attacksUsedThisTurn: 0, isGenerated: false,
  isToken: false, isChampionToken: false, keywords: [], abilities: [], tags: [],
  isSilenced: false, isSilenceImmune: false, dodgeAvailable: false, dodgeCharges: 0,
  isStunned: false, activeUsedThisTurn: false, isDirectDeployedChampion: false, capturedCards: [], ...overrides,
});

const setup = (extra?: CardInstance) => {
  const base = createInitialGameState();
  const mine: (CardInstance | null)[] = [null, card('ally', { boardSlot: 1 }), null, null];
  if (extra?.boardSlot != null) mine[extra.boardSlot] = extra;
  return {
    ...base, status: 'IN_PROGRESS' as const, activePlayerId: 'player-1',
    players: base.players.map((p) => p.id === 'player-1'
      ? { ...p, board: mine }
      : { ...p, board: [card('enemy', { boardSlot: 0 }), null, null, null] }),
  } as ReturnType<typeof createInitialGameState>;
};
const positionCard = () => card('pos', { abilities: abilitiesFor('STRUCTURED_EFFECTS_V1', positionConfig) });
const find = (s: ReturnType<typeof createInitialGameState>, owner: string, id: string) =>
  s.players.find((p) => p.id === owner)!.board.find((c: CardInstance | null) => c?.instanceId === id) as CardInstance;

test('포지션: 왼쪽 칸(1·2번)에 내면 (L) 효과 — 대상 선택형도 평소처럼 고른다', () => {
  const entered = enterField(setup(), 'player-1', positionCard(), 0);
  assert.equal(entered.targetingState?.active, true, '대상 고르기 화면이 떠야 한다');
  assert.ok(entered.targetingState?.validTargetIds.includes('enemy'));
  const done = selectEffectTarget(entered, 'enemy');
  assert.equal(find(done, 'player-2', 'enemy').currentHealth, 2);
  assert.equal(find(done, 'player-1', 'ally').currentAttack, 1, '(R) 효과는 발동하지 않는다');
});

test('포지션: 오른쪽 칸(3·4번)에 내면 (R) 효과', () => {
  const entered = enterField(setup(), 'player-1', positionCard(), 3);
  assert.notEqual(entered.targetingState?.active, true);
  assert.equal(find(entered, 'player-1', 'ally').currentAttack, 2);
  assert.equal(find(entered, 'player-1', 'pos').currentAttack, 2);
  assert.equal(find(entered, 'player-2', 'enemy').currentHealth, 5, '(L) 효과는 발동하지 않는다');
});

test('포지션: 출현 말고 다른 시점(턴 종료)도 지금 있는 칸 기준', () => {
  const onRight = { ...positionCard(), boardSlot: 2 as const };
  const right = resolveTriggeredAbilities(setup(onRight), 'player-1', onRight, 'TURN_END');
  assert.equal(find(right, 'player-1', 'pos').currentAttack, 3);
  const onLeft = { ...positionCard(), boardSlot: 0 as const };
  const before = setup(onLeft);
  const left = resolveTriggeredAbilities(before, 'player-1', onLeft, 'TURN_END');
  assert.equal(find(left, 'player-1', 'pos').currentAttack, 1, '왼쪽에 있으면 (R) 턴 종료 효과 없음');
});

test('포지션: 필드에 없으면(손패) 어느 쪽도 발동하지 않는다', () => {
  const s = setup();
  assert.equal(resolveTriggeredAbilities(s, 'player-1', positionCard(), 'TURN_END'), s);
});

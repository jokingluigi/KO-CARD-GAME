import test from 'node:test';
import assert from 'node:assert/strict';
import { planEventFx, multiKoLabel } from './battle-event-fx-plan';

const card = (id: string, o: Record<string, unknown> = {}) => ({ instanceId: id, ownerId: 'p1', zone: 'BOARD', abilities: [], keywords: [], ...o });
const map = (...cards: ReturnType<typeof card>[]) => new Map(cards.map(c => [c.instanceId, c]));

test('필드 선수의 반응 능력이 발동하면 그 카드가 한 번 반짝인다(전투 타격·등장 자체는 제외)', () => {
  const src = card('a', { abilities: [{ trigger: 'SELF_DAMAGED' }] });
  const fx = planEventFx([
    { type: 'STAT_CHANGED', source: { type: 'CARD', cardInstanceId: 'a' }, target: { type: 'CARD', cardInstanceId: 'b' } },
    { type: 'DAMAGE_DEALT', amount: 1, source: { type: 'CARD', cardInstanceId: 'a' }, target: { type: 'CARD', cardInstanceId: 'c' } },
  ] as never, map(src), map(src));
  assert.deepEqual(fx.filter(f => f.kind === 'fired'), [{ kind: 'fired', cardId: 'a', label: '발동' }]);
  const combat = planEventFx([{ type: 'DAMAGE_DEALT', amount: 2, source: { type: 'CARD', cardInstanceId: 'a' }, sourceContext: { sourcePlayerId: 'p1', sourceActionType: 'ATTACK', combatRole: 'ATTACKER' } }] as never, map(src), map(src));
  assert.equal(combat.some(f => f.kind === 'fired'), false);
});

test('퇴장 능력은 "퇴장 발동", 효과로 손패에 들어온 카드는 출처에서 날아간다', () => {
  const src = card('a', { abilities: [{ trigger: 'SELF_RETIRE' }] });
  const fx = planEventFx([
    { type: 'CARD_RETIRED', playerId: 'p1', cardInstanceId: 'a' },
    { type: 'CARD_GENERATED', playerId: 'p1', cardInstanceId: 'n', source: { type: 'CARD', cardInstanceId: 'a' } },
    { type: 'CARD_ADDED_TO_HAND', playerId: 'p1', cardInstanceId: 'n' },
  ] as never, map(src), map(card('a', { zone: 'GRAVE' })));
  assert.ok(fx.some(f => f.kind === 'fired' && f.label === '퇴장 발동'));
  assert.ok(fx.some(f => f.kind === 'hand-gain' && f.sourceCardId === 'a'));
});

test('골드: 턴 시작 충전·비용 지불은 금화 없음, 효과로 얻으면 금화', () => {
  const fx = planEventFx([
    { type: 'GOLD_CHANGED', playerId: 'p1', amount: 3, reason: 'TURN_REFRESH' },
    { type: 'GOLD_CHANGED', playerId: 'p1', amount: -2, reason: 'CARD_COST' },
    { type: 'GOLD_CHANGED', playerId: 'p1', amount: 1, reason: 'CARD_EFFECT', source: { type: 'CARD', cardInstanceId: 'x' } },
  ] as never, new Map(), new Map());
  assert.deepEqual(fx, [{ kind: 'coin', playerId: 'p1', amount: 1, sourceCardId: 'x', fromChampionOf: undefined }]);
});

test('수배 선수를 상대가 쓰러뜨리면 찢어진 수배지, 둘 이상이면 연속 KO', () => {
  const w = card('w', { keywords: ['WANTED'] }), v = card('v');
  const fx = planEventFx([
    { type: 'CARD_RETIRED', playerId: 'p1', cardInstanceId: 'w', sourceContext: { sourcePlayerId: 'p2', sourceActionType: 'ATTACK' } },
    { type: 'CARD_DESTROYED', playerId: 'p1', cardInstanceId: 'v', sourceContext: { sourcePlayerId: 'p2', sourceActionType: 'ATTACK' } },
  ] as never, map(w, v, card('k')), map(card('w', { zone: 'GRAVE' }), card('v', { zone: 'GRAVE' }), card('k')));
  assert.ok(fx.some(f => f.kind === 'wanted' && f.rewardPlayerId === 'p2'));
  assert.ok(fx.some(f => f.kind === 'multi-ko' && f.count === 2));
  assert.ok(fx.some(f => f.kind === 'grave' && f.playerId === 'p1'));
  assert.equal(multiKoLabel(2), '더블 KO!'); assert.equal(multiKoLabel(3), '트리플 KO!'); assert.equal(multiKoLabel(5), '5연속 KO!');
});

test('상태 변화: 기절·침묵이 새로 걸림, 카운트다운이 줄어듦/터짐, 오버킬', () => {
  const fx = planEventFx([{ type: 'DAMAGE_DEALT', amount: 9, excessDamage: 5, target: { type: 'CARD', cardInstanceId: 'z' } }] as never,
    map(card('s'), card('m'), card('c', { countdownRemaining: 2 }), card('d', { countdownRemaining: 1 })),
    map(card('s', { isStunned: true }), card('m', { isSilenced: true }), card('c', { countdownRemaining: 1 }), card('d', { countdownRemaining: 0, countdownResolved: true })));
  const kinds = fx.map(f => f.kind).sort();
  assert.deepEqual(kinds, ['countdown-burst', 'overkill', 'silence', 'stun', 'tick']);
});

test('필드를 다 비우면 싹쓸이, 키워드 생김/지워짐, 내 손패 비용 변화, 덱에 섞임, 덱 부족', () => {
  const clear = planEventFx([
    { type: 'CARD_RETIRED', playerId: 'p1', cardInstanceId: 'a' }, { type: 'CARD_RETIRED', playerId: 'p1', cardInstanceId: 'b' },
  ] as never, map(card('a'), card('b')), map(card('a', { zone: 'GRAVE' }), card('b', { zone: 'GRAVE' })));
  assert.ok(clear.some(f => f.kind === 'board-clear' && f.count === 2));
  const deck = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => card(prefix + i, { zone: 'DECK' }));
  const fx = planEventFx([] as never,
    map(card('t'), card('s', { keywords: ['ARMOR', 'TAUNT'] }), card('h', { zone: 'HAND', currentCost: 4 }), card('x', { zone: 'HAND' }), ...deck(4, 'd')),
    map(card('t', { grantedText: { keywords: ['TAUNT'] } }), card('s', { keywords: ['ARMOR', 'TAUNT'], isSilenced: true }), card('h', { zone: 'HAND', currentCost: 2 }), card('x', { zone: 'DECK' }), ...deck(3, 'd').slice(0, 2)), 'p1');
  assert.ok(fx.some(f => f.kind === 'keyword-gain' && f.keyword === 'TAUNT'));
  assert.ok(fx.some(f => f.kind === 'keyword-lost' && f.count === 2));
  assert.ok(fx.some(f => f.kind === 'cost-change' && f.cheaper));
  assert.ok(fx.some(f => f.kind === 'deck-insert' && f.cardId === 'x'));
  assert.ok(fx.some(f => f.kind === 'deck-low' && f.count === 3));
});

test('4차: 기술 데미지로 쓰러진 카드만 K.O. 도장(전투로 쓰러진 카드는 공격 연출이 찍으므로 제외)', () => {
  const victim = card('v', { ownerId: 'p2' }), fighter = card('f', { ownerId: 'p2' });
  const fx = planEventFx([
    { type: 'DAMAGE_DEALT', amount: 7, excessDamage: 5, reason: 'CARD_EFFECT', source: { type: 'CARD', cardInstanceId: 's' }, target: { type: 'CARD', cardInstanceId: 'v' } },
    { type: 'CARD_RETIRED', playerId: 'p2', cardInstanceId: 'v' },
    { type: 'DAMAGE_DEALT', amount: 4, reason: 'COMBAT', source: { type: 'CARD', cardInstanceId: 'a' }, target: { type: 'CARD', cardInstanceId: 'f' } },
    { type: 'CARD_RETIRED', playerId: 'p2', cardInstanceId: 'f' },
  ] as never, map(victim, fighter), map(card('v', { zone: 'GRAVE' }), card('f', { zone: 'GRAVE' })));
  assert.deepEqual(fx.filter(f => f.kind === 'ko'), [{ kind: 'ko', cardId: 'v', excess: 5 }]);
});

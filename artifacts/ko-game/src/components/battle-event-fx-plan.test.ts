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
  ] as never, map(w, v), map(card('w', { zone: 'GRAVE' }), card('v', { zone: 'GRAVE' })));
  assert.ok(fx.some(f => f.kind === 'wanted' && f.rewardPlayerId === 'p2'));
  assert.ok(fx.some(f => f.kind === 'multi-ko' && f.count === 2));
  assert.equal(multiKoLabel(2), '더블 KO!'); assert.equal(multiKoLabel(3), '트리플 KO!'); assert.equal(multiKoLabel(5), '5연속 KO!');
});

test('상태 변화: 기절·침묵이 새로 걸림, 카운트다운이 줄어듦/터짐, 오버킬', () => {
  const fx = planEventFx([{ type: 'DAMAGE_DEALT', amount: 9, excessDamage: 5, target: { type: 'CARD', cardInstanceId: 'z' } }] as never,
    map(card('s'), card('m'), card('c', { countdownRemaining: 2 }), card('d', { countdownRemaining: 1 })),
    map(card('s', { isStunned: true }), card('m', { isSilenced: true }), card('c', { countdownRemaining: 1 }), card('d', { countdownRemaining: 0, countdownResolved: true })));
  const kinds = fx.map(f => f.kind).sort();
  assert.deepEqual(kinds, ['countdown-burst', 'overkill', 'silence', 'stun', 'tick']);
});

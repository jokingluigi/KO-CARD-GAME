import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvent } from '../../game/events/types';
import { appendSignatureEffects, heldStatShift, isEffectOf, markAwaitingLate, setLateSignatureHandler, signalSignatureHit, signatureEffects, stashSignatureEffects, whenSignatureHit } from './gate';

const card = (id: string) => ({ type: 'CARD', cardInstanceId: id }) as never;
const ev = (e: Record<string, unknown>) => e as unknown as GameEvent;

test('카드를 낸 것·비용·자기 등장은 효과로 치지 않는다', () => {
  assert.equal(isEffectOf(ev({ type: 'CARD_PLAYED', cardInstanceId: 'a', source: card('a') }), 'a'), false);
  assert.equal(isEffectOf(ev({ type: 'GOLD_CHANGED', reason: 'CARD_COST', amount: -7, source: card('a') }), 'a'), false);
  assert.equal(isEffectOf(ev({ type: 'ENTER_FIELD', cardInstanceId: 'a', source: card('a') }), 'a'), false);
  assert.equal(isEffectOf(ev({ type: 'CARD_DESTROYED', cardInstanceId: 'b', source: card('a') }), 'a'), true);
  assert.equal(isEffectOf(ev({ type: 'ENTER_FIELD', cardInstanceId: 'hero', source: card('a') }), 'a'), true);
});

test('효과 결과가 다음 묶음으로 와도 그 카드 몫에 붙고, 쾅 전이면 효과 반짝임을 기다리게 한다', () => {
  stashSignatureEffects('s1', [ev({ type: 'CARD_PLAYED', cardInstanceId: 's1' })], []);
  const pending = appendSignatureEffects([ev({ type: 'CARD_DESTROYED', cardInstanceId: 'x', source: card('s1') }), ev({ type: 'CARD_DESTROYED', cardInstanceId: 'y', source: card('other') })], []);
  assert.equal(pending, 's1');
  assert.deepEqual(signatureEffects('s1')!.events.map((e) => e.type), ['CARD_PLAYED', 'CARD_DESTROYED']);
});

test('쾅 신호가 오면 기다리던 일이 그때 실행된다', () => {
  let ran = 0;
  whenSignatureHit('s2', () => { ran += 1; }, 60_000);
  assert.equal(ran, 0);
  signalSignatureHit('s2');
  assert.equal(ran, 1);
  whenSignatureHit('s2', () => { ran += 1; });
  assert.equal(ran, 2, '이미 쾅이 지난 카드는 바로 실행');
});

test('착지 뒤에 결과가 오면(아군을 나중에 고르는 카드) 효과 부분만 따로 튼다', () => {
  const late: string[] = [];
  setLateSignatureHandler((id) => late.push(id));
  stashSignatureEffects('s3', [ev({ type: 'CARD_PLAYED', cardInstanceId: 's3' })], []);
  signalSignatureHit('s3');
  markAwaitingLate('s3');
  const pending = appendSignatureEffects([ev({ type: 'STAT_CHANGED', cardInstanceId: 'ally', stat: 'attack', delta: 2, source: card('s3') })], []);
  assert.deepEqual(late, ['s3']);
  assert.equal(pending, 's3', '숫자·반짝임은 따로 튼 연출의 쾅까지 기다린다');
});

test('쾅 전에는 효과로 바뀐 공격력·체력 숫자를 바뀌기 전 값으로 보여 준다', () => {
  stashSignatureEffects('s4', [
    ev({ type: 'CARD_PLAYED', cardInstanceId: 's4' }),
    ev({ type: 'STAT_CHANGED', cardInstanceId: 'foe', stat: 'attack', delta: -2, source: card('s4') }),
    ev({ type: 'STAT_CHANGED', cardInstanceId: 'ally4', stat: 'health', delta: 2, source: card('s4') }),
  ], []);
  assert.deepEqual(heldStatShift('foe'), { attack: 2, health: 0, text: false });
  assert.deepEqual(heldStatShift('ally4'), { attack: 0, health: -2, text: false });
  signalSignatureHit('s4');
  assert.equal(heldStatShift('foe'), null, '쾅이 오면 실제 숫자로');
  assert.equal(heldStatShift('ally4'), null);
});

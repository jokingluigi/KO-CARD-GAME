import assert from 'node:assert/strict';
import test from 'node:test';
import { forcedPresentationMs, MAX_FORCED_PRESENTATION_MS, type PresentationWeight } from './presentation-window';

const ev = (type: string, cardInstanceId?: string) => ({ type, cardInstanceId }) as never;
const weight = (id: string): PresentationWeight => id === 'fin' ? 'FINISHER' : id === 'hero' ? 'SIGNATURE' : undefined;

test('일반 카드의 연출 시간은 예전과 같다', () => {
  assert.equal(forcedPresentationMs([ev('CARD_PLAYED', 'a'), ev('ENTER_FIELD', 'a')], weight), 2200);
  assert.equal(forcedPresentationMs([ev('DAMAGE_DEALT', 'a')], weight), 0);
});
test('피니셔가 카드를 소환하면 피니셔 화면과 소환 등장이 끝까지 나올 시간을 준다', () => {
  assert.equal(forcedPresentationMs([ev('CARD_PLAYED', 'fin'), ev('ENTER_FIELD', 'hero')], weight), 7600);
});
test('아무리 많은 일이 한꺼번에 일어나도 상한을 넘지 않는다', () => {
  assert.equal(forcedPresentationMs([ev('CARD_PLAYED', 'fin'), ...Array.from({ length: 8 }, () => ev('ENTER_FIELD', 'hero'))], weight), MAX_FORCED_PRESENTATION_MS);
});

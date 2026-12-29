import assert from 'node:assert/strict';
import test from 'node:test';
import { achievedFinisherId, championFinisherReadyLine, finisherRewardDuration, FINISHER_LINE_MAX_MS } from './finisher-ready-line';
import type { ChampionState } from '@/game/champions/types';

const champion = (extra: object) => ({ id: 'c', presentationLines: { QUEST_COMPLETE: '예전 공통', FINISHER_LINES: { a: '하나!', b: '둘!' } }, ...extra }) as unknown as ChampionState;
const choices = [{ id: 'option-1', cardDefinitionId: 'a' }, { id: 'option-2', cardDefinitionId: 'b' }];

test('실제로 얻은 피니셔의 대사를 말한다', () => {
  assert.equal(championFinisherReadyLine(champion({ quest: { finisherChoices: choices }, selectedFinisherId: 'option-2' }), 'c'), '둘!');
  assert.equal(championFinisherReadyLine(champion({ quest: { finisherChoices: choices }, selectedFinisherId: 'option-1' })), '하나!');
  assert.equal(championFinisherReadyLine(champion({ quest: { finisher: { cardDefinitionId: 'a' } } })), '하나!');
  assert.equal(championFinisherReadyLine(champion({ quest: {} })), '예전 공통');
  assert.equal(achievedFinisherId({ quest: { finisherChoices: choices } as never, selectedFinisherId: undefined }), null);
});
test('그새 다른 챔피언으로 바뀌었으면 새 챔피언의 입으로 말하지 않는다', () => {
  assert.equal(championFinisherReadyLine(champion({ quest: { finisher: { cardDefinitionId: 'a' } } }), '예전 챔피언'), '');
  assert.equal(championFinisherReadyLine(null), '');
});
test('획득 판은 평소 길이 그대로이고, 긴 대사·긴 목소리일 때만 정해진 만큼 늘어난다', () => {
  assert.equal(finisherRewardDuration(2600, '', 9000, 900), 2600);
  assert.equal(finisherRewardDuration(2600, '라 토마티나!', 0, 900), 2600);
  assert.equal(finisherRewardDuration(2600, '라 토마티나!', 4000, 900), 3400);
  assert.ok(finisherRewardDuration(2600, '가'.repeat(40), 0, 900) > 2600);
  assert.equal(finisherRewardDuration(2600, '가'.repeat(120), 20000, 900), FINISHER_LINE_MAX_MS);
});

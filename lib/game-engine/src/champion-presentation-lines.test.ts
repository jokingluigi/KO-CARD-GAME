import test from 'node:test';
import assert from 'node:assert/strict';
import {finisherReadyLine, linkedFinisherIds, validChampionLine, validFinisherLines} from './champion-presentation-lines';

test('교대·고유 능력 대사는 선택 사항이며 빈칸과 120자까지의 한글을 저장할 수 있다', () => {
  for (const value of [undefined, '', '이제 내가 맡지.', '가'.repeat(120)]) assert.equal(validChampionLine(value), true);
});
test('교대·고유 능력 대사는 과도한 길이·HTML·스크립트·잘못된 자료형을 거부한다', () => {
  for (const value of ['가'.repeat(121), '<b>교대</b>', 'javascript:alert(1)', 1, {}, [], null]) assert.equal(validChampionLine(value), false);
});
test('연결한 피니셔를 찾는다: 선택지가 있으면 선택지마다, 없으면 연결한 하나', () => {
  assert.deepEqual(linkedFinisherIds({finisher:{cardDefinitionId:'a'}}), ['a']);
  assert.deepEqual(linkedFinisherIds({finisher:{cardDefinitionId:'a'},finisherChoices:[{id:'1',cardDefinitionId:'b'},{id:'2',cardDefinitionId:'c'},{id:'3',cardDefinitionId:'c'},{id:'4',cardDefinitionId:''}]}), ['b','c']);
  for (const value of [null, undefined, {}, [], 'x', {finisher:null}, {finisherChoices:[]}, {finisherChoices:[null]}]) assert.deepEqual(linkedFinisherIds(value), []);
});
test('피니셔 달성 대사: 피니셔마다 다르게, 정한 적이 없으면 예전 공통 대사, 비워 두면 말하지 않는다', () => {
  const lines = {QUEST_COMPLETE:'예전 공통', FINISHER_LINES:{b:' 어셈블! ', c:''}};
  assert.equal(finisherReadyLine(lines,'b'), '어셈블!'); assert.equal(finisherReadyLine(lines,'c'), ''); assert.equal(finisherReadyLine(lines,'d'), '예전 공통'); assert.equal(finisherReadyLine(lines), '예전 공통');
  assert.equal(finisherReadyLine({FINISHER_LINES:{b:'어셈블'}},'d'), ''); assert.equal(finisherReadyLine(null,'b'), ''); assert.equal(finisherReadyLine({FINISHER_LINES:['x']},'0x'), '');
});
test('피니셔 달성 대사 묶음은 글만, 120자까지만 받는다', () => {
  for (const value of [undefined, {}, {b:'가자!'}, {b:''}]) assert.equal(validFinisherLines(value), true);
  for (const value of [null, [], '가자', {b:1}, {b:undefined}, {b:'가'.repeat(121)}, {b:'<b>x</b>'}, {'':'x'}, Object.fromEntries(Array.from({length:41},(_,i)=>[`f${i}`,'x']))]) assert.equal(validFinisherLines(value), false);
});

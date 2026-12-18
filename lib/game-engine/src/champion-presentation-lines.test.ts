import test from 'node:test';
import assert from 'node:assert/strict';
import {validChampionSwapLine} from './champion-presentation-lines';

test('교대 대사는 선택 사항이며 빈칸과 120자까지의 한글을 저장할 수 있다', () => {
  for (const value of [undefined, '', '이제 내가 맡지.', '가'.repeat(120)]) assert.equal(validChampionSwapLine(value), true);
});
test('교대 대사는 과도한 길이·HTML·스크립트·잘못된 자료형을 거부한다', () => {
  for (const value of ['가'.repeat(121), '<b>교대</b>', 'javascript:alert(1)', 1, {}, [], null]) assert.equal(validChampionSwapLine(value), false);
});

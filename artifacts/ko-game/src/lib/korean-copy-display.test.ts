import test from "node:test";
import assert from "node:assert/strict";
import { correctCopySpelling, correctRulesSpelling } from "./korean-copy-display";
import { normalizeCardRulesText } from "./display-labels";

test("효과 글 표시 교정: 흔한 띄어쓰기·맞춤법", () => {
  assert.equal(correctRulesSpelling("등장:선택한 상대 선수 카드의 공격력을 1 빼았습니다."), "등장:선택한 상대 선수 카드의 공격력을 1 빼앗습니다.");
  assert.equal(correctRulesSpelling("다음턴에 한장을 리타이어 시키면 3데미지"), "다음 턴에 한 장을 리타이어시키면 3 데미지");
  assert.equal(correctRulesSpelling("핀폴:이 카드에게 +1/+1를 부여합니다"), "핀폴:이 카드에게 +1/+1을 부여합니다.");
  assert.equal(normalizeCardRulesText("내 챔피언이 데미지를 입을 때 마다 이 카드에게 공격력을 1 부여합니다."), "내 챔피언이 데미지를 입을 때마다 이 카드에게 공격력을 1 부여합니다.");
});

test("소개 글·대사 표시 교정", () => {
  assert.equal(correctCopySpelling("걱정마! 내가 왔어!"), "걱정 마! 내가 왔어!");
  assert.equal(correctCopySpelling("안돼 내 보물들!"), "안 돼 내 보물들!");
  assert.equal(correctCopySpelling(null), null);
});

test("두 번 적용해도 결과가 같다", () => {
  for (const text of ["한장의 체력", "모른채(사실", "이럴수가.....!", "1 골드 당", "그 곳으로 소환됩니다,"]) {
    assert.equal(correctRulesSpelling(correctRulesSpelling(text)), correctRulesSpelling(text));
    assert.equal(correctCopySpelling(correctCopySpelling(text)), correctCopySpelling(text));
  }
});

test("대표 결정 문구: 퍼플레인 10회, 탈출 손으로 복귀", () => {
  assert.match(correctRulesSpelling("이번 게임에서 내 카드 또는 내 챔피언 효과로 아군 선수 카드 혹은\n아군 챔피언이 데미지를 총 12회 받으세요."), /총 10회/);
  assert.equal(correctRulesSpelling("아군 선수 1장을 선택하여 원래 카드 상태로 내 손으로 되돌립니다."), "아군 선수 1장을 선택하여 내 손으로 되돌립니다.");
});

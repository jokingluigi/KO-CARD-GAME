import test from "node:test";
import assert from "node:assert/strict";
import { handTagLine, rulesTags } from "./rules-tags";

test("폰 손패 꼬리표: 발동 시점·포지션을 키워드보다 먼저, 좁은 칸에 맞게", () => {
  assert.deepEqual(rulesTags("등장: 카드 1장을 뽑습니다.\n턴 종료: 체력 1 회복"), ["등장", "턴 종료"]);
  assert.deepEqual(rulesTags("출현: 1 데미지"), ["등장"]);
  assert.deepEqual(rulesTags("러쉬\n체력+3(L)/공격력+3(R)"), ["포지션", "러쉬"]);
  assert.deepEqual(rulesTags("도발 회피(2)"), ["도발", "회피"]);
  assert.deepEqual(rulesTags("상대 선수 1장을 선택하여 침묵시킵니다."), []);
  assert.equal(handTagLine("러쉬\n체력+3(L)/공격력+3(R)"), "포지션·러쉬");
  assert.equal(handTagLine("등장: a\n턴 종료: b\n업그레이드: c"), "등장");
});

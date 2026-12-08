import assert from "node:assert/strict";
import test from "node:test";
import { positionSegments, positionSideOf } from "./position-keyword";

test("포지션 글 나누기: 이어 붙이면 원래 글과 같고, (L)/(R) 쪽이 표시된다", () => {
  const text = "등장:상대 챔피언에게 2 데미지를 줍니다.\n턴 종료:자신에게 +2/+0(L)/자신에게 +0/+2(R)";
  const parts = positionSegments(text);
  assert.equal(parts.map((p) => p.text).join(""), text);
  assert.deepEqual(parts.filter((p) => p.branch).map((p) => [p.branch, p.text]), [["L", "자신에게 +2/+0(L)"], ["R", "/자신에게 +0/+2(R)"]]);
  assert.equal(parts.find((p) => p.text.startsWith("턴 종료"))?.branch, undefined, "줄 앞 시점은 양쪽 공통이라 흐리지 않는다");
});

test("포지션 글 나누기: (L)/(R)이 없으면 그대로 한 조각", () => {
  assert.deepEqual(positionSegments("등장:카드를 1장 뽑습니다."), [{ text: "등장:카드를 1장 뽑습니다." }]);
});

test("포지션 쪽: 왼쪽 두 칸 L, 오른쪽 두 칸 R, 필드 밖·일반 카드는 없음", () => {
  const abilities = [{ trigger: "ENTER_FIELD", effects: [{ type: "STRUCTURED", action: "SWITCH_EFFECT_BRANCH", values: { leftEffects: [], rightEffects: [] } }] }] as any;
  assert.equal(positionSideOf({ abilities, boardSlot: 1 }), "L");
  assert.equal(positionSideOf({ abilities, boardSlot: 2 }), "R");
  assert.equal(positionSideOf({ abilities, boardSlot: null }), null);
  assert.equal(positionSideOf({ abilities: [], boardSlot: 0 }), null);
});

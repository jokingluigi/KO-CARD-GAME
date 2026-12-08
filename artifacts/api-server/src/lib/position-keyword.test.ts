import assert from "node:assert/strict";
import test from "node:test";
import { analyzeEffectText, isStructuredEffects } from "./structured-effects";

test("포지션: '~(L)/~(R)'을 출현 시 왼쪽/오른쪽 분기로 읽는다", () => {
  const r = analyzeEffectText("포지션:카드를 1장 뽑습니다.(L)/자신에게 +2/+2를 부여합니다.(R)");
  assert.equal(r.status, "success");
  assert.equal(r.effects.length, 1);
  const [branch] = r.effects;
  assert.equal(branch!.trigger, "ENTER_FIELD");
  assert.equal(branch!.action, "SWITCH_EFFECT_BRANCH");
  assert.equal((branch!.values as any).leftEffects[0].action, "DRAW");
  assert.equal((branch!.values as any).rightEffects[0].action, "BUFF");
  assert.ok(isStructuredEffects({ effects: r.effects }));
});

test("포지션: 다른 줄의 출현(등장) 효과는 따로 그대로, 선택형 대상도 유지", () => {
  const r = analyzeEffectText("등장:상대 챔피언에게 2 데미지를 줍니다.\n포지션:적 선수 하나에게 3 데미지를 줍니다.(L)/모든 아군 선수에게 +1/+1을 부여합니다.(R)");
  assert.equal(r.status, "success");
  assert.deepEqual(r.effects.map((e) => e.action), ["DAMAGE", "SWITCH_EFFECT_BRANCH"]);
  assert.equal((r.effects[1]!.values as any).leftEffects[0].target.selection, "PLAYER_CHOICE");
});

test("포지션: 분기 안에 시점(출현/턴 종료)을 적으면 시점별로 나눈다", () => {
  const r = analyzeEffectText("포지션:출현:카드를 1장 뽑습니다.(L)/턴 종료:자신에게 +1/+1을 부여합니다.(R)");
  assert.equal(r.status, "success");
  assert.deepEqual(r.effects.map((e) => e.trigger).sort(), ["ENTER_FIELD", "TURN_END"]);
  const end = r.effects.find((e) => e.trigger === "TURN_END")!;
  assert.equal((end.values as any).leftEffects.length, 0);
  assert.equal((end.values as any).rightEffects[0].action, "BUFF");
});

test("포지션: (L)/(R) 없이 적으면 고치도록 알려 준다, 예전 '스위치' 표기도 읽는다", () => {
  assert.equal(analyzeEffectText("포지션:카드를 1장 뽑습니다.").status, "failure");
  const legacy = analyzeEffectText("스위치: 왼쪽 +2/+0 오른쪽 +0/+2");
  assert.equal(legacy.status, "success");
  assert.equal((legacy.effects[0]!.values as any).rightEffects[0].values.health, 2);
});

test("포지션: '포지션:' 없이 (L)/(R)만 적어도 포지션으로 읽는다", () => {
  const r = analyzeEffectText("카드를 1장 뽑습니다.(L)/자신에게 +2/+2를 부여합니다.(R)");
  assert.equal(r.status, "success");
  assert.equal(r.effects[0]!.action, "SWITCH_EFFECT_BRANCH");
  assert.equal(r.effects[0]!.trigger, "ENTER_FIELD");
});

test("포지션: 줄 앞의 시점은 양쪽 모두에 적용, 다른 줄 효과는 그대로", () => {
  const r = analyzeEffectText("등장:상대 챔피언에게 2 데미지를 줍니다.\n턴 종료:자신에게 +2/+0을 부여합니다.(L)/자신에게 +0/+2를 부여합니다.(R)");
  assert.equal(r.status, "success");
  assert.deepEqual(r.effects.map((e) => `${e.trigger}:${e.action}`), ["ENTER_FIELD:DAMAGE", "TURN_END:SWITCH_EFFECT_BRANCH"]);
  const branch = r.effects[1]!.values as any;
  assert.equal(branch.leftEffects[0].trigger, "TURN_END");
  assert.equal(branch.leftEffects[0].values.attack, 2);
  assert.equal(branch.rightEffects[0].trigger, "TURN_END");
  assert.equal(branch.rightEffects[0].values.health, 2);
});

test("포지션: (L)/(R)이 없는 평범한 효과는 예전과 똑같이 읽는다", () => {
  const r = analyzeEffectText("등장:카드를 1장 뽑습니다.");
  assert.equal(r.effects[0]!.action, "DRAW");
});

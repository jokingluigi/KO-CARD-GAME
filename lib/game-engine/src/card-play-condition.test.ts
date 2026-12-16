import test from "node:test";
import assert from "node:assert/strict";
import { cardPlayConditionFromText } from "./card-play-condition";
import {
  validChampionQuestCondition,
  evaluateChampionQuestCondition,
} from "./champion-quest-conditions";
test("조건 접두어만 손패 사용 조건으로 해석하고 헌터 누적 사용을 구조화한다", () => {
  assert.equal(
    cardPlayConditionFromText("등장: 조건을 만족하면 카드 1장을 뽑습니다."),
    null,
  );
  const parsed = cardPlayConditionFromText(
    "조건:'헌터' 태그가 있는 카드를 총 5장 냅니다.\n등장: 카드 1장을 뽑습니다.",
  );
  assert.deepEqual(parsed?.condition, {
    type: "EVENT",
    event: "CARD_PLAYED",
    owner: "SELF",
    required: 5,
    tag: "헌터",
    reason: "PLAY_FROM_HAND",
  });
  assert.ok(validChampionQuestCondition(parsed?.condition));
  assert.deepEqual(
    cardPlayConditionFromText("조건: 5턴 이상. 등장: 카드 1장을 뽑습니다.")
      ?.condition,
    { type: "TURN", turn: 5 },
  );
  assert.deepEqual(
    cardPlayConditionFromText("조건: 내 챔피언의 체력이 10 이하입니다.")
      ?.condition,
    { type: "HEALTH", owner: "SELF", op: "LTE", value: 10 },
  );
});
test("불명확한 조건·범위 밖 숫자는 임의 추측해서 허용하지 않는다", () => {
  for (const text of [
    "조건: 상대가 약해졌을 때",
    "조건: 이번 턴에 헌터를 5장 냅니다.",
    "조건: 0턴 이상",
    "조건: 1000턴 이상",
  ]) {
    assert.ok(cardPlayConditionFromText(text));
    assert.equal(cardPlayConditionFromText(text)?.condition, null);
  }
  assert.equal(
    validChampionQuestCondition({
      type: "EVENT",
      event: "CARD_PLAYED",
      owner: "SELF",
      required: 5,
      tag: "",
    }),
    false,
  );
  assert.equal(
    validChampionQuestCondition({
      type: "EVENT",
      event: "CARD_DRAWN",
      owner: "SELF",
      required: 5,
      tag: "헌터",
    }),
    false,
  );
});

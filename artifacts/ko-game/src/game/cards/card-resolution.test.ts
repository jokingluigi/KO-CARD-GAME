import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  resolveCardRecord,
  type PublishedCardRecord,
} from "./published-cards";
const fixture = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/latest-effects-20261218.json", import.meta.url),
    "utf8",
  ),
);
test("추적 유무와 관계없이 같은 정의를 만들고 입력 기록을 변경하지 않는다", () => {
  for (const card of fixture.cards as PublishedCardRecord[]) {
    const before = JSON.stringify(card);
    assert.deepEqual(
      resolveCardRecord(card).definition,
      cardRecordToDefinition(card),
    );
    assert.equal(JSON.stringify(card), before);
  }
});
test("검토 구현이 없는 카드의 효과 유지 기록은 실제 실행 글과 표시 글을 구분한다", () => {
  const card = {
    ...fixture.cards[0],
    id: "qa-saved-wording",
    text: "표시용 새 글",
    effectId: "STRUCTURED_EFFECTS_V1",
    effectConfig: {
      effectText: "등장:카드를 1장 뽑습니다.",
      effects: [
        { trigger: "ENTER_FIELD", action: "DRAW", values: { amount: 1 } },
      ],
    },
  } as PublishedCardRecord;
  const resolved = resolveCardRecord(card);
  assert.ok(resolved.path.includes("saved-text"));
  assert.equal(resolved.executionText, card.effectConfig.effectText);
  assert.equal(resolved.definition.rulesText, card.text);
});

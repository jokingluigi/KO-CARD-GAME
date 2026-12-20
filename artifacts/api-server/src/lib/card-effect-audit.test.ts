import assert from "node:assert/strict";
import test from "node:test";
import { auditCardEffect } from "./card-effect-audit";
import type { Analysis } from "./structured-effects";

const analysis: Analysis = {
  status: "success",
  outcome: "supported",
  effects: [],
  keywords: ["TAUNT"],
  unsupportedSegments: [],
  summaries: [],
};

test("audit flags a missing keyword without claiming match execution", () => {
  const card = {
    id: "one",
    text: "도발",
    keywords: [] as string[],
    effectId: null,
    effectConfig: {},
  };
  assert.equal(auditCardEffect(card, analysis).status, "missing");
  assert.equal(
    auditCardEffect({ ...card, keywords: ["TAUNT"] }, analysis).status,
    "none",
  );
});

test("audit asks for review if the analyzer cannot understand the card", () => {
  const card = {
    id: "two",
    text: "새로운 규칙",
    keywords: [] as string[],
    effectId: null,
    effectConfig: {},
  };
  assert.equal(
    auditCardEffect(card, {
      ...analysis,
      status: "failure",
      outcome: "analysis_failure",
    }).status,
    "review",
  );
});

test("audit flags text with an executable effect but no saved effect ID", () => {
  const card = {
    id: "three",
    text: "등장: 카드를 뽑는다",
    keywords: [] as string[],
    effectId: null,
    effectConfig: {},
  };
  const effect = {
    trigger: "ENTER_FIELD",
    action: "DRAW",
  } as Analysis["effects"][number];
  assert.equal(
    auditCardEffect(card, { ...analysis, keywords: [], effects: [effect] })
      .status,
    "missing",
  );
});

test("audit uses the runtime keyword repair and does not report a missing saved ID for executable effects", () => {
  const card = {
    id: "runtime",
    text: "도발",
    keywords: [],
    effectId: null,
    effectConfig: {},
  };
  const resolution = {
    path: ["live-text"],
    executionText: card.text,
    definition: { keywords: ["TAUNT"], abilities: [] },
  } as any;
  assert.equal(auditCardEffect(card, analysis, resolution).status, "none");
  resolution.definition.abilities = [{ trigger: "ENTER_FIELD", effects: [] }];
  assert.equal(
    auditCardEffect(
      card,
      { ...analysis, keywords: [], effects: [{ action: "DRAW" }] as any },
      resolution,
    ).status,
    "review",
  );
});
test("audit exposes saved execution wording and reviewed aliases without claiming behavioral proof", () => {
  const card = {
    id: "wording",
    text: "새 글",
    keywords: [],
    effectId: null,
    effectConfig: {},
  };
  for (const step of [
    "saved-text",
    "reviewed-rule",
    "reviewed-wording",
    "normalized-wording",
  ]) {
    const result = auditCardEffect(card, analysis, {
      path: ["live-text", step],
      executionText: "예전 글",
      definition: { keywords: [], abilities: [] },
    } as any);
    assert.equal(result.status, "review");
    if (step === "saved-text") assert.match(result.reason, /실행 기준 문구/);
  }
});

test("분석기보다 엔진이 먼저 지원한 구조화 값은 실행 누락으로 오판하지 않는다", () => {
  const card = {
    id: "runtime-extension",
    text: "등장:공격력 2 감소",
    keywords: [],
    effectId: "STRUCTURED_EFFECTS_V1",
    effectConfig: {
      effects: [
        {
          trigger: "ENTER_FIELD",
          action: "WEAKEN_TO_STUN_SILENCE",
          values: { amount: 2, silenceOnly: true },
        },
      ],
    },
  };
  const resolution = {
    path: ["live-text"],
    executionText: card.text,
    definition: {
      keywords: [],
      abilities: [
        {
          trigger: "ENTER_FIELD",
          effects: [{ type: "STRUCTURED", action: "WEAKEN_TO_STUN_SILENCE" }],
        },
      ],
    },
  } as any;
  const parsed = {
    ...analysis,
    keywords: [],
    effects: [{ action: "WEAKEN_TO_STUN_SILENCE" }] as any,
  };
  assert.equal(auditCardEffect(card, parsed, resolution).status, "review");
  assert.equal(auditCardEffect(card, parsed).status, "missing");
});

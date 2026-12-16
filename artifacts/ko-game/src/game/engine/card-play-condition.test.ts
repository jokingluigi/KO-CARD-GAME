import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import { generateCardInstance } from "../cards/generation";
import { createInitialGameState } from "./create-initial-game-state";
import { executeAction, getLegalActions } from "../actions/engine-actions";
import { enterField } from "./enter-field";
import { conditionalCardUnavailableReason } from "./keyword-rules";
import { handUnavailableReason } from "../../components/player-ux/policy";
import type { CardDefinition } from "../cards/types";
import type { GameState } from "../types/game-state";
import type { GameEvent } from "../events/types";
const record: PublishedCardRecord = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/luka-20261216.json", import.meta.url),
    "utf8",
  ),
);
const luka = cardRecordToDefinition(record),
  unit: CardDefinition = {
    id: "hunter",
    name: "검증 헌터",
    cardType: "WRESTLER",
    cost: 1,
    attack: 1,
    health: 3,
    rulesText: "",
    keywords: [],
    abilities: [],
    tags: ["헌터"],
    status: "PUBLISHED",
  };
const spell: CardDefinition = {
  ...unit,
  id: "hunter-spell",
  name: "헌터 주문",
  cardType: "TECHNIQUE",
  rarity: "EPIC",
  abilities: [{ trigger: "ACTIVE", effects: [] }],
};
const treasure = (
  id: string,
  extra: Partial<CardDefinition> = {},
): CardDefinition => ({ ...spell, id, name: id, tags: ["보물"], ...extra });
const pool = [
  luka,
  unit,
  spell,
  treasure("treasure-a"),
  treasure("treasure-b"),
  treasure("treasure-c"),
  treasure("disabled", { status: "DISABLED" }),
  treasure("draft", { status: "DRAFT" }),
  treasure("token", { isToken: true }),
  { ...unit, id: "wrong-tag" },
];
const played = (id: string, extra: Partial<GameEvent> = {}): GameEvent => ({
  type: "CARD_PLAYED",
  playerId: "player-1",
  cardDefinitionId: "hunter",
  cardInstanceId: id,
  cardType: "WRESTLER",
  reason: "PLAY_FROM_HAND",
  tags: ["헌터"],
  ...extra,
});
function setup(count = 0) {
  const state = createInitialGameState(undefined, pool);
  state.status = "IN_PROGRESS";
  state.activePlayerId = "player-1";
  state.turn = 7;
  state.cardPool = pool;
  state.events = Array.from({ length: count }, (_, i) => played("past-" + i));
  for (const p of state.players) {
    p.currentGold = 20;
    p.mulliganUsed = true;
    p.board = [null, null, null, null];
    p.hand = [];
  }
  state.players[0].hand = [generateCardInstance(luka, { instanceId: "luka" })];
  return state;
}
const play = {
  type: "PLAY_WRESTLER" as const,
  playerId: "player-1",
  cardInstanceId: "luka",
  boardSlot: 0 as const,
};
test("루카 원문은 조건 키워드·헌터 5장 사용 조건·보물 선발에 연결되며 비활성 상태는 유지한다", () => {
  assert.ok(luka.keywords.includes("CONDITION"));
  assert.equal(luka.status, "DISABLED");
  assert.equal(
    luka.effectConfig?.playCondition && typeof luka.effectConfig.playCondition,
    "object",
  );
  assert.equal(luka.abilities[0].trigger, "ENTER_FIELD");
});
test("조건이 부족하면 골드·손패·이벤트를 소모하지 않고 AI/화면/실행이 같은 이유로 막는다", () => {
  const state = setup(4),
    before = structuredClone(state);
  const result = executeAction(state, play);
  assert.equal(result.success, false);
  if (!result.success) {
    assert.equal(result.errorCode, "CARD_CONDITION_NOT_MET");
    assert.match(result.message, /헌터.*4\/5/);
    assert.equal(
      handUnavailableReason(state, state.players[0].hand[0], 2),
      result.message,
    );
  }
  assert.equal(result.state, state);
  assert.deepEqual(state, before);
  assert.ok(
    !getLegalActions(state, "player-1").some(
      (a) => a.type === "PLAY_WRESTLER" && a.cardInstanceId === "luka",
    ),
  );
});
test("헌터 선수·주문을 합산하고 실제 다섯 번째 손패 사용 직후 조건이 열린다", () => {
  const state = setup(4);
  state.players[0].hand.push(
    generateCardInstance(spell, { instanceId: "fifth" }),
  );
  const cast = executeAction(state, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: "fifth",
  });
  assert.ok(cast.success);
  assert.equal(
    conditionalCardUnavailableReason(
      cast.state,
      "player-1",
      cast.state.players[0].hand[0],
    ),
    null,
  );
  const result = executeAction(cast.state, play);
  assert.ok(result.success);
  assert.equal(result.state.players[0].currentGold, 17);
  assert.equal(result.state.players[0].board[0]?.definitionId, luka.id);
  const candidates =
    result.state.targetingState?.catalogChoice?.definitionIds ?? [];
  assert.equal(candidates.length, 3);
  assert.deepEqual(
    new Set(candidates),
    new Set(["treasure-a", "treasure-b", "treasure-c"]),
  );
  const chosen = executeAction(result.state, {
    type: "SELECT_EFFECT_TARGET",
    playerId: "player-1",
    targetId: "catalog:" + candidates[0],
  });
  assert.ok(chosen.success);
  assert.equal(chosen.state.targetingState, undefined);
  assert.equal(chosen.state.players[0].hand.length, 1);
  assert.equal(chosen.state.players[0].hand[0].definitionId, candidates[0]);
});
test("상대의 사용·드로우·효과 소환·자동 시전·태그 없는 카드는 누적에서 제외한다", () => {
  const state = setup(4);
  state.events.push(
    played("enemy", { playerId: "player-2" }),
    played("untagged", { tags: [] }),
    played("automatic", { reason: "FINISHER_CAST" }),
    { type: "CARD_DRAWN", playerId: "player-1", tags: ["헌터"] },
    { type: "ENTER_FIELD", playerId: "player-1", tags: ["헌터"] },
  );
  assert.equal(executeAction(state, play).success, false);
});
test("같은 카드를 다시 내는 행동도 누적하며 JSON 저장·복원 뒤에도 조건이 유지된다", () => {
  const state = setup();
  state.events = Array.from({ length: 5 }, () => played("same-physical-card"));
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(executeAction(restored, play).success);
});
test("사용 당시 태그 기록을 우선하고 구버전 이벤트는 카드 정의의 태그로 보완한다", () => {
  const state = setup(4);
  state.events.push(played("legacy", { tags: undefined }));
  assert.ok(executeAction(state, play).success);
  const untagged = setup(4);
  untagged.events.push(played("snapshot", { tags: [] }));
  assert.equal(executeAction(untagged, play).success, false);
});
test("일반 조건 주문도 사용 전에 차단하며 턴 번호와 복합 조건은 같은 평가기를 사용한다", () => {
  const state = setup(),
    conditional = {
      ...spell,
      id: "condition-spell",
      keywords: ["CONDITION"] as CardDefinition["keywords"],
      effectConfig: {
        playCondition: {
          type: "ALL",
          conditions: [
            { type: "TURN", turn: 5 },
            { type: "HEALTH", owner: "SELF", op: "LTE", value: 10 },
          ],
        },
      },
    };
  state.players[0].hand = [
    generateCardInstance(conditional, { instanceId: "spell" }),
  ];
  state.players[0].health = 10;
  const action = {
    type: "PLAY_TECHNIQUE" as const,
    playerId: "player-1",
    cardInstanceId: "spell",
  };
  assert.equal(executeAction(state, action).success, false);
  state.turn = 9;
  assert.ok(executeAction(state, action).success);
  state.players[0].health = 11;
  assert.equal(executeAction(state, action).success, false);
});
test("선택 시작과 최종 확정 사이 조건이 사라지면 재검사하고 비용을 지불하지 않는다", () => {
  const state = setup(),
    d: CardDefinition = {
      ...spell,
      id: "target-spell",
      keywords: ["CONDITION"],
      effectConfig: {
        playCondition: { type: "HEALTH", owner: "SELF", op: "LTE", value: 10 },
      },
      abilities: [
        {
          trigger: "ACTIVE",
          effects: [
            {
              type: "STRUCTURED",
              action: "DAMAGE",
              target: {
                zone: "BOARD",
                owner: "ENEMY",
                selection: "PLAYER_CHOICE",
                count: 1,
              },
              values: { amount: 1 },
            },
          ],
        },
      ],
    };
  state.players[0].health = 10;
  state.players[0].hand = [
    generateCardInstance(d, { instanceId: "target-spell" }),
  ];
  state.players[1].board[0] = {
    ...generateCardInstance(unit, { instanceId: "enemy" }),
    boardSlot: 0,
  };
  const begin = executeAction(state, {
    type: "BEGIN_TARGETED_ACTION",
    playerId: "player-1",
    action: { type: "PLAY_TECHNIQUE", cardInstanceId: "target-spell" },
  });
  assert.ok(begin.success);
  assert.equal(begin.state.targetingState?.phase, "PRE_COMMIT");
  const lost = JSON.parse(JSON.stringify(begin.state)) as GameState;
  lost.players[0].health = 11;
  const before = structuredClone(lost),
    r = executeAction(lost, {
      type: "CONFIRM_PRECOMMIT_TARGET",
      playerId: "player-1",
      targetId: "enemy",
    });
  assert.equal(r.success, false);
  assert.deepEqual(r.state, before);
});
test("효과 소환은 손패 사용 조건을 강제하지 않고 선발 후보가 없으면 선택창을 만들지 않는다", () => {
  const state = setup();
  const summoned = enterField(
    state,
    "player-1",
    state.players[0].hand[0],
    0,
    { type: "SYSTEM" },
    undefined,
    "SUMMON",
  );
  assert.equal(summoned.players[0].board[0]?.definitionId, luka.id);
  assert.equal(
    summoned.events.filter((e) => e.type === "CARD_PLAYED").length,
    0,
  );
  const empty = setup(5);
  empty.cardPool = [luka, unit];
  const result = executeAction(empty, play);
  assert.ok(result.success);
  assert.equal(result.state.targetingState, undefined);
});
test("알 수 없는 조건은 열린 상태로 처리하지 않고 글만 고친 기록은 기존 사용 조건을 보존한다", () => {
  const unknown = cardRecordToDefinition({
    ...record,
    id: "unknown",
    text: "조건: 특별한 때만 냅니다.",
    effectConfig: {},
  });
  const state = setup();
  state.players[0].hand = [
    generateCardInstance(unknown, { instanceId: "luka" }),
  ];
  assert.equal(executeAction(state, play).success, false);
  const kept = cardRecordToDefinition({
    ...record,
    id: "kept",
    text: "조건: 6턴 이상",
    effectConfig: { effectText: "조건: 5턴 이상" },
  });
  assert.deepEqual(kept.effectConfig?.playCondition, { type: "TURN", turn: 5 });
});

test("명시적으로 설정한 조건을 우선하며 조건 키워드를 뺀 일반 카드에 과거 설정만으로 제한을 되살리지 않는다", () => {
  const explicit = cardRecordToDefinition({
    ...record,
    text: "조건: 5턴 이상",
    effectConfig: { playCondition: { type: "TURN", turn: 7 } },
  });
  assert.deepEqual(explicit.effectConfig?.playCondition, { type: "TURN", turn: 7 });
  const plain = cardRecordToDefinition({
    ...record,
    id: "removed-condition",
    text: "",
    keywords: [],
    effectConfig: { playCondition: { type: "TURN", turn: 7 } },
  });
  assert.ok(!plain.keywords.includes("CONDITION"));
  const state = setup();
  const card = generateCardInstance(plain, { instanceId: "luka" });
  state.players[0].hand = [card];
  assert.equal(conditionalCardUnavailableReason(state, "player-1", card), null);
  assert.ok(executeAction(state, play).success);
});

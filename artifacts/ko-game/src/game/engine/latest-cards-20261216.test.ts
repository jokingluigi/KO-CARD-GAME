import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import { generateCardInstance } from "../cards/generation";
import { getActiveCardAbilities } from "../cards/granted-text";
import { createInitialGameState } from "./create-initial-game-state";
import {
  applyEffect,
  resolveTriggeredAbilities,
  resolveCardRetiredListeners,
  resolvePendingEffects,
} from "../effects/effect-engine";
import { executeAction } from "../actions/engine-actions";
import { enterField } from "./enter-field";
import { drawCard } from "./draw-card";
import type { CardDefinition, CardInstance } from "../cards/types";
import type { GameState } from "../types/game-state";
const records: PublishedCardRecord[] = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/latest-cards-20261216.json", import.meta.url),
    "utf8",
  ),
);
const defs = records.map(cardRecordToDefinition);
const unit: CardDefinition = {
  id: "qa-unit",
  name: "검증 선수",
  cardType: "WRESTLER",
  cost: 2,
  attack: 2,
  health: 8,
  keywords: [],
  abilities: [],
  rulesText: "",
  status: "PUBLISHED",
};
const hunt: CardDefinition = {
  ...unit,
  id: "028acb4e-71f6-4910-8c52-c51ac6c19552",
  name: "사냥",
  cardType: "TECHNIQUE",
  abilities: [],
  cost: 1,
  attack: 0,
  health: 0,
};
const definition = (name: string) => {
  const d = defs.find((d) => d.name === name);
  assert.ok(d, name);
  return d;
};
function setup(name: string) {
  const d = definition(name),
    s = createInitialGameState(undefined, [...defs, unit, hunt]);
  s.status = "IN_PROGRESS";
  s.activePlayerId = "player-1";
  s.turn = 5;
  for (const p of s.players) {
    p.currentGold = 20;
    p.health = p.maxHealth = 25;
    p.mulliganUsed = true;
    p.hand = [];
    p.deck = [];
    p.board = [null, null, null, null];
    p.graveyard = [];
  }
  const source = {
    ...generateCardInstance(d, { instanceId: "source" }),
    boardSlot: 0 as const,
  };
  s.players[0].board[0] = source;
  return { s, source };
}
const add = (
  s: GameState,
  owner = 1,
  slot = 0,
  id = "target",
  extra: Partial<CardInstance> = {},
) => {
  const c = {
    ...generateCardInstance(unit, { instanceId: id }),
    boardSlot: slot as 0 | 1 | 2 | 3,
    ...extra,
  };
  s.players[owner].board[slot] = c;
  return c;
};
const hit = (
  s: GameState,
  source: CardInstance,
  target: CardInstance,
  amount = 1,
) =>
  applyEffect(
    s,
    "player-1",
    source,
    {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: {
        zone: "BOARD",
        owner: "ALL",
        selection: "SAME_TARGET",
        count: 1,
      },
      values: { amount, resolvedAutomaticTarget: true },
    },
    [target.instanceId],
  );
const choose = (s: GameState, targetId: string) => {
  const r = executeAction(s, {
    type: "SELECT_EFFECT_TARGET",
    playerId: "player-1",
    targetId,
  });
  assert.ok(r.success, JSON.stringify(r));
  return r.state;
};
test("새 카드의 상태·수치·문구를 유지하고 알려진 새 글만 연결한다", () => {
  for (const r of records) {
    const d = cardRecordToDefinition(r);
    assert.equal(d.status, r.status);
    assert.equal(d.cost, r.cost);
    assert.equal(d.rulesText, r.text);
  }
  for (const name of [
    "??? ?? ???",
    "고통 연주자",
    "리브, 지식의 천사",
    "보안관 그레이브",
    "듀얼",
    "사냥개 따까리",
    "사냥개 수장 그나벨",
    "알뜰한 트레져 헌터",
    "위험한 트레져 헌터",
  ])
    assert.ok(definition(name).abilities.length, name);
  const r = records.find((r) => r.name === "??? ?? ???")!;
  assert.equal(
    cardRecordToDefinition({ ...r, text: r.text + " 수정" }).abilities.length,
    0,
  );
});
test("효과 무시 소멸은 자신만 남기고 양쪽 무적·방어·퇴장 효과를 무시한다", () => {
  const { s, source } = setup("??? ?? ???");
  const ally = add(s, 0, 1, "ally", {
    keywords: ["IMMUNE"],
    abilities: [
      { trigger: "LEAVE_FIELD", effects: [{ type: "GAIN_GOLD", amount: 9 }] },
    ],
  });
  add(s, 1, 0, "enemy", {
    keywords: ["DEFENSE"],
    entryDefenseActive: true,
    enteredOnTurn: 5,
    abilities: ally.abilities,
  });
  const done = resolveTriggeredAbilities(s, "player-1", source, "ENTER_FIELD");
  assert.equal(done.players[0].board.filter(Boolean).length, 1);
  assert.equal(done.players[1].board.filter(Boolean).length, 0);
  assert.equal(done.players[0].currentGold, 20);
  assert.equal(done.events.filter((e) => e.type === "CARD_VANISHED").length, 2);
  assert.equal(
    done.events.filter((e) =>
      ["CARD_RETIRED", "CARD_DESTROYED"].includes(e.type),
    ).length,
    0,
  );
  assert.equal(done.players.flatMap((p) => p.graveyard).length, 0);
});
test("고통 연주자는 내 챔피언에게만 3 데미지, 내 무작위 선수에게 공격력 2를 준다", () => {
  const { s, source } = setup("고통 연주자");
  const done = resolveTriggeredAbilities(s, "player-1", source, "TURN_END");
  assert.equal(done.players[0].health, 22);
  assert.equal(done.players[1].health, 25);
  assert.equal(done.players[0].board[0]!.currentAttack, 2);
});
test("알뜰한 헌터는 등장 시 남은 골드와 같은 인쇄 비용의 일반 후보만 생성한다", () => {
  const { s, source } = setup("알뜰한 트레져 헌터");
  s.players[0].currentGold = 4;
  s.cardPool = [
    { ...unit, id: "cost4", cost: 4 },
    { ...unit, id: "disabled4", cost: 4, status: "DISABLED" },
    { ...unit, id: "token4", cost: 4, isToken: true },
  ];
  const done = resolveTriggeredAbilities(s, "player-1", source, "ENTER_FIELD");
  assert.equal(done.players[0].hand[0]?.definitionId, "cost4");
  assert.equal(done.players[0].hand[0]?.currentCost, 4);
  s.players[0].currentGold = 3;
  assert.equal(
    resolveTriggeredAbilities(s, "player-1", source, "ENTER_FIELD").players[0]
      .hand.length,
    0,
  );
});
test("위험한 헌터는 선택한 손패를 파괴한 뒤 현재 비용+1 카드 생성, 상한 6", () => {
  for (const cost of [1, 6, 8]) {
    const { s, source } = setup("위험한 트레져 헌터");
    s.players[0].hand = [
      {
        ...generateCardInstance(unit, { instanceId: "hand" }),
        currentCost: cost,
      },
    ];
    const nextCost = Math.min(6, cost + 1);
    s.cardPool = [{ ...unit, id: "result", cost: nextCost }];
    const pending = resolveTriggeredAbilities(
      s,
      "player-1",
      source,
      "ENTER_FIELD",
    );
    assert.deepEqual(pending.targetingState?.validTargetIds, ["hand"]);
    const done = choose(pending, "hand");
    assert.ok(
      done.events.some(
        (e) => e.type === "CARD_DESTROYED" && e.cardInstanceId === "hand",
      ),
    );
    assert.equal(done.players[0].hand.length, 1);
    assert.equal(done.players[0].hand[0].definitionId, "result");
    assert.equal(done.players[0].hand[0].currentCost, nextCost);
    assert.ok(!done.players[0].graveyard.some((c) => c.instanceId === "hand"));
  }
});
test("보안관은 양쪽 수배 선수의 데미지에만 +1을 적용하고 침묵·퇴장 후 해제한다", () => {
  const { s, source } = setup("보안관 그레이브");
  const marked = add(s, 1, 0, "marked", { keywords: ["WANTED"] });
  const plain = add(s, 1, 1, "plain");
  assert.equal(hit(s, source, marked).players[1].board[0]?.currentHealth, 6);
  assert.equal(hit(s, source, plain).players[1].board[1]?.currentHealth, 7);
  const own = add(s, 0, 1, "own", { keywords: ["WANTED"] });
  assert.equal(hit(s, source, own).players[0].board[1]?.currentHealth, 6);
  s.players[0].board[0] = { ...source, isSilenced: true };
  assert.equal(hit(s, source, marked).players[1].board[0]?.currentHealth, 7);
  s.players[0].board[0] = null;
  assert.equal(hit(s, source, marked).players[1].board[0]?.currentHealth, 7);
});
test("보안관 중첩은 한 데미지 이벤트에 합산되고 면역을 뚫지 않는다", () => {
  const { s, source } = setup("보안관 그레이브");
  s.players[1].board[1] = {
    ...generateCardInstance(definition("보안관 그레이브"), {
      instanceId: "other-sheriff",
    }),
    boardSlot: 1,
  };
  const marked = add(s, 1, 0, "marked", { keywords: ["WANTED"] });
  const result = hit(s, source, marked);
  assert.equal(result.players[1].board[0]?.currentHealth, 5);
  assert.equal(
    result.events.filter(
      (e) =>
        e.type === "DAMAGE_DEALT" &&
        e.target?.type === "CARD" &&
        e.target.cardInstanceId === "marked",
    ).length,
    1,
  );
  marked.keywords.push("IMMUNE");
  assert.equal(
    applyEffect(
      s,
      "player-1",
      source,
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
      [marked.instanceId],
    ).players[1].board[0]?.currentHealth,
    8,
  );
});
test("듀얼은 양쪽 한 명씩 수배하고 먼저 제거된 쪽 손패의 서로 다른 선수 2장만 표시한다", () => {
  const { s, source } = setup("듀얼");
  const ally = add(s, 0, 0, "duel-a"),
    enemy = add(s, 1, 0, "duel-b");
  s.players[0].board[0] = ally;
  s.players[1].hand = [1, 2, 3].map((i) =>
    generateCardInstance(unit, { instanceId: "hand" + i }),
  );
  let marked = applyEffect(
    s,
    "player-1",
    source,
    definition("듀얼").abilities[0].effects[0],
  );
  assert.ok(
    marked.players.every((p) => p.board[0]?.keywords.includes("WANTED")),
  );
  assert.equal(marked.pendingDuelWagers?.length, 1);
  marked = JSON.parse(JSON.stringify(marked));
  const done = hit(marked, source, enemy, 20);
  assert.equal(
    done.players[1].hand.filter((c) => c.keywords.includes("WANTED")).length,
    2,
  );
  assert.equal(done.pendingDuelWagers?.length, 0);
  const again = hit(done, source, ally, 20);
  assert.equal(
    again.players[1].hand.filter((c) => c.keywords.includes("WANTED")).length,
    2,
  );
  assert.equal(
    again.players[0].hand.filter((c) => c.keywords.includes("WANTED")).length,
    0,
  );
});
test("듀얼은 파괴에도 반응하고 소멸·반환만으로는 확정하지 않는다", () => {
  for (const action of ["DESTROY", "VANISH", "RETURN_TO_HAND"] as const) {
    const { s, source } = setup("듀얼");
    add(s, 0, 0, "a");
    add(s, 1, 0, "b");
    s.players[1].hand = [generateCardInstance(unit, { instanceId: "hand" })];
    const marked = applyEffect(
      s,
      "player-1",
      source,
      definition("듀얼").abilities[0].effects[0],
    );
    const done = applyEffect(marked, "player-1", source, {
      type: "STRUCTURED",
      action,
      target: { zone: "BOARD", owner: "ENEMY", selection: "ALL", count: 4 },
    });
    assert.equal(
      done.players[1].hand.filter(
        (c) => c.instanceId === "hand" && c.keywords.includes("WANTED"),
      ).length,
      action === "DESTROY" ? 1 : 0,
    );
    assert.equal(done.pendingDuelWagers?.length, action === "DESTROY" ? 0 : 1);
  }
});
test("사냥개 수장은 수배 상대의 리타이어마다 따까리를 소환하며 파괴에는 소환하지 않는다", () => {
  for (const action of ["RETIRE", "DESTROY"] as const) {
    const { s, source } = setup("사냥개 수장 그나벨");
    add(s, 1, 0, "wanted", { keywords: ["WANTED"] });
    const done = applyEffect(s, "player-1", source, {
      type: "STRUCTURED",
      action,
      target: { zone: "BOARD", owner: "ENEMY", selection: "ALL", count: 4 },
    });
    assert.equal(
      done.players[0].board.filter(
        (c) => c?.definitionId === definition("사냥개 따까리").id,
      ).length,
      action === "RETIRE" ? 1 : 0,
    );
  }
});
test("사냥개 따까리는 리타이어 시 사냥을 생성하고 파괴·소멸에는 퇴장이 발동하지 않는다", () => {
  for (const action of ["RETIRE", "DESTROY", "VANISH"] as const) {
    const { s, source } = setup("사냥개 따까리");
    const done = applyEffect(s, "player-2", source, {
      type: "STRUCTURED",
      action,
      target: { zone: "BOARD", owner: "ENEMY", selection: "ALL", count: 4 },
    });
    assert.equal(
      done.players[0].hand.filter((c) => c.definitionId === hunt.id).length,
      action === "RETIRE" ? 1 : 0,
      action,
    );
  }
});
test("리브 새 글은 예전 effectText보다 우선하고 새 사자는 공격 시 비용 감소 생성, 생성 때만 성장한다", () => {
  const { s, source } = setup("리브, 지식의 천사");
  const host = add(s, 0, 1, "host");
  s.cardPool = [{ ...unit, id: "generated", cost: 3 }];
  s.players[0].deck = [generateCardInstance(unit, { instanceId: "drawn" })];
  const pending = resolveTriggeredAbilities(
    s,
    "player-1",
    source,
    "ENTER_FIELD",
  );
  let next = choose(pending, "host");
  assert.equal(next.players[0].board[1]?.currentAttack, 3);
  const beforeDraw = next.players[0].board[1]!.currentAttack;
  next = drawCard(next, "player-1");
  assert.equal(next.players[0].board[1]!.currentAttack, beforeDraw);
  const live = next.players[0].board[1]!;
  assert.ok(
    getActiveCardAbilities(live).some(
      (a) => "cardGainGrowth" in a && a.cardGainGrowth?.generatedOnly,
    ),
  );
  next = resolveTriggeredAbilities(next, "player-1", live, "SELF_ATTACK");
  assert.equal(next.players[0].deck.length, 0);
  assert.equal(
    next.players[0].hand.find((c) => c.definitionId === "generated")
      ?.currentCost,
    2,
  );
  assert.equal(next.players[0].board[1]!.currentAttack, beforeDraw + 1);
});

test("고양이는 내 필드의 효과 소환 마피아만 강화하고 손패에서 내기·다른 태그·손패 생성은 제외한다", () => {
  for (const owner of [0, 1])
    for (const cause of ["SUMMON", "PLAY_FROM_HAND", "REVIVE"] as const) {
      const { s, source } = setup("고양이");
      const mafia = { ...unit, id: "mafia", tags: ["마피아"] };
      s.cardPool!.push(mafia);
      const card = generateCardInstance(mafia, { instanceId: "new-mafia" });
      const result = enterField(
        s,
        s.players[owner].id,
        card,
        owner === 0 ? 1 : 0,
        { type: "CARD", cardInstanceId: "summoner" },
        undefined,
        cause,
      );
      assert.equal(
        result.players[owner].board[owner === 0 ? 1 : 0]?.currentAttack,
        owner === 0 && cause === "SUMMON" ? 3 : 2,
      );
    }
  const { s, source } = setup("고양이");
  const none = enterField(
    s,
    "player-2",
    generateCardInstance(unit, { instanceId: "plain" }),
    0,
    { type: "SYSTEM" },
    undefined,
    "SUMMON",
  );
  assert.equal(none.players[1].board[0]?.currentAttack, 2);
  s.players[0].board[0] = { ...source, isSilenced: true };
  const silenced = enterField(
    s,
    "player-1",
    generateCardInstance(
      { ...unit, tags: ["마피아"] },
      { instanceId: "silenced" },
    ),
    1,
    { type: "SYSTEM" },
    undefined,
    "SUMMON",
  );
  assert.equal(silenced.players[0].board[1]?.currentAttack, 2);
});
test("긴급 문자 조달은 생성 전 손패·덱 수의 OR 조건으로 1장 또는 3장을 정한다", () => {
  for (const [hand, deck, count] of [
    [4, 4, 1],
    [3, 4, 3],
    [4, 3, 3],
    [3, 3, 3],
  ] as const) {
    const { s, source } = setup("긴급 문자 조달");
    s.players[0].hand = Array.from({ length: hand }, (_, i) =>
      generateCardInstance(unit, { instanceId: "h" + i }),
    );
    s.players[0].deck = Array.from({ length: deck }, (_, i) =>
      generateCardInstance(unit, { instanceId: "d" + i }),
    );
    s.cardPool = [
      { ...unit, id: "candidate", cost: 3 },
      { ...unit, id: "disabled", cost: 2, status: "DISABLED" },
    ];
    const done = applyEffect(
      s,
      "player-1",
      source,
      definition("긴급 문자 조달").abilities[0].effects[0],
    );
    assert.equal(
      done.players[0].hand.filter((c) => c.definitionId === "candidate").length,
      count,
    );
    assert.equal(
      done.players[0].hand.filter((c) => c.definitionId === "disabled").length,
      0,
    );
    assert.ok(
      done.players[0].hand
        .filter((c) => c.definitionId === "candidate")
        .every((c) => c.currentCost === 2),
    );
  }
});
test("긴급 문자 조달의 감소 비용 최소값은 1이며 실제 주문 사용 후 손패 수로 조건을 평가한다", () => {
  const { s, source } = setup("긴급 문자 조달");
  s.players[0].board[0] = null;
  s.players[0].hand = [
    source,
    ...[1, 2, 3].map((i) =>
      generateCardInstance(unit, { instanceId: "h" + i }),
    ),
  ];
  s.players[0].deck = Array.from({ length: 4 }, (_, i) =>
    generateCardInstance(unit, { instanceId: "d" + i }),
  );
  s.cardPool = [{ ...unit, id: "zero", cost: 0 }];
  const r = executeAction(s, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: source.instanceId,
  });
  assert.ok(r.success);
  assert.equal(r.state.players[0].currentGold, 18);
  assert.equal(
    r.state.players[0].hand.filter((c) => c.definitionId === "zero").length,
    3,
  );
  assert.ok(
    r.state.players[0].hand
      .filter((c) => c.definitionId === "zero")
      .every((c) => c.currentCost === 1),
  );
});

test("실제 듀얼 주문 사용 후 묘지에 있는 출처로도 첫 리타이어 판정을 한 번 유지한다", () => {
  const { s, source } = setup("듀얼");
  s.players[0].board[0] = null;
  s.players[0].hand = [{ ...source, boardSlot: null }];
  add(s, 0, 0, "a");
  const target = add(s, 1, 0, "b");
  s.players[1].hand = [1, 2, 3].map((i) =>
    generateCardInstance(unit, { instanceId: "penalty" + i }),
  );
  const played = executeAction(s, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: source.instanceId,
  });
  assert.ok(played.success);
  assert.equal(played.state.players[0].currentGold, 18);
  assert.ok(
    played.state.players[0].graveyard.some(
      (c) => c.instanceId === source.instanceId,
    ),
  );
  assert.equal(played.state.pendingDuelWagers?.length, 1);
  const done = hit(
    JSON.parse(JSON.stringify(played.state)),
    source,
    target,
    30,
  );
  assert.equal(
    done.players[1].hand.filter((c) => c.keywords.includes("WANTED")).length,
    2,
  );
  assert.equal(done.pendingDuelWagers?.length, 0);
});
test("듀얼 동시 리타이어는 기존 전투 이벤트 순서의 첫 패자만 한 번 판정한다", () => {
  const { s, source } = setup("듀얼");
  add(s, 0, 0, "a", { currentHealth: 1 });
  add(s, 1, 0, "b", { currentHealth: 1 });
  for (const p of s.players)
    p.hand = [1, 2, 3].map((i) =>
      generateCardInstance(unit, { instanceId: p.id + "h" + i }),
    );
  const marked = applyEffect(
    s,
    "player-1",
    source,
    definition("듀얼").abilities[0].effects[0],
  );
  const done = applyEffect(marked, "player-1", source, {
    type: "STRUCTURED",
    action: "DAMAGE",
    target: { zone: "BOARD", owner: "ALL", selection: "ALL", count: 8 },
    values: { amount: 3 },
  });
  const first = done.events.find(
    (e) =>
      e.type === "CARD_RETIRED" && ["a", "b"].includes(e.cardInstanceId ?? ""),
  );
  assert.ok(first?.playerId);
  assert.equal(
    done.players
      .find((p) => p.id === first.playerId)
      ?.hand.filter((c) => c.keywords.includes("WANTED")).length,
    2,
  );
  assert.equal(
    done.players
      .find((p) => p.id !== first.playerId)
      ?.hand.filter((c) => c.keywords.includes("WANTED")).length,
    0,
  );
  assert.equal(done.pendingDuelWagers?.length, 0);
});

test("고양이는 생성 이벤트와 소환 이벤트가 함께 생겨도 한 번만 강화하고 손패 생성에는 반응하지 않는다", () => {
  const { s, source } = setup("고양이");
  const mafia = { ...unit, id: "mafia", tags: ["마피아"] };
  s.cardPool!.push(mafia);
  const summoned = applyEffect(s, "player-1", source, {
    type: "STRUCTURED",
    action: "SUMMON",
    values: { definitionRef: { id: "mafia" }, count: 1 },
  });
  const field = summoned.players[0].board.find(
    (c) => c?.definitionId === "mafia",
  );
  assert.equal(field?.currentAttack, 3);
  assert.equal(field?.currentHealth, 9);
  const hand = applyEffect(s, "player-1", source, {
    type: "STRUCTURED",
    action: "GENERATE",
    values: { definitionRef: { id: "mafia" }, count: 1, destination: "HAND" },
  });
  assert.equal(hand.players[0].hand[0]?.currentAttack, 2);
  assert.equal(hand.players[0].hand[0]?.currentHealth, 8);
});

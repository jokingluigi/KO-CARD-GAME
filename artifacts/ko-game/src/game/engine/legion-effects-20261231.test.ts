import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import {
  LEGION_TEXTS_20261231,
  reviewedLegionAbilities,
} from "../cards/reviewed-admin-content-20261231-legion";
import { generateCardInstance } from "../cards/generation";
import type { CardDefinition, CardInstance } from "../cards/types";
import type { CardEffect } from "../effects/types";
import { executeAction } from "../actions/engine-actions";
import {
  applyEffect,
  resolveTriggeredAbilities,
  resolvePendingEffects,
  selectEffectTarget,
} from "../effects/effect-engine";
import { createInitialGameState } from "./create-initial-game-state";
import { enterField } from "./enter-field";
import { MAX_HAND_SIZE } from "../rules/constants";

const records: PublishedCardRecord[] = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/legion-effects-20261231.json", import.meta.url),
    "utf8",
  ),
).cards;
const definitions = records.map(cardRecordToDefinition);
const hexa = definitions.find(
  (d) => d.id === "c99cc107-b244-4973-bfe8-e712c6d504c6",
)!;
const crow = definitions.find(
  (d) => d.id === "7ded31c4-cdc6-4819-9d4b-6ded652b0238",
)!;
const ingrid = definitions.find(
  (d) => d.id === "f5f37521-b101-4b95-80b8-6f42fa584829",
)!;
const plain: CardDefinition = {
  id: "legion-plain",
  name: "검증 선수",
  cardType: "WRESTLER",
  rarity: "NORMAL",
  cost: 2,
  attack: 2,
  health: 10,
  rulesText: "",
  keywords: [],
  abilities: [],
  tags: [],
  status: "PUBLISHED",
};
const experiment: CardDefinition = {
  ...plain,
  id: "legion-experiment",
  tags: ["실험체"],
};
const soldier: CardDefinition = {
  ...plain,
  id: "legion-soldier",
  tags: ["솔져"],
};
const mercenary: CardDefinition = {
  ...plain,
  id: "legion-mercenary",
  tags: ["용병"],
};
const spell: CardDefinition = {
  ...plain,
  id: "legion-spell",
  name: "검증 주문",
  cardType: "TECHNIQUE",
  cost: 0,
  attack: 0,
  health: 0,
};
function setup(owner = 0) {
  const state = createInitialGameState(
    undefined,
    [...definitions, plain, experiment, soldier, mercenary, spell],
    undefined,
    undefined,
    { gameId: "legion-test", randomSeed: 17 },
  );
  Object.assign(state, {
    status: "IN_PROGRESS",
    activePlayerId: state.players[owner].id,
    turn: 5,
    openingMulligan: undefined,
    events: [],
  });
  for (const p of state.players) {
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: [],
      graveyard: [],
      removedFromGame: [],
      currentGold: 30,
      maxGold: 30,
      health: 30,
      maxHealth: 30,
      mulliganUsed: true,
    });
    if (p.champion) p.champion.quest = null;
  }
  return state;
}
type State = ReturnType<typeof setup>;
function put(
  s: State,
  owner: number,
  slot: number,
  d = plain,
  extra: Partial<CardInstance> = {},
) {
  const c = {
    ...generateCardInstance(d, { instanceId: `${owner}:${slot}` }),
    boardSlot: slot as 0 | 1 | 2 | 3,
    enteredThisTurn: false,
    ...extra,
  };
  s.players[owner].board[slot] = c;
  return c;
}
function cast(s: State, owner = 0, d = spell) {
  const card = generateCardInstance(d, {
    instanceId: `spell:${s.events.length}`,
  });
  s.players[owner].hand.push(card);
  const result = executeAction(s, {
    type: "PLAY_TECHNIQUE",
    playerId: s.players[owner].id,
    cardInstanceId: card.instanceId,
  });
  assert.ok(result.success, result.message);
  return result.state;
}
function end(s: State) {
  const r = executeAction(s, { type: "END_TURN", playerId: s.activePlayerId! });
  assert.ok(r.success, r.message);
  return r.state;
}
const fx = (
  action: Extract<CardEffect, { type: "STRUCTURED" }>["action"],
  id: string,
): CardEffect => ({
  type: "STRUCTURED",
  action,
  target: { zone: "BOARD", owner: "ALL", selection: "SAME_TARGET", count: 1 },
  values: { fixedTargetInstanceId: id },
});
function generate(s: State, owner = 0) {
  const source = s.players[owner].board.find(
    (c) => c?.definitionId === hexa.id,
  )!;
  return resolveTriggeredAbilities(
    s,
    s.players[owner].id,
    source,
    "TURN_START",
  );
}

test("신규 세 카드의 최신 글·비활성·방어·회피 횟수를 보존하고 효과를 연결한다", () => {
  for (const d of [hexa, crow, ingrid]) {
    assert.ok(d.abilities.length > 0);
    assert.equal(d.status, "DISABLED");
  }
  assert.deepEqual(hexa.keywords, ["CANNOT_ATTACK", "DEFENSE"]);
  assert.equal(
    generateCardInstance(ingrid, { instanceId: "i" }).dodgeCharges,
    1,
  );
  for (const id of Object.keys(LEGION_TEXTS_20261231)) {
    const r = records.find((c) => c.id === id)!;
    assert.ok(
      reviewedLegionAbilities({ ...r, text: r.text.replace(/\s/gu, "") }),
    );
    assert.equal(
      reviewedLegionAbilities({ ...r, text: r.text + " 개정" }),
      null,
    );
    assert.equal(
      reviewedLegionAbilities({ ...r, effectConfig: { effects: [] } }),
      null,
    );
    assert.equal(
      reviewedLegionAbilities({ ...r, effectId: "STRUCTURED_EFFECTS_V1" }),
      null,
    );
  }
});

for (const owner of [0, 1])
  test(`헥사 ${owner + 1}: 완전 무작위는 미공개 토큰 주문을 허용하고 비용 0·생성 출처를 남긴다`, () => {
    const s = setup(owner);
    put(s, owner, 0, hexa);
    const token = {
      ...spell,
      id: "hidden-spell",
      cost: 6,
      isToken: true,
      status: "DRAFT" as const,
    };
    s.cardPool = [
      token,
      { ...token, id: "disabled-spell", status: "DISABLED" },
      { ...plain },
    ];
    s.minionACardPool = s.cardPool;
    const next = generate(s, owner),
      card = next.players[owner].hand[0]!;
    assert.equal(card.definitionId, token.id);
    assert.equal(card.currentCost, 0);
    assert.equal(card.baseCost, 6);
    assert.equal(card.isGenerated, true);
    assert.equal(next.pendingDelayedEffects?.length, 1);
    assert.equal(
      next.events.filter((e) => e.type === "CARD_GENERATED")[0]?.source?.type,
      "CARD",
    );
    assert.deepEqual(
      generate(JSON.parse(JSON.stringify(s)), owner).players[owner].hand,
      next.players[owner].hand,
    );
  });

test("헥사: 활성 주문 후보가 없으면 선수를 대신 생성하지 않는다", () => {
  const s = setup();
  put(s, 0, 0, hexa);
  s.cardPool = [plain, { ...spell, status: "DISABLED" }];
  s.minionACardPool = s.cardPool;
  const next = generate(s);
  assert.equal(next.players[0].hand.length, 0);
  assert.equal(next.pendingDelayedEffects?.length ?? 0, 0);
});

test("헥사: 실제 턴 시작에 한 번 생성하며 상대 턴 시작에는 생성하지 않는다", () => {
  const s = setup(1);
  put(s, 0, 0, hexa);
  s.cardPool = [spell, hexa];
  s.minionACardPool = s.cardPool;
  let next = end(s);
  assert.equal(next.players[0].hand.filter((c) => c.isGenerated).length, 1);
  const id = next.players[0].hand.find((c) => c.isGenerated)!.instanceId;
  next = end(next);
  assert.equal(
    next.players[0].hand.some((c) => c.instanceId === id),
    false,
  );
  assert.equal(next.players[0].hand.filter((c) => c.isGenerated).length, 0);
});

test("헥사: 생성한 원래 비용 3 주문을 0골드로 써도 한 번 반응하며 소멸을 중복 기록하지 않는다", () => {
  const s = setup();
  put(s, 0, 0, hexa);
  s.cardPool = [{ ...spell, cost: 3 }, hexa];
  s.minionACardPool = s.cardPool;
  let next = generate(s);
  const card = next.players[0].hand[0];
  const played = executeAction(next, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: card.instanceId,
  });
  assert.ok(played.success);
  next = played.state;
  assert.equal(next.players[0].currentGold, 30);
  assert.equal(next.players[0].board[0]?.currentAttack, 5);
  next = end(next);
  assert.equal(
    next.events.filter(
      (e) => e.type === "CARD_VANISHED" && e.cardInstanceId === card.instanceId,
    ).length,
    0,
  );
  assert.equal(next.pendingDelayedEffects?.length ?? 0, 0);
});

test("헥사 두 장은 주문 하나에 각각 한 번 공격하며 수동 공격 횟수를 소진하지 않는다", () => {
  const s = setup();
  put(s, 0, 0, hexa, { keywords: [] });
  put(s, 0, 1, hexa, { keywords: [] });
  put(s, 1, 0, plain, { currentHealth: 20, maxHealth: 20 });
  const next = cast(s);
  assert.equal(next.players[1].board[0]?.currentHealth, 10);
  for (const c of next.players[0].board.filter(Boolean)) {
    assert.equal(c!.currentAttack, 5);
    assert.equal(c!.attacksUsedThisTurn, 0);
  }
  const attack = executeAction(next, {
    type: "ATTACK",
    playerId: "player-1",
    attackerInstanceId: "0:0",
    target: { type: "WRESTLER", playerId: "player-2", cardInstanceId: "1:0" },
  });
  assert.ok(attack.success, attack.message);
});

for (const sourceState of ["live", "silenced", "removed"])
  test(`헥사 생성 주문: ${sourceState}, 저장·복구 후에도 해당 손패 인스턴스만 턴 종료에 소멸한다`, () => {
    const s = setup(),
      source = put(s, 0, 0, hexa);
    s.cardPool = [spell, hexa];
    s.minionACardPool = s.cardPool;
    let next = generate(s);
    const generated = next.players[0].hand[0]!;
    next.players[0].hand.push(
      generateCardInstance(spell, { instanceId: "ordinary-copy" }),
    );
    if (sourceState === "removed") next.players[0].board[0] = null;
    if (sourceState === "silenced")
      next.players[0].board[0] = { ...source, isSilenced: true };
    next = end(JSON.parse(JSON.stringify(next)));
    assert.equal(
      next.players[0].hand.some((c) => c.instanceId === generated.instanceId),
      false,
    );
    assert.equal(
      next.players[0].hand.some((c) => c.instanceId === "ordinary-copy"),
      true,
    );
    assert.equal(next.players[0].graveyard.length, 0);
    assert.equal(next.players[0].removedFromGame.length, 0);
    assert.equal(
      next.events.some(
        (e) =>
          (e.type === "CARD_RETIRED" || e.type === "CARD_DESTROYED") &&
          e.cardInstanceId === generated.instanceId,
      ),
      false,
    );
    assert.equal(next.pendingDelayedEffects?.length ?? 0, 0);
  });

test("헥사 생성 주문: 손패를 떠난 카드는 덱에서 소멸시키지 않는다", () => {
  const s = setup();
  put(s, 0, 0, hexa);
  let next = generate(s);
  const card = next.players[0].hand.shift()!;
  next.players[0].deck.push(card);
  next = end(next);
  assert.ok(next.players[0].deck.some((c) => c.instanceId === card.instanceId));
});

test("헥사 생성 주문: 손패 초과 선택 전부터 만료가 보존되고 버리지 않은 생성 주문만 만료된다", () => {
  const s = setup();
  put(s, 0, 0, hexa);
  s.cardPool = [spell, hexa];
  s.minionACardPool = s.cardPool;
  s.players[0].hand = Array.from({ length: MAX_HAND_SIZE }, (_, i) =>
    generateCardInstance(spell, { instanceId: `old-${i}` }),
  );
  let next = generate(s);
  assert.ok(next.targetingState?.handAddition);
  assert.equal(next.pendingDelayedEffects?.length, 1);
  next = selectEffectTarget(JSON.parse(JSON.stringify(next)), "old-0");
  next = resolvePendingEffects(next);
  assert.equal(next.players[0].hand.length, MAX_HAND_SIZE);
  const generatedId = next.pendingDelayedEffects![0].sourceInstanceId;
  assert.ok(next.players[0].hand.some((c) => c.instanceId === generatedId));
  next = end(next);
  assert.equal(
    next.players[0].hand.some((c) => c.instanceId === generatedId),
    false,
  );
});

for (const owner of [0, 1])
  test(`헥사 ${owner + 1}: 0비용 주문에도 한 번 강화하고, 선언 제한을 무시해 최저 현재 체력 선수를 공격·반격한다`, () => {
    const s = setup(owner),
      enemy = 1 - owner;
    const source = put(s, owner, 0, hexa, {
      keywords: ["CANNOT_ATTACK"],
      isStunned: true,
      enteredThisTurn: true,
      attacksUsedThisTurn: 3,
    });
    put(s, enemy, 0, plain, { keywords: ["TAUNT"], currentHealth: 9 });
    const low = put(s, enemy, 1, plain, { currentHealth: 6 });
    put(s, enemy, 2, plain, { currentHealth: 8 });
    const next = cast(s, owner),
      after = next.players[owner].board[0]!;
    assert.equal(after.currentAttack, 5);
    assert.equal(after.maxHealth, 6);
    assert.equal(after.currentHealth, 4);
    assert.equal(after.attacksUsedThisTurn, 3);
    assert.equal(after.isStunned, true);
    assert.equal(next.players[enemy].board[1]?.currentHealth, 1);
    assert.equal(next.players[enemy].board[0]?.currentHealth, 9);
    const hits = next.events.filter(
      (e) =>
        e.type === "DAMAGE_DEALT" &&
        e.source?.type === "CARD" &&
        e.source.cardInstanceId === source.instanceId &&
        e.target?.type === "CARD" &&
        e.target.cardInstanceId === low.instanceId,
    );
    assert.equal(hits.length, 1);
  });

test("헥사: 상대 선수가 없으면 강화만 하고 챔피언을 대신 공격하지 않는다", () => {
  const s = setup();
  put(s, 0, 0, hexa);
  const next = cast(s);
  assert.equal(next.players[0].board[0]?.currentAttack, 5);
  assert.equal(next.players[1].health, 30);
});

test("헥사: 상대 주문·침묵·비활성 능력에는 반응하지 않는다", () => {
  const s = setup(1);
  put(s, 0, 0, hexa);
  assert.equal(cast(s, 1).players[0].board[0]?.currentAttack, 4);
  for (const extra of [{ isSilenced: true }, { isAbilityDisabled: true }]) {
    const s = setup();
    put(s, 0, 0, hexa, extra);
    assert.equal(generate(s).players[0].hand.length, 0);
    assert.equal(cast(s).players[0].board[0]?.currentAttack, 4);
  }
});

for (const keyword of ["DODGE", "ARMOR", "IMMUNE", "DEFENSE"] as const)
  test(`헥사 강제 공격도 ${keyword}의 전투 판정을 보존한다`, () => {
    const s = setup();
    put(s, 0, 0, hexa, { keywords: ["CANNOT_ATTACK"] });
    put(s, 1, 0, plain, {
      keywords: [keyword],
      armor: 2,
      dodgeAvailable: true,
      dodgeCharges: 1,
      enteredThisTurn: true,
      enteredOnTurn: 5,
      entryDefenseActive: true,
    });
    const next = cast(s),
      defender = next.players[1].board[0]!;
    assert.equal(
      defender.currentHealth,
      keyword === "ARMOR" ? 7 : keyword === "IMMUNE" ? 5 : 10,
    );
    if (keyword === "DODGE") assert.equal(defender.dodgeCharges, 0);
  });

test("헥사의 강제 공격 처리 뒤에도 손동작 공격은 공격불가·기절·횟수 제한을 그대로 적용한다", () => {
  const s = setup();
  const c = put(s, 0, 0, hexa);
  const d = put(s, 1, 0);
  const next = cast(s);
  const result = executeAction(next, {
    type: "ATTACK",
    playerId: s.players[0].id,
    attackerInstanceId: c.instanceId,
    target: {
      type: "WRESTLER",
      playerId: s.players[1].id,
      cardInstanceId: d.instanceId,
    },
  });
  assert.equal(result.success, false);
});

test("헥사: 콤보 선택·저장·복구를 거쳐도 공격 1회 뒤 원래 주문을 1회 실행한다", () => {
  const s = setup();
  put(s, 0, 0, hexa, { keywords: ["CANNOT_ATTACK"] });
  put(s, 1, 0);
  put(s, 0, 1, {
    ...plain,
    id: "combo-source",
    abilities: [
      {
        trigger: "OTHER_ALLY_ATTACK",
        effects: [
          {
            type: "STRUCTURED",
            action: "BUFF",
            target: {
              zone: "BOARD",
              owner: "SELF",
              selection: "PLAYER_CHOICE",
              count: 1,
            },
            values: { attack: 1 },
          },
        ],
      },
    ],
  });
  const gain = {
    ...spell,
    cost: 1,
    abilities: [
      {
        trigger: "ACTIVE" as const,
        effects: [{ type: "GAIN_GOLD" as const, amount: 4 }],
      },
    ],
  };
  let next = cast(s, 0, gain);
  assert.ok(next.targetingState?.active);
  assert.equal(next.players[0].currentGold, 29);
  next = selectEffectTarget(JSON.parse(JSON.stringify(next)), "0:0");
  next = resolvePendingEffects(next);
  assert.equal(next.players[1].board[0]?.currentHealth, 4);
  assert.equal(next.players[0].currentGold, 33);
  assert.equal(next.targetingState?.active ?? false, false);
  assert.equal(next.pendingComboAttack, undefined);
});

test("헥사: 콤보 중 공격 대상이 없어져도 원래 주문은 한 번 실행하고 멈추지 않는다", () => {
  const s = setup();
  put(s, 0, 0, hexa);
  const target = put(s, 1, 0);
  put(s, 0, 1, {
    ...plain,
    abilities: [
      {
        trigger: "OTHER_ALLY_ATTACK",
        effects: [
          {
            type: "STRUCTURED",
            action: "VANISH",
            target: {
              zone: "BOARD",
              owner: "ENEMY",
              selection: "PLAYER_CHOICE",
              count: 1,
            },
          },
        ],
      },
    ],
  });
  let next = cast(s, 0, {
    ...spell,
    cost: 1,
    abilities: [
      { trigger: "ACTIVE", effects: [{ type: "GAIN_GOLD", amount: 4 }] },
    ],
  });
  assert.equal(next.players[0].currentGold, 29);
  next = resolvePendingEffects(
    selectEffectTarget(JSON.parse(JSON.stringify(next)), target.instanceId),
  );
  assert.equal(next.players[1].board[0], null);
  assert.equal(next.players[0].currentGold, 33);
  assert.equal(next.targetingState?.active ?? false, false);
});

test("헥사 둘과 콤보 선택이 겹쳐도 필드 순서대로 공격한 뒤 원래 주문을 실행한다", () => {
  const s = setup();
  put(s, 0, 0, hexa, { keywords: [] });
  put(s, 0, 1, hexa, { keywords: [] });
  put(s, 1, 0, plain, { currentHealth: 5 });
  put(s, 1, 1, plain, { currentHealth: 9 });
  put(s, 0, 2, {
    ...plain,
    abilities: [
      {
        trigger: "OTHER_ALLY_ATTACK",
        effects: [
          {
            type: "STRUCTURED",
            action: "ADD_KEYWORD",
            target: {
              zone: "BOARD",
              owner: "SELF",
              selection: "PLAYER_CHOICE",
              count: 1,
            },
            values: { keyword: "REGEN" },
          },
        ],
      },
    ],
  });
  let next = cast(s, 0, {
    ...spell,
    cost: 1,
    abilities: [
      { trigger: "ACTIVE", effects: [{ type: "GAIN_GOLD", amount: 4 }] },
    ],
  });
  assert.ok(next.targetingState?.active);
  assert.equal(next.players[0].currentGold, 29);
  next = resolvePendingEffects(
    selectEffectTarget(JSON.parse(JSON.stringify(next)), "0:0"),
  );
  const hit = next.events.find(
    (e) =>
      e.type === "DAMAGE_DEALT" &&
      e.source?.type === "CARD" &&
      ["0:0", "0:1"].includes(e.source.cardInstanceId),
  );
  assert.equal(
    hit?.source?.type === "CARD" ? hit.source.cardInstanceId : undefined,
    "0:0",
  );
  assert.equal(next.players[1].board[0], null);
  assert.equal(next.players[1].board[1]?.currentHealth, 9);
  assert.equal(next.players[0].currentGold, 29);
  next = resolvePendingEffects(
    selectEffectTarget(JSON.parse(JSON.stringify(next)), "0:0"),
  );
  assert.equal(next.players[1].board[1]?.currentHealth, 4);
  assert.equal(next.players[0].currentGold, 33);
  assert.equal(next.targetingState?.active ?? false, false);
});

test("기존 주문 반응은 0비용 제외 정책을 유지한다", () => {
  const s = setup();
  put(s, 0, 0, {
    ...plain,
    abilities: [
      {
        trigger: "TECHNIQUE_CAST",
        effects: [{ type: "GAIN_GOLD", amount: 3 }],
      },
    ],
  });
  assert.equal(cast(s).players[0].currentGold, 30);
  assert.equal(
    cast(setupWithLegacy(), 0, { ...spell, cost: 1 }).players[0].currentGold,
    32,
  );
  function setupWithLegacy() {
    const state = setup();
    put(state, 0, 0, {
      ...plain,
      abilities: [
        {
          trigger: "TECHNIQUE_CAST",
          effects: [{ type: "GAIN_GOLD", amount: 3 }],
        },
      ],
    });
    return state;
  }
});

for (const owner of [0, 1])
  for (const cause of ["PLAY_FROM_HAND", "SUMMON"] as const)
    test(`크로우 ${owner + 1}: ${cause} 실험체에게 공격력 +2·현재/최대 체력 -1`, () => {
      const s = setup(owner);
      put(s, owner, 0, crow);
      const target = generateCardInstance(experiment, {
        instanceId: "experiment",
      });
      const next = enterField(
        s,
        s.players[owner].id,
        target,
        1,
        undefined,
        undefined,
        cause,
      );
      const c = next.players[owner].board[1]!;
      assert.equal(c.currentAttack, 4);
      assert.equal(c.currentHealth, 9);
      assert.equal(c.maxHealth, 9);
      assert.equal(next.targetingState?.active ?? false, false);
    });

for (const source of [crow, ingrid])
  test(`${source.name}: 손패에서 실제 사용 행동을 확정해도 한 번만 발동한다`, () => {
    const s = setup();
    put(s, 0, 0, source);
    const d = source === crow ? experiment : soldier;
    s.players[0].hand = [
      generateCardInstance(d, { instanceId: "from-hand" }),
      generateCardInstance(d, { instanceId: "remaining" }),
    ];
    const played = executeAction(s, {
      type: "PLAY_WRESTLER",
      playerId: "player-1",
      cardInstanceId: "from-hand",
      boardSlot: 1,
    });
    assert.ok(played.success, played.message);
    assert.equal(
      played.state.players[0].board[1]?.currentAttack,
      source === crow ? 4 : 3,
    );
    assert.equal(
      played.state.players[0].board[1]?.maxHealth,
      source === crow ? 9 : 11,
    );
    if (source === ingrid)
      assert.equal(played.state.players[0].hand[0].currentCost, 1);
  });

for (const health of [1, 2, 5])
  test(`크로우: 피해 입은 실험체 체력 ${health}도 각각 최소 1을 남긴다`, () => {
    const s = setup();
    put(s, 0, 0, crow);
    const target = {
      ...generateCardInstance(experiment, { instanceId: "experiment" }),
      currentHealth: health,
    };
    const next = enterField(
      s,
      "player-1",
      target,
      1,
      undefined,
      undefined,
      "SUMMON",
    );
    assert.equal(
      next.players[0].board[1]?.currentHealth,
      Math.max(1, health - 1),
    );
    assert.equal(next.players[0].board[1]?.maxHealth, 9);
    assert.equal(next.players[0].board[1]?.currentAttack, 4);
  });

test("크로우: 최대 체력 1인 실험체는 살아남고 부여된 실험체 태그도 인식한다", () => {
  const s = setup();
  put(s, 0, 0, crow);
  const target = {
    ...generateCardInstance(plain, { instanceId: "granted-experiment" }),
    currentHealth: 1,
    maxHealth: 1,
    grantedTags: ["실험체"],
  };
  const next = enterField(
    s,
    "player-1",
    target,
    1,
    undefined,
    undefined,
    "SUMMON",
  );
  assert.equal(next.players[0].board[1]?.currentHealth, 1);
  assert.equal(next.players[0].board[1]?.maxHealth, 1);
  assert.equal(next.players[0].board[1]?.currentAttack, 4);
});

for (const action of ["RETIRE", "DESTROY", "VANISH"] as const)
  test(`크로우: ${action}에서 리타이어만 상대에게 1 데미지`, () => {
    const s = setup(),
      source = put(s, 0, 0, crow),
      target = put(s, 0, 1, plain, { grantedTags: ["실험체"] });
    let next = applyEffect(
      s,
      "player-1",
      source,
      fx(action, target.instanceId),
      [target.instanceId],
    );
    next = resolvePendingEffects(next);
    assert.equal(next.players[1].health, action === "RETIRE" ? 29 : 30);
    assert.equal(next.players[0].health, 30);
  });

for (const owner of [0, 1])
  for (const cause of ["PLAY_FROM_HAND", "SUMMON"] as const)
    for (const tag of ["솔져", "용병"])
      test(`잉그리드 ${owner + 1}: ${cause} ${tag} 강화 + 손패의 일치 선수 1장 비용 감소`, () => {
        const s = setup(owner);
        put(s, owner, 0, ingrid);
        const d = tag === "솔져" ? soldier : mercenary;
        s.players[owner].hand = [
          generateCardInstance(d, { instanceId: "hand-match" }),
          generateCardInstance(plain, { instanceId: "hand-unmatched" }),
        ];
        const next = enterField(
          s,
          s.players[owner].id,
          generateCardInstance(d, { instanceId: "entered" }),
          1,
          undefined,
          undefined,
          cause,
        );
        assert.equal(next.players[owner].board[1]?.currentAttack, 3);
        assert.equal(next.players[owner].board[1]?.currentHealth, 11);
        assert.equal(
          next.players[owner].hand.find((c) => c.instanceId === "hand-match")
            ?.currentCost,
          1,
        );
        assert.equal(
          next.players[owner].hand.find(
            (c) => c.instanceId === "hand-unmatched",
          )?.currentCost,
          2,
        );
      });

test("잉그리드: 태그가 맞는 손패 주문도 비용을 줄인다", () => {
  const s = setup();
  put(s, 0, 0, ingrid);
  const taggedSpell = {
    ...spell,
    id: "tagged-technique",
    cost: 3,
    tags: ["솔져"],
  };
  s.cardPool!.push(taggedSpell);
  s.players[0].hand = [
    generateCardInstance(taggedSpell, { instanceId: "tagged-spell" }),
  ];
  const next = enterField(
    s,
    "player-1",
    generateCardInstance(soldier, { instanceId: "entered" }),
    1,
    undefined,
    undefined,
    "SUMMON",
  );
  assert.equal(next.players[0].hand[0].currentCost, 2);
});

test("잉그리드: 손패가 없거나 이미 0비용이어도 등장 강화는 적용한다", () => {
  for (const withHand of [false, true]) {
    const s = setup();
    put(s, 0, 0, ingrid);
    if (withHand)
      s.players[0].hand = [
        {
          ...generateCardInstance(soldier, { instanceId: "free" }),
          currentCost: 0,
        },
      ];
    const next = enterField(
      s,
      "player-1",
      generateCardInstance(mercenary, { instanceId: "entered" }),
      1,
      undefined,
      undefined,
      "SUMMON",
    );
    assert.equal(next.players[0].board[1]?.maxHealth, 11);
    if (withHand) assert.equal(next.players[0].hand[0].currentCost, 0);
  }
});

for (const d of [crow, ingrid])
  test(`${d.name}: 상대·불일치 태그·침묵한 출처에는 지속 효과가 발동하지 않는다`, () => {
    for (const mode of ["enemy", "unmatched", "silenced"]) {
      const s = setup();
      put(s, 0, 0, d, { isSilenced: mode === "silenced" });
      s.players[0].hand = [
        generateCardInstance(soldier, { instanceId: "hand" }),
      ];
      const owner = mode === "enemy" ? 1 : 0,
        target =
          mode === "unmatched" ? plain : d === crow ? experiment : soldier;
      const next = enterField(
        s,
        s.players[owner].id,
        generateCardInstance(target, { instanceId: "entered" }),
        1,
        undefined,
        undefined,
        "SUMMON",
      );
      assert.equal(next.players[owner].board[1]?.currentAttack, 2);
      assert.equal(next.players[owner].board[1]?.maxHealth, 10);
      assert.equal(next.players[0].hand[0].currentCost, 2);
    }
  });

test("이름이 바뀐 제 2 군단장 예거도 최신 생성·리타이어 강화 효과를 유지한다", () => {
  const definition = definitions.find(
    (d) => d.id === "0577c01d-dc69-4b70-a6e0-e87589e754e5",
  )!;
  assert.equal(definition.name, "제 2 군단장 예거");
  const s = setup(),
    source = put(s, 0, 0, definition);
  put(s, 0, 1, { ...plain, tags: ["군주"] });
  s.cardPool!.push({ ...plain, tags: ["군주"] });
  const next = resolveTriggeredAbilities(s, "player-1", source, "ENTER_FIELD");
  assert.equal(next.players[0].hand.length, 1);
  const card = next.players[0].hand[0];
  assert.equal(card.currentCost, 1);
  assert.equal(card.currentAttack, 3);
  assert.equal(card.currentHealth, 11);
  const ally = put(next, 0, 2, soldier),
    enemy = put(next, 1, 0, plain, { currentHealth: 1 });
  const retired = applyEffect(
    next,
    "player-1",
    source,
    {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: {
        zone: "BOARD",
        owner: "ENEMY",
        selection: "SAME_TARGET",
        count: 1,
      },
      values: { amount: 1 },
    },
    [enemy.instanceId],
  );
  assert.equal(
    retired.players[0].board[0]?.currentAttack,
    source.currentAttack + 1,
  );
  assert.equal(
    retired.players[0].board[2]?.currentAttack,
    ally.currentAttack + 1,
  );
  assert.equal(retired.players[0].board[1]?.currentAttack, 2);
});

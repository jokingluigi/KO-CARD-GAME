import assert from "node:assert/strict";
import test from "node:test";
import { generateCardInstance } from "../cards/generation";
import type { CardDefinition } from "../cards/types";
import { applyEffect } from "../effects/effect-engine";
import { executeAction } from "../actions/engine-actions";
import type { GameState } from "../types/game-state";
import { createInitialGameState } from "./create-initial-game-state";
import { vanishCard } from "./fusion";

const body: CardDefinition = {
  id: "vanish-body",
  name: "소멸 검증 선수",
  cardType: "WRESTLER",
  cost: 2,
  attack: 2,
  health: 5,
  rulesText: "",
  keywords: [],
  abilities: [],
};
const spell: CardDefinition = {
  ...body,
  id: "vanish-spell",
  name: "소멸 검증 주문",
  cardType: "TECHNIQUE",
  attack: 0,
  health: 0,
  abilities: [
    { trigger: "ACTIVE", effects: [{ type: "GAIN_GOLD", amount: 3 }] },
  ],
};
function setup() {
  const s = createInitialGameState(undefined, [body, spell]);
  Object.assign(s, {
    status: "IN_PROGRESS",
    activePlayerId: "player-1",
    turn: 5,
    openingMulligan: undefined,
    events: [],
  });
  for (const p of s.players) {
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: [],
      graveyard: [],
      removedFromGame: [],
      currentGold: 10,
      health: 25,
      maxHealth: 25,
      mulliganUsed: true,
    });
    p.champion!.quest = null;
  }
  return s;
}
function absent(s: GameState, id: string) {
  for (const p of s.players) {
    assert.ok(
      ![
        ...p.hand,
        ...p.deck,
        ...p.board,
        ...p.graveyard,
        ...p.removedFromGame,
      ].some((c) => c?.instanceId === id),
      id + "가 전투 영역에 남았습니다.",
    );
  }
}
const selectedEnemy = {
  zone: "BOARD",
  owner: "ENEMY",
  selection: "PLAYER_CHOICE",
  count: 1,
} as const;
function cast(s: GameState, definition = spell) {
  const source = generateCardInstance(definition, { instanceId: "used-spell" });
  s.players[0].hand.push(source);
  const r = executeAction(s, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: source.instanceId,
  });
  assert.ok(r.success, r.message);
  return { source, next: r.state };
}

test("사용한 주문은 비용과 효과를 처리하고 묘지·제거 보관 영역에 남지 않는다", () => {
  const s = setup();
  const old = generateCardInstance(body, { instanceId: "old-grave" });
  s.players[0].graveyard.push(old);
  const { source, next } = cast(s);
  absent(next, source.instanceId);
  assert.equal(next.players[0].currentGold, 11);
  assert.deepEqual(next.players[0].graveyard, [old]);
  assert.equal(
    next.events.filter(
      (e) => e.type === "CARD_PLAYED" && e.cardInstanceId === source.instanceId,
    ).length,
    1,
  );
  assert.ok(
    !next.events.some((e) =>
      ["CARD_RETIRED", "CARD_DESTROYED"].includes(e.type),
    ),
  );
});

test("사용한 주문은 그 주문 자신의 효과가 조회하는 묘지에도 포함되지 않는다", () => {
  const s = setup();
  s.players[0].graveyard.push(
    generateCardInstance(body, { instanceId: "old-grave" }),
  );
  const { source, next } = cast(s, {
    ...spell,
    abilities: [
      {
        trigger: "ACTIVE",
        effects: [
          {
            type: "SCRIPT",
            script: {
              version: "SCRIPT_V1",
              steps: [
                {
                  type: "SELECT",
                  id: "grave",
                  target: {
                    zone: "GRAVEYARD",
                    owner: "SELF",
                    selection: "ALL",
                    count: 10,
                    allowSource: true,
                  },
                },
                {
                  type: "AGGREGATE",
                  id: "size",
                  selectionId: "grave",
                  operation: "COUNT",
                },
                {
                  type: "EFFECT",
                  effect: {
                    action: "ADD_GOLD",
                    values: {
                      amountExpression: {
                        kind: "RESULT_VALUE",
                        resultId: "size",
                      },
                    },
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  absent(next, source.instanceId);
  assert.equal(next.players[0].currentGold, 9);
});

test("대상 선택 중에도 주문은 묘지에 없으며 재접속 후 효과·핀폴이 한 번씩 끝난다", () => {
  const s = setup();
  const victim = {
    ...generateCardInstance(body, { instanceId: "victim" }),
    currentHealth: 2,
    boardSlot: 0 as const,
  };
  s.players[1].board[0] = victim;
  s.players[0].deck.push(generateCardInstance(body, { instanceId: "reward" }));
  const { source, next } = cast(s, {
    ...spell,
    abilities: [
      {
        trigger: "ACTIVE",
        effects: [
          {
            type: "STRUCTURED",
            action: "DAMAGE",
            target: selectedEnemy,
            values: { amount: 2 },
          },
        ],
      },
      {
        trigger: "EXACT_ZERO_DAMAGE",
        effects: [
          { type: "STRUCTURED", action: "DRAW", values: { amount: 1 } },
        ],
      },
    ],
  });
  assert.ok(next.targetingState?.active);
  absent(next, source.instanceId);
  const result = executeAction(JSON.parse(JSON.stringify(next)), {
    type: "SELECT_EFFECT_TARGET",
    playerId: "player-1",
    targetId: victim.instanceId,
  });
  assert.ok(result.success, result.message);
  absent(result.state, source.instanceId);
  assert.equal(result.state.players[0].hand[0]?.instanceId, "reward");
  assert.equal(result.state.players[0].deck.length, 0);
  assert.equal(
    result.state.events.filter((e) => e.type === "DAMAGE_DEALT").length,
    1,
  );
  assert.equal(
    result.state.events.filter((e) => e.type === "CARD_DRAWN").length,
    1,
  );
  assert.ok(
    result.state.players[1].graveyard.some(
      (c) => c.instanceId === victim.instanceId,
    ),
  );
});

test("대상 확정 전 취소는 주문과 비용을 유지하고 확정 후 효과 포기는 주문을 묘지에 보내지 않는다", () => {
  for (const preview of [true, false]) {
    const s = setup();
    s.players[1].board[0] = {
      ...generateCardInstance(body, { instanceId: "target" }),
      boardSlot: 0,
    };
    const source = generateCardInstance(
      {
        ...spell,
        abilities: [
          {
            trigger: "ACTIVE",
            effects: [
              {
                type: "STRUCTURED",
                action: "DAMAGE",
                target: selectedEnemy,
                values: { amount: 1 },
              },
            ],
          },
        ],
      },
      { instanceId: "cancel-spell" },
    );
    s.players[0].hand = [source];
    const started = executeAction(
      s,
      preview
        ? {
            type: "BEGIN_TARGETED_ACTION",
            playerId: "player-1",
            action: {
              type: "PLAY_TECHNIQUE",
              cardInstanceId: source.instanceId,
            },
          }
        : {
            type: "PLAY_TECHNIQUE",
            playerId: "player-1",
            cardInstanceId: source.instanceId,
          },
    );
    assert.ok(started.success, started.message);
    const canceled = executeAction(started.state, {
      type: "CANCEL_EFFECT_TARGET",
      playerId: "player-1",
    });
    assert.ok(canceled.success, canceled.message);
    assert.equal(canceled.state.players[0].currentGold, preview ? 10 : 8);
    assert.equal(
      canceled.state.players[0].hand.some(
        (c) => c.instanceId === source.instanceId,
      ),
      preview,
    );
    assert.equal(canceled.state.players[0].graveyard.length, 0);
  }
});

test("사용할 수 없는 주문은 소멸하지 않고 비용·손패를 그대로 유지한다", () => {
  for (const reason of ["gold", "target"] as const) {
    const s = setup();
    const source = generateCardInstance(
      reason === "gold"
        ? spell
        : {
            ...spell,
            abilities: [
              {
                trigger: "ACTIVE",
                effects: [
                  {
                    type: "STRUCTURED",
                    action: "DAMAGE",
                    target: selectedEnemy,
                    values: { amount: 1 },
                  },
                ],
              },
            ],
          },
      { instanceId: "rejected-spell" },
    );
    s.players[0].hand = [source];
    if (reason === "gold") s.players[0].currentGold = 0;
    const before = structuredClone(s);
    const result = executeAction(s, {
      type: "PLAY_TECHNIQUE",
      playerId: "player-1",
      cardInstanceId: source.instanceId,
    });
    assert.equal(result.success, false);
    assert.deepEqual(result.state, before);
  }
});

for (const type of ["WRESTLER", "TECHNIQUE"] as const) {
  test(
    type + " 소멸은 어느 영역에서도 묘지·퇴장·파괴·수배 보상을 만들지 않는다",
    () => {
      for (const owner of [0, 1])
        for (const zone of ["BOARD", "HAND", "DECK", "GRAVEYARD"] as const) {
          const s = setup();
          const doomed = generateCardInstance(
            {
              ...(type === "WRESTLER" ? body : spell),
              keywords: ["WANTED"],
              abilities: [
                {
                  trigger: "SELF_RETIRE",
                  effects: [{ type: "GAIN_GOLD", amount: 99 }],
                },
              ],
            },
            { instanceId: "doomed" },
          );
          if (zone === "BOARD")
            s.players[owner].board[0] = { ...doomed, boardSlot: 0 };
          else
            s.players[owner][
              zone === "HAND" ? "hand" : zone === "DECK" ? "deck" : "graveyard"
            ] = [doomed];
          const next = applyEffect(
            s,
            "player-1",
            generateCardInstance(body, { instanceId: "effect-source" }),
            {
              type: "STRUCTURED",
              action: "VANISH",
              target: {
                zone,
                owner: owner === 0 ? "SELF" : "ENEMY",
                selection: "ALL",
                count: 4,
              },
            },
          );
          absent(next, doomed.instanceId);
          assert.equal(next.players[owner].currentGold, 10);
          assert.equal(
            next.players[0].nextTurnGoldBonus,
            s.players[0].nextTurnGoldBonus,
          );
          assert.equal(
            next.events.filter((e) => e.type === "CARD_VANISHED").length,
            1,
          );
          assert.ok(
            !next.events.some((e) =>
              ["CARD_RETIRED", "CARD_DESTROYED"].includes(e.type),
            ),
          );
          assert.deepEqual(vanishCard(next, doomed.instanceId), next);
        }
    },
  );
}

test("소멸한 선수·주문은 묘지 회수 효과로 돌아오지 않는다", () => {
  const s = setup();
  const old = generateCardInstance(body, { instanceId: "retired" });
  const unit = generateCardInstance(body, { instanceId: "vanished-unit" });
  const magic = generateCardInstance(spell, { instanceId: "vanished-spell" });
  s.players[0].graveyard = [old, unit, magic];
  const gone = vanishCard(vanishCard(s, unit.instanceId), magic.instanceId);
  const next = applyEffect(
    gone,
    "player-1",
    generateCardInstance(body, { instanceId: "effect-source" }),
    {
      type: "STRUCTURED",
      action: "MOVE_TO_HAND",
      target: { zone: "GRAVEYARD", owner: "SELF", selection: "ALL", count: 10 },
    },
  );
  assert.deepEqual(
    next.players[0].hand.map((c) => c.instanceId),
    ["retired"],
  );
  absent(next, unit.instanceId);
  absent(next, magic.instanceId);
});

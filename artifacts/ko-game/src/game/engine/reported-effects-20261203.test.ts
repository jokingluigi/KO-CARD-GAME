import test from "node:test";
import assert from "node:assert/strict";
import records from "../qa/fixtures/cards-2026-12-02-public.json" with { type: 'json' };
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import { createInitialGameState } from "./create-initial-game-state";
import { generateCardInstance } from "../cards/generation";
import { executeAction } from "../actions/engine-actions";
import type { CardDefinition } from "../cards/types";
const definitions = records.map((r) =>
  cardRecordToDefinition(r as PublishedCardRecord),
);
const definition = (name: string) => {
  const d = definitions.find((d) => d.name === name);
  assert.ok(d, name);
  return d;
};
const filler: CardDefinition = {
  id: "qa-plain",
  name: "무능력 검사 선수",
  cardType: "WRESTLER",
  rarity: "NORMAL",
  cost: 1,
  attack: 1,
  health: 40,
  rulesText: "",
  keywords: [],
  abilities: [],
};
function setup(seed = 1) {
  const s = createInitialGameState(
    undefined,
    [...definitions, filler],
    undefined,
    undefined,
    { gameId: "reported-effects", randomSeed: seed },
  );
  Object.assign(s, {
    status: "IN_PROGRESS",
    activePlayerId: "player-1",
    turn: 3,
    events: [],
    openingMulligan: undefined,
  });
  for (const p of s.players) {
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: [],
      graveyard: [],
      removedFromGame: [],
      health: 100,
      maxHealth: 100,
      currentGold: 20,
    });
    if (p.champion) p.champion.quest = null;
  }
  return s;
}
function on(
  s: ReturnType<typeof setup>,
  owner: number,
  slot: number,
  d: CardDefinition,
  health = d.health!,
  attack = d.attack!,
) {
  const card = {
    ...generateCardInstance(d, { instanceId: `${owner}-${slot}` }),
    boardSlot: slot as 0 | 1 | 2 | 3,
    currentHealth: health,
    maxHealth: health,
    currentAttack: attack,
    enteredThisTurn: false,
  };
  s.players[owner].board[slot] = card;
  return card;
}
for (const name of ["아르카나 조커", "냥냥 펀치"])
  for (const kind of ["empty", "lethal", "reaction"])
    test(`${name}: one play completes its damage budget once with ${kind} targets, across 40 seeds`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const s = setup(seed),
          d = definition(name);
        s.players[0].hand = [generateCardInstance(d, { instanceId: "caster" })];
        if (kind !== "empty")
          for (let slot = 0; slot < 4; slot++)
            on(
              s,
              1,
              slot,
              kind === "reaction" ? definition("벨로나") : filler,
              kind === "lethal" ? 1 : 40,
              0,
            );
        const r = executeAction(
          s,
          d.cardType === "TECHNIQUE"
            ? {
                type: "PLAY_TECHNIQUE",
                playerId: "player-1",
                cardInstanceId: "caster",
              }
            : {
                type: "PLAY_WRESTLER",
                playerId: "player-1",
                cardInstanceId: "caster",
                boardSlot: 0,
              },
        );
        assert.ok(r.success, r.message);
        const hits = r.state.events.filter(
          (e) =>
            e.type === "DAMAGE_DEALT" &&
            e.source?.type === "CARD" &&
            e.source.cardInstanceId === "caster",
        );
        assert.equal(
          hits.length,
          name === "아르카나 조커" ? 4 : 5,
          `seed ${seed}`,
        );
        assert.equal(
          hits.reduce((n, e) => n + (e.amount ?? 0), 0),
          name === "아르카나 조커" ? 4 : 5,
        );
        assert.equal(r.state.targetingState, undefined);
        const retired = r.state.events.filter((e) => e.type === "CARD_RETIRED");
        assert.equal(
          new Set(retired.map((e) => e.cardInstanceId)).size,
          retired.length,
        );
        assert.ok(
          !retired.some((e) => e.exactZero),
          "these cards do not carry pinfall",
        );
      }
    });

test("sequential random damage plus a draw tail does not replay the tail after a retirement", () => {
  const s = setup(1),
    d = definition("아르카나 조커");
  const custom = {
    ...d,
    abilities: d.abilities.map((a) =>
      a.trigger === "ENTER_FIELD"
        ? {
            ...a,
            effects: [
              ...a.effects,
              {
                type: "STRUCTURED",
                action: "DRAW",
                values: { amount: 1 },
              } as const,
            ],
          }
        : a,
    ),
  };
  s.players[0].hand = [generateCardInstance(custom, { instanceId: "caster" })];
  s.players[0].deck = Array.from({ length: 10 }, (_, i) =>
    generateCardInstance(filler, { instanceId: `draw-${i}` }),
  );
  on(s, 1, 0, filler, 1, 0);
  const r = executeAction(s, {
    type: "PLAY_WRESTLER",
    playerId: "player-1",
    cardInstanceId: "caster",
    boardSlot: 0,
  });
  assert.ok(r.success);
  assert.equal(
    r.state.events.filter(
      (e) =>
        e.type === "DAMAGE_DEALT" &&
        e.source?.type === "CARD" &&
        e.source.cardInstanceId === "caster",
    ).length,
    4,
  );
  assert.equal(r.state.players[0].hand.length, 1);
  assert.equal(r.state.players[0].deck.length, 9);
});

test("Red Renge pinfall is not lost when Bellona counter plus damage reaction would retire it", () => {
  const s = setup();
  const renge = on(s, 0, 0, definition("레드 렌지"), 2, 2);
  on(s, 1, 0, definition("벨로나"), 2, 1);
  const r = executeAction(s, {
    type: "ATTACK",
    playerId: "player-1",
    attackerInstanceId: renge.instanceId,
    target: { type: "WRESTLER", playerId: "player-2", cardInstanceId: "1-0" },
  });
  assert.ok(r.success);
  assert.equal(r.state.players[0].nextTurnGoldBonus, 1);
  assert.equal(r.state.players[1].board[0], null);
  assert.equal(
    r.state.players[0].hand.filter((c) => c.instanceId === renge.instanceId)
      .length,
    1,
  );
  assert.ok(
    !r.state.events.some(
      (e) => e.type === "CARD_RETIRED" && e.cardInstanceId === renge.instanceId,
    ),
  );
  assert.equal(
    r.state.events.filter(
      (e) =>
        e.type === "CARD_RETIRED" && e.cardInstanceId === "1-0" && e.exactZero,
    ).length,
    1,
  );
});

test("overkill against Bellona does not award a pinfall or save Red Renge", () => {
  const s = setup();
  const renge = on(s, 0, 0, definition("레드 렌지"), 2, 3);
  on(s, 1, 0, definition("벨로나"), 2, 1);
  const r = executeAction(s, {
    type: "ATTACK",
    playerId: "player-1",
    attackerInstanceId: renge.instanceId,
    target: { type: "WRESTLER", playerId: "player-2", cardInstanceId: "1-0" },
  });
  assert.ok(r.success);
  assert.equal(r.state.players[0].hand.length, 0);
  assert.equal(r.state.players[0].board[0], null);
  assert.ok(
    !r.state.events.some((e) => e.type === "CARD_RETIRED" && e.exactZero),
  );
});

test("a random-damage script completes before the following draw effect, including a lethal first hit", () => {
  const s = setup(1),
    original = definition("냥냥 펀치");
  const d = {
    ...original,
    abilities: original.abilities.map((a) =>
      a.trigger === "ENTER_FIELD"
        ? {
            ...a,
            effects: [
              ...a.effects,
              {
                type: "STRUCTURED",
                action: "DRAW",
                values: { amount: 1 },
              } as const,
            ],
          }
        : a,
    ),
  };
  s.players[0].hand = [generateCardInstance(d, { instanceId: "caster" })];
  s.players[0].deck = [
    generateCardInstance(filler, { instanceId: "tail-draw" }),
  ];
  on(s, 1, 0, filler, 1, 0);
  const r = executeAction(s, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: "caster",
  });
  assert.ok(r.success);
  const damageIndices = r.state.events.flatMap((e, i) =>
      e.type === "DAMAGE_DEALT" ? [i] : [],
    ),
    draw = r.state.events.findIndex((e) => e.type === "CARD_DRAWN");
  assert.equal(damageIndices.length, 5);
  assert.ok(draw > Math.max(...damageIndices));
  assert.equal(r.state.players[0].hand.length, 1);
});

test("legacy saved Punch with five sequential damage effects also spends its budget only once", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = setup(seed),
      original = definition("냥냥 펀치");
    const d: CardDefinition = {
      ...original,
      abilities: [
        {
          trigger: "ENTER_FIELD",
          effects: Array.from({ length: 5 }, () => ({
            type: "STRUCTURED" as const,
            action: "DAMAGE" as const,
            target: {
              zone: "CHARACTER" as const,
              owner: "ENEMY" as const,
              selection: "RANDOM" as const,
              count: 1,
            },
            values: { amount: 1 },
          })),
        },
      ],
    };
    s.players[0].hand = [generateCardInstance(d, { instanceId: "caster" })];
    for (let slot = 0; slot < 4; slot++) on(s, 1, slot, filler, 1, 0);
    const restored = JSON.parse(JSON.stringify(s));
    const r = executeAction(restored, {
      type: "PLAY_TECHNIQUE",
      playerId: "player-1",
      cardInstanceId: "caster",
    });
    assert.ok(r.success);
    assert.equal(
      r.state.events.filter(
        (e) =>
          e.type === "DAMAGE_DEALT" &&
          e.source?.type === "CARD" &&
          e.source.cardInstanceId === "caster",
      ).length,
      5,
    );
  }
});

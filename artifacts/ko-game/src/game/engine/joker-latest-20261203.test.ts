import test from "node:test";
import assert from "node:assert/strict";
import latestRecords from "../qa/fixtures/yeager-joker-2026-12-03-public.json" with { type: 'json' };
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import { createInitialGameState } from "./create-initial-game-state";
import { generateCardInstance } from "../cards/generation";
import { applyEffect } from "../effects/effect-engine";
import { executeAction } from "../actions/engine-actions";
const current = latestRecords.find(c => c.name === "아르카나 조커")! as PublishedCardRecord;
const joker = cardRecordToDefinition(current);
function setup() {
  const s = createInitialGameState(undefined, [joker]);
  s.status = "IN_PROGRESS";
  s.activePlayerId = "player-1";
  s.turn = 3;
  s.events = [];
  for (const p of s.players) {
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: [],
      currentGold: 20,
      health: 40,
      maxHealth: 40,
    });
    p.champion!.quest = null;
  }
  s.players[0].board[0] = {
    ...generateCardInstance(joker, { instanceId: "joker" }),
    boardSlot: 0,
  };
  return s;
}

test("latest Joker keeps four entry hits and its printed stats, plus separate hand/deck return effects", () => {
  assert.equal(joker.abilities.length, 3);
  assert.equal(joker.cost, current.cost);
  assert.equal(joker.attack, current.attack);
  assert.equal(joker.health, current.health);
  assert.deepEqual(joker.keywords, current.keywords);
  assert.deepEqual(joker.tags, current.tags);
  const s = setup();
  s.players[0].hand = [s.players[0].board[0]!];
  s.players[0].board[0] = null;
  const r = executeAction(s, {
    type: "PLAY_WRESTLER",
    playerId: "player-1",
    cardInstanceId: "joker",
    boardSlot: 0,
  });
  assert.ok(r.success);
  assert.equal(r.state.players[1].health, 36);
  assert.equal(
    r.state.events.filter((e) => e.type === "DAMAGE_DEALT").length,
    4,
  );
});
test("Joker returns from field to either hand or deck at cost one; drawing it does not discount again", () => {
  for (const action of ["MOVE_TO_HAND", "MOVE_TO_DECK"] as const) {
    const s = setup(),
      source = s.players[0].board[0]!;
    let n = applyEffect(s, "player-1", source, {
      type: "STRUCTURED",
      action,
      target: { zone: "BOARD", owner: "SELF", selection: "SELF", count: 1 },
      values: { deckPosition: "TOP" },
    });
    assert.equal(n.players[0].board[0], null);
    assert.equal(
      (action === "MOVE_TO_HAND" ? n.players[0].hand : n.players[0].deck)[0]
        .currentCost,
      1,
    );
    if (action === "MOVE_TO_DECK") {
      n = JSON.parse(JSON.stringify(n));
      n = applyEffect(n, "player-1", source, {
        type: "STRUCTURED",
        action: "DRAW",
        values: { amount: 1 },
      });
      assert.equal(n.players[0].hand[0].currentCost, 1);
    }
  }
});
test("hand-to-deck shuffle does not fire a field-return discount, and a later explicit implementation wins", () => {
  const s = setup(),
    source = s.players[0].board[0]!;
  s.players[0].board[0] = null;
  s.players[0].hand = [source];
  const n = applyEffect(s, "player-1", source, {
    type: "STRUCTURED",
    action: "MOVE_TO_DECK",
    target: { zone: "HAND", owner: "SELF", selection: "SELF", count: 1 },
  });
  assert.equal(n.players[0].deck[0].currentCost, 2);
  const explicit = cardRecordToDefinition({
    ...current,
    effectId: "STRUCTURED_EFFECTS_V1",
    effectConfig: {
      effects: [
        { trigger: "ENTER_FIELD", action: "DRAW", values: { amount: 2 } },
      ],
    },
  });
  assert.equal(explicit.abilities.length, 1);
  assert.equal((explicit.abilities[0].effects[0] as any).action, "DRAW");
});

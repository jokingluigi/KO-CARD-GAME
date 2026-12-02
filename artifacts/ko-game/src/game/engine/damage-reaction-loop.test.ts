import assert from "node:assert/strict";
import test from "node:test";
import { createInitialGameState } from "./create-initial-game-state";
import { generateCardInstance } from "../cards/generation";
import { executeAction, getLegalActions } from "../actions/engine-actions";
import type { CardDefinition } from "../cards/types";

// 벨로나: "이 카드가 데미지를 입으면 무작위 상대 선수에게 1 데미지를 줍니다."
const pinger: CardDefinition = {
  id: "qa-bellona", name: "벨로나", cardType: "WRESTLER", cost: 2, attack: 1, health: 3, keywords: [], tags: [],
  rulesText: "이 카드가 데미지를 입으면 무작위 상대 선수에게 1 데미지를 줍니다.",
  abilities: [{ trigger: "SELF_DAMAGED", condition: { type: "ACTUAL_DAMAGE" }, effects: [{ type: "STRUCTURED", action: "DAMAGE", target: { zone: "BOARD", owner: "ENEMY", cardType: "WRESTLER", selection: "RANDOM", count: 1 }, values: { amount: 1 } }] }],
} as CardDefinition;

test("two damage-reacting cards facing each other stop once they are defeated (no endless ping-pong)", () => {
  const s = createInitialGameState(undefined, [pinger]);
  s.status = "IN_PROGRESS"; s.turn = 3; s.activePlayerId = "player-1"; s.events = []; s.cardPool = [pinger];
  for (const p of s.players) {
    const card = generateCardInstance(pinger, { instanceId: `${p.id}-bel` });
    p.board = [{ ...card, boardSlot: 0, enteredThisTurn: false }, null, null, null];
    p.hand = []; p.deck = []; p.graveyard = []; p.champion!.quest = null;
  }
  const attack = getLegalActions(s, "player-1").find(a => a.type === "ATTACK");
  assert.ok(attack);
  const result = executeAction(s, attack!);
  assert.equal(result.success, true);
  assert.deepEqual(result.state.players.map(p => p.board[0]), [null, null], "both cards are defeated");
  const hits = result.state.events.filter(e => e.type === "DAMAGE_DEALT").length;
  assert.ok(hits < 20, `damage chain must end quickly (got ${hits})`);
});

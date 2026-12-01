import assert from "node:assert/strict";
import test from "node:test";
import { createInitialGameState } from "../game/engine/create-initial-game-state";
import { generateCardInstance } from "../game/cards/generation";
import { executeAction, getLegalActions } from "../game/actions/engine-actions";
import type { CardDefinition } from "../game/cards/types";
import { pickCutin } from "./battle-cutin-pick";

const unit: CardDefinition = { id: "qa-cut-unit", name: "검증 선수", cardType: "WRESTLER", cost: 1, attack: 2, health: 3, keywords: [], abilities: [], rulesText: "", tags: [] };
const finisher: CardDefinition = { ...unit, id: "qa-cut-finisher", name: "검증 피니셔", cardType: "TECHNIQUE", rarity: "CHAMPION", isChampionToken: true, isToken: true, rulesText: "검증 전용" };
const plainTechnique: CardDefinition = { ...unit, id: "qa-cut-tech", name: "평범한 기술", cardType: "TECHNIQUE", rarity: "NORMAL" };

function setup() {
  const s = createInitialGameState(undefined, [unit, finisher, plainTechnique]);
  s.status = "IN_PROGRESS"; s.turn = 3; s.activePlayerId = "player-1"; s.events = [];
  s.cardPool = [unit, finisher, plainTechnique];
  for (const p of s.players) { p.board = [null, null, null, null]; p.hand = []; p.deck = []; p.graveyard = []; p.currentGold = 9; p.champion!.quest = null; }
  return s;
}
const fresh = (before: number, s: { events: { type: string }[] }) => s.events.slice(before).map((event, i) => ({ event: event as never, key: `k${before + i}` }));

test("playing a champion finisher card selects the finisher splash for its owner", () => {
  const s = setup();
  const card = generateCardInstance(finisher, { instanceId: "fin-1" });
  s.players[0].hand = [card];
  const play = getLegalActions(s, "player-1").find(a => a.type === "PLAY_TECHNIQUE" && "cardInstanceId" in a && a.cardInstanceId === "fin-1");
  assert.ok(play, "finisher should be playable");
  const r = executeAction(s, play!);
  const pick = pickCutin(r.state, fresh(0, r.state));
  assert.equal(pick?.kind, "FINISHER");
  assert.equal(pick?.playerId, "player-1");
  assert.equal(pick?.definitionId, finisher.id);
});

test("an ordinary technique never triggers a cut-in", () => {
  const s = setup();
  s.players[0].hand = [generateCardInstance(plainTechnique, { instanceId: "t-1" })];
  const play = getLegalActions(s, "player-1").find(a => a.type === "PLAY_TECHNIQUE");
  assert.ok(play);
  const r = executeAction(s, play!);
  assert.equal(pickCutin(r.state, fresh(0, r.state)), null);
});

test("using the champion ability selects the ability cut-in, and the finisher wins when both happen together", () => {
  const s = setup();
  const use = getLegalActions(s, "player-1").find(a => a.type === "USE_CHAMPION_ABILITY");
  assert.ok(use, "champion ability should be usable");
  {
    const r = executeAction(s, use!);
    const pick = pickCutin(r.state, fresh(0, r.state));
    assert.equal(pick?.kind, "ABILITY");
    assert.equal(pick?.playerId, "player-1");
  }
  const both = pickCutin(setup(), [
    { event: { type: "CHAMPION_ABILITY_USED", playerId: "player-2" } as never, key: "a" },
    { event: { type: "CARD_PLAYED", playerId: "player-2", cardDefinitionId: finisher.id } as never, key: "b" },
  ]);
  assert.equal(both?.kind, "FINISHER");
  assert.equal(both?.id, "b");
});

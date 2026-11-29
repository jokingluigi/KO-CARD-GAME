import catalog from "../../../docs/qa/20261129-playtest-common/catalog.json" with { type: "json" };
import { cardRecordToDefinition } from "../src/game/cards/published-cards";
import {
  championRecordToDefinition,
  type PublishedChampionRecord,
} from "../src/game/champions/published-champions";
import { generateCardInstance } from "../src/game/cards/generation";
import { createInitialGameState } from "../src/game";
export const definitions = catalog.cards.map((c) =>
  cardRecordToDefinition(c as Parameters<typeof cardRecordToDefinition>[0]),
);
export const champions = catalog.champions.map((c) =>
  championRecordToDefinition(c as PublishedChampionRecord),
);
export function fixture() {
  const black = champions.find((c) => c.name === "블랙마카롱")!;
  const other = champions.find((c) => c.id !== black.id)!;
  const s = createInitialGameState(
    [black.id, other.id],
    definitions,
    champions,
  );
  s.status = "IN_PROGRESS";
  s.turn = 3;
  s.activePlayerId = s.players[0].id;
  s.events = [];
  for (const p of s.players) {
    p.currentGold = 10;
    p.health = 25;
    p.maxHealth = 25;
    p.board = [null, null, null, null];
    p.champion!.questCompleted = false;
  }
  const unit = definitions.find((c) => c.name === "리버덩크")!;
  s.players[0].board[0] = {
    ...generateCardInstance(unit, { instanceId: "ally" }),
    boardSlot: 0,
    currentHealth: 2,
    maxHealth: 3,
  };
  s.players[1].board[0] = {
    ...generateCardInstance(unit, { instanceId: "enemy" }),
    boardSlot: 0,
    currentHealth: 7,
    maxHealth: 10,
  };
  const spell = definitions.find((c) => c.name === "생명의 교환")!;
  s.players[0].hand = [generateCardInstance(spell, { instanceId: "spell" })];
  return s;
}

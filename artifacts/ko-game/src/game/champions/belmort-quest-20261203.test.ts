import test from "node:test";
import assert from "node:assert/strict";
import records from "../qa/fixtures/champions-2026-12-02-public.json" with { type: 'json' };
import cards from "../qa/fixtures/cards-2026-12-02-public.json" with { type: 'json' };
import {
  championRecordToDefinition,
  type PublishedChampionRecord,
} from "./published-champions";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import { createInitialGameState } from "../engine/create-initial-game-state";
import { processChampionQuestEvents } from "./quests";
import type { GameEvent } from "../events/types";
const raw = records.find(
  (r) => r.id === "f7b087d8-3148-43d5-a634-a81d15c81721",
)!;
const updated = {
  ...raw,
  questText: "이 게임에서 카드가 총 12회 파괴됩니다.",
  questProgressRequired: 10,
  questCondition: { ...raw.questCondition, required: 10 },
} as unknown as PublishedChampionRecord;
const belmort = championRecordToDefinition(updated);

test("Belmort current 12-destruction text remains executable despite stale stored threshold 10", () => {
  assert.ok(belmort.quest);
  assert.deepEqual(belmort.quest.condition, {
    type: "EVENT",
    event: "CARD_DESTROYED",
    owner: "ALL",
    required: 12,
  });
  assert.equal(
    belmort.quest.finisher?.cardDefinitionId,
    raw.questCondition?.finisher?.cardDefinitionId,
  );
  assert.equal(belmort.ability.effects[0].type, "STRUCTURED");
  assert.equal(
    (belmort.ability.effects[0] as any).values.destroyOnLethal,
    true,
  );
});
test("Belmort completes on the twelfth destruction once, across both sides and JSON snapshot resumes", () => {
  const defs = cards.map((c) =>
    cardRecordToDefinition(c as PublishedCardRecord),
  );
  let s = createInitialGameState([belmort.id, belmort.id], defs, [belmort]);
  Object.assign(s, {
    status: "IN_PROGRESS",
    turn: 3,
    activePlayerId: "player-1",
    events: [],
    openingMulligan: undefined,
  });
  for (const p of s.players)
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: [],
      graveyard: [],
      removedFromGame: [],
    });
  s.players[1].champion!.quest = null;
  for (let i = 1; i <= 12; i++) {
    const event: GameEvent = {
      type: "CARD_DESTROYED",
      playerId: i % 2 ? "player-1" : "player-2",
      cardType: i % 3 ? "WRESTLER" : "TECHNIQUE",
      cardInstanceId: `destroy-${i}`,
      reason: "DESTROY",
    };
    s = processChampionQuestEvents(s, { ...s, events: [...s.events, event] });
    s = JSON.parse(JSON.stringify(s));
    assert.equal(
      s.players[0].champion!.questCompleted,
      i === 12,
      `destroy count ${i}`,
    );
  }
  const completed = s.events.filter(
    (e) => e.type === "CHAMPION_QUEST_COMPLETED" && e.playerId === "player-1",
  ).length;
  assert.equal(completed, 1);
  const count = s.players[0].board.filter(
    (c) => c?.definitionId === "34ba511c-0479-4fe2-bf7b-48ad1798859d",
  ).length;
  assert.equal(count, 1);
  const stable = processChampionQuestEvents(s, JSON.parse(JSON.stringify(s)));
  assert.equal(
    stable.events.filter(
      (e) => e.type === "CHAMPION_QUEST_COMPLETED" && e.playerId === "player-1",
    ).length,
    1,
  );
  assert.equal(
    stable.players[0].board.filter(
      (c) => c?.definitionId === "34ba511c-0479-4fe2-bf7b-48ad1798859d",
    ).length,
    1,
  );
});

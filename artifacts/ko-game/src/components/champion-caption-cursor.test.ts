import test from "node:test";
import assert from "node:assert/strict";
import { ChampionCaptionCursor } from "./champion-caption-cursor";
import type { GameEvent } from "@/game/events/types";
const event = (amount: number) =>
  ({ type: "GOLD_CHANGED", playerId: "p1", amount }) as GameEvent;
test("caption cursor emits only fresh appended events, including identical repeated payloads", () => {
  const events = [event(1), event(1)],
    cursor = new ChampionCaptionCursor(events);
  assert.deepEqual(cursor.take(structuredClone(events)), []);
  const extended = [...events, event(1)];
  assert.equal(cursor.take(extended).length, 1);
  assert.deepEqual(cursor.take(extended), []);
  assert.equal(cursor.take([...extended, event(2), event(3)]).length, 2);
});
test("caption cursor handles replaced and truncated snapshots without replaying known captions", () => {
  const events = [event(1), event(2)],
    cursor = new ChampionCaptionCursor(events);
  const replaced = [event(1), event(3)];
  assert.equal(cursor.take(replaced).length, 1);
  assert.deepEqual(cursor.take(events), []);
  assert.deepEqual(cursor.take([event(1)]), []);
  assert.deepEqual(cursor.take(events), []);
});

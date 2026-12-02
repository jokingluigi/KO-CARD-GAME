import test from "node:test";
import assert from "node:assert/strict";
import {
  CatalogEncoder,
  CatalogDecoder,
  cloneBattleState,
} from "./online-catalog";
import type { GameState, ChampionDefinition } from "./index";
const champion = (id: string, name = id) =>
  ({
    id,
    name,
    status: "PUBLISHED",
    usageType: "STANDARD",
    abilities: [],
    quest: null,
  }) as unknown as ChampionDefinition;
const state = (championPool = [champion("one"), champion("two")]) =>
  ({
    players: [{ id: "p1", hand: [] }],
    events: [],
    cardPool: undefined,
    minionACardPool: undefined,
    championPool,
  }) as unknown as GameState;
const wire = (s: GameState, type = "ACTION_ACCEPTED", matchId = "m") => ({
  type,
  state: s,
  matchId,
});

test("protocol 2 retains champion definitions while omitting unchanged repeated payloads", () => {
  const encoder = new CatalogEncoder(),
    decoder = new CatalogDecoder(),
    initial = state();
  assert.deepEqual(
    decoder.decode(encoder.encode(wire(initial, "MATCH_SNAPSHOT"), true))!
      .state,
    initial,
  );
  const next = encoder.encode(wire({ ...initial, events: [] }), true);
  assert.equal("championPool" in next.state, false);
  assert.equal(next.catalogWire!.championPool, undefined);
  const decoded = decoder.decode(next)!;
  assert.deepEqual(decoded.state.championPool, initial.championPool);
  assert.equal(decoded.state.championPool, initial.championPool);
});

test("champion edits, newly revealed drafts, removals, order and resync reconstruct exactly", () => {
  const encoder = new CatalogEncoder(),
    decoder = new CatalogDecoder();
  let current = state();
  decoder.decode(encoder.encode(wire(current, "MATCH_SNAPSHOT"), true));
  for (const list of [
    [champion("two"), champion("one")],
    [champion("two", "edited"), champion("three")],
    [],
  ]) {
    current = state(list);
    assert.deepEqual(
      decoder.decode(encoder.encode(wire(current), true))!.state,
      current,
    );
  }
  const reset = state([champion("new")]);
  assert.deepEqual(
    decoder.decode(encoder.encode(wire(reset, "RESYNC_REQUIRED"), true))!.state,
    reset,
  );
  const next = encoder.encode(wire(reset), true);
  assert.equal(
    new CatalogDecoder().decode(next),
    null,
    "missing base requires resync",
  );
});

test("protocol 1 and unnegotiated messages keep complete champion catalogs", () => {
  const encoder = new CatalogEncoder(),
    decoder = new CatalogDecoder();
  const first = state();
  decoder.decode(encoder.encode(wire(first, "MATCH_SNAPSHOT")));
  const changed = state([champion("other")]),
    next = encoder.encode(wire(changed));
  assert.deepEqual(next.state.championPool, changed.championPool);
  assert.deepEqual(decoder.decode(next)!.state, changed);
  assert.equal(decoder.decode(wire(changed))!.state, changed);
});

test("battle cloning shares immutable champion definitions but isolates dynamic combat state", () => {
  const initial = state(),
    copy = cloneBattleState(initial);
  assert.equal(copy.championPool, initial.championPool);
  assert.ok(Object.isFrozen(copy.championPool));
  assert.ok(Object.isFrozen(copy.championPool![0]));
  assert.notEqual(copy.players, initial.players);
  assert.notEqual(copy.events, initial.events);
  assert.deepEqual(
    JSON.parse(JSON.stringify(copy)),
    JSON.parse(JSON.stringify(initial)),
  );
});

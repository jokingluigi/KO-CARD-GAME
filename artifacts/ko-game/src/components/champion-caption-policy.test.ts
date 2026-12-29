import assert from "node:assert/strict";
import test from "node:test";
import { createInitialGameState, executeAction } from "@/game";
import {
  acceptChampionCaptions,
  captionFromEvent,
  championCaptionDuration,
  type ChampionCaption,
} from "./champion-caption-policy";
const make = (
  playerId = "player-1",
  kind: ChampionCaption["kind"] = "EMOTE",
  text = "안녕!",
  now = 1000,
): ChampionCaption => ({
  id: playerId + ":" + kind + ":" + text,
  gameId: "match",
  playerId,
  speaker: "화자",
  kind,
  text,
  expiresAt: now + championCaptionDuration(text),
});
test("both players retain their own line; active turn is irrelevant to speaker resolution", () => {
  const state = createInitialGameState();
  state.status = "IN_PROGRESS";
  state.activePlayerId = state.players[0].id;
  for (const [index, player] of state.players.entries()) {
    player.champion!.presentationLines = {
      BEFORE_QUEST: { HELLO: index ? "상대의 문장" : "나의 문장" },
    };
    const result = executeAction(state, {
      type: "EMOTE",
      playerId: player.id,
      emote: "HELLO",
    });
    assert.equal(result.success, true);
    const caption = captionFromEvent(
      result.state,
      result.state.events.at(-1)!,
      "event-" + index,
      1000,
      true,
    )!;
    assert.equal(caption.playerId, player.id);
    assert.equal(caption.text, index ? "상대의 문장" : "나의 문장");
  }
  assert.equal(
    Object.keys(
      acceptChampionCaptions({}, [make(), make("player-2")], 1000, "match"),
    ).length,
    2,
  );
});
test("completion beats normal lines per speaker without suppressing the other speaker", () => {
  const quest = make("player-1", "QUEST_COMPLETE", "준비 완료!");
  let lines = acceptChampionCaptions(
    {},
    [quest, make(), make("player-2")],
    1000,
    "match",
  );
  assert.equal(lines["player-1"].kind, "QUEST_COMPLETE");
  assert.equal(lines["player-2"].kind, "EMOTE");
  lines = acceptChampionCaptions(
    lines,
    [make("player-1", "REACTION", "피격")],
    2000,
    "match",
  );
  assert.equal(lines["player-1"].text, "준비 완료!");
});
test("latest equal-priority line replaces; repeated reactions do not extend the reading deadline", () => {
  const first = make();
  const repeat = { ...first, id: "repeat", expiresAt: first.expiresAt + 10000 };
  let lines = acceptChampionCaptions(
    { "player-1": first },
    [repeat],
    1100,
    "match",
  );
  assert.equal(lines["player-1"].expiresAt, first.expiresAt);
  const fresh = make("player-1", "EMOTE", "다음 문장");
  lines = acceptChampionCaptions(lines, [fresh], 1200, "match");
  assert.equal(lines["player-1"], fresh);
  assert.equal(Object.keys(lines).length, 1);
});
test("expired, blank and old-game text is discarded, never queued for later", () => {
  const stale = { ...make(), expiresAt: 100 };
  assert.deepEqual(
    acceptChampionCaptions({ "player-1": stale }, [], 1000, "match"),
    {},
  );
  assert.deepEqual(
    acceptChampionCaptions(
      {},
      [make(), make("player-2", "EMOTE", "  "), stale],
      1000,
      "another-match",
    ),
    {},
  );
  const held = { ...stale, pausedAt: 50 };
  assert.equal(
    acceptChampionCaptions({ "player-1": held }, [], 1000, "match")["player-1"],
    held,
  );
});
test("reading duration grows with real text and is bounded; emoji do not count as two UTF-16 units", () => {
  assert.ok(
    championCaptionDuration("조금 더 긴 문장입니다. ".repeat(5)) >
      championCaptionDuration("안녕!"),
  );
  assert.equal(
    championCaptionDuration("😀".repeat(25)),
    championCaptionDuration("a".repeat(25)),
  );
  assert.equal(championCaptionDuration("a".repeat(10000)), 30000);
  assert.ok(championCaptionDuration("안녕!") >= 3200);
});
test("existing optional completion text is respected; finished matches and missing speakers never manufacture dialogue", () => {
  const state = createInitialGameState();
  state.status = "IN_PROGRESS";
  const player = state.players[0];
  player.champion!.presentationLines = { QUEST_COMPLETE: "완료 문장" };
  const event = {
    type: "CHAMPION_QUEST_COMPLETED" as const,
    playerId: player.id,
  };
  // 12-09: 피니셔 준비 외침 대사는 더 이상 띄우지 않는다(저장돼 있어도).
  assert.equal(captionFromEvent(state, event, "complete", 1000, true), null);
  assert.equal(captionFromEvent(state, event, "complete", 1000, false), null);
  assert.equal(
    captionFromEvent(
      state,
      { ...event, playerId: "missing" },
      "complete",
      1000,
      true,
    ),
    null,
  );
  player.champion!.presentationLines.QUEST_COMPLETE = "";
  assert.equal(captionFromEvent(state, event, "complete", 1000, true), null);
  state.status = "FINISHED";
  assert.equal(captionFromEvent(state, event, "complete", 1000, true), null);
  assert.equal(
    captionFromEvent(
      state,
      { type: "DAMAGE_DEALT", playerId: player.id, amount: 2 },
      "damage",
      1000,
      true,
    ),
    null,
  );
});

test("고유 능력을 쓰면 적어 둔 대사를 말하고, 비었거나 챔피언이 바뀌었으면 말하지 않는다", () => {
  const state = createInitialGameState();
  state.status = "IN_PROGRESS";
  const player = state.players[0], champion = player.champion!;
  const used = { type: "CHAMPION_ABILITY_USED", playerId: player.id, championId: champion.id } as (typeof state.events)[number];
  champion.presentationLines = {};
  assert.equal(captionFromEvent(state, used, "a", 1000, true), null);
  champion.presentationLines = { ABILITY: " 받아라! ", BEFORE_QUEST: { HELLO: "안녕" } };
  const line = captionFromEvent(state, used, "a", 1000, true)!;
  assert.equal(line.text, "받아라!"); assert.equal(line.kind, "ABILITY"); assert.equal(line.championId, champion.id);
  assert.equal(captionFromEvent(state, { ...used, championId: "someone-else" }, "b", 1000, true), null);
  // 감정표현이 떠 있어도 능력 대사가 앞서고, 교대 대사는 밀어내지 않는다
  const shown = (kind: ChampionCaption["kind"]) => acceptChampionCaptions({ [player.id]: make(player.id, kind) }, [{ ...line, gameId: "match" }], 1000, "match")[player.id].kind;
  assert.equal(shown("EMOTE"), "ABILITY"); assert.equal(shown("SWAP_IN"), "SWAP_IN");
});

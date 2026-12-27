import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import {
  championRecordToDefinition,
  type PublishedChampionRecord,
} from "../champions/published-champions";
import { createChampionState } from "../champions/test-champions";
import { processChampionQuestEvents } from "../champions/quests";
import { generateCardInstance } from "../cards/generation";
import type { CardDefinition, CardInstance } from "../cards/types";
import type { GameState } from "../types/game-state";
import { createInitialGameState } from "./create-initial-game-state";
import { executeAction } from "../actions/engine-actions";
import {
  applyEffect,
  resolveCardRetiredListeners,
} from "../effects/effect-engine";
import { enterField } from "./enter-field";
import { silenceCard } from "./card-status";
const raw = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/final-effects-20261217.json", import.meta.url),
    "utf8",
  ),
);
const defs = (raw.cards as PublishedCardRecord[]).map(cardRecordToDefinition);
const champions = (raw.champions as PublishedChampionRecord[]).map(
  championRecordToDefinition,
);
const base: CardDefinition = {
  id: "final-unit",
  name: "검증 선수",
  cardType: "WRESTLER",
  cost: 1,
  attack: 1,
  health: 6,
  rulesText: "",
  tags: ["솔져"],
  keywords: [],
  abilities: [],
};
const named = (n: string) => {
  const d = defs.find((d) => d.name === n);
  assert.ok(d, n);
  return d;
};
let serial = 0;
const card = (d = base, patch: Partial<CardInstance> = {}) => ({
  ...generateCardInstance(d, { instanceId: "final-" + ++serial }),
  ...patch,
});
function setup() {
  const s = createInitialGameState(undefined, [...defs, base]);
  Object.assign(s, {
    status: "IN_PROGRESS",
    turn: 5,
    activePlayerId: "player-1",
    openingMulligan: undefined,
    events: [],
  });
  for (const p of s.players) {
    Object.assign(p, {
      hand: [],
      board: [null, null, null, null],
      deck: Array.from({ length: 10 }, () => card()),
      graveyard: [],
      removedFromGame: [],
      currentGold: 20,
      health: 25,
      maxHealth: 25,
      mulliganUsed: true,
    });
    p.champion!.quest = null;
  }
  return s;
}
function act(s: GameState, a: Parameters<typeof executeAction>[1]) {
  const r = executeAction(s, a);
  assert.ok(r.success, r.message);
  return r.state;
}
function add(s: GameState, owner = 0, slot = 0, wanted = false, d = base) {
  const c = card(d, {
    boardSlot: slot as 0 | 1 | 2 | 3,
    keywords: wanted ? ["WANTED"] : [],
  });
  s.players[owner].board[slot] = c;
  return c;
}
function duel(s: GameState) {
  const c = card(named("듀얼"));
  s.players[0].hand = [c];
  return act(s, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: c.instanceId,
  });
}
const remove = (
  s: GameState,
  c: CardInstance,
  action: "RETIRE" | "DESTROY" | "VANISH" = "RETIRE",
) =>
  applyEffect(
    s,
    "player-1",
    card(),
    {
      type: "STRUCTURED",
      action,
      target: {
        zone: "BOARD",
        owner: "ALL",
        selection: "SAME_TARGET",
        count: 1,
      },
      values: { resolvedAutomaticTarget: true },
    },
    [c.instanceId],
  );

test("최신 듀얼이 연결되지만 비활성 상태·글·수치는 바뀌지 않는다", () => {
  const r = raw.cards.find((c: any) => c.name === "듀얼");
  const d = named("듀얼");
  assert.equal(d.status, "DISABLED");
  assert.equal(d.rulesText, r.text);
  assert.ok(d.abilities.length);
  assert.equal(d.cost, r.cost);
});

test("예거는 내 필드의 솔져·용병 소환만 강화하며 직접 내기·부활은 강화하지 않는다", () => {
  for (const tag of ["솔져", "용병", "히어로"])
    for (const owner of [0, 1])
      for (const cause of ["SUMMON", "PLAY_FROM_HAND", "REVIVE"] as const) {
        const s = setup(),
          d = { ...base, id: "tag-" + tag, tags: [tag] };
        s.cardPool!.push(d);
        add(s, 0, 0, false, named("예거"));
        const c = card(d);
        const n = enterField(
          s,
          s.players[owner].id,
          c,
          owner === 0 ? 1 : 0,
          { type: "SYSTEM" },
          undefined,
          cause,
        );
        assert.equal(
          n.players[owner].board[owner === 0 ? 1 : 0]?.currentAttack,
          owner === 0 && tag !== "히어로" && cause === "SUMMON" ? 2 : 1,
        );
      }
});
test("예거는 침묵하거나 필드에 없으면 소환을 강화하지 않는다", () => {
  for (const onBoard of [true, false]) {
    let s = setup();
    const source = add(s, 0, 0, false, named("예거"));
    if (onBoard) s = silenceCard(s, source.instanceId);
    else {
      s.players[0].board[0] = null;
      s.players[0].hand.push({ ...source, boardSlot: null });
    }
    const n = enterField(
      s,
      "player-1",
      card(),
      1,
      { type: "SYSTEM" },
      undefined,
      "SUMMON",
    );
    assert.equal(n.players[0].board[1]?.currentAttack, 1);
  }
});

test("듀얼은 양쪽에 하나씩 수배를 걸고 소멸 후에도 수배 리타이어마다 해당 챔피언에 3 데미지", () => {
  const s = setup();
  add(s, 0);
  add(s, 0, 1);
  add(s, 1);
  add(s, 1, 1);
  let n = duel(s);
  for (const p of n.players)
    assert.equal(
      p.board.filter((c) => c?.keywords.includes("WANTED")).length,
      1,
    );
  assert.equal(n.players[0].graveyard.length, 0);
  assert.equal(n.players[0].hand.length, 0);
  for (const owner of [0, 1]) {
    const marked = n.players[owner].board.find((c) =>
      c?.keywords.includes("WANTED"),
    )!;
    n = remove(JSON.parse(JSON.stringify(n)), marked);
    assert.equal(n.players[owner].health, 22);
  }
  assert.equal(
    n.pendingWantedRetirementPenalties?.[0].processedEventIndices.length,
    2,
  );
});
test("듀얼 최초 표적이 아니어도 이번 턴에 수배가 걸린 선수의 리타이어에 반응하며 재처리하지 않는다", () => {
  let s = setup();
  add(s, 0);
  add(s, 1);
  s = duel(s);
  const later = add(s, 1, 1, true);
  let n = remove(s, later);
  assert.equal(n.players[1].health, 22);
  n = resolveCardRetiredListeners(n, "player-2", later);
  assert.equal(n.players[1].health, 22);
});
for (const action of ["DESTROY", "VANISH", "PLAIN"] as const)
  test("듀얼 제외 판정: " + action, () => {
    const s = setup();
    add(s, 0);
    add(s, 1);
    const n = duel(s);
    const victim = add(n, 1, 1, action !== "PLAIN");
    const end = remove(n, victim, action === "PLAIN" ? "RETIRE" : action);
    assert.equal(end.players[1].health, 25);
  });
test("듀얼은 턴이 끝나면 다음 플레이어 턴의 수배 리타이어에 반응하지 않는다", () => {
  const s = setup();
  add(s, 0);
  add(s, 1);
  const n = act(duel(s), { type: "END_TURN", playerId: "player-1" });
  const before = n.players[1].health;
  const victim = add(n, 1, 1, true);
  const done = remove(n, victim);
  assert.equal(done.players[1].health, before);
});
test("비어 있는 필드에도 듀얼을 사용하고 이번 턴에 새로 생긴 수배 선수에 적용한다", () => {
  const s = duel(setup());
  const victim = add(s, 1, 0, true);
  assert.equal(remove(s, victim).players[1].health, 22);
});

test("라 칼라베라는 묘지 언데드 8장 조건을 사용하며 7장이나 다른 태그를 세지 않는다", () => {
  const d = champions.find((d) => d.name === "라 칼라베라")!;
  assert.match(d.quest!.description, /묘지.*언데드.*8/);
  assert.doesNotMatch(d.quest!.rewardText ?? "", /고유 능력.*강화/);
  for (const count of [7, 8]) {
    const s = setup();
    s.players[0].champion = createChampionState(d.id, [d]);
    s.players[0].graveyard = Array.from({ length: count }, () =>
      card({ ...base, tags: ["언데드"] }),
    );
    s.players[0].graveyard.push(card({ ...base, tags: ["히어로"] }));
    const n = processChampionQuestEvents(s, s);
    assert.equal(n.players[0].champion?.questCompleted, count === 8);
    assert.equal(
      n.players[0].hand.filter(
        (c) => c.definitionId === named("궁극의 언데드").id,
      ).length,
      count === 8 ? 1 : 0,
    );
    assert.equal(
      processChampionQuestEvents(s, n).players[0].hand.length,
      n.players[0].hand.length,
    );
  }
});
test("조킹루이지 비활성 챔피언은 이전·수정 문구 모두 로마니 마피아 신입을 실제 소환한다", () => {
  const r = raw.champions.find(
    (c: any) => c.name === "조킹루이지(로마니 마피아)",
  );
  for (const text of [
    r.abilityText,
    r.abilityText.replace("마피아 잡졸", "로마니 마피아 신입"),
  ]) {
    const d = championRecordToDefinition({ ...r, abilityText: text });
    const s = setup();
    s.players[0].champion = createChampionState(d.id, [d]);
    const n = act(s, { type: "USE_CHAMPION_ABILITY", playerId: "player-1" });
    assert.equal(n.players[0].health, 24);
    assert.ok(
      n.players[0].board.some(
        (c) => c?.definitionId === named("로마니 마피아 신입").id,
      ),
    );
    assert.equal(d.status, "DISABLED");
    assert.match(d.ability.description, /로마니 마피아 신입/);
  }
});

test("엄청난 현상수배서는 실제 스타킬러 카드를 상대 덱 맨 위에 생성한다", () => {
  const s = setup();
  const source = add(s, 0, 0, false, named("엄청난 현상수배서"));
  add(s, 1);
  const n = remove(s, source);
  assert.equal(n.players[1].deck[0].definitionId, named("스타킬러").id);
  assert.ok(n.players[1].board[0]?.keywords.includes("WANTED"));
});

test("엄청난 현상수배서 새 글(2026-12-27)은 스타킬러를 상대 덱에 섞어 넣고, 덱의 다른 카드는 그대로 둔다", () => {
  const record = (raw.cards as PublishedCardRecord[]).find((c) => c.name === "엄청난 현상수배서")!;
  const notice = cardRecordToDefinition({ ...record, text: "퇴장:상대 필드의 모든 선수 카드에게 '수배'를 걸고, 상대 덱에 '스타 킬러'를 섞어 넣습니다." });
  const places = new Set<number>();
  for (let seed = 1; seed <= 40; seed++) {
    const s = setup();
    s.randomSeed = seed * 7919;
    const source = add(s, 0, 0, false, notice);
    add(s, 1);
    s.players[1].deck = Array.from({ length: 6 }, () => card());
    const before = s.players[1].deck.map((c) => c.instanceId).sort();
    const n = remove(s, source);
    const at = n.players[1].deck.findIndex((c) => c.definitionId === named("스타킬러").id);
    assert.ok(at >= 0);
    places.add(at);
    assert.equal(n.players[1].deck.length, 7);
    assert.deepEqual(n.players[1].deck.filter((_, i) => i !== at).map((c) => c.instanceId).sort(), before);
    assert.ok(n.players[1].board[0]?.keywords.includes("WANTED"));
  }
  assert.ok(places.size > 2, "항상 같은 자리면 섞은 것이 아니다");
});

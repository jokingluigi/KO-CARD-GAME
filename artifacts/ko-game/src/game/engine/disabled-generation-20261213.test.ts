import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import {
  generateCardInstance,
  getRandomCardGenerationCandidates,
} from "../cards/generation";
import { createInitialGameState } from "./create-initial-game-state";
import { executeAction } from "../actions/engine-actions";
import { applyEffect, getValidTargets } from "../effects/effect-engine";
import { minionACatalog } from "../champions/minion-a";
import type { CardDefinition } from "../cards/types";
import type { CardEffect } from "../effects/types";
const records = JSON.parse(
  readFileSync(
    new URL(
      "../qa/fixtures/disabled-generation-2026-12-13.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as PublishedCardRecord[];
const named = (name: string) =>
  cardRecordToDefinition(records.find((c) => c.name === name)!);
const rosie = named("로지양"),
  disabled = named("피 스타 세븐 & 만드릴쿤");
const body: CardDefinition = {
  id: "enabled-body",
  name: "공개 검증 선수",
  cardType: "WRESTLER",
  rarity: "NORMAL",
  status: "PUBLISHED",
  cost: 3,
  attack: 3,
  health: 4,
  rulesText: "",
  keywords: [],
  abilities: [],
  isToken: false,
  isChampionToken: false,
};
const draft: CardDefinition = {
  ...body,
  id: "draft-token",
  name: "비공개 검증 토큰",
  status: "DRAFT",
  rarity: "CHAMPION",
  isToken: true,
  isChampionToken: true,
  questExclusive: true,
};
function setup(pool: CardDefinition[]) {
  const s = createInitialGameState(
    undefined,
    [rosie, ...pool],
    undefined,
    undefined,
    { randomSeed: 31, gameId: "disabled-repro" },
  );
  Object.assign(s, {
    status: "IN_PROGRESS",
    turn: 3,
    activePlayerId: "player-1",
    openingMulligan: undefined,
    events: [],
    minionACardPool: pool,
    cardPool: [rosie, ...pool],
  });
  for (const p of s.players)
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: [],
      graveyard: [],
      currentGold: 10,
    });
  s.players[0].hand = [
    generateCardInstance(rosie, { instanceId: "rosie" }),
    generateCardInstance(body, { instanceId: "old-hand" }),
  ];
  return s;
}
const play = (s: ReturnType<typeof setup>) => {
  const r = executeAction(JSON.parse(JSON.stringify(s)), {
    type: "PLAY_WRESTLER",
    playerId: "player-1",
    cardInstanceId: "rosie",
    boardSlot: 0,
  });
  assert.ok(r.success, r.message);
  return r.state;
};

test("최신 운영 로지양은 비활성 피 스타 세븐 & 만드릴쿤을 생성하지 않는다", () => {
  assert.equal(disabled.status, "DISABLED");
  const s = setup([disabled]),
    before = JSON.stringify(s);
  const n = play(s);
  assert.equal(n.players[0].hand.length, 0);
  assert.equal(
    n.events.filter(
      (e) => e.type === "CARD_GENERATED" && e.cardDefinitionId === disabled.id,
    ).length,
    0,
  );
  assert.ok(n.players[0].deck.some((c) => c.instanceId === "old-hand"));
  assert.equal(JSON.stringify(s), before);
  assert.ok(!n.targetingState);
});
test("로지양의 기존 저장 경기에 비활성 후보가 남아 있어도 40개 시드에서 제외한다", () => {
  for (let seed = 0; seed < 40; seed++) {
    const s = setup([disabled, body, draft]);
    s.randomSeed = seed;
    const n = play(s);
    assert.equal(n.players[0].hand.length, 7);
    assert.equal(new Set(n.players[0].hand.map((c) => c.instanceId)).size, 7);
    assert.ok(n.players[0].hand.every((c) => c.definitionId !== disabled.id));
    for (const c of n.players[0].hand) {
      assert.equal(c.lineage?.sourceDefinitionId, rosie.id);
      assert.equal(c.lineage?.sourceCardInstanceId, "rosie");
      assert.ok([body.id, draft.id].includes(c.definitionId));
      assert.equal(c.currentCost, 2);
      assert.equal(c.currentAttack, 2);
      assert.equal(c.currentHealth, 3);
    }
  }
});
test("완전히 무작위는 비공개와 챔피언 토큰·전용 토큰을 계속 허용한다", () => {
  const n = play(setup([disabled, draft]));
  assert.equal(n.players[0].hand.length, 7);
  assert.ok(
    n.players[0].hand.every(
      (c) => c.definitionId === draft.id && c.isChampionToken,
    ),
  );
});
for (const scope of ["STANDARD", "FULL"] as const)
  for (const action of ["GENERATE", "SUMMON"] as const)
    test(`${scope} ${action}: 비활성은 제외하고 기존 범위는 보존한다`, () => {
      const s = setup([disabled, body, draft]);
      s.players[0].hand = [];
      const n = applyEffect(
        s,
        "player-1",
        generateCardInstance(body, { instanceId: "source" }),
        {
          type: "STRUCTURED",
          action,
          target: {
            zone: action === "GENERATE" ? "HAND" : "BOARD",
            owner: "SELF",
            selection: "RANDOM",
            randomScope: scope,
            count: 2,
          },
        },
      );
      const ids = n.events
        .filter((e) => e.type === "CARD_GENERATED")
        .map((e) => e.cardDefinitionId);
      assert.ok(!ids.includes(disabled.id));
      if (scope === "STANDARD")
        assert.ok(ids.every((id) => id === body.id || id === rosie.id));
      else
        assert.ok(
          ids.includes(draft.id) ||
            ids.includes(body.id) ||
            ids.includes(rosie.id),
        );
    });
test("효과 전체 카탈로그도 비활성을 내보내지 않으며 원본 상태를 바꾸지 않는다", () => {
  const before = JSON.stringify(records);
  const pool = minionACatalog(records);
  assert.ok(!pool.some((d) => d.id === disabled.id));
  assert.ok(pool.some((d) => d.id === rosie.id));
  assert.equal(JSON.stringify(records), before);
});
test("어셈블의 완전 무작위 소환도 비활성 피 스타 세븐을 소환하지 않는다", () => {
  const s = setup([disabled, body, draft]);
  const assemble = named("어셈블!!!");
  s.cardPool = [assemble, disabled, body, draft];
  s.players[0].hand = [
    generateCardInstance(assemble, { instanceId: "assemble" }),
  ];
  const r = executeAction(s, {
    type: "PLAY_TECHNIQUE",
    playerId: "player-1",
    cardInstanceId: "assemble",
  });
  assert.ok(r.success, r.message);
  assert.equal(r.state.players[0].board.filter(Boolean).length, 4);
  assert.ok(
    r.state.players[0].board.every((c) => c && c.definitionId !== disabled.id),
  );
});
test("양옆 완전 무작위 소환에도 같은 비활성 제외를 적용한다", () => {
  const s = setup([disabled, draft]);
  const source = {
    ...generateCardInstance(body, { instanceId: "source" }),
    boardSlot: 1 as const,
  };
  s.players[0].board[1] = source;
  s.cardPool = [disabled, draft];
  const n = applyEffect(s, "player-1", source, {
    type: "STRUCTURED",
    action: "SUMMON",
    target: {
      zone: "BOARD",
      owner: "SELF",
      selection: "ADJACENT_EMPTY_SLOTS",
      randomScope: "FULL",
      count: 2,
    },
  });
  assert.equal(n.players[0].board[0]?.definitionId, draft.id);
  assert.equal(n.players[0].board[2]?.definitionId, draft.id);
});
test("비활성 카드의 글도 무작위 복제 후보에 들어가지 않는다", () => {
  const s = setup([disabled]);
  const source = {
    ...generateCardInstance(body, { instanceId: "source" }),
    boardSlot: 0 as const,
  };
  s.players[0].board[0] = source;
  s.cardPool = [disabled];
  const n = applyEffect(
    s,
    "player-1",
    source,
    {
      type: "STRUCTURED",
      action: "GRANT_RANDOM_CARD_TEXT",
      target: {
        zone: "BOARD",
        owner: "SELF",
        selection: "PLAYER_CHOICE",
        randomScope: "FULL",
        count: 1,
      },
    },
    ["source"],
  );
  assert.equal(n.players[0].board[0]?.grantedText, undefined);
});
test("이미 전장에 존재하는 선수는 비활성 상태여도 무작위 효과의 대상에서 사라지지 않는다", () => {
  const s = setup([disabled]);
  const victim = {
    ...generateCardInstance(disabled, { instanceId: "old-disabled" }),
    boardSlot: 0 as const,
  };
  s.players[1].board[0] = victim;
  const effect: CardEffect = {
    type: "STRUCTURED",
    action: "DAMAGE",
    target: {
      zone: "BOARD",
      owner: "ENEMY",
      selection: "RANDOM",
      randomScope: "FULL",
      count: 1,
    },
    values: { amount: 1 },
  };
  assert.deepEqual(
    getValidTargets(
      s,
      "player-1",
      generateCardInstance(body, { instanceId: "source" }),
      effect,
    ),
    [victim.instanceId],
  );
  const n = applyEffect(
    s,
    "player-1",
    generateCardInstance(body, { instanceId: "source" }),
    effect,
  );
  assert.equal(n.players[1].board[0]?.currentHealth, victim.currentHealth - 1);
});
test("공통 생성 후보는 두 범위 모두 비활성만 반드시 배제한다", () => {
  assert.deepEqual(
    getRandomCardGenerationCandidates([disabled, body, draft]).map((c) => c.id),
    [body.id],
  );
  assert.deepEqual(
    getRandomCardGenerationCandidates([disabled, body, draft], {
      randomScope: "FULL",
    }).map((c) => c.id),
    [body.id, draft.id],
  );
});

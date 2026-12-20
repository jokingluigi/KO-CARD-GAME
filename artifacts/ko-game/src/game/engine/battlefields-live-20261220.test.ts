import { MAX_HAND_SIZE } from "../rules/constants";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBattlefieldRules } from "../../../../../lib/game-engine/src/battlefield-catalog";
import { createInitialGameState } from "./create-initial-game-state";
import { activateBattlefield, enableBattlefield } from "./battlefield";
import {
  battlefieldTurnStart,
  battlefieldTurnEnd,
} from "./battlefield-effects";
import { generateCardInstance } from "../cards/generation";
import type { CardDefinition, CardInstance } from "../cards/types";
import type { GameState } from "../types/game-state";
import { silenceCard } from "./card-status";
import { drawCard } from "./draw-card";
import { enterField } from "./enter-field";
import { destroyCard } from "./destroy-card";
import {
  applyEffect,
  resolveStateBasedDeaths,
  resolvePendingEffects,
  selectEffectTarget,
  resolveCardRetiredListeners,
} from "../effects/effect-engine";
import { playWrestlerFromHand } from "./play-wrestler";
import { playTechniqueFromHand } from "./play-technique";
import { attack } from "./combat";
import { getActiveCardKeywords } from "../cards/granted-text";
import { normalizeCardForZone } from "../cards/zone-state";
import { addCardsToHand, selectHandDiscard } from "./hand-addition";
const fixture = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/battlefields-20261220.json", import.meta.url),
    "utf8",
  ),
);
const rules = parseBattlefieldRules(
  fixture.rules.map((r: unknown) => ({ ...(r as object), enabled: true })),
);
const body: CardDefinition = {
  id: "bf-body",
  name: "검사 선수",
  cardType: "WRESTLER",
  cost: 7,
  attack: 5,
  health: 9,
  rulesText: "",
  keywords: [],
  abilities: [],
  status: "PUBLISHED",
};
const spell: CardDefinition = {
  ...body,
  id: "bf-spell",
  name: "검사 주문",
  cardType: "TECHNIQUE",
  cost: 2,
  attack: 0,
  health: 0,
};
const source = generateCardInstance(body, { instanceId: "bf-test-source" });
let serial = 0;
const card = (d = body, patch: Partial<CardInstance> = {}) => ({
  ...generateCardInstance(d, { instanceId: "bf-" + ++serial }),
  ...patch,
});
function game(n: number, active = true): GameState {
  let s = createInitialGameState(
    undefined,
    [body, spell],
    undefined,
    undefined,
    { gameId: "bf-live-" + ++serial, randomSeed: 51 },
  );
  Object.assign(s, {
    status: "IN_PROGRESS",
    turn: active ? 11 : 9,
    activePlayerId: s.players[0].id,
    openingMulligan: undefined,
    events: [],
  });
  for (const p of s.players) {
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: Array.from({ length: 30 }, () => card()),
      graveyard: [],
      removedFromGame: [],
      health: 30,
      maxHealth: 30,
      currentGold: 20,
      maxGold: 10,
      mulliganUsed: true,
    });
    if (p.champion) {
      p.champion.health = 30;
      p.champion.maxHealth = 30;
      p.champion.quest = null;
    }
  }
  s = enableBattlefield(s, 41, [rules[n - 1]]);
  return active ? activateBattlefield(s) : s;
}
function damage(s: GameState, owner = 1, amount = 1) {
  return applyEffect(s, s.players[1 - owner].id, source, {
    type: "STRUCTURED",
    action: "DAMAGE",
    target: { zone: "BOARD", owner: "ENEMY", selection: "ALL", count: 4 },
    values: { amount },
  });
}
function retire(s: GameState, owner = 0) {
  return applyEffect(s, s.players[owner].id, source, {
    type: "STRUCTURED",
    action: "RETIRE",
    target: { zone: "BOARD", owner: "SELF", selection: "ALL", count: 4 },
  });
}
function settle(s: GameState): GameState {
  for (let i = 0; i < 100 && s.targetingState?.active; i++) {
    const p = s.targetingState;
    if (p.handAddition) {
      s = selectHandDiscard(s, p.validTargetIds[0]);
      continue;
    }
    const next = p.validTargetIds.length
      ? selectEffectTarget(s, p.validTargetIds[0])
      : resolvePendingEffects(s);
    assert.notEqual(next, s, "중단된 효과가 진행되어야 한다");
    s = next;
  }
  assert.ok(!s.targetingState?.active, "선택/손패 추가가 끝나야 한다");
  return s;
}

test("운영 전장 20개 글이 모두 검토 구현에 연결되고 각 전장만 추첨된다", () => {
  assert.equal(rules.length, 20);
  assert.equal(new Set(rules.map((r) => r.id)).size, 20);
  for (const r of rules) {
    assert.ok(r.effect, r.name);
    for (let seed = 0; seed < 5; seed++)
      assert.equal(
        enableBattlefield(createInitialGameState(), seed, [r]).battlefield?.id,
        r.id,
      );
  }
});
test("01 침묵 뒤 +2/+2, 침묵 면역에는 미발동, 전장 전에는 일반 침묵", () => {
  for (const enabled of [false, true]) {
    let s = game(1, enabled);
    const c = card(body, {
      boardSlot: 0,
      currentAttack: 12,
      currentHealth: 8,
      maxHealth: 14,
    });
    s.players[0].board[0] = c;
    const n = silenceCard(s, c.instanceId);
    assert.equal(n.players[0].board[0]!.currentAttack, enabled ? 7 : 5);
    assert.equal(n.players[0].board[0]!.maxHealth, enabled ? 11 : 9);
  }
  const s = game(1),
    c = card(body, { boardSlot: 0, isSilenceImmune: true });
  s.players[0].board[0] = c;
  assert.deepEqual(silenceCard(s, c.instanceId).players[0].board[0], c);
});
test("02 묘지 복제는 추가 리타이어 없이 한 장만, 파괴·소멸에는 없음", () => {
  let s = game(2);
  s.players[0].board[0] = card(body, { boardSlot: 0 });
  s = retire(s);
  assert.equal(s.players[0].graveyard.length, 2);
  assert.equal(
    new Set(s.players[0].graveyard.map((c) => c.instanceId)).size,
    2,
  );
  assert.equal(s.events.filter((e) => e.type === "CARD_RETIRED").length, 1);
  const d = card(body, { boardSlot: 0 });
  s.players[0].board[0] = d;
  const r = destroyCard(s, s.players[0].id, d.instanceId);
  assert.ok(r.success);
  assert.equal(r.state.players[0].graveyard.length, 2);
});
test("02 덱에서 묘지로 보내기와 손패 넘침 버리기도 선수만 복제한다", () => {
  let s = game(2);
  const c = s.players[0].deck[0];
  s = applyEffect(
    s,
    s.players[0].id,
    source,
    {
      type: "STRUCTURED",
      action: "MILL",
      target: { zone: "DECK", owner: "SELF", selection: "ALL", count: 1 },
    },
    [c.instanceId],
  );
  assert.ok(s.players[0].graveyard.length >= 2);
  s = game(2);
  s.players[0].hand = Array.from({ length: MAX_HAND_SIZE }, () => card());
  s = addCardsToHand(s, s.players[0].id, [{ card: card() }]);
  s = selectHandDiscard(s, s.players[0].hand[0].instanceId);
  assert.equal(s.players[0].graveyard.length, 2);
});
for (const [n, k] of [
  [3, "RUSH"],
  [4, "SURPRISE"],
  [12, "WANTED"],
] as const)
  test(`${n} 상시 ${k}: 양쪽 등장·침묵 후 유지, 손패에서는 제거`, () => {
    let s = game(n);
    for (const p of s.players) {
      const c = card();
      s = enterField(s, p.id, c, 0);
      s = silenceCard(s, c.instanceId);
      const entered = s.players.find((x) => x.id === p.id)!.board[0]!;
      assert.ok(getActiveCardKeywords(entered).includes(k));
      assert.ok(
        !getActiveCardKeywords(normalizeCardForZone(entered, "HAND")).includes(
          k,
        ),
      );
    }
  });
test("05 모든 원래 드로우마다 한 장 추가, 다중 드로우·초과 드로우·탈진에도 유한", () => {
  let s = game(5);
  const id = s.players[0].id;
  s = drawCard(s, id);
  assert.equal(s.players[0].hand.length, 2);
  s = applyEffect(s, id, source, {
    type: "STRUCTURED",
    action: "DRAW",
    values: { amount: 2 },
  });
  assert.equal(s.players[0].hand.length, 6);
  s.players[0].hand = Array.from({ length: MAX_HAND_SIZE }, () => card());
  const before = s.players[0].deck.length;
  s = drawCard(s, id);
  assert.equal(s.players[0].hand.length, MAX_HAND_SIZE);
  assert.equal(s.players[0].deck.length, before - 2);
  s.players[0].deck = [];
  s.players[0].fatigueCount = 0;
  s = drawCard(s, id);
  assert.equal(s.players[0].health, 27);
  assert.equal(s.players[0].fatigueCount, 2);
  s.players[0].health = 1;
  s.players[0].fatigueCount = 0;
  assert.equal(drawCard(s, id).status, "FINISHED");
});
for (const n of [6, 11])
  test(`${n} 턴 종료 일반/완전 무작위 생성, 비활성 제외, 재개 시 중복 없음`, () => {
    let s = game(n);
    const draft = {
      ...body,
      id: "draft-token",
      status: "DRAFT" as const,
      isToken: true,
    };
    s.cardPool =
      n === 11
        ? [draft, { ...body, id: "disabled", status: "DISABLED" }]
        : [body, draft];
    s = battlefieldTurnEnd(s, s.players[0].id);
    assert.equal(s.players[0].hand.length, 1);
    assert.equal(
      s.players[0].hand[0].definitionId,
      n === 11 ? "draft-token" : body.id,
    );
    assert.equal(s.players[1].hand.length, 0);
    assert.equal(battlefieldTurnEnd(s, s.players[0].id), s);
  });
test("07 손패의 선수만 턴 종료 +1/+1, 양쪽과 필드 혼동 없음", () => {
  let s = game(7);
  s.players[0].hand = [card(), card(spell)];
  s.players[1].hand = [card()];
  s = battlefieldTurnEnd(s, s.players[0].id);
  assert.equal(s.players[0].hand[0].currentAttack, 6);
  assert.equal(s.players[0].hand[0].maxHealth, 10);
  assert.equal(s.players[0].hand[1].currentAttack, 0);
  assert.equal(s.players[1].hand[0].currentAttack, 5);
});
test("08 실제 선수 공격에서만 반격 0, 공격 데미지·행동 소진 유지", () => {
  const s = game(8);
  s.players[0].board[0] = card(body, { boardSlot: 0 });
  s.players[1].board[0] = card(body, { boardSlot: 0 });
  const r = attack(s, s.players[0].id, s.players[0].board[0]!.instanceId, {
    type: "WRESTLER",
    playerId: s.players[1].id,
    cardInstanceId: s.players[1].board[0]!.instanceId,
  });
  assert.ok(r.success);
  assert.equal(r.state.players[0].board[0]!.currentHealth, 9);
  assert.equal(r.state.players[1].board[0]!.currentHealth, 4);
  assert.equal(r.state.players[0].board[0]!.attacksUsedThisTurn, 1);
});
test("09 첫 선수·첫 주문 모두 실제 3골드 지불 뒤 남은 원래 비용 복원", () => {
  for (const kind of ["unit", "spell"]) {
    let s = game(9);
    const first = card(kind === "unit" ? body : spell),
      other = card(body, { currentCost: 4 });
    s.players[0].hand = [first, other];
    s.players[1].hand = [card(spell)];
    s = battlefieldTurnStart(s, s.players[0].id);
    assert.deepEqual(
      s.players[0].hand.map((c) => c.currentCost),
      [3, 3],
    );
    assert.equal(s.players[1].hand[0].currentCost, 2);
    const r =
      kind === "unit"
        ? playWrestlerFromHand(s, s.players[0].id, first.instanceId, 0)
        : playTechniqueFromHand(s, s.players[0].id, first.instanceId);
    assert.ok(r.success);
    assert.equal(r.state.players[0].currentGold, 17);
    assert.equal(r.state.players[0].hand[0].currentCost, 4);
    assert.equal(r.state.battlefield?.market, undefined);
  }
});
test("10 리타이어 퇴장 효과 뒤 약화 부활, 최대 체력이 바닥나면 종료", () => {
  let s = game(10);
  const c = card({ ...body, attack: 6, health: 5 }, { boardSlot: 0 });
  s.players[0].board[0] = c;
  s = retire(s);
  assert.equal(s.players[0].board[0]!.maxHealth, 3);
  assert.equal(s.players[0].board[0]!.currentAttack, 4);
  assert.equal(s.players[0].graveyard.length, 0);
  s = retire(s);
  assert.equal(s.players[0].board[0]!.maxHealth, 1);
  assert.equal(s.players[0].board[0]!.currentAttack, 2);
  s = retire(s);
  assert.equal(s.players[0].board[0], null);
  assert.equal(s.players[0].graveyard.length, 1);
});
test("13 리타이어 선수는 묘지에서 덱으로, 사용한 주문도 덱으로 한 번 섞는다", () => {
  let s = game(13);
  s.players[0].board[0] = card(body, { boardSlot: 0 });
  const before = s.players[0].deck.length;
  s = retire(s);
  assert.equal(s.players[0].deck.length, before + 1);
  assert.equal(s.players[0].graveyard.length, 0);
  const c = card(spell);
  s.players[0].hand = [c];
  const r = playTechniqueFromHand(s, s.players[0].id, c.instanceId);
  assert.ok(r.success);
  assert.equal(r.state.players[0].deck.length, before + 2);
  assert.equal(r.state.players[0].graveyard.length, 0);
});
test("14 효과 없음 전장도 정상 추첨·발동하고 선수/챔피언/손패는 변경하지 않는다", () => {
  let s = game(14);
  const players = structuredClone(s.players);
  s = battlefieldTurnStart(s, s.players[0].id);
  s = battlefieldTurnEnd(s, s.players[0].id);
  assert.deepEqual(s.players, players);
});
test("15 리타이어·파괴마다 해당 소유자 챔피언만 2 데미지", () => {
  let s = game(15);
  s.players[0].board[0] = card(body, { boardSlot: 0 });
  s = retire(s);
  assert.equal(s.players[0].health, 28);
  assert.equal(s.players[1].health, 30);
  const c = card(body, { boardSlot: 0 });
  s.players[1].board[0] = c;
  const r = destroyCard(s, s.players[1].id, c.instanceId);
  assert.ok(r.success);
  assert.equal(r.state.players[1].health, 28);
  assert.equal(r.state.players[0].health, 28);
});
test("16 6턴 발동 시 양 챔피언 현재 체력 1, 최대 체력 유지, 재접속 뒤 재설정 없음", () => {
  let s = game(16, false);
  assert.equal(s.players[0].health, 30);
  s = activateBattlefield({ ...s, turn: 11 });
  for (const p of s.players) {
    assert.equal(p.health, 1);
    assert.equal(p.champion!.health, 1);
    assert.equal(p.maxHealth, 30);
  }
  s.players[0].health = 8;
  assert.equal(
    activateBattlefield(JSON.parse(JSON.stringify(s))).players[0].health,
    8,
  );
});
test("17 전투·반격·선수/챔피언 효과·자해·탈진을 두 배, 아머는 그 뒤 적용", () => {
  let s = game(17);
  s.players[0].board[0] = card(body, { boardSlot: 0, currentAttack: 2 });
  s.players[1].board[0] = card(body, {
    boardSlot: 0,
    currentAttack: 1,
    armor: 1,
    keywords: ["ARMOR"],
  });
  let r = attack(s, s.players[0].id, s.players[0].board[0]!.instanceId, {
    type: "WRESTLER",
    playerId: s.players[1].id,
    cardInstanceId: s.players[1].board[0]!.instanceId,
  });
  assert.ok(r.success);
  assert.equal(r.state.players[1].board[0]!.currentHealth, 6);
  assert.equal(r.state.players[0].board[0]!.currentHealth, 7);
  s = game(17);
  s.players[1].board[0] = card(body, { boardSlot: 0 });
  s = damage(s, 1, 2);
  assert.equal(s.players[1].board[0]!.currentHealth, 5);
  s = applyEffect(s, s.players[0].id, source, {
    type: "STRUCTURED",
    action: "DAMAGE",
    target: { zone: "PLAYER", owner: "ENEMY", selection: "SELF", count: 1 },
    values: { amount: 2 },
  });
  assert.equal(s.players[1].health, 26);
  s = applyEffect(s, s.players[0].id, source, {
    type: "STRUCTURED",
    action: "DAMAGE",
    target: { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
    values: { amount: 2 },
  });
  assert.equal(s.players[0].health, 26);
  s.players[0].deck = [];
  s = drawCard(s, s.players[0].id);
  assert.equal(s.players[0].health, 24);
});
test("18 발동 전에 있던 선수는 그대로, 이후 등장·효과 소환은 각각 +2/+2", () => {
  let s = game(18, false);
  s.players[0].board[0] = card(body, { boardSlot: 0 });
  s = activateBattlefield({ ...s, turn: 11 });
  assert.equal(s.players[0].board[0]!.currentAttack, 5);
  s = enterField(s, s.players[0].id, card(), 1);
  s = enterField(s, s.players[1].id, card(), 0, undefined, undefined, "SUMMON");
  assert.equal(s.players[0].board[1]!.currentAttack, 7);
  assert.equal(s.players[1].board[0]!.maxHealth, 11);
});
test("19 주문의 복제본은 비용 +1, 원래 주문 효과 한 번, 손패 가득 차도 완료", () => {
  let s = game(19);
  const fx = {
    ...spell,
    abilities: [
      {
        trigger: "ENTER_FIELD" as const,
        effects: [{ type: "DAMAGE_OPPONENT_CHAMPION" as const, amount: 2 }],
      },
    ],
  };
  const c = card(fx);
  s.players[0].hand = [
    c,
    ...Array.from({ length: MAX_HAND_SIZE - 1 }, () => card()),
  ];
  const r = playTechniqueFromHand(s, s.players[0].id, c.instanceId);
  assert.ok(r.success);
  s = settle(r.state);
  assert.equal(s.players[1].health, 28);
  const copies = s.players[0].hand.filter((x) => x.definitionId === spell.id);
  assert.equal(copies.length, 1);
  assert.equal(copies[0].currentCost, 3);
  assert.notEqual(copies[0].instanceId, c.instanceId);
  assert.equal(s.events.filter((e) => e.type === "CARD_GENERATED").length, 1);
});
test("20 10·20턴에서만 양 필드 일괄 파괴, 같은 표시 턴의 상대 차례·재접속에 중복 없음", () => {
  let s = game(20);
  for (const p of s.players)
    p.board = [0, 1, 2, 3].map((i) =>
      card(body, {
        boardSlot: i as 0 | 1 | 2 | 3,
        isTrainingDummy: i === 0,
        isChampionToken: i === 0,
        isDirectDeployedChampion: i === 0,
        tags: ["뉴크 검사"],
        abilities: [
          {
            trigger: "TURN_START",
            effects: [],
            invulnerableWhileOtherAllyTag: "뉴크 검사",
          },
          {
            trigger: "LEAVE_FIELD",
            effects: [{ type: "DAMAGE_OPPONENT_CHAMPION", amount: 5 }],
          },
        ],
      }),
    ) as typeof p.board;
  assert.equal(
    destroyCard(s, s.players[0].id, s.players[0].board[1]!.instanceId).success,
    false,
    "평소에는 실제 무적 보호가 작동해야 한다",
  );
  s = battlefieldTurnStart({ ...s, turn: 17 }, s.players[0].id);
  assert.equal(s.players[0].board.filter(Boolean).length, 4);
  s = battlefieldTurnStart({ ...s, turn: 19 }, s.players[0].id);
  assert.ok(s.players.every((p) => p.board.every((c) => c === null)));
  assert.equal(s.events.filter((e) => e.type === "CARD_DESTROYED").length, 8);
  assert.equal(s.events.filter((e) => e.type === "CARD_RETIRED").length, 0);
  assert.equal(s.players[0].health, 30);
  assert.equal(s.players[1].health, 30);
  s = JSON.parse(JSON.stringify(s));
  s.players[1].board[0] = card(body, { boardSlot: 0 });
  s = battlefieldTurnStart({ ...s, turn: 20 }, s.players[1].id);
  assert.ok(s.players[1].board[0]);
  s = battlefieldTurnStart({ ...s, turn: 39 }, s.players[0].id);
  assert.equal(s.players[1].board[0], null);
});

test("상시 키워드는 자기 변신·대상 변신에서도 살아 있고, 묘지에는 남지 않는다", () => {
  for (const n of [3, 4, 12]) {
    let s = game(n);
    const c = card(body, { boardSlot: 0 });
    s = enterField(s, s.players[0].id, c, 0);
    const k = n === 3 ? "RUSH" : n === 4 ? "SURPRISE" : "WANTED";
    s = applyEffect(s, s.players[0].id, s.players[0].board[0]!, {
      type: "STRUCTURED",
      action: "TRANSFORM_SOURCE",
      values: { definition: body },
    });
    assert.ok(getActiveCardKeywords(s.players[0].board[0]!).includes(k));
    s = applyEffect(s, s.players[0].id, source, {
      type: "STRUCTURED",
      action: "TRANSFORM_TARGET",
      target: { zone: "BOARD", owner: "SELF", selection: "ALL", count: 4 },
      values: { definition: body },
    });
    assert.ok(getActiveCardKeywords(s.players[0].board[0]!).includes(k));
    s = retire(s);
    assert.ok(!getActiveCardKeywords(s.players[0].graveyard[0]).includes(k));
  }
});
test("약화 부활 전에 원래 퇴장 효과가 한 번 실행되고, 재처리로 부활 강화가 반복되지 않는다", () => {
  let s = game(10);
  const d = {
    ...body,
    id: "retiring-unit",
    health: 5,
    abilities: [
      {
        trigger: "LEAVE_FIELD" as const,
        effects: [{ type: "DAMAGE_OPPONENT_CHAMPION" as const, amount: 1 }],
      },
    ],
  };
  s.cardPool!.push(d);
  const c = card(d, { boardSlot: 0 });
  s.players[0].board[0] = c;
  s = retire(s);
  assert.equal(s.players[1].health, 29);
  assert.equal(s.players[0].board[0]!.maxHealth, 3);
  s = resolveCardRetiredListeners(s, s.players[0].id, c);
  assert.equal(s.players[0].board[0]!.maxHealth, 3);
  assert.equal(s.players[1].health, 29);
});
test("가득 찬 손패에서 자동 시전된 주문은 복제 선택을 마친 뒤 원래 효과를 한 번 완료한다", async () => {
  const { resolveCommittedTechnique } = await import("./resolve-technique");
  let s = game(19);
  s.players[0].hand = Array.from({ length: MAX_HAND_SIZE }, () => card());
  const c = card({
    ...spell,
    abilities: [
      {
        trigger: "ENTER_FIELD",
        effects: [{ type: "DAMAGE_OPPONENT_CHAMPION", amount: 2 }],
      },
    ],
  });
  s = resolveCommittedTechnique(s, s.players[0].id, c, false);
  s = settle(s);
  assert.equal(s.players[1].health, 28);
  assert.equal(s.players[0].hand.length, MAX_HAND_SIZE);
  assert.equal(
    s.players[0].hand.filter((x) => x.definitionId === spell.id).length,
    1,
  );
});

test("20종 모두 실제 합법 행동으로 경기 종료, JSON 저장 복원과 AI 판단에서도 입력 상태 보존", async () => {
  const { executeAction, getLegalActions } =
    await import("../actions/engine-actions");
  const { chooseBestAction } = await import("../actions/ai-evaluator");
  const { startGame } = await import("./turn-system");
  for (const rule of rules) {
    let s = startGame(
        enableBattlefield(
          createInitialGameState(
            undefined,
            [{ ...body, cost: 2 }, spell],
            undefined,
            undefined,
            { gameId: "bf-full-" + rule.id, randomSeed: 91 },
          ),
          91,
          [rule],
        ),
        () => 0.5,
      ),
      actions = 0;
    while (s.status === "IN_PROGRESS" && actions++ < 400) {
      const actor = s.targetingState?.playerId ?? s.activePlayerId!;
      const legal = getLegalActions(s, actor);
      assert.ok(legal.length, rule.name + "에 진행 가능한 행동이 있어야 한다");
      const chosen =
        actions % 17 === 0
          ? chooseBestAction(s, legal, actor, "EASY")
          : (legal.find((a) => a.type === "ATTACK") ??
            legal.find((a) => a.type === "PLAY_WRESTLER") ??
            legal.find((a) => a.type === "SELECT_EFFECT_TARGET") ??
            legal.find((a) => a.type === "END_TURN") ??
            legal[0]);
      const before = JSON.stringify(s);
      const result = executeAction(s, chosen);
      assert.ok(result.success, rule.name + ": " + JSON.stringify(chosen));
      assert.equal(
        JSON.stringify(s),
        before,
        "AI/행동 시뮬레이션이 입력을 변형하면 안 된다",
      );
      s = result.state;
      if (actions % 7 === 0) s = JSON.parse(JSON.stringify(s));
    }
    assert.equal(s.status, "FINISHED", rule.name + " 경기가 멈추면 안 된다");
    assert.equal(s.battlefield!.id, rule.id);
  }
});

test("암시장 대상 선택 취소·사용 실패는 비용과 첫 카드 예약을 소비하지 않고, 최종 확정에서만 복구한다", async () => {
  const { executeAction } = await import("../actions/engine-actions");
  let s = game(9);
  const d: CardDefinition = {
    ...spell,
    abilities: [
      {
        trigger: "ENTER_FIELD",
        effects: [
          {
            type: "STRUCTURED",
            action: "DAMAGE",
            target: {
              zone: "BOARD",
              owner: "ENEMY",
              selection: "PLAYER_CHOICE",
              count: 1,
            },
            values: { amount: 1 },
          },
        ],
      },
    ],
  };
  const first = card(d),
    other = card(body, { currentCost: 4 });
  s.players[0].hand = [first, other];
  s.players[1].board[0] = card(body, { boardSlot: 0 });
  s = battlefieldTurnStart(s, s.players[0].id);
  const id = s.players[0].id,
    action = {
      type: "PLAY_TECHNIQUE" as const,
      cardInstanceId: first.instanceId,
    };
  let r = executeAction(s, {
    type: "BEGIN_TARGETED_ACTION",
    playerId: id,
    action,
  });
  assert.ok(r.success);
  s = r.state;
  assert.equal(s.targetingState?.phase, "PRE_COMMIT");
  assert.equal(s.players[0].currentGold, 20);
  assert.ok(s.battlefield?.market);
  r = executeAction(s, { type: "CANCEL_EFFECT_TARGET", playerId: id });
  assert.ok(r.success);
  s = r.state;
  assert.equal(s.players[0].hand.length, 2);
  assert.deepEqual(
    s.players[0].hand.map((c) => c.currentCost),
    [3, 3],
  );
  assert.ok(s.battlefield?.market);
  const poor = {
    ...s,
    players: s.players.map((p) => (p.id === id ? { ...p, currentGold: 2 } : p)),
  };
  const failed = playTechniqueFromHand(poor, id, first.instanceId);
  assert.equal(failed.success, false);
  assert.ok(failed.state.battlefield?.market);
  r = executeAction(s, { type: "BEGIN_TARGETED_ACTION", playerId: id, action });
  assert.ok(r.success);
  r = executeAction(r.state, {
    type: "CONFIRM_PRECOMMIT_TARGET",
    playerId: id,
    targetId: s.players[1].board[0]!.instanceId,
  });
  assert.ok(r.success);
  assert.equal(r.state.players[0].currentGold, 17);
  assert.equal(r.state.players[0].hand[0].currentCost, 4);
  assert.equal(r.state.battlefield?.market, undefined);
  assert.equal(r.state.players[1].board[0]!.currentHealth, 8);
});

test("두 배 데미지의 초과분이 챔피언으로 넘어갈 때 같은 타격 배율을 다시 곱하지 않는다", () => {
  for (const active of [false, true]) {
    let s = game(17, active);
    s.players[1].board[0] = card(body, { boardSlot: 0, currentHealth: 2 });
    s = applyEffect(s, s.players[0].id, source, {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: { zone: "BOARD", owner: "ENEMY", selection: "ALL", count: 4 },
      values: { amount: 3, spillExcessToEnemyChampion: true },
    });
    assert.equal(s.players[1].health, active ? 26 : 29);
  }
});

// 판도라 점검용 독립 재현: 제품 동작을 수정하지 않는다.
// 카드 글을 만족하지 못하는 두 검사는 실패를 그대로 남긴다. REPORT.md 참조.
import { championPreparationProgress } from "../../../artifacts/ko-game/src/lib/champion-preparation-progress";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../../../artifacts/ko-game/src/game/cards/published-cards";
import {
  championRecordToDefinition,
  type PublishedChampionRecord,
} from "../../../artifacts/ko-game/src/game/champions/published-champions";
import { generateCardInstance } from "../../../artifacts/ko-game/src/game/cards/generation";
import type { CardDefinition, CardInstance } from "../../../artifacts/ko-game/src/game/cards/types";
import { createInitialGameState } from "../../../artifacts/ko-game/src/game/engine/create-initial-game-state";
import { executeAction, getLegalActions } from "../../../artifacts/ko-game/src/game/actions/engine-actions";
import { chooseBestAction } from "../../../artifacts/ko-game/src/game/actions/ai-evaluator";
import { processChampionQuestEvents } from "../../../artifacts/ko-game/src/game/champions/quests";
import { currentChampionAbility } from "../../../artifacts/ko-game/src/game/champions/types";
import { applyEffect } from "../../../artifacts/ko-game/src/game/effects/effect-engine";
import { silenceCard } from "../../../artifacts/ko-game/src/game/engine/card-status";
import type { GameAction } from "../../../artifacts/ko-game/src/game/actions/types";

const snapshot = JSON.parse(
  readFileSync(
    new URL("../../../artifacts/ko-game/src/game/qa/fixtures/pandora-2026-12-10.json", import.meta.url),
    "utf8",
  ),
) as { cards: PublishedCardRecord[]; champions: PublishedChampionRecord[] };
const defs = snapshot.cards.map(cardRecordToDefinition),
  champions = snapshot.champions.map(championRecordToDefinition);
const PANDORA = "bcffab96-f61f-497e-b60b-de5a869837d3",
  RAMPAGE = "57d906c3-80ab-4ed9-8f0d-cbf049d51df6";
const body: CardDefinition = {
  id: "pandora-current-body",
  name: "판도라 검증 선수",
  cardType: "WRESTLER",
  rarity: "NORMAL",
  cost: 1,
  attack: 2,
  health: 8,
  rulesText: "",
  keywords: [],
  abilities: [],
};
const d = (name: string) => {
  const c = defs.find((c) => c.name === name);
  assert.ok(c, name);
  return c;
};
let serial = 0;
const card = (def = body, patch: Partial<CardInstance> = {}) => ({
  ...generateCardInstance(def, { instanceId: "pandora-" + ++serial }),
  ...patch,
});
function setup(championId = PANDORA, publicOnly = false) {
  const pool = publicOnly
    ? champions.filter((c) => c.status === "PUBLISHED")
    : champions;
  const s = createInitialGameState(
    [championId, PANDORA],
    [...defs, body],
    pool,
    undefined,
    { gameId: "pandora-audit-" + ++serial, randomSeed: 19 },
  );
  Object.assign(s, {
    status: "IN_PROGRESS",
    turn: 5,
    activePlayerId: "player-1",
    events: [],
    openingMulligan: undefined,
  });
  for (const p of s.players) {
    Object.assign(p, {
      hand: [],
      deck: Array.from({ length: 40 }, () => card()),
      board: [null, null, null, null],
      graveyard: [],
      removedFromGame: [],
      currentGold: 10,
      maxGold: 10,
      health: 10,
    });
    p.champion!.health = 10;
  }
  s.players[1].champion!.quest = null;
  return s;
}
type State = ReturnType<typeof setup>;
function put(
  s: State,
  owner: 0 | 1,
  slot: number,
  def = body,
  patch: Partial<CardInstance> = {},
) {
  const c = card(def, {
    boardSlot: slot as 0 | 1 | 2 | 3,
    enteredThisTurn: false,
    enteredOnTurn: 0,
    ...patch,
  });
  s.players[owner].board[slot] = c;
  return c;
}
function act(s: State, action: GameAction): State {
  const r = executeAction(s, action);
  assert.ok(r.success, r.message);
  return r.state;
}
const select = (s: State, id: string) =>
  act(JSON.parse(JSON.stringify(s)), {
    type: "SELECT_EFFECT_TARGET",
    playerId: "player-1",
    targetId: id,
  });
const ability = (s: State, id: string) =>
  select(act(s, { type: "USE_CHAMPION_ABILITY", playerId: "player-1" }), id);
function play(s: State, name: string, slot = 0) {
  const c = card(d(name));
  s.players[0].hand.push(c);
  return act(s, {
    type: d(name).cardType === "TECHNIQUE" ? "PLAY_TECHNIQUE" : "PLAY_WRESTLER",
    playerId: "player-1",
    cardInstanceId: c.instanceId,
    ...(d(name).cardType === "WRESTLER"
      ? { boardSlot: slot as 0 | 1 | 2 | 3 }
      : {}),
  } as GameAction);
}
function retirements(s: State, id: string) {
  return s.events.filter(
    (e) => e.type === "CARD_RETIRED" && e.cardInstanceId === id,
  );
}
function round(s: State) {
  return act(act(s, { type: "END_TURN", playerId: "player-1" }), {
    type: "END_TURN",
    playerId: "player-2",
  });
}
function complete(s = setup(), count = 8) {
  let n = s;
  for (let i = 0; i < count; i++) {
    const v = put(n, 1, 0, body, { currentHealth: 1 });
    n = ability(n, v.instanceId);
    if (i < count - 1) n = round(n);
  }
  return n;
}
const finishers = (s: State) =>
  s.players[0].hand.filter((c) => c.definitionId === d("대폭주").id);
function hit(
  s: State,
  source: CardInstance,
  victim: CardInstance,
  action: "DAMAGE" | "DESTROY",
  amount = 1,
  extra: Record<string, unknown> = {},
) {
  return applyEffect(
    s,
    "player-1",
    source,
    {
      type: "STRUCTURED",
      action,
      target: {
        zone: "BOARD",
        owner: "ALL",
        selection: "SAME_TARGET",
        count: 1,
      },
      values: { amount, ...extra },
    },
    [victim.instanceId],
  );
}

for (const [id, damage] of [
  [PANDORA, 1],
  [RAMPAGE, 2],
] as const) {
  test(
    "최신 " +
      damage +
      " 데미지 능력: 상대 1장만 처리·핀폴 회복 2·비용 1·중복 입력 거부",
    () => {
      const s = setup(id),
        v = put(s, 1, 0, body, { currentHealth: damage }),
        other = put(s, 1, 1);
      const n = ability(s, v.instanceId);
      assert.equal(n.players[0].currentGold, 9);
      assert.equal(n.players[0].health, 12);
      assert.equal(n.players[1].board[0], null);
      assert.equal(n.players[1].board[1]?.currentHealth, other.currentHealth);
      assert.equal(retirements(n, v.instanceId).length, 1);
      assert.ok(!n.targetingState);
      assert.equal(
        executeAction(n, { type: "USE_CHAMPION_ABILITY", playerId: "player-1" })
          .success,
        false,
      );
      assert.equal(
        executeAction(n, {
          type: "SELECT_EFFECT_TARGET",
          playerId: "player-1",
          targetId: other.instanceId,
        }).success,
        false,
      );
    },
  );
  test(
    "최신 " + damage + " 데미지 능력: 비치명타는 회복·퀘스트 진행 없음",
    () => {
      const s = setup(id),
        v = put(s, 1, 0, body, { currentHealth: damage + 1 }),
        n = ability(s, v.instanceId);
      assert.equal(n.players[1].board[0]?.currentHealth, 1);
      assert.equal(n.players[0].health, 10);
      assert.equal(championPreparationProgress(n.players[0].champion!).current, 0);
    },
  );
  test(
    "최신 " +
      damage +
      " 데미지 능력: 아군 핀폴은 회복하지만 상대 퀘스트에는 포함하지 않음",
    () => {
      const s = setup(id),
        v = put(s, 0, 0, body, { currentHealth: damage }),
        n = ability(s, v.instanceId);
      assert.equal(n.players[0].health, 12);
      assert.equal(championPreparationProgress(n.players[0].champion!).current, 0);
    },
  );
}
test("폭주 능력이 남은 체력보다 큰 데미지를 주면 핀폴 회복이 없다", () => {
  const s = setup(RAMPAGE),
    v = put(s, 1, 0, body, { currentHealth: 1 }),
    n = ability(s, v.instanceId);
  assert.equal(n.players[0].health, 10);
  assert.equal(retirements(n, v.instanceId)[0]?.exactZero, false);
});
test("대상 없음·비용 부족·챔피언 지정은 사용 불가이고 비용이 새지 않는다", () => {
  const s = setup();
  assert.equal(
    executeAction(s, { type: "USE_CHAMPION_ABILITY", playerId: "player-1" })
      .success,
    false,
  );
  assert.equal(s.players[0].currentGold, 10);
  put(s, 1, 0);
  s.players[0].currentGold = 0;
  assert.equal(
    executeAction(s, { type: "USE_CHAMPION_ABILITY", playerId: "player-1" })
      .success,
    false,
  );
  s.players[0].currentGold = 10;
  const n = act(s, { type: "USE_CHAMPION_ABILITY", playerId: "player-1" });
  assert.ok(!n.targetingState?.validTargetIds.includes("player-2"));
  assert.equal(
    executeAction(n, {
      type: "SELECT_EFFECT_TARGET",
      playerId: "player-1",
      targetId: "player-2",
    }).success,
    false,
  );
});
test("방어·면역·회피·무적: 부적절한 대상과 막힌 데미지는 핀폴로 세지 않는다", () => {
  for (const patch of [
    {
      keywords: ["DEFENSE"] as CardInstance["keywords"],
      entryDefenseActive: true,
    },
    { keywords: ["IMMUNE"] as CardInstance["keywords"] },
    {
      keywords: ["DODGE"] as CardInstance["keywords"],
      dodgeAvailable: true,
      dodgeCharges: 1,
    },
    {
      abilities: [
        {
          trigger: "SELF_ENTERED" as const,
          effects: [],
          invulnerableWhileOtherAllyTag: "검증",
        },
      ],
    },
  ]) {
    const s = setup(),
      v = put(s, 1, 0, body, { currentHealth: 1, ...patch });
    put(s, 1, 1, body, { tags: ["검증"] });
    const r = executeAction(s, {
      type: "USE_CHAMPION_ABILITY",
      playerId: "player-1",
    });
    if (!r.success) continue;
    const selected = executeAction(r.state, {
      type: "SELECT_EFFECT_TARGET",
      playerId: "player-1",
      targetId: v.instanceId,
    });
    if (selected.success) {
      assert.equal(selected.state.players[1].board[0]?.currentHealth, 1);
      assert.equal(selected.state.players[0].health, 10);
      assert.equal(championPreparationProgress(selected.state.players[0].champion!).current, 0);
    }
  }
});
test("핀폴 퀘스트는 고유 능력뿐 아니라 아군의 실제 전투 핀폴도 센다", () => {
  const s = setup(),
    a = put(s, 0, 0, body, { currentAttack: 2 }),
    v = put(s, 1, 0, body, { currentHealth: 2, currentAttack: 0 });
  const n = act(s, {
    type: "ATTACK",
    playerId: "player-1",
    attackerInstanceId: a.instanceId,
    target: {
      type: "WRESTLER",
      playerId: "player-2",
      cardInstanceId: v.instanceId,
    },
  } as GameAction);
  assert.equal(championPreparationProgress(n.players[0].champion!).current, 1);
});
test("8회 퀘스트: 7회까지 보상 없음 → 8회에 대폭주 한 장, 강화·자동 폭주 소환 없음", () => {
  let n = complete(setup(), 7);
  assert.equal(n.players[0].champion?.questCompleted, false);
  assert.equal(finishers(n).length, 0);
  n = round(n);
  n = act(n, {
    type: "PLAY_WRESTLER",
    playerId: "player-1",
    cardInstanceId: n.players[0].hand[0].instanceId,
    boardSlot: 0,
  });
  const v = put(n, 1, 0, body, { currentHealth: 1 });
  n = ability(n, v.instanceId);
  assert.equal(n.players[0].champion?.questCompleted, true);
  assert.equal(n.players[0].champion?.questProgress, 8);
  assert.equal(finishers(n).length, 1);
  assert.equal(n.players[0].champion?.id, PANDORA);
  assert.ok(
    !n.players[0].board.some((c) => c?.definitionId === d("판도라(폭주)").id),
  );
  assert.equal(
    currentChampionAbility(n.players[0].champion!)?.effects[0].type,
    "STRUCTURED",
  );
  assert.equal(n.players[0].champion?.upgradedAbility, null);
  const again = processChampionQuestEvents(n, JSON.parse(JSON.stringify(n)));
  assert.equal(finishers(again).length, 1);
});
test("손패 7장에서 퀘스트 완료: 버릴 카드 선택 후 대폭주 한 장만 지급·복구 중복 없음", () => {
  const s = setup();
  s.players[0].hand = Array.from({ length: 7 }, () => card());
  let n = complete(s);
  assert.ok(n.targetingState?.handAddition);
  const removed = n.players[0].hand[0].instanceId;
  n = select(n, removed);
  assert.equal(n.players[0].hand.length, 7);
  assert.equal(finishers(n).length, 1);
  assert.ok(!n.targetingState);
  assert.equal(
    executeAction(n, {
      type: "SELECT_EFFECT_TARGET",
      playerId: "player-1",
      targetId: removed,
    }).success,
    false,
  );
});
test("AI도 실제 판도라의 손패 가득 찬 피니셔 수령을 완료한다", () => {
  const s = setup();
  s.players[0].hand = Array.from({ length: 7 }, () => card());
  let n = complete(s);
  for (let i = 0; i < 6 && n.targetingState; i++) {
    const action = chooseBestAction(
      n,
      getLegalActions(n, "player-1"),
      "player-1",
      "EASY",
    );
    n = act(n, action);
  }
  assert.ok(!n.targetingState);
  assert.equal(finishers(n).length, 1);
});
test("판도라 선수의 등장 핀폴: 자기와 디 어쏘리티 아군만 +1/+1 한 번", () => {
  const s = setup(),
    ally = put(s, 0, 1, { ...body, id: "tagged-body", tags: ["디 어쏘리티"] }),
    plain = put(s, 0, 2),
    v = put(s, 1, 0, body, { currentHealth: 1 });
  s.cardPool!.push({ ...body, id: "tagged-body", tags: ["디 어쏘리티"] });
  const n = select(play(s, "판도라"), v.instanceId);
  assert.equal(n.players[0].board[0]?.currentAttack, d("판도라").attack! + 1);
  assert.equal(n.players[0].board[1]?.currentAttack, ally.currentAttack + 1);
  assert.equal(n.players[0].board[2]?.currentAttack, plain.currentAttack);
  assert.equal(championPreparationProgress(n.players[0].champion!).current, 1);
});
test("하녀 판도라 변신 후 같은 턴에 추가 공격이 가능한 현재 동작을 기록한다", () => {
  const s = setup(),
    maid = put(s, 0, 0, d("하녀 판도라")),
    v = put(s, 1, 0, body, {
      currentHealth: maid.currentAttack,
      currentAttack: 0,
    });
  const n = act(s, {
    type: "ATTACK",
    playerId: "player-1",
    attackerInstanceId: maid.instanceId,
    target: {
      type: "WRESTLER",
      playerId: "player-2",
      cardInstanceId: v.instanceId,
    },
  } as GameAction);
  assert.equal(n.players[0].board[0]?.definitionId, d("늑대인간 판도라").id);
  assert.equal(n.players[0].board[0]?.instanceId, maid.instanceId);
  // 추가 공격을 주는 카드 문구는 없음. 변신 공통 규칙의 의도 확인이 필요하다.
  assert.equal(n.players[0].board[0]?.attacksUsedThisTurn, 0);
  const second = getLegalActions(n, "player-1").find(a => a.type === "ATTACK" && a.attackerInstanceId === maid.instanceId);
  assert.ok(second, "변신 직후 같은 턴 추가 공격이 허용된다");
  const after = act(n, second);
  assert.equal(after.players[0].board[0]?.attacksUsedThisTurn, 1);
});
test("늑대인간: 턴 종료 선택 대상 리타이어·퇴장 효과 후 현재 공격력/남은 체력 흡수·회피 +1", () => {
  const death = {
      ...body,
      id: "death-body",
      abilities: [
        {
          trigger: "SELF_RETIRE" as const,
          effects: [{ type: "GAIN_GOLD" as const, amount: 2 }],
        },
      ],
    },
    s = setup();
  s.cardPool!.push(death);
  const wolf = put(s, 0, 0, d("늑대인간 판도라")),
    v = put(s, 0, 1, death, {
      currentAttack: 5,
      currentHealth: 2,
      maxHealth: 9,
    });
  let n = act(s, { type: "END_TURN", playerId: "player-1" });
  assert.ok(n.targetingState?.validTargetIds.includes(v.instanceId));
  assert.ok(!n.targetingState?.validTargetIds.includes(wolf.instanceId));
  n = select(n, v.instanceId);
  assert.equal(n.players[0].board[0]?.currentAttack, wolf.currentAttack + 5);
  assert.equal(n.players[0].board[0]?.maxHealth, wolf.maxHealth + 2);
  assert.equal(
    n.players[0].board[0]?.dodgeCharges,
    (wolf.dodgeCharges ?? 0) + 1,
  );
  assert.equal(retirements(n, v.instanceId).length, 1);
  assert.ok(!n.targetingState);
});
test("늑대인간 혼자라 흡수 대상이 없으면 공짜 능력치·회피를 얻지 않는다", () => {
  const s = setup(),
    wolf = put(s, 0, 0, d("늑대인간 판도라")),
    n = act(s, { type: "END_TURN", playerId: "player-1" });
  assert.ok(!n.targetingState);
  assert.equal(n.players[0].board[0]?.currentAttack, wolf.currentAttack);
  assert.equal(n.players[0].board[0]?.maxHealth, wolf.maxHealth);
  assert.equal(n.players[0].board[0]?.dodgeCharges, wolf.dodgeCharges);
});
for (const action of ["RETIRE", "DESTROY"] as const)
  test(
    "판도라 폭주가 직접 " +
      action +
      "시킨 선수의 공격력/최대 체력 절반을 한 번만 흡수",
    () => {
      const s = setup(),
        rampage = put(s, 0, 0, d("판도라(폭주)")),
        v = put(s, 1, 0, body, {
          currentAttack: 5,
          currentHealth: 1,
          maxHealth: 9,
        });
      const n =
        action === "RETIRE"
          ? act(s, {
              type: "ATTACK",
              playerId: "player-1",
              attackerInstanceId: rampage.instanceId,
              target: {
                type: "WRESTLER",
                playerId: "player-2",
                cardInstanceId: v.instanceId,
              },
            } as GameAction)
          : hit(s, rampage, v, "DESTROY");
      assert.equal(
        n.players[0].board[0]?.currentAttack,
        rampage.currentAttack + 2,
      );
      assert.equal(n.players[0].board[0]?.maxHealth, rampage.maxHealth + 4);
    },
  );
test("다른 카드의 처치는 흡수하지 않고 챔피언 토큰 폭주의 침묵 면역은 유지된다", () => {
  const s = setup(),
    r = put(s, 0, 0, d("판도라(폭주)")),
    other = put(s, 0, 1),
    v = put(s, 1, 0, body, { currentHealth: 1 });
  let n = hit(s, other, v, "DAMAGE");
  assert.equal(n.players[0].board[0]?.currentAttack, r.currentAttack);
  n = silenceCard(s, r.instanceId);
  assert.equal(n.players[0].board[0]?.isSilenced, false);
  n = hit(n, n.players[0].board[0]!, v, "DESTROY");
  assert.equal(n.players[0].board[0]?.currentAttack, r.currentAttack + 1);
});
for (const publicOnly of [false, true])
  test(
    (publicOnly ? "일반 공개 AI 목록" : "관리자 전체 목록") +
      "에서 대폭주는 파괴·소환·챔피언 변경을 모두 처리한다",
    () => {
      const s = setup(PANDORA, publicOnly),
        v = put(s, 1, 0, body, {
          currentAttack: 7,
          currentHealth: 3,
          maxHealth: 9,
        });
      let n = select(play(s, "대폭주"), v.instanceId);
      assert.equal(n.players[1].board[0], null);
      const summoned = n.players[0].board.find(
        (c) => c?.definitionId === d("판도라(폭주)").id,
      );
      assert.ok(summoned);
      assert.equal(summoned.currentAttack, d("판도라(폭주)").attack! + 3);
      assert.equal(summoned.maxHealth, d("판도라(폭주)").health! + 1);
      assert.equal(n.players[0].champion?.id, RAMPAGE);
      assert.equal(n.players[0].health, 10);
      assert.equal(n.players[0].currentGold, 7);
      assert.equal(
        n.events.filter(
          (e) =>
            e.type === "CARD_DESTROYED" && e.cardInstanceId === v.instanceId,
        ).length,
        1,
      );
      assert.equal(
        n.events.filter((e) => e.type === "CHAMPION_CHANGED").length,
        1,
      );
      assert.ok(!n.targetingState);
    },
  );


test("대폭주: 적 필드가 비어 있으면 사용 거부·골드와 손패 유지", () => {
  const s = setup(), c = card(d("대폭주"));
  s.players[0].hand.push(c);
  const r = executeAction(s, {type:"PLAY_TECHNIQUE",playerId:"player-1",cardInstanceId:c.instanceId});
  assert.equal(r.success,false);
  assert.equal(r.state.players[0].currentGold,10);
  assert.ok(r.state.players[0].hand.some(v=>v.instanceId===c.instanceId));
});

test("대폭주: 아군 필드가 가득 차도 상대 파괴·챔피언 변경, 소환은 생략", () => {
  const s = setup();
  for(let i=0;i<4;i++)put(s,0,i);
  const victim=put(s,1,0);
  const n=select(play(s,"대폭주"),victim.instanceId);
  assert.equal(n.players[1].board[0],null);
  assert.equal(n.players[0].champion?.id,RAMPAGE);
  assert.ok(n.players[0].board.every(c=>c?.definitionId===body.id));
  assert.equal(n.players[0].currentGold,7);
});

test("AI가 대폭주의 대상 선택을 마치고 뒤따르는 폭주 능력도 사용할 수 있다", () => {
  const s=setup();put(s,1,0,body,{currentHealth:3});
  let n=play(s,"대폭주");
  const action=chooseBestAction(n,getLegalActions(n,"player-1"),"player-1","EASY");
  assert.equal(action.type,"SELECT_EFFECT_TARGET");
  n=act(n,action);
  assert.ok(!n.targetingState);
  assert.equal(n.players[0].champion?.id,RAMPAGE);
  const victim=put(n,1,0,body,{currentHealth:2});
  n=ability(n,victim.instanceId);
  assert.equal(n.players[0].health,12);
  assert.equal(n.players[1].board[0],null);
});

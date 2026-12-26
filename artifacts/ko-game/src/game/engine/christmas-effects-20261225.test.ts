import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import {
  CHRISTMAS_CARD_IDS as ids,
  CHRISTMAS_TEXTS,
} from "../cards/reviewed-admin-content-20261225";
import type { CardDefinition } from "../cards/types";
import { generateCardInstance } from "../cards/generation";
import { executeAction } from "../actions/engine-actions";
import {
  applyEffect,
  resolveRegisteredRuleListeners,
} from "../effects/effect-engine";
import type { CardEffect } from "../effects/types";
import { createInitialGameState } from "./create-initial-game-state";
import { giftOptions, GIFT_WEIGHTS } from "./christmas-effects";
import { beginEffectRoll, weightedIndex } from "../random/effect-roll";
const raw = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/christmas-cards-20261225.json", import.meta.url),
    "utf8",
  ),
).cards as PublishedCardRecord[];
const defs = raw.map(cardRecordToDefinition);
const plain: CardDefinition = {
  id: "christmas-plain",
  name: "검사 선수",
  cardType: "WRESTLER",
  rarity: "NORMAL",
  cost: 3,
  attack: 2,
  health: 10,
  rulesText: "",
  keywords: [],
  abilities: [],
  status: "PUBLISHED",
};
const legendary: CardDefinition = {
  ...plain,
  id: "christmas-legendary",
  rarity: "LEGENDARY",
};
const hiddenToken: CardDefinition = {
  ...plain,
  id: "christmas-hidden-token",
  rarity: "CHAMPION",
  status: "DRAFT",
  isToken: true,
  isChampionToken: true,
};
const disabledLegend: CardDefinition = {
  ...legendary,
  id: "christmas-disabled",
  status: "DISABLED",
};
function setup(seed = 1) {
  const s = createInitialGameState(
    undefined,
    [...defs, plain, legendary, hiddenToken, disabledLegend],
    undefined,
    undefined,
    { randomSeed: seed, gameId: "christmas-test" },
  );
  Object.assign(s, {
    status: "IN_PROGRESS",
    activePlayerId: "player-1",
    turn: 5,
    events: [],
    openingMulligan: undefined,
  });
  for (const p of s.players) {
    Object.assign(p, {
      board: [null, null, null, null],
      hand: [],
      deck: [],
      graveyard: [],
      removedFromGame: [],
      health: 50,
      maxHealth: 100,
      currentGold: 30,
    });
    if (p.champion) p.champion.quest = null;
  }
  return s;
}
const definition = (id: string) => defs.find((d) => d.id === id)!;
function put(
  s: ReturnType<typeof setup>,
  owner: number,
  slot: number,
  id = plain.id,
) {
  const c = {
    ...generateCardInstance(defs.find((d) => d.id === id) ?? plain, {
      instanceId: `${owner}:${slot}`,
    }),
    boardSlot: slot as 0 | 1 | 2 | 3,
    enteredThisTurn: false,
  };
  s.players[owner].board[slot] = c;
  return c;
}
function play(s: ReturnType<typeof setup>, id: string) {
  const d = definition(id),
    card = generateCardInstance(d, { instanceId: "played" });
  s.players[0].hand.push(card);
  const result = executeAction(
    s,
    d.cardType === "TECHNIQUE"
      ? {
          type: "PLAY_TECHNIQUE",
          playerId: "player-1",
          cardInstanceId: card.instanceId,
        }
      : {
          type: "PLAY_WRESTLER",
          playerId: "player-1",
          cardInstanceId: card.instanceId,
          boardSlot: 0,
        },
  );
  assert.ok(result.success, result.message);
  return result.state;
}
const chance = (percent: number): CardEffect => ({
  type: "STRUCTURED",
  action: "BUFF",
  values: {
    balance: {
      operation: "CHANCE_EFFECTS",
      percent,
      effects: [
        {
          type: "STRUCTURED",
          action: "BUFF",
          target: { zone: "BOARD", owner: "SELF", selection: "SELF", count: 1 },
          values: { attack: 1 },
        },
      ],
    },
  },
});

test("최신 크리스마스 여섯 장의 글을 정확히 연결하고 별도 관리자 설정은 보존한다", () => {
  assert.equal(raw.length, 6);
  for (const card of raw) {
    assert.equal(card.text, CHRISTMAS_TEXTS[card.id]);
    const d = cardRecordToDefinition(card);
    assert.equal(d.abilities.length, card.id === ids.coal ? 0 : 1);
    assert.equal(d.status, "DISABLED");
  }
  const custom = cardRecordToDefinition({
    ...raw.find((c) => c.id === ids.tree)!,
    effectId: "STRUCTURED_EFFECTS_V1",
    effectConfig: {
      effects: [
        { trigger: "ACTIVE", action: "ADD_GOLD", values: { amount: 9 } },
      ],
    },
  });
  assert.equal(custom.abilities[0].effects[0].type, "STRUCTURED");
  assert.equal(
    (
      custom.abilities[0].effects[0] as Extract<
        CardEffect,
        { type: "STRUCTURED" }
      >
    ).action,
    "ADD_GOLD",
  );
});
test("루돌프 판도라는 상대 처치 한 번에 강화와 선물 한 장을 얻는다", () => {
  const s = setup(),
    attacker = put(s, 0, 0, ids.rudolph),
    victim = put(s, 1, 0);
  victim.currentHealth = 1;
  victim.currentAttack = 0;
  const r = executeAction(s, {
    type: "ATTACK",
    playerId: "player-1",
    attackerInstanceId: attacker.instanceId,
    target: {
      type: "WRESTLER",
      playerId: "player-2",
      cardInstanceId: victim.instanceId,
    },
  });
  assert.ok(r.success, r.message);
  assert.equal(
    r.state.players[0].board[0]?.currentAttack,
    attacker.currentAttack + 1,
  );
  assert.equal(r.state.players[0].board[0]?.maxHealth, attacker.maxHealth + 1);
  assert.equal(
    r.state.players[0].hand.filter((c) => c.definitionId === ids.gift).length,
    1,
  );
});
test("산타 로지양은 양쪽 기존 손패를 각각의 덱에 돌려놓고 선물 다섯 장씩 준다", () => {
  const s = setup();
  for (let p = 0; p < 2; p++)
    s.players[p].hand = [
      generateCardInstance(plain, { instanceId: "old-" + p }),
    ];
  const n = play(s, ids.santa);
  for (let p = 0; p < 2; p++) {
    assert.equal(n.players[p].hand.length, 5);
    assert.ok(n.players[p].hand.every((c) => c.definitionId === ids.gift));
    assert.equal(
      n.players[p].deck.filter((c) => c.instanceId === "old-" + p).length,
      1,
    );
  }
  assert.equal(n.targetingState, undefined);
});
test("크리스마스 트리의 선물 세 장은 비용 0이고, 석탄은 비용만 내고 소멸한다", () => {
  const n = play(setup(), ids.tree);
  assert.equal(n.players[0].hand.length, 3);
  assert.ok(
    n.players[0].hand.every(
      (c) => c.definitionId === ids.gift && c.currentCost === 0,
    ),
  );
  assert.ok(
    ![...n.players[0].hand, ...n.players[0].deck].some(
      (c) => c.definitionId === ids.tree,
    ),
  );
  assert.equal(n.players[0].graveyard.length, 0);
  const s = setup(),
    gold = s.players[0].currentGold;
  const c = play(s, ids.coal);
  assert.equal(c.players[0].currentGold, gold - 1);
  assert.equal(c.players[0].health, 50);
  assert.equal(c.players[0].hand.length, 0);
  assert.equal(c.players[0].graveyard.length, 0);
  assert.ok(
    ![...c.players[0].hand, ...c.players[0].deck].some(
      (c) => c.definitionId === ids.coal,
    ),
  );
});
test("확률 경계 0%·100%와 실패 판정 번호 및 복구 후 재현성을 확인한다", () => {
  const s = setup(),
    source = put(s, 0, 0);
  const fail = applyEffect(s, "player-1", source, chance(0));
  assert.equal(fail.players[0].board[0]?.currentAttack, source.currentAttack);
  assert.equal(fail.randomEffectSequence, 1);
  assert.equal(fail.events.length, s.events.length);
  const success = applyEffect(fail, "player-1", source, chance(100));
  assert.equal(
    success.players[0].board[0]?.currentAttack,
    source.currentAttack + 1,
  );
  assert.equal(success.randomEffectSequence, 2);
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(applyEffect(fail, "player-1", source, chance(33))),
    ),
    JSON.parse(
      JSON.stringify(
        applyEffect(
          JSON.parse(JSON.stringify(fail)),
          "player-1",
          source,
          chance(33),
        ),
      ),
    ),
  );
  assert.equal(s.randomEffectSequence, undefined);
});
test("등급별 가중치의 경계를 정확히 적용한다", () => {
  for (const [v, expected] of [
    [0, 0],
    [0.199999, 0],
    [0.2, 1],
    [0.699999, 1],
    [0.7, 2],
    [0.949999, 2],
    [0.95, 3],
    [0.999999, 3],
  ])
    assert.equal(
      weightedIndex(GIFT_WEIGHTS, () => v),
      expected,
    );
});
test("빈 필드·손패에서는 같은 등급 안의 유효한 효과만 남긴다", () => {
  const s = setup(),
    source = generateCardInstance(definition(ids.gift), { instanceId: "gift" });
  const options = giftOptions(s, "player-1", source);
  assert.deepEqual(
    options[0].map((c) => c.id),
    ["coal-champion"],
  );
  assert.deepEqual(
    options[1].map((c) => c.id),
    ["normal-heal"],
  );
  assert.ok(!options[2].some((c) => c.id === "advanced-damage"));
  assert.deepEqual(
    options[3][0].pool?.map((d) => d.id).sort(),
    [legendary.id, hiddenToken.id].sort(),
  );
});
test("선물의 모든 등급·세부 효과가 발동하고 선택한 등급과 유효 대상이 보존된다", () => {
  const reached = new Set<string>();
  const counts = [0, 0, 0, 0];
  for (let seed = 0; seed < 900; seed++) {
    const s = setup(seed);
    put(s, 0, 0);
    put(s, 1, 0);
    s.players[0].hand = [generateCardInstance(plain, { instanceId: "hand" })];
    s.players[0].deck = [generateCardInstance(plain, { instanceId: "draw" })];
    const source = generateCardInstance(definition(ids.gift), {
      instanceId: "played",
    });
    const roll = beginEffectRoll(s, source, "gift"),
      category = weightedIndex(GIFT_WEIGHTS, roll.random);
    counts[category]++;
    const n = applyEffect(
      s,
      "player-1",
      source,
      definition(ids.gift).abilities[0].effects[0],
    );
    assert.equal(n.randomEffectSequence, 1);
    assert.equal(n.targetingState, undefined);
    // 실제 수치 변화와 생성 결과로 각 분기의 동작도 확인한다.
    let result = "";
    const p = n.players[0];
    if (p.health === 48) result = "coal-champion";
    else if (p.board[0]?.currentHealth === 8) result = "coal-wrestler";
    else if (p.hand.some((c) => c.instanceId === "hand" && c.currentCost === 4))
      result = "coal-cost";
    else if (p.health === 54) result = "normal-heal";
    else if (p.hand.some((c) => c.instanceId === "draw" && c.currentCost === 2))
      result = "normal-draw";
    else if (p.board[0]?.currentAttack === 4) result = "normal-board";
    else if (
      p.hand.some((c) => c.instanceId === "hand" && c.currentAttack === 4)
    )
      result = "normal-hand";
    else if (p.nextTurnGoldBonus === 2) result = "advanced-gold";
    else if (n.players[1].board[0]?.currentHealth === 6)
      result = "advanced-damage";
    else if (p.hand.some((c) => c.isGenerated)) {
      const generated = p.hand.find((c) => c.isGenerated)!;
      assert.equal(generated.currentCost, Math.max(0, 3 - 2));
      assert.notEqual(generated.definitionId, disabledLegend.id);
      result =
        generated.definitionId === plain.id
          ? "advanced-generate"
          : "generated-rare";
    }
    assert.ok(result, "어느 효과도 적용되지 않음: " + seed);
    assert.ok(
      giftOptions(roll.state, "player-1", source)[category].some(
        (option) =>
          option.id === result || (option.pool && result === "generated-rare"),
      ),
      "선택한 등급 유지: " + category + " " + result,
    );
    reached.add(result);
  }
  for (let i = 0; i < 4; i++)
    assert.ok(
      Math.abs(counts[i] / 900 - GIFT_WEIGHTS[i] / 100) < 0.05,
      "등급 분포: " + counts,
    );
  for (const name of [
    "coal-champion",
    "coal-wrestler",
    "coal-cost",
    "normal-heal",
    "normal-draw",
    "normal-board",
    "normal-hand",
    "advanced-generate",
    "advanced-gold",
    "advanced-damage",
    "generated-rare",
  ])
    assert.ok(reached.has(name), name);
});
test("산타 퍼플레인은 양 종류의 아군·자신 피격마다 한 번만 판정하고 상대 피격·방어에는 반응하지 않는다", () => {
  for (const target of ["champion", "self", "ally"]) {
    let s = play(setup(31), ids.purple);
    const ally = put(s, 0, 1),
      enemy = put(s, 1, 0);
    const source = s.players[0].board[0]!;
    const hit: CardEffect = {
      type: "STRUCTURED",
      action: "DAMAGE",
      target:
        target === "champion"
          ? { zone: "PLAYER", owner: "ENEMY", selection: "SELF", count: 1 }
          : {
              zone: "BOARD",
              owner: "ENEMY",
              selection: "SAME_TARGET",
              count: 1,
            },
      values: { amount: 1 },
    };
    s = applyEffect(
      s,
      "player-2",
      enemy,
      hit,
      target === "champion"
        ? undefined
        : [target === "self" ? source.instanceId : ally.instanceId],
    );
    assert.equal(s.randomEffectSequence, 1, target);
    const before = s.randomEffectSequence;
    const dupe = resolveRegisteredRuleListeners(
      JSON.parse(JSON.stringify(s)),
      "DAMAGE_TAKEN",
      "player-1",
      target === "champion"
        ? undefined
        : target === "self"
          ? source.instanceId
          : ally.instanceId,
      "WRESTLER",
    );
    assert.equal(dupe.randomEffectSequence, before, "중복 이벤트 재판정 방지");
    const damageEnemy = applyEffect(
      s,
      "player-1",
      source,
      {
        ...hit,
        target: {
          zone: "BOARD",
          owner: "ENEMY",
          selection: "SAME_TARGET",
          count: 1,
        },
      },
      [enemy.instanceId],
    );
    assert.equal(damageEnemy.randomEffectSequence, before);
  }
  const s = play(setup(), ids.purple),
    enemy = put(s, 1, 0),
    ally = put(s, 0, 1);
  ally.keywords = ["IMMUNE"];
  const n = applyEffect(
    s,
    "player-2",
    enemy,
    {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: {
        zone: "BOARD",
        owner: "ENEMY",
        selection: "SAME_TARGET",
        count: 1,
      },
      values: { amount: 1 },
    },
    [ally.instanceId],
  );
  assert.equal(n.randomEffectSequence, undefined);
});
test("33% 성공·실패 모두 나타나고 석탄은 상대 손패에만 생성되며 침묵하면 중단된다", () => {
  let success = 0;
  for (let seed = 0; seed < 300; seed++) {
    const s = play(setup(seed), ids.purple),
      enemy = put(s, 1, 0);
    const n = applyEffect(s, "player-2", enemy, {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: { zone: "PLAYER", owner: "ENEMY", selection: "SELF", count: 1 },
      values: { amount: 1 },
    });
    assert.equal(n.randomEffectSequence, 1);
    assert.equal(n.players[0].hand.length, 0);
    const coal = n.players[1].hand.filter((c) => c.definitionId === ids.coal);
    assert.ok(coal.length <= 1);
    success += coal.length;
    if (coal.length) {
      const event = n.events.find((e) => e.type === "CARD_GENERATED");
      assert.equal(event?.source?.type, "CARD");
    }
  }
  assert.ok(success > 70 && success < 130, "33% 분포 범위: " + success);
  let s = play(setup(), ids.purple);
  const enemy = put(s, 1, 0),
    purple = s.players[0].board[0]!;
  s = applyEffect(
    s,
    "player-2",
    enemy,
    {
      type: "STRUCTURED",
      action: "SILENCE",
      target: {
        zone: "BOARD",
        owner: "ENEMY",
        selection: "SAME_TARGET",
        count: 1,
      },
    },
    [purple.instanceId],
  );
  const n = applyEffect(s, "player-2", enemy, {
    type: "STRUCTURED",
    action: "DAMAGE",
    target: { zone: "PLAYER", owner: "ENEMY", selection: "SELF", count: 1 },
    values: { amount: 1 },
  });
  assert.equal(n.randomEffectSequence, undefined);
});

test("퍼플레인을 손패로 반환한 뒤 다시 내도 이전 필드의 반응이 중첩되지 않는다", () => {
  let s = play(setup(7), ids.purple);
  const source = s.players[0].board[0]!;
  s = applyEffect(s, "player-1", source, {
    type: "STRUCTURED",
    action: "MOVE_TO_HAND",
    target: { zone: "BOARD", owner: "SELF", selection: "SELF", count: 1 },
  });
  const replay = executeAction(s, {
    type: "PLAY_WRESTLER",
    playerId: "player-1",
    cardInstanceId: source.instanceId,
    boardSlot: 0,
  });
  assert.ok(replay.success, replay.message);
  s = replay.state;
  const enemy = put(s, 1, 0);
  const n = applyEffect(s, "player-2", enemy, {
    type: "STRUCTURED",
    action: "DAMAGE",
    target: { zone: "PLAYER", owner: "ENEMY", selection: "SELF", count: 1 },
    values: { amount: 1 },
  });
  assert.equal(n.randomEffectSequence, 1, "이번 필드 체류의 반응만 한 번 추첨");
});
test("선물 생성 중 손패 초과 선택을 마쳐도 선물을 중복 생성하지 않는다", () => {
  const s = setup();
  s.players[0].hand = Array.from({ length: 6 }, (_, i) =>
    generateCardInstance(plain, { instanceId: "full-" + i }),
  );
  let n = play(s, ids.tree),
    steps = 0;
  while (n.targetingState?.active) {
    assert.ok(steps++ < 5);
    const pending = n.targetingState;
    assert.ok(pending.handAddition);
    const r = executeAction(n, {
      type: "SELECT_EFFECT_TARGET",
      playerId: pending.playerId!,
      targetId: pending.validTargetIds[0],
    });
    assert.ok(r.success, r.message);
    n = r.state;
  }
  assert.equal(n.players[0].hand.length, 7);
  assert.equal(
    n.players[0].hand.filter((c) => c.definitionId === ids.gift).length,
    3,
  );
  assert.equal(
    n.events.filter(
      (e) => e.type === "CARD_GENERATED" && e.cardDefinitionId === ids.gift,
    ).length,
    3,
  );
});

test('선물 주문은 실제 사용 한 번에만 추첨하고 같은 행동을 다시 보내도 비용·효과가 반복되지 않는다',()=>{
 const s=setup(77),gold=s.players[0].currentGold;
 const n=play(s,ids.gift);assert.equal(n.randomEffectSequence,1);assert.equal(n.players[0].currentGold,gold-1);assert.equal(n.players[0].graveyard.length,0);
 const again=executeAction(n,{type:'PLAY_TECHNIQUE',playerId:'player-1',cardInstanceId:'played'});assert.equal(again.success,false);assert.equal(again.state.randomEffectSequence,1);assert.deepEqual(again.state,n);
});
test('광역 데미지는 데미지를 실제 받은 아군별로 한 번씩 판정한다',()=>{
 let s=play(setup(19),ids.purple);put(s,0,1);put(s,0,2);const enemy=put(s,1,0);
 const n=applyEffect(s,'player-2',enemy,{type:'STRUCTURED',action:'DAMAGE',target:{zone:'CHARACTER',owner:'ENEMY',selection:'ALL',count:8},values:{amount:1}});
 assert.equal(n.randomEffectSequence,4,'퍼플레인·아군 선수 둘·내 챔피언');
});

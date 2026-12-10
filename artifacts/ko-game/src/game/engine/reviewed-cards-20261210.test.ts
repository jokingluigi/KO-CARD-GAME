import { chooseBestAction } from "../actions/ai-evaluator";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import type { CardDefinition, CardInstance } from "../cards/types";
import {
  getActiveCardAbilities,
  getActiveCardKeywords,
} from "../cards/granted-text";
import { generateCardInstance } from "../cards/generation";
import { createInitialGameState } from "./create-initial-game-state";
import { executeAction, getLegalActions } from "../actions/engine-actions";
import {
  applyEffect,
  resolveTriggeredAbilities,
  resolvePendingEffects,
} from "../effects/effect-engine";
import { healNewCardAware } from "./new-card-rules";
import { silenceCard } from "./card-status";
import { enterField } from "./enter-field";
import { isVariableTargetSelection } from "../effects/target-selection";
const records = JSON.parse(
  readFileSync(
    new URL("../qa/fixtures/cards-2026-12-10-reviewed.json", import.meta.url),
    "utf8",
  ),
) as PublishedCardRecord[];
const definitions = records.map(cardRecordToDefinition);
const base: CardDefinition = {
  id: "qa-unit",
  name: "검증 선수",
  cardType: "WRESTLER",
  rarity: "NORMAL",
  cost: 2,
  attack: 2,
  health: 6,
  rulesText: "",
  keywords: [],
  abilities: [],
  tags: [],
};
const VALTERIUS = "258fd81b-bd7a-443e-9436-ef398f416b81";
const valterius: CardDefinition = {
  ...base,
  id: VALTERIUS,
  name: "아르겐튬 발테리우스",
  cost: 8,
};
const frozen: CardDefinition = {
  ...base,
  id: "f23e7cd4-eb5e-449d-98e8-4d958e0d803e",
  name: "얼어있는 도적왕",
  status: "DISABLED",
};
const byId = (id: string) => definitions.find((d) => d.id === id)!;
const named = (name: string) => {
  const d = definitions.find((d) => d.name === name);
  assert.ok(d, name);
  return d;
};
const pUnit = () => byId("b8f73ffd-5baa-4821-8d87-9c9f0fdfc6f3");
const pSpell = () => byId("6754edbb-3139-46cb-9d7c-51c5c5591679");
function setup(extras: CardDefinition[] = []) {
  const s = createInitialGameState(undefined, [
    ...definitions,
    base,
    valterius,
    frozen,
    ...extras,
  ]);
  Object.assign(s, {
    status: "IN_PROGRESS",
    turn: 3,
    activePlayerId: "player-1",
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
      currentGold: 100,
      health: 100,
      maxHealth: 100,
    });
    if (p.champion) p.champion.quest = null;
  }
  return s;
}
type State = ReturnType<typeof setup>;
let serial = 0;
function card(d: CardDefinition, id = "unit-" + ++serial) {
  return generateCardInstance(d, { instanceId: id });
}
function put(
  s: State,
  d: CardDefinition,
  owner = 0,
  slot = 0,
  patch: Partial<CardInstance> = {},
) {
  const c = {
    ...card(d),
    boardSlot: slot as 0 | 1 | 2 | 3,
    enteredThisTurn: false,
    ...patch,
  };
  s.players[owner].board[slot] = c;
  return c;
}
function play(s: State, d: CardDefinition, slot = 0) {
  const c = card(d, "caster");
  s.players[0].hand.push(c);
  const r = executeAction(s, {
    type: d.cardType === "TECHNIQUE" ? "PLAY_TECHNIQUE" : "PLAY_WRESTLER",
    playerId: "player-1",
    cardInstanceId: c.instanceId,
    ...(d.cardType === "WRESTLER" ? { boardSlot: slot as 0 | 1 | 2 | 3 } : {}),
  } as Parameters<typeof executeAction>[1]);
  assert.ok(r.success, JSON.stringify(r));
  return r.state;
}
function choose(s: State, id: string) {
  const r = executeAction(JSON.parse(JSON.stringify(s)), {
    type: "SELECT_EFFECT_TARGET",
    playerId: "player-1",
    targetId: id,
  });
  assert.ok(r.success, JSON.stringify(r));
  return r.state;
}
function trigger(
  s: State,
  id: string,
  kind: "TURN_END" | "TURN_START" | "SELF_RETIRE",
) {
  const c = s.players
    .flatMap((p) => p.board)
    .find((c) => c?.instanceId === id)!;
  return resolveTriggeredAbilities(s, "player-1", c, kind);
}
function effect(
  s: State,
  source: CardInstance,
  action: Extract<
    Parameters<typeof applyEffect>[3],
    { type: "STRUCTURED" }
  >["action"],
  target: Extract<
    Parameters<typeof applyEffect>[3],
    { type: "STRUCTURED" }
  >["target"],
  values?: Extract<
    Parameters<typeof applyEffect>[3],
    { type: "STRUCTURED" }
  >["values"],
  ids?: string[],
) {
  return applyEffect(
    s,
    "player-1",
    source,
    { type: "STRUCTURED", action, target, values },
    ids,
  );
}
const self = {
  zone: "BOARD" as const,
  owner: "SELF" as const,
  selection: "SELF" as const,
  count: 1,
};
const enemyChoice = {
  zone: "BOARD" as const,
  owner: "ENEMY" as const,
  selection: "PLAYER_CHOICE" as const,
  count: 1,
};

for (const record of records)
  test(
    "최신 글 연결·비활성 상태 보존: " + record.name + " " + record.id,
    () => {
      const d = cardRecordToDefinition(record);
      assert.ok(d.abilities.length);
      assert.equal(d.status, record.status);
      assert.equal(d.rulesText, record.text);
      assert.deepEqual(d.keywords, record.keywords);
    },
  );

test("포지션은 왼쪽 필드 양쪽 KO, 오른쪽은 자기 손패 KO 선수만 공격력을 올린다", () => {
  const ko = { ...base, id: "ko", tags: ["KO"] },
    spell = { ...ko, id: "ko-spell", cardType: "TECHNIQUE" as const };
  for (const slot of [0, 1, 2, 3]) {
    const s = setup([ko, spell]);
    put(s, ko, 0, slot === 0 ? 1 : 0);
    put(s, ko, 1, 0);
    s.players[0].hand = [card(ko, "hand-ko"), card(spell, "hand-spell")];
    s.players[1].hand = [card(ko, "enemy-hand")];
    const n = play(s, named("피 스타 세븐 & 만드릴쿤"), slot);
    assert.equal(n.players[1].board[0]?.currentAttack, slot < 2 ? 3 : 2);
    assert.equal(n.players[0].hand[0].currentAttack, slot < 2 ? 2 : 3);
    assert.equal(n.players[0].hand[1].currentAttack, 2);
    assert.equal(n.players[1].hand[0].currentAttack, 2);
  }
});

test("복제는 자신을 제외한 양쪽 최고 비용의 현재 글을 누적하고 각각 새 등장만 한 번 실행한다", () => {
  const gold = {
      ...base,
      id: "entry-gold",
      cost: 7,
      abilities: [
        {
          trigger: "ENTER_FIELD" as const,
          effects: [{ type: "GAIN_GOLD" as const, amount: 3 }],
        },
      ],
    },
    damage = {
      ...base,
      id: "entry-hit",
      cost: 8,
      abilities: [
        {
          trigger: "ENTER_FIELD" as const,
          effects: [{ type: "DAMAGE_OPPONENT_CHAMPION" as const, amount: 2 }],
        },
      ],
    };
  const s = setup([gold, damage]);
  put(s, gold, 0, 1);
  put(s, damage, 1, 0);
  const d = named("디 어쏘리티 조킹루이지"),
    n = play(s, d);
  assert.equal(n.players[0].currentGold, 100 - d.cost + 3);
  assert.equal(n.players[1].health, 98);
  assert.equal(n.players[0].board[0]?.grantedText?.abilities.length, 2);
  assert.equal(n.players[0].board[0]?.currentAttack, d.attack);
});
test("복제한 등장 대상 선택 도중 저장·복구해도 다음 복제와 기존 대사가 중복 실행되지 않는다", () => {
  const d = {
      ...base,
      id: "copy-choice",
      cost: 8,
      abilities: [
        {
          trigger: "ENTER_FIELD" as const,
          effects: [
            {
              type: "STRUCTURED" as const,
              action: "DAMAGE" as const,
              target: enemyChoice,
              values: { amount: 1 },
            },
          ],
        },
      ],
    },
    g = {
      ...base,
      id: "copy-gold",
      cost: 9,
      abilities: [
        {
          trigger: "ENTER_FIELD" as const,
          effects: [{ type: "GAIN_GOLD" as const, amount: 2 }],
        },
      ],
    };
  const s = setup([d, g]);
  put(s, d, 0, 1);
  const target = put(s, g, 1, 0);
  let n = play(s, named("디 어쏘리티 조킹루이지"));
  assert.ok(n.targetingState?.active);
  n = choose(n, target.instanceId);
  assert.equal(
    n.players[0].currentGold,
    100 - named("디 어쏘리티 조킹루이지").cost + 2,
  );
  assert.equal(n.players[1].board[0]?.currentHealth, 5);
  assert.ok(!n.targetingState);
});
test("복제 카드끼리 서로 복제해도 같은 경로의 순환만 멈추고 입력이 잠기지 않는다", () => {
  const s = setup(),
    d = named("디 어쏘리티 조킹루이지");
  put(s, d, 0, 1, { currentCost: 30 });
  const n = play(s, d);
  assert.ok(!n.targetingState);
  assert.ok(n.events.length < 100);
});
test("루나 카피캣은 자신보다 비싸더라도 다른 아군 중 최저 비용만 복제한다", () => {
  const g = {
      ...base,
      id: "lowest",
      cost: 7,
      abilities: [
        {
          trigger: "ENTER_FIELD" as const,
          effects: [{ type: "GAIN_GOLD" as const, amount: 2 }],
        },
      ],
    },
    s = setup([g]);
  put(s, g, 0, 1);
  const d = named("루나 MK. 카피캣"),
    n = play(s, d);
  assert.equal(n.players[0].currentGold, 100 - d.cost + 2);
});

test("카산드라는 선택한 아군만 치유를 주며 실제 회복마다 그 아군의 체력만 1 증가시킨다", () => {
  const s = setup(),
    ally = put(s, base, 0, 1, { currentHealth: 2 }),
    enemy = put(s, { ...base, tags: ["디 어쏘리티"] }, 1, 0);
  let n = play(s, named("카산드라"));
  assert.equal(n.players[1].board[0]?.maxHealth, 6);
  assert.ok(n.targetingState?.active);
  n = choose(n, ally.instanceId);
  assert.ok(getActiveCardKeywords(n.players[0].board[1]!).includes("REGEN"));
  assert.ok(!getActiveCardKeywords(n.players[1].board[0]!).includes("REGEN"));
  n = healNewCardAware(n, "player-1", 1, ally.instanceId);
  assert.equal(n.players[0].board[1]?.maxHealth, 7);
  assert.equal(n.players[0].board[1]?.currentHealth, 4);
  assert.equal(n.players[1].board[0]?.maxHealth, enemy.maxHealth);
  n.players[0].health = 95;
  n = healNewCardAware(n, "player-1", 1);
  assert.equal(n.players[0].maxHealth, 101);
  assert.equal(n.players[0].health, 97);
  n = healNewCardAware(n, "player-2", 1, enemy.instanceId);
  assert.equal(n.players[1].board[0]?.maxHealth, 6);
  n = silenceCard(n, n.players[0].board[0]!.instanceId);
  n = healNewCardAware(n, "player-1", 1, ally.instanceId);
  assert.equal(n.players[0].board[1]?.maxHealth, 7);
});
test("가득 찬 체력에 회복을 시도해도 카산드라가 무한 성장시키지 않는다", () => {
  const s = setup();
  put(s, named("카산드라"));
  const n = healNewCardAware(s, "player-1", 10);
  assert.equal(n.players[0].maxHealth, 100);
});

function valteriusZones(s: State) {
  const b = put(s, valterius, 0, 1),
    h = card(valterius, "val-hand"),
    d = card(valterius, "val-deck"),
    g = card(valterius, "val-grave");
  s.players[0].hand.push(h);
  s.players[0].deck.push(d);
  s.players[0].graveyard.push(g);
  return { b, h, d, g };
}
test("생명의 크리스탈은 치유와 발테리우스의 필드·손패·덱 체력 증가를 모두 적용한다", () => {
  const s = setup(),
    v = valteriusZones(s),
    target = put(s, base, 0, 2);
  let n = play(s, named("생명의 엔젤릭 크리스탈"));
  n = choose(n, target.instanceId);
  assert.ok(n.players[0].board[2]?.keywords.includes("REGEN"));
  for (const c of [
    n.players[0].board[1],
    n.players[0].hand[0],
    n.players[0].deck[0],
  ])
    assert.equal(c?.maxHealth, 8);
  assert.equal(
    n.players[0].graveyard.find((c) => c.instanceId === v.g.instanceId)
      ?.maxHealth,
    6,
  );
});
test("파괴의 크리스탈은 상대 파괴 후 모든 발테리우스에게 공격력 2를 준다", () => {
  const s = setup();
  valteriusZones(s);
  const e = put(s, base, 1, 0);
  let n = play(s, named("파괴의 엔젤릭 크리스탈"));
  n = choose(n, e.instanceId);
  assert.equal(n.players[1].board[0], null);
  for (const c of [
    n.players[0].board[1],
    n.players[0].hand[0],
    n.players[0].deck[0],
  ])
    assert.equal(c?.currentAttack, 4);
});
test("빛의 크리스탈은 선택한 묘지 선수를 되돌리고 발테리우스에게 회피를 준다", () => {
  const s = setup();
  const v = valteriusZones(s);
  let n = play(s, named("빛의 엔젤릭 크리스탈"));
  n = choose(n, v.g.instanceId);
  assert.ok(n.players[0].hand.some((c) => c.instanceId === v.g.instanceId));
  for (const c of [
    n.players[0].board[1],
    n.players[0].hand[0],
    n.players[0].deck[0],
  ])
    assert.ok(c?.dodgeAvailable);
});
test("시간의 크리스탈은 기절·도적왕 소환·어디에 있든 발테리우스 비용 감소를 실행한다", () => {
  const s = setup();
  valteriusZones(s);
  const e = put(s, base, 1, 0);
  let n = play(s, named("시간의 크리스탈"));
  n = choose(n, e.instanceId);
  assert.ok(n.players[1].board[0]?.isStunned);
  assert.ok(n.players[0].board.some((c) => c?.definitionId === frozen.id));
  for (const c of [
    n.players[0].board[1],
    n.players[0].hand[0],
    n.players[0].deck[0],
  ])
    assert.equal(c?.currentCost, 7);
});
test("어둠의 크리스탈은 실제 감소한 공격력만 넘기고 발테리우스에게 기습을 준다", () => {
  const s = setup();
  valteriusZones(s);
  const ally = put(s, base, 0, 2),
    e = put(s, base, 1, 0, { currentAttack: 1 });
  let n = play(s, named("어둠의 엔젤릭 크리스탈"));
  n = choose(n, e.instanceId);
  assert.equal(n.players[1].board[0]?.currentAttack, 0);
  assert.ok(n.targetingState?.validTargetIds.includes(ally.instanceId));
  n = choose(n, ally.instanceId);
  assert.equal(n.players[0].board[2]?.currentAttack, 3);
  for (const c of [
    n.players[0].board[1],
    n.players[0].hand[0],
    n.players[0].deck[0],
  ])
    assert.ok(getActiveCardKeywords(c!).includes("SURPRISE"));
});
test("공간의 크리스탈은 0장 확정·복구 후에도 진행하고 덱의 발테리우스를 뽑는다", () => {
  const s = setup();
  s.players[0].hand = [card(base, "kept")];
  s.players[0].deck = [card(base, "deck"), card(valterius, "val")];
  let n = play(s, named("공간의 엔질릭 크리스탈"));
  assert.ok(isVariableTargetSelection(n.targetingState));
  assert.ok(
    getLegalActions(n, "player-1").some(
      (a) =>
        a.type === "SELECT_EFFECT_TARGET" && a.targetId === "effect:confirm",
    ),
  );
  n = choose(n, "effect:confirm");
  assert.deepEqual(
    n.players[0].hand.map((c) => c.instanceId),
    ["kept", "val"],
  );
  assert.ok(!n.targetingState);
});
test("공간의 크리스탈은 선택 카드들을 섞어 같은 수를 뽑으며 카드를 복제하지 않는다", () => {
  const s = setup();
  s.players[0].hand = [card(base, "a"), card(base, "b")];
  s.players[0].deck = [card(base, "c"), card(base, "d"), card(valterius, "v")];
  let n = play(s, named("공간의 엔질릭 크리스탈"));
  n = choose(n, "a");
  n = choose(n, "b");
  assert.equal(n.players[0].hand.length, 2);
  n = choose(n, "effect:confirm");
  assert.ok(!n.targetingState);
  assert.ok(n.players[0].hand.some((c) => c.instanceId === "v"));
  const ids = [...n.players[0].hand, ...n.players[0].deck].map(
    (c) => c.instanceId,
  );
  assert.equal(ids.length, 5);
  assert.equal(new Set(ids).size, 5);
});

test("지휘관 예거는 제한된 태그·등급에서 생성하고 군주가 아군일 때 생성 카드만 강화한다", () => {
  const soldier = {
      ...base,
      id: "soldier",
      tags: ["솔져"],
      status: "PUBLISHED" as const,
    },
    legend = {
      ...base,
      id: "legend",
      rarity: "LEGENDARY" as const,
      tags: ["솔져"],
      status: "PUBLISHED" as const,
    },
    token = { ...soldier, id: "token", isToken: true },
    draft = { ...soldier, id: "draft", status: "DRAFT" as const },
    lord = { ...base, id: "lord", tags: ["군주"] };
  for (const own of [true, false]) {
    const s = setup([soldier, legend, token, draft, lord]);
    put(s, lord, own ? 0 : 1, 1);
    const n = play(s, named("지휘관 예거"));
    assert.equal(n.players[0].hand.length, 1);
    const made = n.players[0].hand[0];
    assert.equal(made.definitionId, soldier.id);
    assert.equal(made.currentCost, 1);
    assert.equal(made.currentAttack, own ? 3 : 2);
    assert.equal(made.maxHealth, own ? 7 : 6);
  }
});
test("지휘관 예거가 상대를 직접 리타이어시키면 자신과 태그 아군만 한 번 강화한다", () => {
  const allyDefinition = { ...base, id: "retire-mercenary", tags: ["용병"] },
    s = setup([allyDefinition]),
    d = named("지휘관 예거"),
    source = put(s, d),
    ally = put(s, allyDefinition, 0, 1),
    e = put(s, base, 1, 0, { currentHealth: 1 });
  const n = effect(s, source, "DAMAGE", enemyChoice, { amount: 1 }, [
    e.instanceId,
  ]);
  assert.equal(n.players[0].board[0]?.currentAttack, source.currentAttack + 1);
  assert.equal(n.players[0].board[1]?.currentAttack, ally.currentAttack + 1);
});

test("프로젝트 P 선수의 등장은 양쪽 필드·손패 실험체를 침묵시키고 +1/+1, 자신은 제외한다", () => {
  const experiment = {
    ...base,
    id: "experiment",
    tags: ["실험체"],
    keywords: ["DODGE" as const],
  };
  const s = setup([experiment]);
  put(s, experiment, 0, 1);
  put(s, experiment, 1, 0);
  s.players[0].hand = [card(experiment, "hand-exp")];
  s.players[1].hand = [card(experiment, "enemy-hand-exp")];
  const d = pUnit(),
    n = play(s, d);
  for (const c of [
    n.players[0].board[1],
    n.players[1].board[0],
    n.players[0].hand[0],
    n.players[1].hand[0],
  ]) {
    assert.ok(c?.isSilenced);
    assert.equal(c?.currentAttack, 3);
    assert.equal(c?.maxHealth, 7);
    assert.ok(!c?.keywords.includes("DODGE"));
  }
  assert.equal(n.players[0].board[0]?.currentAttack, d.attack);
});
test("프로젝트 P 주문은 전체 기절·침묵 후 폭주를 소환하며 소환 자체의 침묵도 작동한다", () => {
  const s = setup();
  put(s, base, 0, 1);
  put(s, base, 1, 0);
  const n = play(s, pSpell());
  assert.ok(
    n.players[0].board.some(
      (c) => c?.definitionId === named("프로젝트 P(폭주)").id,
    ),
  );
  for (const c of [n.players[0].board[1], n.players[1].board[0]]) {
    assert.ok(c?.isStunned);
    assert.ok(c?.isSilenced);
  }
});
test("폭주는 직접 효과로 소환해도 다른 선수들을 침묵시킨다", () => {
  const s = setup();
  put(s, base, 1, 0);
  const source = card(base),
    n = effect(s, source, "SUMMON", undefined, {
      definitionRef: { id: named("프로젝트 P(폭주)").id },
      count: 1,
    });
  assert.ok(n.players[1].board[0]?.isSilenced);
});
test("탈피는 아군 필드를 우선 흡수하며 실제 리타이어·퇴장 효과 후 남은 체력과 공격력을 얻는다", () => {
  const exp = {
      ...base,
      id: "exp-death",
      tags: ["실험체"],
      abilities: [
        {
          trigger: "SELF_RETIRE" as const,
          effects: [{ type: "GAIN_GOLD" as const, amount: 1 }],
        },
      ],
    },
    s = setup([exp]),
    d = named("프로젝트 P(탈피)"),
    source = put(s, d),
    v = put(s, exp, 0, 1, { currentHealth: 2 });
  s.players[0].hand = [card(exp, "hand-kept")];
  const enemy = put(s, exp, 1, 0);
  const n = trigger(s, source.instanceId, "TURN_END");
  assert.ok(!n.targetingState);
  assert.equal(n.players[0].board[1], null);
  assert.equal(
    n.players[0].board[0]?.currentAttack,
    source.currentAttack + v.currentAttack,
  );
  assert.equal(n.players[0].board[0]?.maxHealth, source.maxHealth + 2);
  assert.equal(n.players[0].currentGold, 101);
  assert.equal(
    n.players[0].board[0]?.dodgeCharges,
    (source.dodgeCharges ?? 0) + 1,
  );
  assert.ok(n.players[0].hand.some((c) => c.instanceId === "hand-kept"));
  assert.equal(n.players[1].board[0]?.instanceId, enemy.instanceId);
});
test("필드에 실험체가 없으면 탈피는 손패 실험체를 리타이어시키고 퇴장 효과를 발동한다", () => {
  const exp = {
      ...base,
      id: "hand-exp-death",
      tags: ["실험체"],
      abilities: [
        {
          trigger: "SELF_RETIRE" as const,
          effects: [{ type: "GAIN_GOLD" as const, amount: 2 }],
        },
      ],
    },
    s = setup([exp]),
    source = put(s, named("프로젝트 P(탈피)"));
  s.players[0].hand = [card(exp, "consume-hand"), card(base, "keep-hand")];
  const n = trigger(s, source.instanceId, "TURN_END");
  assert.deepEqual(
    n.players[0].hand.map((c) => c.instanceId),
    ["keep-hand"],
  );
  assert.equal(n.players[0].currentGold, 102);
  assert.ok(
    n.players[0].graveyard.some((c) => c.instanceId === "consume-hand"),
  );
  assert.equal(n.players[0].board[0]?.maxHealth, source.maxHealth + 6);
});
test("흡수 도중 퇴장 대상 선택을 JSON 복구해도 흡수 수치와 다음 대상이 한 번만 처리된다", () => {
  const exp = {
      ...base,
      id: "choice-exp",
      tags: ["실험체"],
      abilities: [
        {
          trigger: "SELF_RETIRE" as const,
          effects: [
            {
              type: "STRUCTURED" as const,
              action: "DAMAGE" as const,
              target: enemyChoice,
              values: { amount: 1 },
            },
          ],
        },
      ],
    },
    s = setup([exp]),
    source = put(s, named("프로젝트 P(탈피)"));
  put(s, exp, 0, 1, { currentHealth: 2 });
  put(s, exp, 0, 2, { currentHealth: 3 });
  const e = put(s, base, 1, 0);
  let n = trigger(s, source.instanceId, "TURN_END");
  assert.ok(n.targetingState?.active);
  n = choose(n, e.instanceId);
  assert.ok(n.targetingState?.active);
  n = choose(n, e.instanceId);
  assert.ok(!n.targetingState);
  assert.equal(n.players[0].board[0]?.maxHealth, source.maxHealth + 5);
  assert.equal(n.players[1].board[0]?.currentHealth, 4);
});
test("폭주는 양쪽 필드 실험체를 우선 흡수하고 없으면 손패 선수 하나만 흡수한다", () => {
  const exp = { ...base, id: "rampage-exp", tags: ["실험체"] },
    s = setup([exp]),
    source = put(s, named("프로젝트 P(폭주)"));
  put(s, exp, 0, 1, { currentHealth: 2 });
  put(s, exp, 1, 0, { currentHealth: 3 });
  s.players[0].hand = [card(base, "spare")];
  let n = trigger(s, source.instanceId, "TURN_END");
  assert.equal(n.players[0].board[0]?.maxHealth, source.maxHealth + 5);
  assert.equal(n.players[0].hand.length, 1);
  n = trigger(n, source.instanceId, "TURN_END");
  assert.equal(n.players[0].hand.length, 0);
  assert.equal(n.players[0].board[0]?.maxHealth, source.maxHealth + 11);
});
test("프로젝트 P 퇴장은 탈피를 소환하고 그 탈피에게 다른 실험체 하나를 흡수시킨다", () => {
  const exp = { ...base, id: "summon-exp", tags: ["실험체"] },
    s = setup([exp]),
    source = put(s, pUnit()),
    victim = put(s, exp, 0, 1, { currentHealth: 2 });
  const n = effect(s, source, "RETIRE", self);
  const recipient = n.players[0].board.find(
    (c) => c?.definitionId === named("프로젝트 P(탈피)").id,
  );
  assert.ok(recipient);
  assert.equal(recipient.maxHealth, named("프로젝트 P(탈피)").health! + 2);
  assert.ok(
    n.players[0].graveyard.some((c) => c.instanceId === victim.instanceId),
  );
});
test("폭주가 리타이어하면 자기 챔피언 99 데미지, 파괴라면 퇴장 효과는 따로 발동하지 않는다", () => {
  for (const action of ["RETIRE", "DESTROY"] as const) {
    const s = setup(),
      source = put(s, named("프로젝트 P(폭주)")),
      n = effect(s, source, action, self);
    assert.equal(n.players[0].health, action === "RETIRE" ? 1 : 100);
  }
});

test("복제한 카산드라의 회복 반응도 작동하고 침묵하면 복제 반응만 사라진다", () => {
  const s = setup(),
    c = put(s, named("카산드라"), 0, 1, { currentCost: 0 }),
    ally = put(s, base, 0, 2, { currentHealth: 1 });
  let n = play(s, named("루나 MK. 카피캣"));
  n = choose(n, ally.instanceId);
  n = healNewCardAware(n, "player-1", 1, ally.instanceId);
  assert.equal(n.players[0].board[2]?.maxHealth, 8);
  n = silenceCard(n, n.players[0].board[0]!.instanceId);
  n = healNewCardAware(n, "player-1", 1, ally.instanceId);
  assert.equal(n.players[0].board[2]?.maxHealth, 9);
  assert.ok(n.players[0].board[1]?.instanceId === c.instanceId);
});
test("퇴장 반응이 흡수자를 죽이면 다음 흡수는 실행하지 않는다", () => {
  const exp = {
      ...base,
      id: "lethal-experiment",
      tags: ["실험체"],
      abilities: [
        {
          trigger: "SELF_RETIRE" as const,
          effects: [
            {
              type: "STRUCTURED" as const,
              action: "RETIRE" as const,
              target: {
                zone: "BOARD" as const,
                owner: "SELF" as const,
                selection: "PLAYER_CHOICE" as const,
                count: 1,
              },
            },
          ],
        },
      ],
    },
    s = setup([exp]),
    source = put(s, named("프로젝트 P(탈피)"));
  put(s, exp, 0, 1);
  const last = put(
    s,
    { ...base, id: "remaining-experiment", tags: ["실험체"] },
    0,
    2,
  );
  let n = trigger(s, source.instanceId, "TURN_END");
  assert.ok(n.targetingState?.active);
  n = choose(n, source.instanceId);
  assert.equal(n.players[0].board[0], null);
  assert.equal(n.players[0].board[2]?.instanceId, last.instanceId);
  assert.ok(!n.targetingState);
});

test("AI도 공간의 크리스탈에서 선택을 되풀이하지 않고 확정까지 끝낸다", () => {
  const s = setup();
  s.players[0].hand = [card(base, "ai-a"), card(base, "ai-b")];
  s.players[0].deck = [card(base, "ai-c"), card(valterius, "ai-v")];
  let n = play(s, named("공간의 엔질릭 크리스탈"));
  for (let i = 0; i < 8 && n.targetingState?.active; i++) {
    const action = chooseBestAction(
      n,
      getLegalActions(n, "player-1"),
      "player-1",
      "EASY",
    );
    const result = executeAction(n, action);
    assert.ok(result.success);
    n = result.state;
  }
  assert.ok(!n.targetingState);
});

test("마개조 등으로 나중에 부여한 실험체 태그도 흡수 대상으로 인정한다", () => {
  const s = setup(),
    source = put(s, named("프로젝트 P(탈피)")),
    victim = put(s, base, 0, 1, { grantedTags: ["실험체"], currentHealth: 2 });
  const n = trigger(s, source.instanceId, "TURN_END");
  assert.equal(n.players[0].board[1], null);
  assert.equal(n.players[0].board[0]?.maxHealth, source.maxHealth + 2);
  assert.ok(
    n.players[0].graveyard.some((c) => c.instanceId === victim.instanceId),
  );
});
test("프로젝트 P의 침묵으로 실험체 부여 태그가 지워져도 같은 대상의 +1/+1은 실행한다", () => {
  const s = setup();
  put(s, base, 1, 0, { grantedTags: ["실험체"] });
  s.players[0].hand = [
    { ...card(base, "granted-hand"), grantedTags: ["실험체"] },
  ];
  const n = play(s, pUnit());
  for (const c of [n.players[1].board[0], n.players[0].hand[0]]) {
    assert.ok(c?.isSilenced);
    assert.equal(c?.currentAttack, 3);
    assert.equal(c?.maxHealth, 7);
    assert.ok(!c?.grantedTags?.length);
  }
});

test("양쪽 실험체 흡수는 턴 주인부터 왼쪽 칸 순서로 리타이어한다", () => {
  const exp = { ...base, id: "ordered-exp", tags: ["실험체"] },
    s = setup([exp]),
    source = put(s, named("프로젝트 P(폭주)"));
  s.activePlayerId = "player-2";
  const a = put(s, exp, 0, 1),
    b = put(s, exp, 1, 0),
    c = put(s, exp, 1, 1);
  const n = trigger(s, source.instanceId, "TURN_END");
  assert.deepEqual(
    n.events
      .filter((e) => e.type === "CARD_RETIRED")
      .map((e) => e.cardInstanceId),
    [b.instanceId, c.instanceId, a.instanceId],
  );
});
test("리타이어되지 않은 대상의 수치나 회피를 공짜로 흡수하지 않는다", () => {
  const exp = { ...base, id: "protected-exp", tags: ["실험체"] },
    s = setup([exp]),
    source = put(s, named("프로젝트 P(탈피)"));
  put(s, exp, 0, 1, { isTrainingDummy: true });
  const n = trigger(s, source.instanceId, "TURN_END");
  assert.equal(n.players[0].board[0]?.maxHealth, source.maxHealth);
  assert.equal(n.players[0].board[0]?.currentAttack, source.currentAttack);
  assert.equal(n.players[0].board[0]?.dodgeCharges, source.dodgeCharges);
  assert.ok(n.players[0].board[1]);
});

test('복제 설명에서 등장 즉시 발동 괄호를 빼도 같은 엔진 효과가 연결되고 새 등장만 한 번 실행한다',()=>{
 const donor={...base,id:'implicit-entry-gold',cost:8,abilities:[{trigger:'ENTER_FIELD' as const,effects:[{type:'GAIN_GOLD' as const,amount:3}]}]};
 for(const name of ['디 어쏘리티 조킹루이지','루나 MK. 카피캣']){
  const record=records.find(r=>r.name===name)!;
  const shorter={...record,text:record.text.replaceAll('(등장 효과일 경우 즉시 발동시킵니다.)','')};
  const definition=cardRecordToDefinition(shorter);assert.deepEqual(definition.abilities,named(name).abilities);
  const s=setup([donor,definition]);put(s,donor,0,1);const n=play(s,definition);assert.equal(n.players[0].currentGold,100-definition.cost+3);assert.ok(!n.targetingState);
 }
});
test('동일한 필드 복제 규칙의 새 카드도 안내 문장 없이 등장 효과가 발동한다',()=>{
 const record=records.find(r=>r.name==='루나 MK. 카피캣')!;
 const d=cardRecordToDefinition({...record,id:'new-copy-template',name:'검증 새 복제 카드',text:record.text.replaceAll('(등장 효과일 경우 즉시 발동시킵니다.)','').replace(/^등장:/,'출현:')});
 const donor={...base,id:'new-copy-entry',cost:9,abilities:[{trigger:'ENTER_FIELD' as const,effects:[{type:'GAIN_GOLD' as const,amount:2}]}]},s=setup([donor,d]);put(s,donor,0,1);const n=play(s,d);assert.equal(n.players[0].currentGold,100-d.cost+2);assert.equal(n.players[0].board[0]?.grantedText?.abilities.length,1);
});

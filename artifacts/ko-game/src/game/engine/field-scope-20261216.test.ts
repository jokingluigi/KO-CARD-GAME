import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cardRecordToDefinition,
  type PublishedCardRecord,
} from "../cards/published-cards";
import { generateCardInstance } from "../cards/generation";
import { createInitialGameState } from "./create-initial-game-state";
import {
  resolveTriggeredAbilities,
  applyEffect,
} from "../effects/effect-engine";
import { enterField } from "./enter-field";
import { destroyCard } from "./destroy-card";
import { executeAction } from "../actions/engine-actions";
import { madokawaIncomingBonus } from "./new-card-rules";
import type { CardDefinition, CardInstance } from "../cards/types";
import type { GameState } from "../types/game-state";
const records: PublishedCardRecord[] = JSON.parse(
    readFileSync(
      new URL("../qa/fixtures/field-scope-20261216.json", import.meta.url),
      "utf8",
    ),
  ),
  defs = records.map(cardRecordToDefinition);
const unit: CardDefinition = {
  id: "scope-unit",
  name: "범위 검증 선수",
  cardType: "WRESTLER",
  cost: 2,
  attack: 2,
  health: 8,
  keywords: [],
  abilities: [],
  rulesText: "",
  status: "PUBLISHED",
};
const def = (name: string) => {
  const d = defs.find((d) => d.name === name);
  assert.ok(d, name);
  return d;
};
function setup(name: string) {
  const d = def(name),
    s = createInitialGameState(undefined, [...defs, unit]);
  s.status = "IN_PROGRESS";
  s.activePlayerId = "player-1";
  s.turn = 5;
  for (const p of s.players) {
    p.currentGold = 10;
    p.health = p.maxHealth = 25;
    p.mulliganUsed = true;
    p.board = [null, null, null, null];
    p.hand = [];
    p.deck = [];
  }
  const source = {
    ...generateCardInstance(d, { instanceId: "source" }),
    boardSlot: 0 as const,
  };
  s.players[0].board[0] = source;
  return { s, source };
}
function add(
  s: GameState,
  owner = 0,
  slot = 1,
  id = "target",
  extra: Partial<CardDefinition> = {},
) {
  const d = { ...unit, id: "def-" + id, ...extra };
  s.cardPool!.push(d);
  const c = {
    ...generateCardInstance(d, { instanceId: id }),
    boardSlot: slot as 0 | 1 | 2 | 3,
  };
  s.players[owner].board[slot] = c;
  return c;
}
const hit = (
  s: GameState,
  source: CardInstance,
  card: CardInstance,
  amount = 1,
) =>
  applyEffect(
    s,
    "player-1",
    source,
    {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: {
        zone: "BOARD",
        owner: "ALL",
        selection: "SAME_TARGET",
        count: 1,
      },
      values: { amount, resolvedAutomaticTarget: true },
    },
    [card.instanceId],
  );
test("고양이 최신 원문과 두 종류의 예전 문구 모두 내 필드만 관찰한다", () => {
  const raw = records.find((c) => c.name === "고양이")!;
  const old = raw.text.replace("있을 때 내 필드", "있을 때 필드");
  for (const text of [
    raw.text,
    old,
    old.replace("내 필드에 있을 때", "아군 필드에 있을 때"),
  ]) {
    const d = cardRecordToDefinition({
      ...raw,
      text,
      effectConfig: { ...raw.effectConfig, effectText: old },
    });
    assert.equal(
      d.abilities.filter((a) => a.trigger === "CARD_ENTERED").length,
      1,
    );
    assert.ok(
      d.abilities.every((a) => !("eventOwner" in a) || a.eventOwner === "SELF"),
    );
  }
});
test("고양이 범위는 플레이어 번호가 아니라 카드 소유자를 기준으로 한다", () => {
  for (const catOwner of [0, 1])
    for (const enteringOwner of [0, 1]) {
      const { s, source } = setup("고양이");
      s.players[0].board[0] = null;
      s.players[catOwner].board[0] = source;
      const mafia = { ...unit, id: "mafia", tags: ["마피아"] };
      s.cardPool!.push(mafia);
      const slot = enteringOwner === catOwner ? 1 : 0;
      const next = enterField(
        s,
        s.players[enteringOwner].id,
        generateCardInstance(mafia, { instanceId: "arriving" }),
        slot,
        { type: "SYSTEM" },
        undefined,
        "SUMMON",
      );
      assert.equal(
        next.players[enteringOwner].board[slot]?.currentAttack,
        catOwner === enteringOwner ? 3 : 2,
      );
    }
});
test("나토마토 에스페란사의 빌런 공격 보상은 현재 양쪽 히어로를 강화한다", () => {
  const { s, source } = setup("나토마토(에스페란사)");
  const ally = add(s, 0, 1, "ally", { tags: ["히어로"] }),
    enemy = add(s, 1, 0, "enemy", { tags: ["히어로"] }),
    villain = add(s, 1, 1, "villain", { tags: ["빌런"] });
  const next = resolveTriggeredAbilities(
    s,
    "player-1",
    source,
    "BEFORE_ATTACK",
    { chosenTargetInstanceIds: [villain.instanceId] },
  );
  assert.equal(next.players[0].board[1]?.currentAttack, ally.currentAttack + 1);
  assert.equal(
    next.players[1].board[0]?.currentAttack,
    enemy.currentAttack + 1,
  );
  assert.equal(next.players[1].board[1]?.currentAttack, villain.currentAttack);
});
test("피 스타 세븐 만드릴쿤 L은 양쪽 필드, R은 내 손패만 강화한다", () => {
  for (const slot of [0, 2] as const) {
    const { s, source } = setup("피 스타 세븐 & 만드릴쿤");
    s.players[0].board[0] = null;
    s.players[0].board[slot] = { ...source, boardSlot: slot };
    const live = s.players[0].board[slot]!;
    add(s, 0, 1, "ally", { tags: ["KO"] });
    add(s, 1, 0, "enemy", { tags: ["KO"] });
    const ko = { ...unit, id: "ko-hand", tags: ["KO"] };
    s.cardPool!.push(ko);
    for (const p of s.players)
      p.hand = [generateCardInstance(ko, { instanceId: p.id + "h" })];
    const next = resolveTriggeredAbilities(s, "player-1", live, "POSITION", {
      boardSlot: slot,
    });
    assert.equal(next.players[0].board[1]?.currentAttack, slot === 0 ? 3 : 2);
    assert.equal(next.players[1].board[0]?.currentAttack, slot === 0 ? 3 : 2);
    assert.equal(next.players[0].hand[0].currentAttack, slot === 2 ? 3 : 2);
    assert.equal(next.players[1].hand[0].currentAttack, 2);
  }
});
test("헬뻑은 현재 양쪽 진입 선수에게 각각 데미지 1을 준다", () => {
  for (const owner of [0, 1]) {
    const { s } = setup("헬뻑");
    const slot = owner === 0 ? 1 : 0;
    const next = enterField(
      s,
      s.players[owner].id,
      generateCardInstance(unit, { instanceId: "new" }),
      slot,
      { type: "SYSTEM" },
      undefined,
      "SUMMON",
    );
    assert.equal(next.players[owner].board[slot]?.currentHealth, 7);
  }
});
test("보안관 그레이브는 현재 양쪽 수배 선수의 받는 데미지를 늘린다", () => {
  for (const owner of [0, 1]) {
    const { s, source } = setup("보안관 그레이브"),
      slot = owner === 0 ? 1 : 0;
    const marked = add(s, owner, slot, "wanted", { keywords: ["WANTED"] });
    assert.equal(
      hit(s, source, marked).players[owner].board[slot]?.currentHealth,
      6,
    );
  }
});
test("마왕 벨모르트 선수의 성장은 현재 양쪽 선수의 파괴를 센다", () => {
  for (const owner of [0, 1]) {
    const { s, source } = setup("마왕 벨모르트"),
      slot = owner === 0 ? 1 : 0;
    const victim = add(s, owner, slot, "victim");
    const result = destroyCard(s, s.players[owner].id, victim.instanceId);
    assert.ok(result.success);
    assert.equal(
      result.state.players[0].board[0]?.currentAttack,
      source.currentAttack + 2,
    );
  }
});
test("파괴의 기사로 임명한 선수는 현재 양쪽 파괴에 성장한다", () => {
  for (const owner of [0, 1]) {
    const { s, source } = setup("카르자엘, 파괴의 천사");
    const host = add(s, 0, 1, "host");
    const victim = add(s, owner, owner === 0 ? 2 : 0, "victim");
    const pending = resolveTriggeredAbilities(
      s,
      "player-1",
      source,
      "ENTER_FIELD",
    );
    const choice = executeAction(pending, {
      type: "SELECT_EFFECT_TARGET",
      playerId: "player-1",
      targetId: host.instanceId,
    });
    assert.ok(choice.success);
    const before = choice.state.players[0].board[1]!.currentAttack;
    const result = destroyCard(
      choice.state,
      s.players[owner].id,
      victim.instanceId,
    );
    assert.ok(result.success);
    assert.equal(result.state.players[0].board[1]?.currentAttack, before + 1);
  }
});
test("고통 수집가는 상대 데미지에 성장하지 않고 드루이드는 상대 필드를 강화하지 않는다", () => {
  const { s, source } = setup("고통 수집가");
  const own = add(s, 0, 1, "own"),
    enemy = add(s, 1, 0, "enemy");
  const registered = resolveTriggeredAbilities(
    s,
    "player-1",
    source,
    "SELF_ENTERED",
  );
  assert.equal(
    hit(registered, source, enemy).players[0].board[0]?.currentAttack,
    source.currentAttack,
  );
  assert.equal(
    hit(registered, source, own).players[0].board[0]?.currentAttack,
    source.currentAttack + 1,
  );
  const t = setup("드루이드");
  add(t.s, 0, 1, "ally");
  add(t.s, 1, 0, "foe");
  const end = resolveTriggeredAbilities(t.s, "player-1", t.source, "TURN_END");
  assert.equal(end.players[0].board[1]?.currentHealth, 9);
  assert.equal(end.players[1].board[0]?.currentHealth, 8);
});
test("마도카와의 받는 데미지 증가도 내 필드만 적용한다", () => {
  const { s } = setup("마도카와");
  const own = add(s, 0, 1, "own"),
    enemy = add(s, 1, 0, "enemy");
  assert.equal(madokawaIncomingBonus(s, "player-1", own), 1);
  assert.equal(madokawaIncomingBonus(s, "player-2", enemy), 0);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  tutorialCatalog,
  createTutorialLesson,
  tutorialGoal,
  tutorialActionAllowed,
  lessonUnavailable,
  LESSONS,
  type LessonId,
} from "./lesson-engine";
import { TUTORIAL_CATALOG, TUTORIAL_CARDS } from "@workspace/game-engine";
import { executeAction } from "../../game/actions/engine-actions";
import type { GameState } from "../../game";
import type { GameAction } from "../../game/actions/types";

const self = "player-1", enemy = "player-2";
const catalog = tutorialCatalog();

/** 화면이 하는 것과 똑같이: 실습이 허용한 행동만, 실제 엔진으로 실행. 상대는 턴만 넘긴다. */
function play(id: LessonId, script: (s: GameState) => GameAction | null) {
  let s = createTutorialLesson(catalog, id, `tutorial:${id}`);
  let cancelled = false;
  const actions: GameAction[] = [];
  for (let guard = 0; guard < 20; guard++) {
    const goal = tutorialGoal(id, s, catalog, cancelled);
    if (goal.complete) break;
    const action = script(s);
    if (!action) break;
    assert.equal(tutorialActionAllowed(id, goal, action, cancelled), true, `${id}/${goal.key}: ${action.type} 허용돼야 함`);
    const wasPrecommit = s.targetingState?.phase === "PRE_COMMIT";
    const r = executeAction(s, action);
    assert.equal(r.success, true, r.success ? "" : `${id}/${goal.key}: ${r.message}`);
    s = r.state;
    actions.push(action);
    if (action.type === "CANCEL_EFFECT_TARGET" && wasPrecommit && !s.targetingState?.active) cancelled = true;
    if (action.type === "END_TURN" && s.status === "IN_PROGRESS") s = executeAction(s, { type: "END_TURN", playerId: enemy }).state as GameState;
  }
  return { s, actions, goal: tutorialGoal(id, s, catalog, cancelled) };
}
const hand = (s: GameState, i = 0) => s.players[0].hand[i]!.instanceId;
const board = (s: GameState, side: 0 | 1, slot: number) => s.players[side].board[slot]!.instanceId;
const hitChampion = (s: GameState, attacker: string): GameAction => ({ type: "ATTACK", playerId: self, attackerInstanceId: attacker, target: { type: "PLAYER", playerId: enemy } });
const hitWrestler = (s: GameState, attacker: string, target: string): GameAction => ({ type: "ATTACK", playerId: self, attackerInstanceId: attacker, target: { type: "WRESTLER", playerId: enemy, cardInstanceId: target } });

test("실습 8개 모두 실습 전용 고정 카드로 열린다 (실제 카드 목록이 바뀌어도 상관없음)", () => {
  assert.equal(LESSONS.length, 8);
  assert.equal(tutorialCatalog([], []), TUTORIAL_CATALOG, "실제 카드 목록을 넘겨도 고정 구성을 쓴다");
  for (const l of LESSONS) {
    assert.equal(lessonUnavailable(catalog, l.id), null, l.id);
    const s = createTutorialLesson(catalog, l.id, "tutorial:check:" + l.id);
    const goal = tutorialGoal(l.id, s, catalog, false);
    assert.equal(goal.complete, false, l.id);
    assert.equal(goal.step, 1);
    assert.ok(goal.say.length > 10 && goal.hint.length > 10, `${l.id} 안내 문구`);
  }
});

test("① 첫 경기: 손패 확인 → 선수 내기 → 턴 넘기기 → 챔피언 공격으로 승리", () => {
  const { s, goal } = play("basics", (s) => {
    const key = tutorialGoal("basics", s, catalog, false).key;
    if (key === "mulligan") return { type: "MULLIGAN", playerId: self, cardInstanceIds: [] };
    if (key === "summon") return { type: "PLAY_WRESTLER", playerId: self, cardInstanceId: hand(s), boardSlot: 0 };
    if (key === "turn") return { type: "END_TURN", playerId: self };
    return hitChampion(s, board(s, 0, 0));
  });
  assert.equal(goal.complete, true);
  assert.equal(s.winnerId, self);
});

test("① 선수는 낸 턴에 공격할 수 없다 (실제 규칙 그대로)", () => {
  let s = createTutorialLesson(catalog, "basics", "tutorial:early");
  s = executeAction(s, { type: "MULLIGAN", playerId: self, cardInstanceIds: [] }).state as GameState;
  s = executeAction(s, { type: "PLAY_WRESTLER", playerId: self, cardInstanceId: hand(s), boardSlot: 0 }).state as GameState;
  assert.equal(executeAction(s, hitChampion(s, board(s, 0, 0))).success, false);
});

test("② 선수끼리 전투: 서로 데미지 → 턴 넘기기 → 둘 다 리타이어", () => {
  const { s, goal } = play("combat", (s) => {
    const key = tutorialGoal("combat", s, catalog, false).key;
    return key === "combatturn" ? { type: "END_TURN", playerId: self } : hitWrestler(s, board(s, 0, 0), board(s, 1, 0));
  });
  assert.equal(goal.complete, true);
  assert.equal(s.players[1].board[0], null);
});

test("③ 도발: 도발이 있으면 챔피언 공격이 막히고, 도발을 쓰러뜨리면 열린다", () => {
  const start = createTutorialLesson(catalog, "taunt", "tutorial:taunt-block");
  assert.equal(executeAction(start, hitChampion(start, board(start, 0, 0))).success, false, "도발이 길을 막는다");
  assert.equal(tutorialActionAllowed("taunt", tutorialGoal("taunt", start, catalog, false), hitChampion(start, board(start, 0, 0)), false), false);
  const { s, goal } = play("taunt", (s) => {
    const key = tutorialGoal("taunt", s, catalog, false).key;
    return key === "tauntguard" ? hitWrestler(s, board(s, 0, 0), board(s, 1, 1)) : hitChampion(s, board(s, 0, 1));
  });
  assert.equal(goal.complete, true);
  assert.equal(s.winnerId, self);
});

test("④ 러쉬: 낸 턴에 바로 공격해서 승리", () => {
  const { s, goal } = play("rush", (s) =>
    tutorialGoal("rush", s, catalog, false).key === "rushsummon"
      ? { type: "PLAY_WRESTLER", playerId: self, cardInstanceId: hand(s), boardSlot: 0 }
      : hitChampion(s, board(s, 0, 0)));
  assert.equal(goal.complete, true);
  assert.equal(s.winnerId, self);
});

test("⑤ 기술 카드: 취소하면 카드·골드 그대로, 확정하면 기절", () => {
  const original = createTutorialLesson(catalog, "spell", "tutorial:spell");
  const begin = (s: GameState): GameAction => ({ type: "BEGIN_TARGETED_ACTION", playerId: self, action: { type: "PLAY_TECHNIQUE", cardInstanceId: hand(s) } });
  let afterCancel: GameState | null = null, didCancel = false;
  const { s, goal } = play("spell", (s) => {
    if (!didCancel) {
      if (s.targetingState?.phase === "PRE_COMMIT") { didCancel = true; return { type: "CANCEL_EFFECT_TARGET", playerId: self }; }
      return begin(s);
    }
    afterCancel ??= s;
    return s.targetingState?.phase === "PRE_COMMIT" ? { type: "CONFIRM_PRECOMMIT_TARGET", playerId: self, targetId: board(s, 1, 0) } : begin(s);
  });
  assert.equal(afterCancel!.players[0].currentGold, original.players[0].currentGold);
  assert.equal(afterCancel!.players[0].hand.length, 1);
  assert.equal(goal.complete, true);
  assert.equal(s.players[1].board[0]!.isStunned, true);
});

test("⑤ 대상 선택 중에는 실제 '사용 취소' 버튼을 안내한다", () => {
  const s = createTutorialLesson(catalog, "spell", "tutorial:cancel-guide");
  const r = executeAction(s, { type: "BEGIN_TARGETED_ACTION", playerId: self, action: { type: "PLAY_TECHNIQUE", cardInstanceId: hand(s) } });
  assert.equal(r.success, true);
  assert.equal(r.state.targetingState?.phase, "PRE_COMMIT");
  const goal = tutorialGoal("spell", r.state, catalog, false);
  assert.equal(goal.key, "cancel");
  assert.equal(goal.focus, "CANCEL_ACTION");
  assert.match(goal.hint, /사용 취소/);
});

test("⑥ 액티브: 실제로 써야 완료, 3/4 → 4/3", () => {
  const { s, goal } = play("active", (s) => ({ type: "USE_ACTIVE", playerId: self, cardInstanceId: board(s, 0, 0) }));
  assert.equal(goal.complete, true);
  assert.equal(s.players[0].board[0]!.currentAttack, 4);
  assert.equal(s.players[0].board[0]!.currentHealth, 3);
});

test("⑦ 챔피언: 고유 능력으로 퀘스트 완성 → 피니셔가 손패로 → 피니셔로 승리", () => {
  let gotFinisher = false;
  const { s, goal } = play("champion", (s) => {
    const key = tutorialGoal("champion", s, catalog, false).key;
    if (key === "ability") return { type: "USE_CHAMPION_ABILITY", playerId: self };
    const finisher = s.players[0].hand.find((c) => c.definitionId === TUTORIAL_CARDS.finisher.id);
    gotFinisher ||= Boolean(finisher);
    return finisher ? { type: "PLAY_TECHNIQUE", playerId: self, cardInstanceId: finisher.instanceId } : null;
  });
  assert.equal(gotFinisher, true, "퀘스트를 완성하면 피니셔가 손패에 들어온다");
  assert.equal(goal.complete, true);
  assert.equal(s.winnerId, self);
});

test("⑧ 포지션: 왼쪽 칸은 막고, 오른쪽 칸에 내면 (R) 공격력 +3 → 러쉬로 승리", () => {
  const start = createTutorialLesson(catalog, "position", "tutorial:position-left");
  const left: GameAction = { type: "PLAY_WRESTLER", playerId: self, cardInstanceId: hand(start), boardSlot: 0 };
  assert.equal(tutorialActionAllowed("position", tutorialGoal("position", start, catalog, false), left, false), false);
  let attack = 0;
  const { s, goal } = play("position", (s) => {
    if (tutorialGoal("position", s, catalog, false).key === "positionright") return { type: "PLAY_WRESTLER", playerId: self, cardInstanceId: hand(s), boardSlot: 3 };
    attack = s.players[0].board[3]!.currentAttack;
    return hitChampion(s, board(s, 0, 3));
  });
  assert.equal(attack, 5);
  assert.equal(goal.complete, true);
  assert.equal(s.winnerId, self);
});

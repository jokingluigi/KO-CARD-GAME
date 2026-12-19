import type { CardDefinition, ChampionDefinition, GameState, GameAction } from "./index";
import { createInitialGameState, startGame, generateCardInstance } from "./index";
import { DECK_SIZE } from "../../../artifacts/ko-game/src/game/rules/constants";

/*
 * KO CARD GAME 튜토리얼 (2026-12-09 새로 만듦)
 *
 * 예전 튜토리얼은 실제 공개 카드 목록에서 "조건에 맞는 카드"를 골라 썼다. 그래서 카드·챔피언 규칙이 바뀌면
 * (예: 퀘스트 보상이 '능력 강화' → '피니셔') 실습 6개가 통째로 열리지 않았다.
 * 이제는 실습 전용 카드·챔피언을 이 파일에 타입이 검사되는 코드로 고정한다. 그림만 실제 카드 그림을 빌려 쓴다.
 * 게임 규칙이 바뀌어 실습이 안 풀리면, 조용히 깨지는 대신 테스트(lesson-engine.test.ts)가 먼저 실패한다.
 * 같은 정의를 브라우저와 게임 서버(보상 확인용 다시 재생)가 함께 쓴다.
 */

const art = (file: string) => `/api/storage/objects/uploads/card-images/${file}.png`;
const card = (definition: Omit<CardDefinition, "isToken" | "isChampionToken" | "tags" | "status"> & Partial<CardDefinition>): CardDefinition => ({
  isToken: false, isChampionToken: false, tags: [], status: "PUBLISHED", ...definition,
});

/** 실습 전용 카드 (그림은 실제 카드 그림) */
export const TUTORIAL_CARDS = {
  unit: card({
    id: "tutorial-rookie", name: "초보 모험가", cardType: "WRESTLER", rarity: "NORMAL", cost: 1, attack: 1, health: 2,
    rulesText: "", keywords: [], abilities: [], imageUrl: art("7ba39a55-98d0-4be8-aec3-9faece9c2855"),
  }),
  fighter: card({
    id: "tutorial-fighter", name: "견습 레슬러", cardType: "WRESTLER", rarity: "NORMAL", cost: 2, attack: 2, health: 3,
    rulesText: "", keywords: [], abilities: [], imageUrl: art("3da96481-3242-4dd1-9b2c-8cde870906e8"),
  }),
  guard: card({
    id: "tutorial-guard", name: "훈련용 방패병", cardType: "WRESTLER", rarity: "NORMAL", cost: 2, attack: 1, health: 2,
    rulesText: "", keywords: ["TAUNT"], abilities: [], imageUrl: art("4e376046-e5c3-4839-baa0-6b65bbc9b1a4"),
  }),
  rush: card({
    id: "tutorial-rush", name: "도적", cardType: "WRESTLER", rarity: "NORMAL", cost: 1, attack: 2, health: 1,
    rulesText: "", keywords: ["RUSH"], abilities: [], imageUrl: art("425c2280-db74-4cc4-bf40-4d0606c41867"),
  }),
  spell: card({
    id: "tutorial-push", name: "밀쳐내기", cardType: "TECHNIQUE", rarity: "EPIC", cost: 1, attack: 0, health: 0,
    rulesText: "상대 선수 1장을 선택하여 기절을 부여합니다.", keywords: [], imageUrl: art("c35a3f30-6828-467d-af0a-381417556efa"),
    abilities: [{ trigger: "ACTIVE", effects: [{ type: "SCRIPT", script: { version: "SCRIPT_V1", trigger: "ACTIVE", steps: [
      { id: "chosen", type: "SELECT", target: { zone: "BOARD", count: 1, owner: "ENEMY", cardType: "WRESTLER", selection: "PLAYER_CHOICE" } },
      { type: "EFFECT", effect: { action: "STUN", target: { zone: "BOARD", count: 1, owner: "ENEMY", cardType: "WRESTLER", resultId: "chosen", selection: "ALL" } } },
    ] } }] }],
  }),
  active: card({
    id: "tutorial-swap", name: "그레이트 챤", cardType: "WRESTLER", rarity: "EPIC", cost: 2, attack: 3, health: 4,
    rulesText: "액티브:자신의 공격력과 체력을 서로 바꿉니다.", keywords: [], imageUrl: art("8564f599-3c03-4dc8-81df-ffe137374b6b"),
    abilities: [{ trigger: "ACTIVE", effects: [{ type: "STRUCTURED", action: "SWAP_STATS", target: { zone: "BOARD", count: 1, owner: "SELF", selection: "SELF" }, values: {} }] }],
  }),
  position: card({
    id: "tutorial-position", name: "전략가 지망생", cardType: "WRESTLER", rarity: "EPIC", cost: 2, attack: 2, health: 2,
    rulesText: "러쉬\n체력+3(L)/공격력+3(R)", keywords: ["RUSH"], imageUrl: art("3051f8be-cef7-4e1d-adb1-2f725ef0a5d9"),
    abilities: [{ trigger: "ENTER_FIELD", effects: [{ type: "STRUCTURED", action: "SWITCH_EFFECT_BRANCH", values: {
      leftEffects: [{ type: "STRUCTURED", action: "BUFF", target: { zone: "BOARD", owner: "SELF", selection: "SELF", count: 1 }, values: { attack: 0, health: 3 } }],
      rightEffects: [{ type: "STRUCTURED", action: "BUFF", target: { zone: "BOARD", owner: "SELF", selection: "SELF", count: 1 }, values: { attack: 3, health: 0 } }],
    } }] }],
  }),
  finisher: card({
    id: "tutorial-finisher", name: "거액 투자", cardType: "TECHNIQUE", rarity: "CHAMPION", cost: 4, attack: 0, health: 0,
    isToken: true, isChampionToken: true, tags: ["피니셔"],
    rulesText: "상대 챔피언에게 8 데미지를 줍니다.", keywords: [], imageUrl: art("f0f8a2ce-50e8-4c0a-95af-14f67a1a3b6a"),
    abilities: [{ trigger: "ENTER_FIELD", effects: [{ type: "STRUCTURED", action: "DAMAGE", target: { zone: "PLAYER", owner: "ENEMY", selection: "SELF", count: 1 }, values: { amount: 8 } }] }],
  }),
} satisfies Record<string, CardDefinition>;

/** 안내 챔피언(플레이어 쪽): 여울. 퀘스트를 깨면 피니셔를 손패로 받는 지금 규칙 그대로. */
export const TUTORIAL_CHAMPION: ChampionDefinition = {
  id: "11ac192a-d48d-4119-a63d-f9102793fb9a", name: "여울", status: "PUBLISHED",
  imageUrl: art("c6a67856-debb-4f5d-98e5-e0b5d931915e"), imageDisplayMode: "COVER", imageScale: 1.19, imagePositionX: 50, imagePositionY: 5.5,
  introLineOne: "역시 돈이 최고지.", introLineTwo: "돈으로 해결 할 수 없는건 없어.",
  maxHealth: 25, abilityCost: 2,
  ability: { id: "tutorial-yeoul-ability", name: "용돈", cost: 2, description: "다음 턴에 골드를 추가로 1 더 받습니다.",
    effects: [{ type: "STRUCTURED", action: "ADD_NEXT_TURN_GOLD", values: { amount: 1 } }] },
  gameStartAbility: null,
  quest: { id: "tutorial-yeoul-quest", name: "투자", description: "이번 게임에서 골드를 총 10 소모하세요.",
    trackedEvent: "GOLD_CHANGED", goldSpent: true, requiredProgress: 10,
    finisher: { cardDefinitionId: TUTORIAL_CARDS.finisher.id, delivery: "HAND" },
    reward: { type: "FINISHER", cardDefinitionId: TUTORIAL_CARDS.finisher.id, delivery: "HAND" } },
  upgradedAbility: null,
};
/** 연습 상대: 공격하지 않고 턴만 넘긴다 */
export const TUTORIAL_SPARRING: ChampionDefinition = {
  id: "tutorial-sparring", name: "연습 상대 나토마토", status: "PUBLISHED",
  imageUrl: art("8ee8ed8c-5eda-4c07-9ab0-5e9cf7e964d8"),
  maxHealth: 25, abilityCost: 99,
  ability: { id: "tutorial-sparring-ability", name: "대기", cost: 99, description: "연습 상대는 능력을 쓰지 않아요.", effects: [] },
  gameStartAbility: null, quest: null, upgradedAbility: null,
};

export type TutorialCatalog = {
  cards: CardDefinition[];
  champions: ChampionDefinition[];
  unit?: CardDefinition; active?: CardDefinition; rush?: CardDefinition; spell?: CardDefinition; champion?: ChampionDefinition;
  practiceSource?: "BUILT_IN" | "LIVE" | "PINNED";
};
export const TUTORIAL_CATALOG: TutorialCatalog = {
  cards: Object.values(TUTORIAL_CARDS),
  champions: [TUTORIAL_CHAMPION, TUTORIAL_SPARRING],
  unit: TUTORIAL_CARDS.unit, active: TUTORIAL_CARDS.active, rush: TUTORIAL_CARDS.rush, spell: TUTORIAL_CARDS.spell, champion: TUTORIAL_CHAMPION,
  practiceSource: "BUILT_IN",
};
/** 예전 호출과 호환: 실제 카드 목록을 넘겨도 실습 전용 고정 구성을 돌려준다(실습이 카드 변경에 흔들리지 않게). */
export function tutorialCatalog(_cards?: readonly CardDefinition[], _champions?: readonly ChampionDefinition[]): TutorialCatalog {
  return TUTORIAL_CATALOG;
}

export const LESSONS = [
  { id: "basics", title: "첫 경기", detail: "카드 내기 → 턴 종료 → 공격으로 승리", icon: "①",
    intro: "카드 게임이 처음이라도 괜찮아요. 선수 카드를 필드에 내고, 다음 턴에 상대 챔피언을 공격해서 쓰러뜨리면 이겨요.",
    outro: "상대 챔피언의 체력을 0으로 만들면 승리예요. 선수는 낸 턴에는 쉬고, 다음 내 턴부터 공격할 수 있어요." },
  { id: "combat", title: "선수끼리의 전투", detail: "공격하면 서로 데미지를 주고받아요", icon: "②",
    intro: "선수끼리 싸우면 둘 다 상대의 공격력만큼 체력이 줄어요. 체력이 0이 된 선수는 리타이어해서 필드를 떠나요.",
    outro: "공격한 쪽도 반격을 받아요. 체력이 0이 되면 양쪽 모두 리타이어할 수 있어요." },
  { id: "taunt", title: "도발 선수부터", detail: "도발이 있으면 그 선수를 먼저 쓰러뜨려야 해요", icon: "③",
    intro: "상대 필드에 '도발' 선수가 있으면, 그 선수를 쓰러뜨리기 전까지 다른 선수나 챔피언을 공격할 수 없어요.",
    outro: "도발 선수는 길을 막는 벽이에요. 벽을 먼저 무너뜨리면 챔피언까지 길이 열려요." },
  { id: "rush", title: "러쉬로 바로 공격", detail: "낸 턴에 곧바로 공격하는 선수", icon: "④",
    intro: "보통 선수는 낸 턴에 공격할 수 없어요. 하지만 '러쉬' 선수는 내자마자 바로 공격할 수 있어요.",
    outro: "러쉬는 상대가 대비하기 전에 바로 치고 들어가는 힘이에요." },
  { id: "spell", title: "기술 카드와 대상 고르기", detail: "대상을 고르고, 마음이 바뀌면 취소해요", icon: "⑤",
    intro: "기술 카드는 필드에 남지 않고 효과만 쓰는 카드예요. 대상을 고르는 기술은 확정하기 전까지 언제든 취소할 수 있어요.",
    outro: "대상을 확정하기 전에 취소하면 카드와 골드는 그대로 남아요. 확정해야 비로소 사용돼요." },
  { id: "active", title: "액티브 능력", detail: "필드의 선수가 직접 쓰는 능력", icon: "⑥",
    intro: "'액티브'가 적힌 선수는 필드에 있는 동안 버튼을 눌러 능력을 쓸 수 있어요. 대신 한 번 쓰면 끝이에요.",
    outro: "액티브는 필드에 있는 동안 딱 한 번! 쓸 타이밍을 잘 고르는 게 중요해요." },
  { id: "champion", title: "고유 능력과 피니셔", detail: "퀘스트를 완성하고 필살기 한 방", icon: "⑦",
    intro: "챔피언마다 골드를 내고 쓰는 '고유 능력'과 '퀘스트'가 있어요. 퀘스트를 완성하면 그 챔피언만의 필살기, '피니셔'를 얻어요.",
    outro: "퀘스트를 완성하면 피니셔를 얻어요. 챔피언마다 퀘스트와 피니셔가 달라요. 챔피언 상세에서 확인해 보세요." },
  { id: "position", title: "포지션 (L)/(R)", detail: "어느 칸에 내느냐로 효과가 달라져요", icon: "⑧",
    intro: "(L)/(R)이 적힌 카드는 필드 왼쪽 두 칸에 내면 (L) 효과, 오른쪽 두 칸에 내면 (R) 효과가 나가요.",
    outro: "포지션 카드는 '어디에 내느냐'까지가 전략이에요. 카드를 들면 필드 가운데 금선과 L/R 표시가 도와줘요." },
] as const;
export type LessonId = (typeof LESSONS)[number]["id"];

/** 실습 전용 고정 구성이라 언제나 열 수 있다. 모르는 실습 이름만 막는다. */
export function lessonUnavailable(c: TutorialCatalog, id: LessonId): string | null {
  if (!LESSONS.some((lesson) => lesson.id === id)) return "없는 실습이에요.";
  if (!c.cards.length || !c.champions.length) return "실습 카드를 준비하지 못했어요.";
  return null;
}

/** Only local practice starting positions are prepared; all subsequent actions use the real engine. */
export function createTutorialLesson(c: TutorialCatalog, id: LessonId, gameId: string): GameState {
  const unavailable = lessonUnavailable(c, id);
  if (unavailable) throw Error(unavailable);
  const T = TUTORIAL_CARDS;
  const deck = Array.from({ length: DECK_SIZE }, () => T.unit.id);
  let state = startGame(
    createInitialGameState([TUTORIAL_CHAMPION.id, TUTORIAL_SPARRING.id], TUTORIAL_CATALOG.cards, TUTORIAL_CATALOG.champions, [deck, deck], { gameId, randomSeed: 20261209 }),
    () => 0.5,
  );
  const first = id === "basics";
  state = {
    ...state,
    turn: first ? 1 : 11,
    openingMulligan: first,
    players: state.players.map((p, i) => ({
      ...p,
      hand: [],
      board: [null, null, null, null],
      mulliganUsed: i === 1 || !first,
      currentGold: i === 1 ? 0 : first ? 1 : 6,
      personalTurn: first ? (i === 0 ? 1 : 0) : i === 0 ? 6 : 5,
    })),
  };
  state.players.forEach((player, side) => player.deck.forEach((card, index) => { card.instanceId = `${gameId}:deck:${side}:${index}`; }));
  const own = state.players[0], opponent = state.players[1];
  const instance = (d: CardDefinition, key: string) => generateCardInstance(d, { instanceId: `${gameId}:${key}` });
  const ready = (d: CardDefinition, key: string, slot: 0 | 1 | 2 | 3) => ({ ...instance(d, key), boardSlot: slot, enteredThisTurn: false, enteredOnTurn: 0 });
  const opponentHealth = (health: number) => { opponent.health = health; opponent.champion!.health = health; };
  switch (id) {
    case "basics":
      own.hand = own.deck.splice(0, 3);
      opponentHealth(T.unit.attack);
      break;
    case "combat":
      own.board[0] = ready(T.unit, "own", 0);
      opponent.board[0] = ready(T.unit, "enemy", 0);
      break;
    case "taunt":
      own.board[0] = ready(T.fighter, "own-a", 0);
      own.board[1] = ready(T.fighter, "own-b", 1);
      opponent.board[1] = ready(T.guard, "guard", 1);
      opponentHealth(T.fighter.attack);
      break;
    case "rush":
      own.hand = [instance(T.rush, "rush")];
      opponentHealth(T.rush.attack);
      break;
    case "spell":
      own.hand = [instance(T.spell, "spell")];
      opponent.board[0] = ready(T.unit, "enemy", 0);
      break;
    case "active":
      own.board[0] = ready(T.active, "own", 0);
      break;
    case "champion":
      // 시작할 때 퀘스트를 '고유 능력 한 번이면 완성'으로 맞춰 둔다(안내 글에 그대로 알려 준다).
      own.champion!.questProgress = TUTORIAL_CHAMPION.quest!.requiredProgress - TUTORIAL_CHAMPION.abilityCost;
      opponentHealth(8);
      break;
    case "position":
      own.hand = [instance(T.position, "position")];
      opponentHealth(T.position.attack + 3);
      break;
  }
  return state;
}

export interface TutorialGoal {
  key: string;
  /** 짧은 목표 이름 (예: "2/4 · 선수 소환") */
  title: string;
  /** 무엇을 어떻게 누르는지 정확한 안내 */
  hint: string;
  /** 안내 캐릭터의 말 (말풍선) */
  say: string;
  /** 화면에서 밝게 비출 곳 */
  focus: string;
  step: number;
  total: number;
  complete: boolean;
}

export function tutorialGoal(id: LessonId, s: GameState, _c: TutorialCatalog, cancelled: boolean): TutorialGoal {
  const me = s.players[0];
  const events = s.events.filter((e) => e.playerId === me.id);
  const won = s.status === "FINISHED" && s.winnerId === me.id;
  const steps = (list: Array<Omit<TutorialGoal, "step" | "total" | "complete"> & { done: boolean }>, complete: boolean): TutorialGoal => {
    const index = list.findIndex((step) => !step.done);
    const at = index < 0 ? list.length - 1 : index;
    const { done: _done, ...goal } = list[at]!;
    return { ...goal, step: at + 1, total: list.length, title: `${at + 1}/${list.length} · ${goal.title}`, complete };
  };
  const entered = events.some((e) => e.type === "ENTER_FIELD");
  switch (id) {
    case "basics":
      return steps([
        { key: "mulligan", title: "시작 손패 고르기", focus: "MULLIGAN", done: Boolean(me.mulliganUsed),
          say: "먼저 시작 손패를 확인해요. 마음에 안 드는 카드는 바꿀 수 있어요.",
          hint: "바꾸고 싶은 카드를 누른 뒤 교체하거나, 그대로 시작을 누르세요." },
        { key: "summon", title: "선수 내기", focus: "HAND", done: entered,
          say: "골드 1개로 선수를 낼 수 있어요. 카드를 내 필드로 끌어다 놓아 보세요!",
          hint: "손패의 선수 카드를 아군 빈 칸으로 끌어다 놓거나, 카드를 누른 뒤 빈 칸을 누르세요." },
        { key: "turn", title: "턴 넘기기", focus: "END_TURN", done: me.personalTurn >= 2,
          say: "방금 낸 선수는 이번 턴엔 쉬어야 해요. 턴 종료를 눌러 다음 턴으로 가요.",
          hint: "오른쪽의 턴 종료 버튼을 누르세요. 연습 상대는 아무것도 하지 않고 턴을 넘겨요." },
        { key: "finish", title: "챔피언 공격", focus: "OPPONENT", done: won,
          say: "이제 공격할 수 있어요! 내 선수로 상대 챔피언을 공격해서 쓰러뜨려요.",
          hint: "내 선수를 상대 챔피언 쪽으로 끌어다 놓으세요. 체력이 0이 되면 승리예요." },
      ], won);
    case "combat": {
      const attacked = events.some((e) => e.type === "ATTACK_DECLARED" && e.target?.type === "CARD");
      const retired = events.some((e) => e.type === "CARD_RETIRED");
      return steps([
        { key: "combatattack", title: "상대 선수 공격", focus: "ENEMY_BOARD", done: attacked,
          say: "선수끼리 붙어 볼까요? 내 선수로 상대 선수를 공격해 보세요.",
          hint: "내 선수를 상대 선수 위로 끌어다 놓으세요. 서로의 공격력만큼 체력이 줄어요." },
        { key: "combatturn", title: "턴 넘기기", focus: "END_TURN", done: attacked && events.some((e) => e.type === "TURN_ENDED"),
          say: "둘 다 체력이 1씩 줄었죠? 선수는 한 턴에 한 번만 공격해요. 턴을 넘겨요.",
          hint: "턴 종료를 누르세요." },
        { key: "combatretire", title: "리타이어시키기", focus: "ENEMY_BOARD", done: retired,
          say: "한 번 더 공격하면 체력이 0이 돼요. 리타이어하는 모습을 확인해 봐요!",
          hint: "다시 내 선수로 같은 상대 선수를 공격하세요." },
      ], retired);
    }
    case "taunt": {
      const guardGone = !s.players[1].board.some((c) => c?.keywords.includes("TAUNT"));
      return steps([
        { key: "tauntguard", title: "도발 선수 쓰러뜨리기", focus: "ENEMY_BOARD", done: guardGone,
          say: "방패를 든 '도발' 선수가 길을 막고 있어요. 저 선수를 먼저 쓰러뜨려야 챔피언을 칠 수 있어요.",
          hint: "내 선수 하나로 도발 선수(훈련용 방패병)를 공격하세요. 도발이 있는 동안 챔피언은 공격할 수 없어요." },
        { key: "tauntfinish", title: "챔피언 공격", focus: "OPPONENT", done: won,
          say: "길이 열렸어요! 남은 선수로 상대 챔피언을 공격해요.",
          hint: "아직 공격하지 않은 내 선수를 상대 챔피언 쪽으로 끌어다 놓으세요." },
      ], won);
    }
    case "rush":
      return steps([
        { key: "rushsummon", title: "러쉬 선수 내기", focus: "HAND", done: entered,
          say: "이번엔 '러쉬' 선수예요. 먼저 필드에 내 보세요.",
          hint: "손패의 도적을 아군 빈 칸에 내세요." },
        { key: "rushattack", title: "바로 공격", focus: "OPPONENT", done: won,
          say: "턴을 넘길 필요 없어요. 러쉬니까 지금 바로 공격!",
          hint: "방금 낸 도적으로 상대 챔피언을 공격하세요." },
      ], won);
    case "spell": {
      const played = events.some((e) => e.type === "CARD_PLAYED" && e.cardType === "TECHNIQUE");
      return steps([
        { key: "cancel", title: "대상 고르다 취소하기", focus: s.targetingState?.active ? "CANCEL_ACTION" : "HAND", done: cancelled,
          say: "기술 카드는 대상을 고른 뒤에 확정해요. 먼저 고르다가 취소하는 연습을 해 봐요.",
          hint: "손패의 밀쳐내기를 사용한 뒤, 대상을 누르지 말고 '사용 취소'를 누르세요. 카드와 골드는 그대로예요." },
        { key: "spell", title: "대상 확정하기", focus: "ENEMY_BOARD", done: played,
          say: "좋아요! 이번엔 끝까지 해 봐요. 상대 선수를 골라 기절시켜요.",
          hint: "다시 밀쳐내기를 사용하고 밝게 표시된 상대 선수를 누르세요." },
      ], played);
    }
    case "active": {
      const used = me.board.some((card) => card?.activeUsed === true);
      return steps([
        { key: "active", title: "액티브 사용", focus: "OWN_BOARD", done: used,
          say: "그레이트 챤은 공격력과 체력을 서로 바꾸는 액티브가 있어요. 한번 써 볼까요?",
          hint: "내 필드의 그레이트 챤 위에 있는 '액티브' 버튼을 누르세요. 3/4가 4/3으로 바뀌어요." },
      ], used);
    }
    case "champion": {
      const completed = me.champion?.questCompleted === true;
      return steps([
        { key: "ability", title: "고유 능력으로 퀘스트 완성", focus: "ABILITY", done: completed,
          say: `제 퀘스트는 '골드 10 쓰기'예요. 지금 ${TUTORIAL_CHAMPION.quest!.requiredProgress - TUTORIAL_CHAMPION.abilityCost}/10이니까, 골드 2짜리 고유 능력을 쓰면 딱 완성돼요!`,
          hint: "내 챔피언 옆의 '고유 능력' 버튼을 누르세요. 골드 2를 쓰고, 다음 턴에 골드를 1 더 받아요." },
        { key: "finisher", title: "피니셔로 마무리", focus: "HAND", done: won,
          say: "퀘스트 완성! 손패에 제 피니셔 '거액 투자'가 들어왔어요. 한 방에 끝내 볼까요?",
          hint: "손패의 '거액 투자'를 사용하세요. 상대 챔피언에게 8 데미지를 줘요." },
      ], won);
    }
    case "position": {
      const placed = me.board.find((c) => c?.definitionId === TUTORIAL_CARDS.position.id);
      return steps([
        { key: "positionright", title: "오른쪽 칸에 내기", focus: "SLOT_RIGHT", done: Boolean(placed),
          say: "이 카드는 왼쪽에 내면 체력 +3(L), 오른쪽에 내면 공격력 +3(R)이에요. 상대를 끝내려면 공격력이 필요하겠죠?",
          hint: "카드를 들면 필드 가운데 금선이 나타나요. 오른쪽 두 칸(R) 중 하나에 내세요." },
        { key: "positionfinish", title: "러쉬로 마무리", focus: "OPPONENT", done: won,
          say: "R 도장이 찍히고 공격력이 5가 됐어요! 러쉬니까 바로 공격해요.",
          hint: "방금 낸 전략가 지망생으로 상대 챔피언을 공격하세요." },
      ], won);
    }
  }
}

export function tutorialActionAllowed(id: LessonId, goal: TutorialGoal, a: GameAction, cancelled: boolean): boolean {
  if (a.type === "EMOTE" || a.type === "CANCEL_EFFECT_TARGET") return true;
  if (goal.complete) return false;
  const attackChampion = a.type === "ATTACK" && a.target.type === "PLAYER";
  const attackWrestler = a.type === "ATTACK" && a.target.type === "WRESTLER";
  const commit = a.type === "SELECT_EFFECT_TARGET" || a.type === "CONFIRM_PRECOMMIT_TARGET";
  switch (goal.key) {
    case "mulligan": return a.type === "MULLIGAN";
    case "summon": case "rushsummon": return a.type === "PLAY_WRESTLER";
    case "turn": case "combatturn": return a.type === "END_TURN";
    case "finish": case "rushattack": case "tauntfinish": case "positionfinish": return attackChampion;
    case "combatattack": case "combatretire": case "tauntguard": return attackWrestler;
    case "cancel": case "spell":
      return (a.type === "BEGIN_TARGETED_ACTION" && a.action.type === "PLAY_TECHNIQUE") || a.type === "PLAY_TECHNIQUE" || (cancelled && commit);
    case "active":
      return a.type === "USE_ACTIVE" || (a.type === "BEGIN_TARGETED_ACTION" && a.action.type === "USE_ACTIVE") || commit;
    case "ability":
      return a.type === "USE_CHAMPION_ABILITY" || (a.type === "BEGIN_TARGETED_ACTION" && a.action.type === "USE_CHAMPION_ABILITY") || commit;
    case "finisher":
      return a.type === "PLAY_TECHNIQUE" || (a.type === "BEGIN_TARGETED_ACTION" && a.action.type === "PLAY_TECHNIQUE") || commit;
    case "positionright": return a.type === "PLAY_WRESTLER" && a.boardSlot >= 2;
  }
  void id;
  return false;
}

import {battlefieldDefinition} from '../game/engine/battlefield';
import { generateCardInstance } from '../game/cards/generation';
import {
  getCardDefinition,
  type CardInstance,
  type GameEvent,
  type GameState,
} from "../game";

const VISIBLE_EVENT_TYPES = new Set<GameEvent["type"]>([
  "TURN_STARTED",
  "TURN_ENDED",
  "CARD_DRAWN",
  "CARD_REVEALED",
  "CARD_ADDED_TO_HAND",
  "CARD_DISCARDED",
  "CHAMPION_CHANGED",
  "CHAMPION_ABILITY_CHANGED",
  "CHAMPION_GAME_START_ABILITY",
  "CHAMPION_QUEST_PROGRESS",
  "CARD_PLAYED",
  "ENTER_FIELD",
  "CHAMPION_ABILITY_USED",
  "CARD_GENERATED",
  "CARD_TRANSFORMED",
  "CARD_DESTROYED",
  "CARD_RETIRED",
  "CARD_REMOVED",
  "FUSION",
  "CARD_VANISHED",
  "ATTACK_DECLARED",
  "DAMAGE_DEALT",
  "STAT_CHANGED",
  "CARD_TEXT_GRANTED",
  "PROGRAM_ACTIVATED",
  "CHAMPION_QUEST_COMPLETED",
  "GOLD_CHANGED",
]);

export function findCard(
  state: GameState,
  cardInstanceId?: string,
): CardInstance | null {
  if (!cardInstanceId) return null;
  for (const player of state.players) {
    const cards = [
      ...player.deck,
      ...player.hand,
      ...player.board.filter((card): card is CardInstance => card !== null),
      ...player.graveyard,
      ...player.removedFromGame,
    ];
    const card = cards.find(
      (candidate) => candidate.instanceId === cardInstanceId,
    );
    if (card) return card;
  }
  return null;
}

export function playerLabel(
  state: GameState,
  playerId?: string,
  viewerPlayerId = state.players[0].id,
): string {
  if (!playerId) return "시스템";
  return playerId === viewerPlayerId ? "나" : "상대";
}

// 로그용 공개 기록일 뿐 실제 묘지·대상 선택에는 돌아가지 않는다.
const disclosedHistoryCache = new WeakMap<GameState, Map<string, { definitionId: string; card?: CardInstance }>>();
function disclosedHistoryCard(state: GameState, id: string): CardInstance | null {
  let cards = disclosedHistoryCache.get(state);
  if (!cards) {
    cards = new Map();
    for (const event of state.events) {
      if (!['CARD_PLAYED', 'ENTER_FIELD', 'CARD_REVEALED'].includes(event.type) || !event.cardInstanceId) continue;
      const definitionId = event.cardDefinitionId ?? event.revealedCard?.definitionId;
      if (definitionId) cards.set(event.cardInstanceId, { definitionId });
    }
    disclosedHistoryCache.set(state, cards);
  }
  const record = cards.get(id);
  if (record && !record.card) {
    const definition = state.cardPool?.find(d => d.id === record.definitionId) ?? getCardDefinition(record.definitionId);
    if (definition) record.card = generateCardInstance(definition, { instanceId: id });
  }
  return record?.card ?? null;
}

export function visibleHistoryCard(
  state: GameState,
  id: string | undefined,
  viewerPlayerId = state.players[0].id,
): CardInstance | null {
  if (!id) return null;
  const owner = state.players.find((p) =>
    [
      ...p.hand,
      ...p.deck,
      ...p.board,
      ...p.graveyard,
      ...p.removedFromGame,
    ].some((c) => c?.instanceId === id),
  );
  if (!owner) return disclosedHistoryCard(state, id);
  const publicZone = [
    ...owner.board,
    ...owner.graveyard,
    ...owner.removedFromGame,
  ].some((c) => c?.instanceId === id);
  const disclosed = state.events.some(
    (e) =>
      ["CARD_PLAYED", "ENTER_FIELD", "CARD_REVEALED"].includes(e.type) &&
      e.cardInstanceId === id,
  );
  return owner.id === viewerPlayerId || publicZone || disclosed
    ? findCard(state, id)
    : null;
}
function cardName(
  state: GameState,
  cardInstanceId?: string,
  viewerPlayerId = state.players[0].id,
): string {
  if(cardInstanceId===`battlefield:${state.battlefield?.id}`)return battlefieldDefinition(state)?.name??'전장';
  const card = visibleHistoryCard(state, cardInstanceId, viewerPlayerId);
  return card
    ? (state.cardPool?.find((definition) => definition.id === card.definitionId)
        ?.name ??
        getCardDefinition(card.definitionId)?.name ??
        "알 수 없는 카드")
    : "알 수 없는 카드";
}

/** 챔피언 능력은 보드 카드 없이 `champion-<챔피언 ID>` 대리 출처로 실행된다. 카드 이름 대신 챔피언·능력 이름을 쓴다. */
function championSourceName(
  state: GameState,
  sourceId: string | undefined,
  context: GameEvent["sourceContext"],
): string | null {
  const championId =
    context?.sourceChampionDefinitionId ??
    (sourceId?.startsWith("champion-") ? sourceId.slice("champion-".length) : undefined);
  if (!championId || (sourceId && !sourceId.startsWith("champion-"))) return null;
  const champion = state.players.find((player) => player.champion?.id === championId)?.champion;
  if (!champion) return "챔피언 능력";
  const abilities = [champion.abilityOverride, champion.upgradedAbility, champion.ability, champion.gameStartAbility];
  const ability = abilities.find((candidate) => candidate && candidate.id === context?.sourceAbilityId);
  return `${champion.name} 고유 능력`; // 능력 이름은 표시하지 않는다(12-09)
}

export function eventTitle(
  state: GameState,
  event: GameEvent,
  viewerPlayerId = state.players[0].id,
): string {
  const visibleName = (id?: string) =>
    (id?.startsWith("champion-") ? championSourceName(state, id, event.sourceContext) : null) ??
    cardName(state, id, viewerPlayerId);
  // 소환·생성된 토큰이 이후 게임에서 사라지면(소멸) 어느 구역에도 남지 않아 이름을 못 찾았다.
  // 소환은 공개 정보이고 생성은 본인에게만 보이므로, 그 경우 이벤트에 기록된 카드 종류로 이름을 찾는다.
  const namedOrDefinition = (id?: string) => {
    const named = visibleName(id);
    if (named !== "알 수 없는 카드" || !event.cardDefinitionId) return named;
    return (
      state.cardPool?.find((definition) => definition.id === event.cardDefinitionId)?.name ??
      getCardDefinition(event.cardDefinitionId)?.name ??
      named
    );
  };
  // 무엇 때문에 생겼는지: 챔피언 능력 또는 다른 카드의 효과
  const sourceSuffix = () => {
    const context = event.sourceContext;
    const champion = context?.sourceChampionDefinitionId
      ? championSourceName(state, `champion-${context.sourceChampionDefinitionId}`, context)
      : event.source?.type === "CARD" && event.source.cardInstanceId?.startsWith("champion-")
        ? championSourceName(state, event.source.cardInstanceId, context)
        : null;
    if (champion) return ` (${champion})`;
    const sourceId = event.source?.type === "CARD" ? event.source.cardInstanceId : undefined;
    if (sourceId && sourceId !== event.cardInstanceId) {
      const name = visibleName(sourceId);
      if (name !== "알 수 없는 카드") return ` (${name} 효과)`;
    }
    return "";
  };
  const subject = (target: GameEvent["target"]) =>
    target?.type === "CARD"
      ? visibleName(target.cardInstanceId)
      : target?.type === "PLAYER"
        ? `${playerLabel(state, target.playerId, viewerPlayerId)} 챔피언`
        : "대상";
  switch (event.type) {
    case "TURN_STARTED":
      return "턴 시작";
    case "TURN_ENDED":
      return "턴 종료";
    case "CARD_ADDED_TO_HAND": return "카드를 손패에 추가";
    case "CARD_DISCARDED": return "손패 카드 버리기 · 묘지로 이동";
    case "CARD_REVEALED": return event.reason==="OVERDRAW" ? "손패 초과 · 공개 후 제외" : "카드 공개";
    case "CHAMPION_CHANGED": return `챔피언 교체 · ${event.reason ?? ""}`;
    case "CHAMPION_ABILITY_CHANGED": return `고유 능력 변경 · ${event.reason??""} (비용 ${event.amount??0})`;
    case "CARD_DRAWN": {
      // Unknown (hidden or since-shuffled) cards read as a plain draw, never "알 수 없는 카드".
      const known = event.playerId === viewerPlayerId && visibleHistoryCard(state, event.cardInstanceId, viewerPlayerId);
      return known ? `${visibleName(event.cardInstanceId)} 드로우` : "카드 드로우";
    }
    case "CHAMPION_GAME_START_ABILITY":
      return "챔피언 게임 시작 능력";
    case "CHAMPION_QUEST_PROGRESS":
      return `피니셔 준비 진행 +${event.amount ?? 1}`;
    case "CARD_PLAYED":
      return `${visibleName(event.cardInstanceId)} 플레이`;
    case "ENTER_FIELD":
      return `${namedOrDefinition(event.cardInstanceId)} 소환${sourceSuffix()}`;
    case "CARD_GENERATED":
      return event.playerId === viewerPlayerId
        ? `${namedOrDefinition(event.cardInstanceId)} 생성${sourceSuffix()}`
        : `카드 생성${sourceSuffix()}`;
    case "CARD_TRANSFORMED": {
      const next =
        state.cardPool?.find((definition) => definition.id === event.reason) ??
        getCardDefinition(event.reason ?? "");
      const previousId = event.tags
        ?.find((tag) => tag.startsWith("FROM:"))
        ?.slice(5);
      const previous =
        state.cardPool?.find((definition) => definition.id === previousId) ??
        getCardDefinition(previousId ?? "");
      const actor =
        event.source?.type === "CARD" &&
        event.source.cardInstanceId !== event.cardInstanceId
          ? `${visibleName(event.source.cardInstanceId)} 효과: `
          : "";
      return `${actor}${previous?.name ?? "선수"} → ${next?.name ?? "새 카드"} 변신`;
    }
    case "CARD_DESTROYED":
      return `${event.source?.type === "CARD" ? `${visibleName(event.source.cardInstanceId)} → ` : ""}${visibleName(event.cardInstanceId)} 파괴`;
    case "CARD_RETIRED":
      return `${visibleName(event.cardInstanceId)} 리타이어`;
    case "FUSION":
      return (
        (state.cardPool?.find((d) => d.id === event.cardDefinitionId)?.name ??
          "선수") +
        (event.reason === "FUSION_SOURCE" ? " 합체 재료" : " 합체 대상")
      );
    case "CARD_VANISHED":
      return (
        (state.cardPool?.find((d) => d.id === event.cardDefinitionId)?.name ??
          "선수") + " 소멸"
      );
    case "CARD_REMOVED":
      return `${visibleName(event.cardInstanceId)} 경기에서 제외`;
    case "DAMAGE_DEALT": {
      const championSource =
        event.source?.type === "CARD" ? championSourceName(state, event.source.cardInstanceId, event.sourceContext) : null;
      const fromCard = event.source?.type === "CARD" && !championSource;
      const source =
        event.source?.type === "CARD"
          ? championSource ?? visibleName(event.source.cardInstanceId)
          : event.source?.type === "CHAMPION"
            ? championSourceName(state, `champion-${event.source.championId}`, event.sourceContext) ?? "챔피언"
            : "효과";
      // 공격 / 반격 / 효과를 구분한다. 같은 카드가 연달아 피해를 줘도 왜 생겼는지 알 수 있게.
      const role = !fromCard ? "" : event.sourceContext?.combatRole === "ATTACKER" ? " · 공격" : event.sourceContext?.combatRole === "DEFENDER" ? " · 반격" : " · 효과";
      // 실제 판정은 음수 체력을 그대로 쓰지만, 화면에는 0과 초과 피해로 나눠 보여 준다.
      const health =
        event.before !== undefined && event.after !== undefined
          ? event.after < 0
            ? ` (체력 ${Math.max(0, event.before)} → 0, 초과 데미지 ${-event.after - Math.max(0, -event.before)})`
            : ` (체력 ${event.before} → ${event.after})`
          : "";
      return `${source} → ${subject(event.target)}: ${event.reason === "DODGE" ? "회피" : `${event.amount ?? 0} 데미지${role}`}${health}`;
    }
    case "STAT_CHANGED": {
      const stat = {
        attack: "공격력",
        health: "체력",
        currentHealth: "체력",
        maxHealth: "최대 체력",
        cost: "비용",
      }[event.stat ?? "attack"];
      const source =
        event.source?.type === "CARD" &&
        event.source.cardInstanceId !== event.cardInstanceId
          ? `${visibleName(event.source.cardInstanceId)} → `
          : "";
      return `${source}${subject(event.target)} ${stat} ${event.delta && event.delta > 0 ? "+" : ""}${event.delta ?? 0}`;
    }
    case "CARD_TEXT_GRANTED":
      return `${subject(event.target)} 카드 효과 획득`;
    case "CHAMPION_QUEST_COMPLETED": {
      const champion = state.players.find(
        (player) => player.id === event.playerId,
      )?.champion;
      return `${champion?.name ?? "챔피언"} 피니셔 준비 완료${champion?.quest?.rewardText ? ` · ${champion.quest.rewardText}` : ""}`;
    }
    case "PROGRAM_ACTIVATED":
      return `${visibleName(event.cardInstanceId)} 업그레이드 · ${event.amount ?? 1}골드 추가 소비`;
    case "GOLD_CHANGED":
      if (event.reason === 'CARD_COST') return `기본 비용 ${Math.max(0, -(event.amount ?? 0))}골드 지불`;
      return `${event.reason === "CHAMPION_QUEST_REWARD" ? "현재 완료 보상 " : ""}골드 ${event.amount && event.amount > 0 ? "+" : ""}${event.amount ?? 0}`;
    case "CHAMPION_ABILITY_USED":
      return "챔피언 고유 능력 사용";
    case "ATTACK_DECLARED": {
      const attacker =
        event.source?.type === "CARD"
          ? visibleName(event.source.cardInstanceId)
          : "선수";
      const target =
        event.target?.type === "CARD"
          ? visibleName(event.target.cardInstanceId)
          : event.target?.type === "PLAYER"
            ? `${playerLabel(state, event.target.playerId, viewerPlayerId)} 챔피언`
            : "대상";
      return `${attacker} → ${target}`;
    }
    default:
      return "";
  }
}

export function historyEvents(state: GameState, limit = 12): GameEvent[] {
  const playedCardIds = new Set(
    state.events
      .filter((event) => event.type === "CARD_PLAYED")
      .map((event) => event.cardInstanceId)
      .filter((id): id is string => id !== undefined),
  );

  return state.events
    .filter(
      (event) =>
        VISIBLE_EVENT_TYPES.has(event.type) &&
        (event.type !== "GOLD_CHANGED" ||
          event.reason === "CHAMPION_QUEST_REWARD" || event.reason === 'CARD_COST') &&
        (event.type !== "STAT_CHANGED" || (event.delta ?? 0) !== 0),
    )
    .filter(
      (event) =>
        event.type !== "ENTER_FIELD" ||
        !event.cardInstanceId ||
        !playedCardIds.has(event.cardInstanceId),
    )
    .slice(-limit)
    .reverse();
}

export type HistoryGroup = {
  id: string;
  events: GameEvent[];
  first: number;
  last: number;
  primary: GameEvent;
};
/** Each event is a separate application, even if its rendered sentence repeats. */
export function historyDetailLines(state: GameState, group: HistoryGroup, viewerPlayerId: string) {
  const head = group.primary.type === 'TURN_STARTED'
    ? group.events.find(event => event.type !== 'TURN_STARTED') ?? group.primary
    : group.primary;
  return group.events
    .filter(event => event !== group.primary && event !== head && event.type !== 'TURN_STARTED' && event.type !== 'TURN_ENDED')
    .map(event => ({event, text:eventTitle(state, event, viewerPlayerId)}))
    .filter(line => line.text);
}
/** Explicit effect identities win. Legacy records use actual action boundaries, never time gaps. */
const groupCache=new WeakMap<GameState,HistoryGroup[]>();
export function historyGroups(state: GameState, limit = 12): HistoryGroup[] {
  const cached=groupCache.get(state);if(cached)return cached.slice(0,limit);
  const visible = new Set(historyEvents(state, Number.POSITIVE_INFINITY));
  const groups = new Map<string, HistoryGroup>(),
    aliases = new Map<string, string>();
  let boundary: string | null = null;
  state.events.forEach((event, index) => {
    const starts = [
      "CARD_PLAYED",
      "ATTACK_DECLARED",
      "CHAMPION_ABILITY_USED",
      "TURN_STARTED",
      "TURN_ENDED",
    ].includes(event.type);
    if (starts) boundary = `action:${index}`;
    const explicit = event.presentationResolutionId
      ? `resolution:${event.presentationResolutionId}`
      : event.sourceContext?.rootSourceEventId
        ? `root:${event.sourceContext.rootSourceEventId}`
        : null;
    // Techniques emit payment immediately before CARD_PLAYED; wrestlers after.
    const next = state.events[index + 1];
    const precedingPayment = event.type === 'GOLD_CHANGED' && event.reason === 'CARD_COST' &&
      next?.type === 'CARD_PLAYED' && event.playerId === next.playerId;
    const id = precedingPayment ? `action:${index + 1}` : starts
      ? boundary!
      : explicit && aliases.has(explicit)
        ? aliases.get(explicit)!
        : (boundary ?? explicit ?? `event:${index}`);
    if (explicit) aliases.set(explicit, id);
    if (!visible.has(event)) return;
    const group = groups.get(id);
    if (group) {
      group.events.push(event);
      group.last = index;
      if (starts) group.primary = event;
    } else
      groups.set(id, {
        id,
        events: [event],
        first: index,
        last: index,
        primary: event,
      });
  });
  const result=[...groups.values()].sort((a,b)=>b.last-a.last);groupCache.set(state,result);return result.slice(0,limit);
}
export function historyGroupSummary(group: HistoryGroup) {
  const damage = group.events
    .filter((e) => e.type === "DAMAGE_DEALT")
    .reduce((n, e) => n + Math.max(0, e.amount ?? 0), 0);
  const summons = group.events.filter(
    (e) =>
      e.type === "ENTER_FIELD" ||
      (e.type === "CARD_PLAYED" && e.cardType === "WRESTLER"),
  ).length;
  const healing = group.events
    .filter(
      (e) =>
        e.type === "STAT_CHANGED" &&
        ["health", "currentHealth"].includes(e.stat ?? "") &&
        /HEAL|RECOVER/.test(e.reason ?? ""),
    )
    .reduce((n, e) => n + Math.max(0, e.delta ?? 0), 0);
  return [
    damage ? `데미지 합계 ${damage}` : null,
    healing ? `회복 ${healing}` : null,
    summons ? `소환 ${summons}` : null,
    `${group.events.length}개 기록`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export type ObservedHealing = {
  id: string;
  playerId: string;
  amount: number;
  applications: number;
  actionIndex: number | null;
};
/** Actual healing totals, not net HP/max-HP guesses. No replay of history on mount. */
export function observedChampionHealing(
  before: GameState,
  after: GameState,
): ObservedHealing[] {
  if (
    before.gameId !== after.gameId ||
    after.events.length < before.events.length
  )
    return [];
  const actions = after.events
    .slice(before.events.length)
    .flatMap((e, i) =>
      ["CARD_PLAYED", "ATTACK_DECLARED", "CHAMPION_ABILITY_USED"].includes(
        e.type,
      )
        ? [i + before.events.length]
        : [],
    );
  return after.players.flatMap((p) => {
    const old = before.players.find((x) => x.id === p.id)?.presentationHealing,
      next = p.presentationHealing;
    if (
      !next ||
      next.sequence <= (old?.sequence ?? 0) ||
      next.total <= (old?.total ?? 0)
    )
      return [];
    return [
      {
        id: `${p.id}:${next.sequence}`,
        playerId: p.id,
        amount: next.total - (old?.total ?? 0),
        applications: next.sequence - (old?.sequence ?? 0),
        actionIndex: actions.length === 1 ? actions[0] : null,
      },
    ];
  });
}

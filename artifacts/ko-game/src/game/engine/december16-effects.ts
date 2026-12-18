import type { CardDefinition, CardInstance } from "../cards/types";
import type { GameState } from "../types/game-state";
import type { CardEffect } from "../effects/types";
import { getRandomCardGenerationCandidates } from "../cards/generation";
import { createDeterministicRandom, shuffle } from "../random/random";
import { vanishCard } from "./fusion";
import { getActiveCardKeywords } from "../cards/granted-text";
type Fx = Extract<CardEffect, { type: "STRUCTURED" }>;
type Runner = (
  state: GameState,
  source: CardInstance,
  effect: CardEffect,
  ids?: string[],
  context?: NonNullable<GameState["targetingState"]>["triggerContext"],
) => GameState;
const fx = (
  action: Fx["action"],
  target?: Fx["target"],
  values?: Fx["values"],
): Fx => ({ type: "STRUCTURED", action, target, values });
const pool = (state: GameState): CardDefinition[] =>
  getRandomCardGenerationCandidates([
    ...new Map(
      [...(state.cardPool ?? []), ...(state.minionACardPool ?? [])].map((d) => [
        d.id,
        d,
      ]),
    ).values(),
  ]);
/** 최신 카드 글의 선택·생성도 기존 대상 지정·손패 추가 처리를 이용한다. */
export function applyDecember16Effect(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effect: Fx,
  ids: string[] | undefined,
  context: NonNullable<GameState["targetingState"]>["triggerContext"],
  run: Runner,
): GameState | null {
  const c = effect.values?.balance;
  if (!c) return null;
  const owner = state.players.find((p) => p.id === playerId);
  if (!owner) return state;
  const apply = (s: GameState, e: CardEffect, chosen?: string[]) =>
    run(s, source, e, chosen, context);
  const random = (s: GameState, salt: string) =>
    createDeterministicRandom(
      `${s.randomSeed ?? 0}:${source.instanceId}:${s.events.length}:${salt}`,
    );
  const generate = (s: GameState, cost: number) =>
    apply(
      s,
      fx(
        "GENERATE",
        {
          zone: "HAND",
          owner: "SELF",
          selection: "RANDOM",
          randomScope: "STANDARD",
          count: 1,
          filter: { minCost: cost, maxCost: cost },
        },
        { count: 1, destination: "HAND" },
      ),
    );
  switch (c.operation) {
    case "ERASE_OTHER_WRESTLERS": {
      const targets = state.players
        .flatMap((p) => p.board)
        .filter(
          (x): x is CardInstance =>
            !!x &&
            x.instanceId !== source.instanceId &&
            x.cardType === "WRESTLER",
        );
      return targets.reduce((n, card) => vanishCard(n, card.instanceId), state);
    }
    case "GENERATE_REMAINING_GOLD_COST": {
      // 새 글의 최소 비용·등급 제한만 적용하고 예전 글의 생성 규칙은 보존한다.
      if (!Array.isArray(c.rarities)) return generate(state, owner.currentGold);
      const cost = Math.max(Number(c.minimumCost ?? 0), owner.currentGold);
      const candidates = pool(state).filter(d => d.cost === cost && (c.rarities as unknown[]).includes(d.rarity ?? 'NORMAL'));
      const definition = shuffle(candidates, random(state, 'remaining-gold'))[0];
      return definition ? apply(state, fx('GENERATE', undefined, {definitionRef:{id:definition.id},count:1,destination:'HAND'})) : state;
    }
    case "DESTROY_HAND_UPCOST": {
      const target = owner.hand.find((card) => card.instanceId === ids?.[0]);
      if (!target) return state;
      const cost = Math.min(6, target.currentCost + 1),
        before = state.events.length;
      const destroyed = apply(
        state,
        fx("DESTROY", {
          zone: "HAND",
          owner: "SELF",
          selection: "SAME_TARGET",
          count: 1,
        }),
        [target.instanceId],
      );
      if (
        !destroyed.events
          .slice(before)
          .some(
            (e) =>
              e.type === "CARD_DESTROYED" &&
              e.cardInstanceId === target.instanceId,
          )
      )
        return destroyed;
      return generate(destroyed, cost);
    }
    case "EMERGENCY_SUPPLIES": {
      // 첫 생성으로 손패가 늘기 전에 조건을 확정한다. 주문 사용 비용·손패에서의 소멸은 이미 확정된 시점이다.
      const count = owner.hand.length <= 3 || owner.deck.length <= 3 ? 3 : 1,
        candidates = pool(state);
      if (!candidates.length) return state;
      let next = state;
      for (let i = 0; i < count; i++) {
        const definition =
          candidates[
            Math.floor(random(next, "supplies:" + i)() * candidates.length)
          ]!;
        const cost = Math.max(Number(c.minimumCost ?? 1), definition.cost - 1);
        next = apply(
          next,
          fx("GENERATE", undefined, {
            definitionRef: { id: definition.id },
            count: 1,
            destination: "HAND",
            generatedModifiers: { cost: cost - definition.cost },
          }),
        );
      }
      return next;
    }
    case "MARK_DUEL": {
      const targets = state.players.flatMap((p) => {
        const cards = p.board.filter(
          (card): card is CardInstance =>
            !!card && card.cardType === "WRESTLER" && card.currentHealth > 0,
        );
        return cards.length
          ? [cards[Math.floor(random(state, "duel:" + p.id)() * cards.length)]!]
          : [];
      });
      let next = state;
      for (const card of targets)
        next = apply(
          next,
          fx(
            "ADD_KEYWORD",
            { zone: "BOARD", owner: "ALL", selection: "SAME_TARGET", count: 1 },
            { keyword: "WANTED", resolvedAutomaticTarget: true },
          ),
          [card.instanceId],
        );
      if (Number(c.retirementDamage) > 0) return {
        ...next,
        pendingWantedRetirementPenalties: [
          ...(next.pendingWantedRetirementPenalties ?? []).filter(p => p.turn === state.turn),
          { id: `${source.instanceId}:wanted-retire:${state.events.length}`, playerId,
            sourceCard: structuredClone(source), turn: state.turn, amount: Number(c.retirementDamage),
            registeredEventIndex: next.events.length, processedEventIndices: [] },
        ],
      };
      if (!targets.length) return next;
      return {
        ...next,
        pendingDuelWagers: [
          ...(next.pendingDuelWagers ?? []),
          {
            id: `${source.instanceId}:duel:${state.events.length}`,
            playerId,
            sourceCard: structuredClone(source),
            registeredEventIndex: next.events.length,
            targets: targets.map((c) => c.instanceId),
          },
        ],
      };
    }
    default:
      return null;
  }
}

/** 최신 듀얼: 이번 턴의 모든 수배 선수 리타이어에 반응하며, 파괴·소멸에는 반응하지 않는다. */
export function resolveWantedRetirementPenalties(state: GameState, playerId: string, card: CardInstance, run: (state: GameState, playerId: string, source: CardInstance, effect: CardEffect) => GameState): GameState {
  if (!state.pendingWantedRetirementPenalties?.length) return state;
  const active = state.pendingWantedRetirementPenalties.filter(p => p.turn === state.turn);
  let next = active.length === state.pendingWantedRetirementPenalties.length ? state : { ...state, pendingWantedRetirementPenalties: active.length ? active : undefined };
  if (card.cardType !== 'WRESTLER' || !getActiveCardKeywords(card).includes('WANTED')) return next;
  let index = state.events.length - 1;
  while (index >= 0 && !(state.events[index]!.type === 'CARD_RETIRED' && state.events[index]!.cardInstanceId === card.instanceId)) index--;
  if (index < 0) return next;
  for (const p of active) {
    if (index < p.registeredEventIndex || p.processedEventIndices.includes(index)) continue;
    next = { ...next, pendingWantedRetirementPenalties: next.pendingWantedRetirementPenalties?.map(x => x.id === p.id ? { ...x, processedEventIndices: [...x.processedEventIndices, index] } : x) };
    next = run(next, p.playerId, p.sourceCard, fx('DAMAGE', { zone: 'PLAYER', owner: playerId === p.playerId ? 'SELF' : 'ENEMY', selection: 'SELF', count: 1 }, { amount: p.amount }));
  }
  return next;
}
/** 첫 제거 이벤트를 한 번만 처리한다. 사용한 주문이 소멸해도 유지되며 표적의 소멸·반환은 패배로 세지 않는다. */
export function resolveDuelWagers(
  state: GameState,
  run: (
    state: GameState,
    playerId: string,
    source: CardInstance,
    effect: CardEffect,
    ids?: string[],
  ) => GameState,
): GameState {
  if (!state.pendingDuelWagers?.length) return state;
  let next = state;
  for (const wager of state.pendingDuelWagers) {
    if (!next.pendingDuelWagers?.some((w) => w.id === wager.id)) continue;
    const event = next.events
      .slice(wager.registeredEventIndex)
      .find(
        (e) =>
          ["CARD_RETIRED", "CARD_DESTROYED"].includes(e.type) &&
          wager.targets.includes(
            e.target?.type === "CARD"
              ? e.target.cardInstanceId
              : (e.cardInstanceId ?? ""),
          ),
      );
    if (!event?.playerId) continue;
    next = {
      ...next,
      pendingDuelWagers: next.pendingDuelWagers?.filter(
        (w) => w.id !== wager.id,
      ),
    };
    const hand =
      next.players
        .find((p) => p.id === event.playerId)
        ?.hand.filter((card) => card.cardType === "WRESTLER") ?? [];
    const random = createDeterministicRandom(
      `${next.randomSeed ?? 0}:${wager.id}:${next.events.length}:loser`,
    );
    const chosen = shuffle(hand, random).slice(0, 2);
    for (const card of chosen)
      next = run(
        next,
        wager.playerId,
        wager.sourceCard,
        fx(
          "ADD_KEYWORD",
          {
            zone: "HAND",
            owner: event.playerId === wager.playerId ? "SELF" : "ENEMY",
            selection: "SAME_TARGET",
            count: 1,
          },
          { keyword: "WANTED", resolvedAutomaticTarget: true },
        ),
        [card.instanceId],
      );
  }
  return next;
}

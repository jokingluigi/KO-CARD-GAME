import type { CardInstance } from "../cards/types";
import { resetCardAfterLeavingBoard } from "../cards/zone-state";
import { firstVacantBoardSlot } from "./board-capacity";
import { enterField } from "./enter-field";
import { addCardsToHand } from "./hand-addition";
import { createDeterministicRandom, shuffle } from "../random/random";
import { matchTurnNumber } from "../../../../../lib/game-engine/src/rules";
import { destroyCard } from "./destroy-card";
import { resolveBoardDestructionListeners } from "../effects/effect-engine";
import type { GameState } from "../types/game-state";
import type { CardEffect } from "../effects/types";
import { generateCardInstance } from "../cards/generation";
import { applyEffect } from "../effects/effect-engine";
import { activeBattlefieldEffect } from "./battlefield";

function run(
  state: GameState,
  playerId: string,
  effect: CardEffect,
): GameState {
  const source = generateCardInstance(
    {
      id: `battlefield:${state.battlefield?.id}`,
      name: "전장 효과",
      cardType: "WRESTLER",
      cost: 0,
      attack: 0,
      health: 1,
      rulesText: "",
      keywords: [],
      abilities: [],
      isToken: true,
      isChampionToken: false,
    },
    { instanceId: `battlefield:${state.battlefield?.id}` },
  );
  return applyEffect(state, playerId, source, effect);
}
export function battlefieldTurnStart(
  state: GameState,
  playerId: string,
): GameState {
  if (state.status !== "IN_PROGRESS") return state;
  const effect = activeBattlefieldEffect(state);
  if (!effect || state.battlefield?.lastStartTurn === state.turn) return state;
  state = {
    ...state,
    battlefield: { ...state.battlefield!, lastStartTurn: state.turn },
  };
  if (effect.type === "FIRST_CARD_COST") {
    state = battlefieldCardPlayed(
      state,
      state.battlefield!.market?.playerId ?? playerId,
    );
    const owner = state.players.find((p) => p.id === playerId)!;
    const costs = Object.fromEntries(
      owner.hand.map((c) => [c.instanceId, c.currentCost]),
    );
    return {
      ...state,
      battlefield: {
        ...state.battlefield!,
        market: { turn: state.turn, playerId, costs },
      },
      players: state.players.map((p) =>
        p.id !== playerId
          ? p
          : { ...p, hand: p.hand.map((c) => ({ ...c, currentCost: 3 })) },
      ),
    };
  }
  if (effect.type === "NUKE_TENTH") {
    const round = matchTurnNumber(state.turn);
    if (round % 10 !== 0 || state.battlefield!.lastNukeRound === round)
      return state;
    let next: GameState = {
      ...state,
      battlefield: { ...state.battlefield!, lastNukeRound: round },
    };
    const start = next.events.length;
    const victims = next.players.flatMap((p) =>
      p.board
        .filter((c): c is CardInstance => !!c && c.cardType === "WRESTLER")
        .map((card) => ({ owner: p.id, id: card.instanceId })),
    );
    for (const victim of victims) {
      const r = destroyCard(next, victim.owner, victim.id, {
        ignoreProtection: true,
        deferListeners: true,
        sourceInstanceId: `battlefield:${state.battlefield!.id}`,
      });
      if (r.success) next = r.state;
    }
    const end = next.events.length;
    for (let i = start; i < end; i++)
      next = resolveBoardDestructionListeners(next, i);
    return next;
  }
  if (effect?.type === "DRAW_START")
    return run(state, playerId, {
      type: "STRUCTURED",
      action: "DRAW",
      values: { amount: effect.amount },
    });
  if (effect?.type === "HEAL_START")
    return run(state, playerId, {
      type: "STRUCTURED",
      action: "HEAL",
      target: { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
      values: { amount: effect.amount },
    });
  if (effect?.type === "GOLD_START")
    return run(state, playerId, { type: "GAIN_GOLD", amount: effect.amount });
  return state;
}
export function battlefieldTurnEnd(
  state: GameState,
  playerId: string,
): GameState {
  if (
    !state.battlefield?.activatedAtTurn ||
    state.status !== "IN_PROGRESS" ||
    state.battlefield.lastEndTurn === state.turn
  )
    return state;
  if (state.targetingState?.active) return state;
  const next = {
      ...state,
      battlefield: { ...state.battlefield, lastEndTurn: state.turn },
    },
    effect = activeBattlefieldEffect(next);
  if (effect?.type === "GENERATE_END" || effect?.type === "GENERATE_FULL_END")
    return run(next, playerId, {
      type: "STRUCTURED",
      action: "GENERATE",
      target: {
        zone: "HAND",
        owner: "SELF",
        selection: "RANDOM",
        randomScope: effect.type === "GENERATE_FULL_END" ? "FULL" : "STANDARD",
        count: 1,
      },
      values: { destination: "HAND", count: 1 },
    });
  if (effect?.type === "REFILL_HAND") {
    const count = Math.max(
      0,
      effect.amount -
        (next.players.find((p) => p.id === playerId)?.hand.length ??
          effect.amount),
    );
    return count
      ? run(next, playerId, {
          type: "STRUCTURED",
          action: "DRAW",
          values: { amount: count },
        })
      : next;
  }
  if (effect?.type === "BUFF_HAND_END" || effect?.type === "BUFF_BOARD_END")
    return run(next, playerId, {
      type: "STRUCTURED",
      action: "BUFF",
      target: {
        zone: effect.type === "BUFF_HAND_END" ? "HAND" : "BOARD",
        owner: "SELF",
        cardType: "WRESTLER",
        selection: "ALL",
        count: 100,
      },
      values: { attack: effect.attack, health: effect.health },
    });
  if (effect?.type === "DAMAGE_END")
    return run(next, playerId, {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
      values: { amount: effect.amount },
    });
  return next;
}

/** 검토한 제거 사건을 한 번만 처리한다. 경기 저장/재접속·중복 리스너 호출에도 유지한다. */
function claim(state: GameState, key: string): GameState | null {
  if (!state.battlefield || state.battlefield.resolvedEvents?.includes(key))
    return null;
  return {
    ...state,
    battlefield: {
      ...state.battlefield,
      resolvedEvents: [...(state.battlefield.resolvedEvents ?? []), key],
    },
  };
}
function shuffledBack(
  state: GameState,
  playerId: string,
  card: CardInstance,
  fromGrave: boolean,
): GameState {
  const owner = state.players.find((p) => p.id === playerId);
  if (
    !owner ||
    (fromGrave &&
      !owner.graveyard.some((c) => c.instanceId === card.instanceId))
  )
    return state;
  const reset = resetCardAfterLeavingBoard(
    card,
    state.cardPool?.find((d) => d.id === card.definitionId),
  );
  const returned = {
    ...reset,
    instanceId: fromGrave
      ? card.instanceId
      : `${card.instanceId}:recycle:${state.events.length}`,
  };
  return {
    ...state,
    players: state.players.map((p) =>
      p.id !== playerId
        ? p
        : {
            ...p,
            graveyard: fromGrave
              ? p.graveyard.filter((c) => c.instanceId !== card.instanceId)
              : p.graveyard,
            deck: shuffle(
              [...p.deck, returned],
              createDeterministicRandom(
                `${state.randomSeed ?? 0}:${state.turn}:${state.events.length}:${card.instanceId}:battlefield-recycle`,
              ),
            ),
          },
    ),
  };
}
export function battlefieldRetired(
  state: GameState,
  playerId: string,
  card: CardInstance,
): GameState {
  const type = activeBattlefieldEffect(state)?.type;
  if (
    card.cardType !== "WRESTLER" ||
    !["REVIVE_WEAKER", "RECYCLE", "LOSS_DAMAGE"].includes(type ?? "")
  )
    return state;
  let index = -1;
  for (let i = state.events.length - 1; i >= 0; i--)
    if (
      state.events[i].type === "CARD_RETIRED" &&
      state.events[i].cardInstanceId === card.instanceId
    ) {
      index = i;
      break;
    }
  if (index < 0) return state;
  const next = claim(state, `retire:${index}:${card.instanceId}`);
  if (!next) return state;
  if (type === "LOSS_DAMAGE")
    return run(next, playerId, {
      type: "STRUCTURED",
      action: "DAMAGE",
      target: { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
      values: { amount: 2 },
    });
  if (type === "RECYCLE") return shuffledBack(next, playerId, card, true);
  const owner = next.players.find((p) => p.id === playerId),
    slot = firstVacantBoardSlot(next, playerId),
    health = card.maxHealth - 2;
  if (
    !owner ||
    slot < 0 ||
    health <= 0 ||
    !owner.graveyard.some((c) => c.instanceId === card.instanceId)
  )
    return next;
  const revived = {
    ...resetCardAfterLeavingBoard(
      card,
      next.cardPool?.find((d) => d.id === card.definitionId),
    ),
    currentAttack: Math.max(0, card.currentAttack - 2),
    currentHealth: health,
    maxHealth: health,
  };
  const removed = {
    ...next,
    players: next.players.map((p) =>
      p.id !== playerId
        ? p
        : {
            ...p,
            graveyard: p.graveyard.filter(
              (c) => c.instanceId !== card.instanceId,
            ),
          },
    ),
  };
  return enterField(
    removed,
    playerId,
    revived,
    slot as 0 | 1 | 2 | 3,
    { type: "CARD", cardInstanceId: `battlefield:${next.battlefield!.id}` },
    undefined,
    "REVIVE",
  );
}
export function battlefieldDestroyed(
  state: GameState,
  eventIndex: number,
): GameState {
  const event = state.events[eventIndex];
  if (
    activeBattlefieldEffect(state)?.type !== "LOSS_DAMAGE" ||
    event?.type !== "CARD_DESTROYED" ||
    event.cardType !== "WRESTLER" ||
    !event.playerId
  )
    return state;
  const next = claim(state, `destroy:${eventIndex}:${event.cardInstanceId}`);
  return next
    ? run(next, event.playerId, {
        type: "STRUCTURED",
        action: "DAMAGE",
        target: { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
        values: { amount: 2 },
      })
    : state;
}
export function battlefieldTechnique(
  state: GameState,
  playerId: string,
  card: CardInstance,
): GameState {
  const type = activeBattlefieldEffect(state)?.type;
  if (type !== "COPY_SPELL" && type !== "RECYCLE") return state;
  let castIndex = -1;
  for (let i = state.events.length - 1; i >= 0; i--)
    if (
      state.events[i].type === "CARD_PLAYED" &&
      state.events[i].cardInstanceId === card.instanceId
    ) {
      castIndex = i;
      break;
    }
  const next = claim(
    state,
    `spell:${castIndex < 0 ? state.events.length : castIndex}:${card.instanceId}`,
  );
  if (!next) return state;
  if (type === "RECYCLE") return shuffledBack(next, playerId, card, false);
  const copy = {
    ...structuredClone(card),
    instanceId: `${card.instanceId}:battlefield-copy:${state.events.length}`,
    currentCost: card.currentCost + 1,
    isGenerated: true,
    boardSlot: null,
  };
  const generated: GameState = {
    ...next,
    events: [
      ...next.events,
      {
        type: "CARD_GENERATED",
        playerId,
        cardInstanceId: copy.instanceId,
        cardDefinitionId: card.definitionId,
        cardType: card.cardType,
        source: {
          type: "CARD",
          cardInstanceId: `battlefield:${next.battlefield!.id}`,
        },
        reason: "GENERATE",
      },
    ],
  };
  return addCardsToHand(generated, playerId, [{ card: copy }]);
}
/** 비용 확정 직후 첫 카드 표시를 소비한다. 실패한 선택/무료 능력/소환에는 호출하지 않는다. */
export function battlefieldCardPlayed(
  state: GameState,
  playerId: string,
): GameState {
  const market = state.battlefield?.market;
  if (!market || market.playerId !== playerId) return state;
  return {
    ...state,
    battlefield: { ...state.battlefield!, market: undefined },
    players: state.players.map((p) =>
      p.id !== playerId
        ? p
        : {
            ...p,
            hand: p.hand.map((c) =>
              market.costs[c.instanceId] === undefined
                ? c
                : {
                    ...c,
                    currentCost: Math.max(
                      0,
                      market.costs[c.instanceId] + c.currentCost - 3,
                    ),
                  },
            ),
          },
    ),
  };
}

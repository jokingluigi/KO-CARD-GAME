/** 새 이벤트 중 컷인을 띄울 순간을 고른다 (화면 없는 순수 계산이라 따로 검사한다). */
import { getCardDefinition, type GameState } from "@/game";
import type { GameEvent } from "@/game/events/types";

export type CutinRequest = { id: string; kind: "ABILITY" | "FINISHER"; playerId: string; definitionId?: string };

export function definitionOf(state: GameState, id: string | undefined) {
  if (!id) return undefined;
  return state.cardPool?.find(d => d.id === id) ?? getCardDefinition(id);
}

export function isFinisherDefinition(state: GameState, id: string | undefined) {
  const d = definitionOf(state, id);
  return Boolean(d && d.cardType === "TECHNIQUE" && d.rarity === "CHAMPION" && d.isChampionToken);
}

/** 새로 들어온 이벤트에서 띄울 컷인을 고른다 (피니셔가 있으면 피니셔 우선). */
export function pickCutin(state: GameState, events: { event: GameEvent; key: string }[]): CutinRequest | null {
  const finisher = events.find(({ event }) => event.type === "CARD_PLAYED" && event.playerId && isFinisherDefinition(state, event.cardDefinitionId));
  if (finisher) return { id: finisher.key, kind: "FINISHER", playerId: finisher.event.playerId!, definitionId: finisher.event.cardDefinitionId };
  const ability = events.find(({ event }) => event.type === "CHAMPION_ABILITY_USED" && event.playerId);
  if (ability) return { id: ability.key, kind: "ABILITY", playerId: ability.event.playerId! };
  return null;
}


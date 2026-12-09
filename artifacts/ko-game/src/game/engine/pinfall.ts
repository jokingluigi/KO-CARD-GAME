import type { CardInstance } from "../cards/types";
import { getActiveCardAbilities } from "../cards/granted-text";
import type { EventAttribution, GameEvent } from "../events/types";
import type { GameState } from "../types/game-state";

const PANDORA_CHAMPION_ID = "bcffab96-f61f-497e-b60b-de5a869837d3";
// 대폭주로 바뀌는 '판도라(폭주)' 챔피언도 같은 판도라 고유 능력(핀폴 시 회복)을 쓴다.
const PANDORA_CHAMPION_IDS = new Set([PANDORA_CHAMPION_ID, "57d906c3-80ab-4ed9-8f0d-cbf049d51df6"]);

/** Identify the actual ability source, not a child card sharing its parent context. */
export function isPandoraAbilitySource(
  source: CardInstance,
  context?: EventAttribution,
): boolean {
  return Boolean(
    context?.sourceActionType === "USE_CHAMPION_ABILITY" &&
    PANDORA_CHAMPION_IDS.has(context.sourceChampionDefinitionId ?? "") &&
    context.sourceChampionInstanceId === source.instanceId,
  );
}

/** Snapshot effect eligibility at damage application, before reactions change its source. */
export function effectCanPinfall(
  source: CardInstance,
  context?: EventAttribution,
): boolean {
  if (isPandoraAbilitySource(source, context)) return true;
  return (
    !source.isAbilityDisabled &&
    getActiveCardAbilities(source).some(
      (ability) => ability.trigger === "EXACT_ZERO_DAMAGE",
    )
  );
}

export function damageCanPinfall(state: GameState, damage: GameEvent): boolean {
  if (
    damage.type !== "DAMAGE_DEALT" ||
    damage.target?.type !== "CARD" ||
    damage.source?.type !== "CARD"
  )
    return false;
  const sourceId = damage.source.cardInstanceId;
  const source = state.players
    .flatMap((player) => [
      ...player.board,
      ...player.hand,
      ...player.deck,
      ...player.graveyard,
      ...player.removedFromGame,
    ])
    .find((card) => card?.instanceId === sourceId);
  // COMBAT is emitted only for the physical hit, separately from attack-triggered effects.
  if (damage.reason === "COMBAT")
    return Boolean(source && (source.cardType ?? "WRESTLER") === "WRESTLER");
  if (damage.reason !== "CARD_EFFECT") return false;
  if (damage.pinfallEligible !== undefined) return damage.pinfallEligible;
  // Compatibility for unfinished damage chains saved before the explicit snapshot.
  return Boolean(source && effectCanPinfall(source, damage.sourceContext));
}

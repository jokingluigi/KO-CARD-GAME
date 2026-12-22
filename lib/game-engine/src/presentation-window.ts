import type { GameState } from "../../../artifacts/ko-game/src/game/types/game-state";
import type { GameEvent } from "../../../artifacts/ko-game/src/game/events/types";

export const MAX_FORCED_PRESENTATION_MS = 10000;
/** 고유 연출이 있는 카드는 실제 연출 길이만큼 시간을 준다(2026-12-23).
 * 피니셔: 카드 화면 2.6초 + 직전 장면 + '쾅' ≈ 4.8초. 예전엔 1.4초로 쳐서 소환되는 카드의 등장이 중간에 잘렸다. */
const FINISHER_PLAY_MS = 5000;
const SIGNATURE_ENTER_MS = 2600;
export type PresentationWeight = "FINISHER" | "SIGNATURE" | undefined;
export const MAX_PRESENTATION_CREDIT_PER_TURN_MS = 30000;
/** Trusted event-derived playback allowance. Never accepts a client duration.
 * Optional emotes, logs and help earn no time. A burst always has a finite cap. */
export function forcedPresentationMs(
  events: readonly GameEvent[],
  weightOf: (cardInstanceId: string) => PresentationWeight = () => undefined,
): number {
  const costs: Partial<Record<GameEvent["type"], number>> = {
    CARD_PLAYED: 1400,
    ATTACK_DECLARED: 1100,
    ENTER_FIELD: 800,
    DAMAGE_DEALT: 550,
    CARD_RETIRED: 500,
    CARD_DESTROYED: 500,
    CARD_REMOVED: 500,
    CARD_VANISHED: 500,
    FUSION: 800,
    CARD_TRANSFORMED: 900,
    CHAMPION_QUEST_COMPLETED: 4100,
  };
  const costOf = (event: GameEvent) => {
    const base = costs[event.type] ?? 0;
    if (!event.cardInstanceId || (event.type !== "CARD_PLAYED" && event.type !== "ENTER_FIELD")) return base;
    const weight = weightOf(event.cardInstanceId);
    if (event.type === "CARD_PLAYED") return weight === "FINISHER" ? FINISHER_PLAY_MS : base;
    return weight === "SIGNATURE" ? SIGNATURE_ENTER_MS : base;
  };
  if (
    !events.some(
      (event) => event.type !== "DAMAGE_DEALT" && (costs[event.type] ?? 0) > 0,
    )
  )
    return 0;
  return Math.min(
    MAX_FORCED_PRESENTATION_MS,
    events.reduce((ms, e) => ms + costOf(e), 0),
  );
}
/** 피니셔 주문인지, 고유 등장 연출이 있는 등급(레전더리·챔피언)의 선수인지 */
function presentationWeights(...states: GameState[]) {
  return (id: string): PresentationWeight => {
    for (const state of states) for (const player of state.players)
      for (const card of [...player.board, ...player.hand, ...player.graveyard, ...player.deck]) {
        if (!card || card.instanceId !== id) continue;
        const definition = state.cardPool?.find((entry) => entry.id === card.definitionId);
        const champion = card.isChampionToken === true || definition?.isChampionToken === true;
        if ((card.cardType ?? definition?.cardType) === "TECHNIQUE") return champion ? "FINISHER" : undefined;
        return champion || definition?.rarity === "LEGENDARY" || definition?.rarity === "CHAMPION" ? "SIGNATURE" : undefined;
      }
    return undefined;
  };
}
export function withPresentationWindow(
  previous: GameState,
  next: GameState,
  now: number,
): GameState {
  if (next.status === "FINISHED")
    return { ...next, presentationDeadlineAt: undefined };
  const sameTurn =
    previous.turn === next.turn &&
    previous.activePlayerId === next.activePlayerId;
  const used = sameTurn ? (previous.presentationTurnCreditMs ?? 0) : 0;
  const requested = forcedPresentationMs(
    next.events.slice(previous.events.length),
    presentationWeights(next, previous),
  );
  const budget = Math.min(
    requested,
    Math.max(0, MAX_PRESENTATION_CREDIT_PER_TURN_MS - used),
  );
  const base = Math.max(now, previous.presentationDeadlineAt ?? now);
  const until = Math.min(now + MAX_FORCED_PRESENTATION_MS, base + budget);
  const added = Math.max(0, until - base);
  return {
    ...next,
    presentationDeadlineAt: requested ? until : previous.presentationDeadlineAt,
    presentationClockMs: added
      ? (previous.presentationClockMs ?? 0) + added
      : previous.presentationClockMs,
    presentationTurnCreditMs: used + added || undefined,
  };
}

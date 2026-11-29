import type { GameState } from "../../../artifacts/ko-game/src/game/types/game-state";
import type { GameEvent } from "../../../artifacts/ko-game/src/game/events/types";

export const MAX_FORCED_PRESENTATION_MS = 8000;
export const MAX_PRESENTATION_CREDIT_PER_TURN_MS = 30000;
/** Trusted event-derived playback allowance. Never accepts a client duration.
 * Optional emotes, logs and help earn no time. A burst always has a finite cap. */
export function forcedPresentationMs(events: readonly GameEvent[]): number {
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
  if (
    !events.some(
      (event) => event.type !== "DAMAGE_DEALT" && (costs[event.type] ?? 0) > 0,
    )
  )
    return 0;
  return Math.min(
    MAX_FORCED_PRESENTATION_MS,
    events.reduce((ms, e) => ms + (costs[e.type] ?? 0), 0),
  );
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

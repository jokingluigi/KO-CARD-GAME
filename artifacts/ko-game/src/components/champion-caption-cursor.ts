import type { GameEvent } from "@/game/events/types";
import { presentationEventKey } from "./presentation-feedback-utils";
/** Append-only snapshots are the common path. Rebased snapshots retain the old dedup fallback. */
export class ChampionCaptionCursor {
  private count = 0;
  private tail = "";
  private seen = new Set<string>();
  constructor(events: GameEvent[]) {
    this.take(events);
  }
  take(events: GameEvent[]) {
    const append =
      this.count <= events.length &&
      (!this.count ||
        presentationEventKey(
          events[this.count - 1]!,
          this.count - 1,
          events,
        ) === this.tail);
    const fresh: Array<{ event: GameEvent; id: string }> = [];
    for (let index = append ? this.count : 0; index < events.length; index++) {
      const event = events[index]!,
        id = presentationEventKey(event, index, events);
      if (!this.seen.has(id)) {
        this.seen.add(id);
        fresh.push({ event, id });
      }
    }
    this.count = events.length;
    this.tail = this.count
      ? presentationEventKey(events[this.count - 1]!, this.count - 1, events)
      : "";
    return fresh;
  }
}

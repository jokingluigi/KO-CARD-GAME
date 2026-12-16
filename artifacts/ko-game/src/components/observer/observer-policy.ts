import { type ObserverConfig, type ObserverKind } from "@workspace/cosmetics";
export type ObserverEvent = {
  gameId: string;
  key: string;
  group?: string;
  kind: ObserverKind;
  major?: boolean;
};
export const OBSERVER_EVENT = "ko-observer-reaction";
export function notifyObserver(event: ObserverEvent) {
  if (typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent(OBSERVER_EVENT, { detail: event }));
}
export const priority: Record<ObserverKind, number> = {
  observe: 0,
  skeptical: 1,
  intrigued: 2,
  startled: 3,
  relieved: 4,
  impressed: 5,
};
export type ObserverCandidate = ObserverEvent & { at: number; expires: number };
/** 한 경기의 중복·빈도·우선순위만 관리한다. 전투 상태를 변경하지 않는다. */
export class ObserverPolicy {
  seen = new Set<string>();
  groups = new Set<string>();
  pending: ObserverCandidate | null = null;
  lastAt = -Infinity;
  lastOrdinary = -Infinity;
  ordinaryCount = 0;
  lastLine = "";
  offer(event: ObserverEvent, now: number, config: ObserverConfig) {
    if (!config.enabled || !config.reactions[event.kind].enabled) return;
    const key = event.key + ":" + event.kind,
      group = event.group ? event.group + ":" + event.kind : null;
    if (this.seen.has(key) || (group && this.groups.has(group))) return;
    this.seen.add(key);
    if (group) this.groups.add(group);
    if (this.seen.size > 512)
      this.seen.delete(this.seen.values().next().value!);
    if (this.groups.size > 128)
      this.groups.delete(this.groups.values().next().value!);
    const next = {
      ...event,
      at: now,
      expires: now + (event.major ? 6000 : 2000),
    };
    if (
      !this.pending ||
      this.pending.expires <= now ||
      priority[next.kind] > priority[this.pending.kind]
    )
      this.pending = next;
  }
  take(now: number, config: ObserverConfig) {
    const p = this.pending;
    if (!p) return null;
    if (p.expires <= now) {
      this.pending = null;
      return null;
    }
    if (
      now - this.lastAt < config.majorInterval * 1000 ||
      (!p.major &&
        (this.ordinaryCount >= 5 ||
          now - this.lastOrdinary < config.ordinaryInterval * 1000))
    ) {
      this.pending = null;
      return null;
    }
    this.pending = null;
    this.lastAt = now;
    if (!p.major) {
      this.lastOrdinary = now;
      this.ordinaryCount++;
    }
    const lines = config.reactions[p.kind].lines,
      alternatives = lines.filter((l) => l !== this.lastLine);
    const line =
      (alternatives.length ? alternatives : lines)[
        Math.floor(Math.random() * (alternatives.length || lines.length))
      ] ?? "";
    this.lastLine = line;
    return {
      ...p,
      line,
      duration: line
        ? Math.max(2800, Math.min(6500, 1200 + [...line].length * 100))
        : 1600,
    };
  }
}

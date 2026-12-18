import type { GameEvent } from '../../game/events/types';

/**
 * 고유 연출 ↔ 대전 화면 연결부 (화면 표시 전용).
 * - 대전 화면이 새 사건(이벤트)을 받으면 '이 카드가 일으킨 사건'을 여기 맡겨 둔다 → 연출이 대상 카드를 안다.
 * - 효과 반짝임(침묵·기절 등)은 연출이 '쾅' 하는 순간까지 기다렸다가 나온다 → 카드 효과와 연출이 같이 터진다.
 */

/** 이 카드의 '효과'로 일어난 사건인가 (카드를 낸 것·비용 지불·자기 등장은 효과가 아니다) */
export function isEffectOf(e: GameEvent, id: string) {
  if (e.source?.type !== 'CARD' || e.source.cardInstanceId !== id) return false;
  if (e.type === 'CARD_PLAYED' || (e.type === 'ENTER_FIELD' && e.cardInstanceId === id)) return false;
  if (e.type === 'GOLD_CHANGED' && e.reason === 'CARD_COST') return false;
  return true;
}

export type StashedEffects = { events: GameEvent[]; silenced: string[]; at: number };
const stash = new Map<string, StashedEffects>();
const hit = new Map<string, number>();
const waiting = new Map<string, Array<() => void>>();
const listeners = new Map<string, () => void>();
/** 맡겨 둔 사건에 이 카드가 일으킨 결과가 붙으면 알려 준다 */
export function onSignatureEffects(instanceId: string, fn: (() => void) | null) { if (fn) listeners.set(instanceId, fn); else listeners.delete(instanceId); }

export function stashSignatureEffects(instanceId: string, events: GameEvent[], silenced: string[]) {
  stash.set(instanceId, { events, silenced, at: Date.now() });
  if (stash.size > 24) stash.delete(stash.keys().next().value!);
}
/**
 * 효과 결과가 카드 내는 사건과 따로(다음 묶음으로) 오는 경우가 있다 → 이미 맡겨 둔 카드가 일으킨 사건이면 뒤에 붙인다.
 * 아직 '쾅'이 안 된 카드 id를 돌려준다(그 카드의 효과 반짝임도 기다리게).
 */
export function appendSignatureEffects(events: GameEvent[], silenced: string[]): string | null {
  let pending: string | null = null;
  for (const [id, value] of stash) {
    if (Date.now() - value.at > 20_000) continue;
    const mine = events.filter((e) => isEffectOf(e, id));
    const late = awaitingLate.has(id) && (mine.length > 0 || silenced.length > 0);
    if (!mine.length && !late && (hit.has(id) || !silenced.length)) continue;
    value.events = [...value.events, ...mine];
    // 침묵은 사건 없이 상태로만 오기도 한다 → 아직 '쾅' 전인 카드에는 새로 침묵된 카드를 붙여 둔다.
    value.silenced = [...new Set([...value.silenced, ...silenced])];
    if (late) {
      // 카드 연출이 끝난 뒤에 결과가 왔다 → 효과 부분만 따로 틀고, 그 '쾅'까지 효과 반짝임을 기다리게 한다.
      awaitingLate.delete(id); hit.delete(id); pending = id;
      lateHandler?.(id);
      continue;
    }
    if (!hit.has(id)) pending = id;
    listeners.get(id)?.();
  }
  return pending;
}

/* ── 착지 뒤에 결과가 오는 카드 ── */
const awaitingLate = new Set<string>();
let lateHandler: ((id: string) => void) | null = null;
export function setLateSignatureHandler(fn: (id: string) => void) { lateHandler = fn; }
export function markAwaitingLate(id: string) { awaitingLate.add(id); if (awaitingLate.size > 12) awaitingLate.delete(awaitingLate.values().next().value!); }

/* ── 효과 부분만 따로 트는 동안 게임의 숫자·파괴 연출을 붙잡아 두는 표시 ── */
let holdCount = 0;
const holdSubs = new Set<() => void>();
export function holdSignature(on: boolean) { holdCount = Math.max(0, holdCount + (on ? 1 : -1)); for (const fn of holdSubs) fn(); }
export function subscribeSignatureHold(fn: () => void) { holdSubs.add(fn); return () => { holdSubs.delete(fn); }; }
export function signatureHoldActive() { return holdCount > 0; }

export function signatureEffects(instanceId: string): StashedEffects | null {
  const value = stash.get(instanceId);
  return value && Date.now() - value.at < 20_000 ? value : null;
}

/** 연출이 '효과가 터지는 순간'에 부른다(넘기기·움직임 줄이기·화면 숨김일 때도 꼭 부른다). */
export function signalSignatureHit(instanceId: string) {
  hit.set(instanceId, Date.now());
  if (hit.size > 24) hit.delete(hit.keys().next().value!);
  const list = waiting.get(instanceId);
  waiting.delete(instanceId);
  for (const fn of list ?? []) fn();
}

/** 연출의 '쾅'까지 기다렸다가 fn을 부른다. 연출이 안 나오는 경우를 위해 최대 maxMs만 기다린다. */
export function whenSignatureHit(instanceId: string, fn: () => void, maxMs = 4200) {
  const when = hit.get(instanceId);
  if (when !== undefined && Date.now() - when < 20_000) { fn(); return; }
  let done = false;
  const run = () => { if (done) return; done = true; fn(); };
  waiting.set(instanceId, [...(waiting.get(instanceId) ?? []), run]);
  setTimeout(run, maxMs);
}

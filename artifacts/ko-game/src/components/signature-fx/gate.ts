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
  if (e.type === 'GOLD_CHANGED' && (e.reason === 'CARD_COST' || e.reason === 'CARD_EFFECT_COST')) return false;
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
  holdStats(instanceId, events.filter((e) => isEffectOf(e, instanceId)));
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
      holdStats(id, mine);
      lateHandler?.(id);
      continue;
    }
    if (!hit.has(id)) { pending = id; holdStats(id, mine); }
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
/** 피니셔 고유 연출이 도는 중 — 피니셔가 소환하는 카드는 '쾅' 뒤에 날아온다(2026-12-23: 화면 가득 피니셔 카드 뒤에서 먼저 내려앉던 것) */
let finisherCount = 0;
export function holdFinisher(on: boolean) { finisherCount = Math.max(0, finisherCount + (on ? 1 : -1)); for (const fn of holdSubs) fn(); }
export function finisherActive() { return finisherCount > 0; }

export function signatureEffects(instanceId: string): StashedEffects | null {
  const value = stash.get(instanceId);
  return value && Date.now() - value.at < 20_000 ? value : null;
}

/** 연출이 '효과가 터지는 순간'에 부른다(넘기기·움직임 줄이기·화면 숨김일 때도 꼭 부른다). */
export function signalSignatureHit(instanceId: string) {
  hit.set(instanceId, Date.now());
  coveredUntil.set(instanceId, Date.now() + 2500);
  if (coveredUntil.size > 24) coveredUntil.delete(coveredUntil.keys().next().value!);
  releaseStats(instanceId);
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

/* ── 숫자 붙잡기: 연출의 '쾅' 전에는 효과로 바뀐 공격력·체력 숫자를 바뀌기 전 값으로 보여 준다(화면 표시 전용) ── */
type Shift = { attack: number; health: number; text: boolean };
const statShift = new Map<string, Map<string, Shift>>();
let statVersion = 0;
const bumpStats = () => { statVersion++; for (const fn of holdSubs) fn(); };
function holdStats(signatureId: string, events: GameEvent[]) {
  const shifts = statShift.get(signatureId) ?? new Map<string, Shift>();
  let changed = false;
  for (const e of events) {
    // 받은 글(어둠의 기사 같은 임명)도 '쾅' 전에는 아직 안 붙은 것처럼
    if (e.type === 'CARD_TEXT_GRANTED' && e.cardInstanceId) {
      const cur = shifts.get(e.cardInstanceId) ?? { attack: 0, health: 0, text: false };
      cur.text = true; shifts.set(e.cardInstanceId, cur); changed = true;
      continue;
    }
    if (e.type !== 'STAT_CHANGED' || !e.cardInstanceId || !e.delta) continue;
    const kind = e.stat === 'attack' ? 'attack' : e.stat === 'health' || e.stat === 'currentHealth' ? 'health' : null;
    if (!kind) continue;
    const cur = shifts.get(e.cardInstanceId) ?? { attack: 0, health: 0, text: false };
    cur[kind] -= e.delta;
    shifts.set(e.cardInstanceId, cur);
    changed = true;
  }
  if (!changed) return;
  statShift.set(signatureId, shifts);
  bumpStats();
  // 연출이 끝내 '쾅'을 못 부르는 경우에도 숫자가 묶여 있지 않게(피니셔는 카드 화면 + 직전 장면까지 4초를 넘길 수 있어 7.5초)
  setTimeout(() => releaseStats(signatureId), 7500);
}
function releaseStats(signatureId: string) {
  if (statShift.delete(signatureId)) bumpStats();
}
/** 화면에 보여 줄 숫자 보정값(아직 '쾅' 전인 효과만큼 되돌림) */
export function heldStatShift(cardInstanceId: string) {
  let attack = 0, health = 0, text = false;
  for (const shifts of statShift.values()) {
    const s = shifts.get(cardInstanceId);
    if (s) { attack += s.attack; health += s.health; text ||= s.text; }
  }
  return attack || health || text ? { attack, health, text } : null;
}
export function signatureStatVersion() { return statVersion; }

/* ── 고유 연출이 이미 '출처 → 대상'을 날아가 보여 준 효과: 게임의 기본 투사체를 다시 날리지 않고 바로 숫자를 띄운다 ── */
const coveredUntil = new Map<string, number>();
export function signatureCovered(sourceInstanceId: string | undefined) {
  return Boolean(sourceInstanceId && (coveredUntil.get(sourceInstanceId) ?? 0) > Date.now());
}

/** 등장이 아닌 때(턴 종료·콤보·변신·퇴장 등) 이 카드가 일으킨 효과를 고유 연출에 맡긴다: '쾅'까지 숫자·반짝임을 붙잡아 둔다. */
export function beginSignatureTrigger(instanceId: string, events: GameEvent[]) {
  stash.set(instanceId, { events, silenced: [], at: Date.now() });
  hit.delete(instanceId);
  awaitingLate.delete(instanceId);
  holdStats(instanceId, events);
}
/** 등장이 아닌 때의 효과로 칠 사건(카드끼리 맞붙는 기본 전투 데미지는 빼고) */
export function isTriggerEvent(e: GameEvent, id: string) {
  if (!isEffectOf(e, id)) return false;
  if (e.type === 'DAMAGE_DEALT' && e.sourceContext?.combatRole) return false;
  if (e.type === 'ATTACK_DECLARED' || e.type === 'CHAMPION_QUEST_PROGRESS') return false;
  return true;
}

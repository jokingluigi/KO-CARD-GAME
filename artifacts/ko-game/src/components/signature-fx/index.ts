import { getCardDefinition } from '../../game';
import { readCombatPreferences } from '../combat-preferences';
import { prefersReducedMotion } from '../presentation-config';
import { SIGNATURES, type SigCtx, type Signature } from './cards';
import { beginSignatureTrigger, holdFinisher, holdSignature, isEffectOf, markAwaitingLate, onSignatureEffects, setLateSignatureHandler, signatureEffects, signalSignatureHit } from './gate';
import type { GameEvent } from '../../game/events/types';
import { around, Scene, type Box } from './kit';
import { BELMORT_SHEETS } from './belmort';
import { LEGEND_SHEETS } from './legends';
import { LEGEND2_SHEETS, readEffects } from './legends2';
import { lookCharge, lookHover, lookImpact, lookSettled } from './looks';
import { gpuReady, warmSignatureGpu } from './gpu';
import { finisherBooms, FINISHERS } from './finishers';
import { startFinisherPrelude, startPrelude, PRELUDE_SHEETS } from './preludes2';
import { preloadSheets, type SheetKey } from './vfx';
import './signature-fx.css';

export { isTriggerEvent, signatureCovered } from './gate';
export { appendSignatureEffects, stashSignatureEffects, whenSignatureHit, signalSignatureHit, subscribeSignatureHold, signatureHoldActive, finisherActive, heldStatShift, signatureStatVersion } from './gate';

const SHEETS_BY_NAME: Record<string, readonly SheetKey[]> = { '마왕 벨모르트': BELMORT_SHEETS, ...LEGEND_SHEETS, ...LEGEND2_SHEETS };
// 등장 전 장면(preludes.ts) 그림도 같이 미리 받는다
for (const [n, keys] of Object.entries(PRELUDE_SHEETS)) SHEETS_BY_NAME[n] = [...new Set([...(SHEETS_BY_NAME[n] ?? []), ...keys])];
// 같은 이름의 선수·피니셔(예: 프로젝트 P)는 그림을 합쳐 둔다
for (const [n, f] of Object.entries(FINISHERS)) SHEETS_BY_NAME[n] = [...new Set([...(SHEETS_BY_NAME[n] ?? []), ...f.sheets, ...finisherBooms(n)])];
/** 이름이 같은 선수 카드와 피니셔(기술)가 있을 수 있어서, 선수 연출은 선수 카드에만·피니셔 연출은 기술 카드에만 붙인다 */
const sigOf = (definitionId: string | null | undefined) => { const d = definitionId ? getCardDefinition(definitionId) : undefined; return d && d.cardType !== 'TECHNIQUE' ? SIGNATURES[d.name] : undefined; };
const finOf = (definitionId: string | null | undefined) => { const d = definitionId ? getCardDefinition(definitionId) : undefined; return d && d.cardType === 'TECHNIQUE' ? FINISHERS[d.name] : undefined; };
/** 고유 연출 카드가 손·필드에 보이면 그 카드의 이펙트 그림을 미리 받아 둔다(낼 때 바로 보이게). */
export function preloadSignature(definitionId: string | undefined | null) {
  const name = definitionId ? getCardDefinition(definitionId)?.name : undefined;
  const keys = name ? SHEETS_BY_NAME[name] : undefined;
  if (keys) { preloadSheets(keys); warmSignatureGpu(); }
}

/** 이 카드(정의 id)에 고유 연출이 있는가 */
export function hasSignature(definitionId: string | undefined | null) {
  return Boolean(sigOf(definitionId) || finOf(definitionId));
}

const boxOf = (node: Element | null | undefined): Box | null => {
  if (!node) return null;
  const r = node.getBoundingClientRect();
  return r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
};

/** 게임 쪽 연출(파괴·숫자)은 넘겨받고 화면에 그려지기까지 0.1초 남짓 걸린다 → 그만큼 먼저 넘긴다. */
const HANDOFF_LEAD = 120;

function allowedScene() {
  if (typeof document === 'undefined' || document.hidden) return null;
  const prefs = readCombatPreferences();
  if (prefs.reducedMotion || prefersReducedMotion()) return null;
  return new Scene(prefs.quality === 'LOW');
}

/** 효과로 사라지는 카드(파괴 등)는 결과가 오면 판에서 빠진다 → 판 위 카드 자리를 미리 기억해 둔다. */
function rememberBoard() {
  const remembered = new Map<string, Box>();
  for (const node of Array.from(document.querySelectorAll('[data-card-instance-id]'))) {
    const b = boxOf(node); const id = node.getAttribute('data-card-instance-id');
    if (b && id) remembered.set(id, b);
  }
  return remembered;
}

function makeCtx(scene: Scene, instanceId: string, slot: Box, hover: Box, mine: boolean, short: boolean, landing: number, hangStart: number,
  shake: (amplitude: number, x: number, y: number) => void, remembered: Map<string, Box>): SigCtx {
  return {
    scene, instanceId, slot, hover, landing, hangStart, mine, short,
    effects: () => signatureEffects(instanceId),
    rectOf: (id) => boxOf(document.querySelector(`[data-card-instance-id="${CSS.escape(id)}"]`)) ?? remembered.get(id) ?? noted.get(id) ?? null,
    enemyCards: () => Array.from(document.querySelectorAll(`${mine ? '.ko-opponent-board-row' : '.ko-player-board-row'} [data-card-instance-id]`)).map(boxOf).filter((b): b is Box => Boolean(b)),
    goldBox: () => boxOf(document.querySelector(mine ? '.ko-player-stats [data-resource="gold"]' : '.ko-opponent-stats [data-resource="gold"]')),
    deckBox: () => boxOf(document.querySelector(`[data-zone-deck="${mine ? 'player' : 'opponent'}"]`)),
    handBox: () => boxOf(document.querySelector(mine ? '[role="region"][aria-label="손패"]' : '.ko-opponent-hand')),
    graveBox: () => boxOf(document.querySelector(`[data-zone-grave="${mine ? 'player' : 'opponent'}"]`)),
    championBox: () => boxOf(document.querySelector(`[data-sig-champion="${mine ? 'player' : 'opponent'}"]`)),
    enemyHandBox: () => boxOf(document.querySelector(mine ? '.ko-opponent-hand' : '[role="region"][aria-label="손패"]')),
    enemyDeckBox: () => boxOf(document.querySelector(`[data-zone-deck="${mine ? 'opponent' : 'player'}"]`)),
    enemyChampionBox: () => boxOf(document.querySelector(`[data-sig-champion="${mine ? 'opponent' : 'player'}"]`)),
    shake: (amplitude, x, y, at) => scene.later(() => shake(amplitude, x, y), at),
  };
}

/** 착지 뒤에 결과가 오는 카드(아군을 고르는 천사 등)를 위해 기억해 두는 것 */
const lateInfo = new Map<string, { entrance: Signature; mine: boolean; shake: (amplitude: number, x: number, y: number) => void }>();

export type SignatureRun = {
  /** 효과가 터지는 시각(performance.now 기준). 아직 결과를 기다리는 중이면 null */
  hitAt: () => number | null;
  /** 착지 순간 부른다 */
  land: () => void;
  /** 카드 연출이 끝날 때: 넘기기 대기를 풀고 '쾅'을 알린다(이미 뜬 그림은 스스로 사라진다) */
  release: () => void;
};

/**
 * 카드 내는 연출이 시작될 때 부른다. 고유 연출이 없거나 움직임 줄이기면 null.
 * - 공중에 떠 있을 때의 분위기 연출은 바로 시작한다.
 * - 착지하면 '쿵'은 바로, 효과 부분은 결과(누가 맞았는지)가 와 있으면 바로 짠다.
 *   결과가 없으면 0.45초만 기다리고, 그래도 없으면 카드 연출을 끝내고
 *   결과가 나중에 올 때(아군을 착지 뒤에 고르는 카드) 효과 부분만 따로 튼다(runLate).
 */
export function startSignature(options: {
  definitionId: string; instanceId: string; playerId: string; viewerPlayerId?: string;
  slot: Box; hover: Box; landing: number; hangStart: number; short: boolean;
  shake: (amplitude: number, x: number, y: number) => void;
  onSkip: () => void;
}): SignatureRun | null {
  const entrance = sigOf(options.definitionId);
  if (!entrance) return null;
  const scene = allowedScene();
  // 연출을 못 트는 경우(움직임 줄이기 등): 붙잡아 둔 숫자·효과 반짝임을 바로 풀어 준다
  if (!scene) { signalSignatureHit(options.instanceId); return null; }
  preloadSignature(options.definitionId);
  const id = options.instanceId;
  const remembered = rememberBoard();
  const mine = options.viewerPlayerId ? options.playerId === options.viewerPlayerId : options.slot.top + options.slot.height / 2 > window.innerHeight / 2;
  lateInfo.set(id, { entrance, mine, shake: options.shake });
  if (lateInfo.size > 12) lateInfo.delete(lateInfo.keys().next().value!);
  scene.host = document.querySelector<HTMLElement>(`[data-play-instance="${CSS.escape(id)}"]`);
  const ctx = makeCtx(scene, id, options.slot, options.hover, mine, options.short, options.landing, options.hangStart, options.shake, remembered);
  if (!options.short || entrance.preShort) entrance.pre?.(ctx);
  if (!options.short) entrance.start?.(ctx);
  const look = entrance.look;
  // 떠 있는 카드 뒤에서 그 카드 성질의 기운이 타오른다(그래픽 칩)
  if (look && !look.noHover && !options.short && gpuReady()) {
    const from = Math.max(0, options.hangStart - 60);
    scene.later(() => lookHover(scene.vfx('under', around([options.hover], options.hover.width * .5)), look.style, options.hover, 0, Math.max(260, options.landing - from - 190)), from);
  }
  // 카드가 내려앉기 전 '그 캐릭터가 온다'는 장면(2026-12-23)
  startPrelude(getCardDefinition(options.definitionId)?.name, ctx);

  let hitAt: number | null = null;
  let posted = false, withEffects = false, released = false;
  const sourced = () => Boolean(signatureEffects(id)?.silenced.some((other) => other !== id))
    || (signatureEffects(id)?.events ?? []).some((e) => isEffectOf(e, id));
  // '쾅'을 직접 짠 카드(벨모르트·네브라 등): 대상에 닿는 순간에도 재질을 얹는다
  const ownHits = (at: number) => {
    if (!look?.own || !gpuReady()) return;
    const fx = readEffects(ctx), ids = [...new Set([...fx.damage, ...fx.gone, ...fx.debuff, ...fx.buff])].slice(0, 6);
    const boxes = ids.map((other) => ctx.rectOf(other)).filter((b): b is Box => Boolean(b));
    if (boxes.length) scene.later(() => { const stage = scene.vfx('lookhit', options.slot); for (const b of boxes) lookImpact(stage, scene, look.style, { x: b.left + b.width / 2, y: b.top + b.height / 2 }, b.width, .9, true); stage.close(); }, at);
  };
  const post = () => {
    if (posted || scene.cleared) return;
    posted = true;
    withEffects = sourced();
    onSignatureEffects(id, null);
    const at = entrance.post({ ...ctx, landing: 0 }), boom = Math.max(80, at - HANDOFF_LEAD);
    ownHits(at);
    hitAt = performance.now() + boom;
    // 효과가 터지고 조금 뒤 어둠을 걷는다(예전엔 최대 6초 남아 '검은 화면'이 길었다)
    scene.liftDim(boom + HANDOFF_LEAD + 260);
  };
  // 화면 아무 데나 누르면(착지 뒤) 연출을 넘긴다.
  const skip = (event: Event) => {
    if (!(event as PointerEvent).isPrimary) return;
    off(); posted = true; withEffects = true; hitAt = 0; scene.clear(); signalSignatureHit(id); options.onSkip();
  };
  const off = () => { window.removeEventListener('pointerdown', skip, true); onSignatureEffects(id, null); };
  const land = () => {
    // 착지하면 날아온 카드 층이 곧 투명해진다 → 카드 뒤에 깔았던 어둠·망토를 화면 층으로 옮겨 마저 보인다.
    scene.rescue();
    entrance.land?.({ ...ctx, landing: 0 });
    if (look && gpuReady()) {
      const S = look.settle(ctx), stage = scene.vfx('look', options.slot), c = { x: options.slot.left + options.slot.width / 2, y: options.slot.top + options.slot.height / 2 };
      lookCharge(stage, scene, look.style, options.slot, S);
      lookSettled(stage, look.style, options.slot, S);
      if (look.own) scene.later(() => lookImpact(stage, scene, look.style, c, options.slot.width, 1.3), S);
      window.setTimeout(() => stage.close(), S + 400);
    }
    window.setTimeout(() => { if (!released && !scene.cleared && (!posted || (hitAt ?? 0) > performance.now())) window.addEventListener('pointerdown', skip, true); }, 120);
    if (sourced()) { post(); return; }
    onSignatureEffects(id, () => { if (sourced()) post(); });
    window.setTimeout(post, 450);
  };
  return {
    hitAt: () => hitAt,
    land,
    release: () => {
      if (released) return;
      released = true; off(); posted = true; scene.rescue();
      // 결과 없이 끝났으면(대상 고르기 전 등) 어둠만 남지 않게 걷는다. 결과가 나중에 오면 효과 부분이 따로 다시 어둡게 한다
      if (!withEffects) scene.liftDim(120);
      // 결과 없이 끝났다면(대상을 아직 안 고름) 결과가 오는 순간 효과 부분만 따로 튼다.
      if (!withEffects) {
        // 착지 뒤 0.45초가 지나 효과 부분을 건너뛴 다음, 카드 연출이 끝나기 전에 결과가 와 있으면(대상을 그 사이에 고름) 효과 부분만 바로 튼다.
        if (sourced()) { runLate(id); return; }
        markAwaitingLate(id);
      }
      signalSignatureHit(id);
    },
  };
}

/** 결과가 카드 연출이 끝난 뒤에 왔을 때: 판 위 카드 자리에서 효과 부분만 튼다. 게임의 숫자·파괴 연출은 '쾅'까지 기다린다. */
function runLate(id: string) {
  const info = lateInfo.get(id);
  const scene = info ? allowedScene() : null;
  const slot = boxOf(document.querySelector(`[data-card-instance-id="${CSS.escape(id)}"]`));
  if (!info || !scene || !slot) { signalSignatureHit(id); return; }
  const ctx = { ...makeCtx(scene, id, slot, slot, info.mine, false, 0, 0, info.shake, rememberBoard()), late: true };
  holdSignature(true);
  let done = false;
  const off = () => window.removeEventListener('pointerdown', skip, true);
  const finish = () => { if (done) return; done = true; off(); holdSignature(false); signalSignatureHit(id); };
  const skip = () => { scene.clear(); finish(); };
  window.addEventListener('pointerdown', skip, true);
  const after = Math.max(80, info.entrance.post(ctx) - HANDOFF_LEAD);
  scene.liftDim(after + HANDOFF_LEAD + 260);
  window.setTimeout(finish, after);
  window.setTimeout(finish, 4000);
}
setLateSignatureHandler(runLate);

/** 등장이 아닌 때의 효과 연출이 있는 카드인가 */
export function hasSignatureTrigger(definitionId: string | null | undefined) {
  return Boolean(sigOf(definitionId)?.trigger);
}
/**
 * 판 위 카드가 등장이 아닌 때 효과를 일으켰다(턴 종료·콤보·변신·퇴장 등): 카드 자리에서 그 카드다운 연출로 대상까지 잇고,
 * '쾅'에 게임의 숫자·반짝임을 푼다. 연출을 못 트는 경우 false(게임이 평소대로 보여 준다).
 */
export function startSignatureTrigger(options: { definitionId: string; instanceId: string; mine: boolean; events: GameEvent[]; lastBox?: Box | null; afterSpell?: boolean;
  shake: (amplitude: number, x: number, y: number) => void }): boolean {
  const sig = sigOf(options.definitionId);
  if (!sig?.trigger) return false;
  const scene = allowedScene();
  const id = options.instanceId;
  const slot = boxOf(document.querySelector(`[data-card-instance-id="${CSS.escape(id)}"]`)) ?? options.lastBox ?? null;
  if (!scene || !slot) return false;
  preloadSignature(options.definitionId);
  beginSignatureTrigger(id, options.events);
  const remembered = rememberBoard();
  holdSignature(true);
  let done = false, started = false;
  const off = () => window.removeEventListener('pointerdown', skip, true);
  const finish = () => { if (done) return; done = true; off(); holdSignature(false); signalSignatureHit(id); };
  const skip = () => { scene.clear(); finish(); };
  window.addEventListener('pointerdown', skip, true);
  const run = () => {
    if (started || done) return;
    started = true;
    const ctx = { ...makeCtx(scene, id, slot, slot, options.mine, false, 0, 0, options.shake, remembered), late: true, trigger: true };
    const after = Math.max(60, sig.trigger!(ctx) - HANDOFF_LEAD);
    scene.liftDim(after + HANDOFF_LEAD + 260);
    window.setTimeout(finish, after);
    window.setTimeout(finish, 3500);
  };
  // 2026-12-21: 주문 카드(사냥 등)가 화면 가운데 크게 떠 있는 동안 시작하면 그 뒤에 가려진다 → 주문 카드가 사라진 뒤에 시작(최대 2.6초 기다림)
  const spellShown = () => Boolean(document.querySelector('.card-play-animation--technique'));
  // 같은 순간 주문 카드를 냈으면(afterSpell) 그 카드가 화면에 뜰 때까지 잠깐 기다렸다가(최대 0.5초), 사라지면 시작
  if (!options.afterSpell && !spellShown()) run();
  else {
    const t0 = performance.now();
    let seen = spellShown();
    const wait = () => {
      if (done) return;
      const now = performance.now(), shown = spellShown();
      if (shown) seen = true;
      if ((!seen && now - t0 > 500) || (seen && !shown) || now - t0 > 2600) run();
      else window.setTimeout(wait, 60);
    };
    window.setTimeout(wait, 60);
    window.setTimeout(finish, 2600 + 3500);
  }
  return true;
}

/** 화면 흔들기(게임 화면 안쪽 컴포넌트가 등록) — 등장이 아닌 때의 연출이 쓴다 */
let shaker: ((amplitude: number, x: number, y: number) => void) | null = null;
export function setSignatureShaker(fn: typeof shaker) { shaker = fn; }
export function signatureShake(amplitude: number, x: number, y: number) { shaker?.(amplitude, x, y); }

/**
 * 피니셔 카드가 화면 가운데서 터지는 순간 부른다: 그 자리에서 대상까지 피니셔 고유 연출을 잇고, '쾅'에 숫자·반짝임을 푼다.
 * 연출을 못 트면 false(바로 풀어 준다).
 */
export function startFinisherSignature(options: { definitionId: string; instanceId: string; origin: Box; mine: boolean; shake: (amplitude: number, x: number, y: number) => void }): boolean {
  const fin = finOf(options.definitionId);
  const scene = fin ? allowedScene() : null;
  const id = options.instanceId;
  if (!fin || !scene) { signalSignatureHit(id); return false; }
  preloadSignature(options.definitionId);
  holdSignature(true);
  holdFinisher(true);
  // 대상 카드가 컷인 도중에 사라질 수 있어서, 터지는 이 순간의 판 위치를 기억해 둔다
  const remembered = rememberBoard();
  let done = false, started = false;
  const off = () => window.removeEventListener('pointerdown', skip, true);
  const finish = () => { if (done) return; done = true; off(); holdSignature(false); holdFinisher(false); signalSignatureHit(id); };
  const skip = () => { if (!started) return; scene.clear(); finish(); };
  // 피니셔 전용 컷인(챔피언 그림 화면)이 끝나 판이 다시 보일 때 시작한다 — 판 위에서 '쾅'이 보이게
  const t0 = performance.now();
  const go = () => {
    if (done) return;
    const overlay = cutinActive || Boolean(document.querySelector('.kpc-fin, .kpc-ability, [class^="kpc-fin"]'));
    // 카드 화면이 산산조각 나는 순간(burst)부터 '필살기 직전' 장면을 깐다 → 조각이 흩어지는 뒤로 판이 어두워진다
    const bursting = Boolean(document.querySelector('.kpc-fin--burst'));
    if (overlay && !bursting && performance.now() - t0 < 4500) { window.setTimeout(go, 50); return; }
    started = true;
    window.addEventListener('pointerdown', skip, true);
    const now = rememberBoard();
    for (const [k, b] of remembered) if (!now.has(k)) now.set(k, b);
    const ctx = { ...makeCtx(scene, id, options.origin, options.origin, options.mine, false, 0, 0, options.shake, now), late: true, trigger: true };
    // '필살기 직전' 장면(2026-12-23) → 끝나는 순간 본 연출이 이어진다
    const lead = startFinisherPrelude(getCardDefinition(options.definitionId)?.name, ctx);
    const main = () => {
      if (done) return;
      const after = Math.max(60, fin.run(ctx) - HANDOFF_LEAD);
      scene.liftDim(after + HANDOFF_LEAD + 260);
      window.setTimeout(finish, after);
    };
    if (lead > 0) window.setTimeout(main, lead); else main();
    window.setTimeout(finish, lead + 3800);
  };
  window.setTimeout(go, 80);
  window.setTimeout(finish, 10000);
  return true;
}
/** 피니셔 컷인(챔피언 그림 화면)이 떠 있는지 — 게임 화면이 알려 준다 */
let cutinActive = false;
export function setSignatureCutinActive(on: boolean) { cutinActive = on; }
export function hasFinisherSignature(definitionId: string | undefined | null) {
  return Boolean(finOf(definitionId));
}

/** 게임 화면이 알려 주는 '마지막으로 보인 카드 자리'(효과로 이미 사라진 카드도 그 자리에서 터지게) */
const noted = new Map<string, Box>();
export function noteSignatureBoard(positions: Map<string, { left: number; top: number; width: number; height: number }>) {
  for (const [id, b] of positions) noted.set(id, { left: b.left, top: b.top, width: b.width, height: b.height });
  if (noted.size > 80) for (const k of [...noted.keys()].slice(0, noted.size - 80)) noted.delete(k);
}

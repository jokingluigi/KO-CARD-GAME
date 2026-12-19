import { getCardDefinition } from '../../game';
import { readCombatPreferences } from '../combat-preferences';
import { prefersReducedMotion } from '../presentation-config';
import { SIGNATURES, type SigCtx, type Signature } from './cards';
import { holdSignature, isEffectOf, markAwaitingLate, onSignatureEffects, setLateSignatureHandler, signatureEffects, signalSignatureHit } from './gate';
import { Scene, type Box } from './kit';
import { BELMORT_SHEETS } from './belmort';
import { LEGEND_SHEETS } from './legends';
import { LEGEND2_SHEETS } from './legends2';
import { preloadSheets, type SheetKey } from './vfx';
import './signature-fx.css';

export { appendSignatureEffects, stashSignatureEffects, whenSignatureHit, signalSignatureHit, subscribeSignatureHold, signatureHoldActive, heldStatShift, signatureStatVersion } from './gate';

const SHEETS_BY_NAME: Record<string, readonly SheetKey[]> = { '마왕 벨모르트': BELMORT_SHEETS, ...LEGEND_SHEETS, ...LEGEND2_SHEETS };
/** 고유 연출 카드가 손·필드에 보이면 그 카드의 이펙트 그림을 미리 받아 둔다(낼 때 바로 보이게). */
export function preloadSignature(definitionId: string | undefined | null) {
  const name = definitionId ? getCardDefinition(definitionId)?.name : undefined;
  const keys = name ? SHEETS_BY_NAME[name] : undefined;
  if (keys) preloadSheets(keys);
}

/** 이 카드(정의 id)에 고유 연출이 있는가 */
export function hasSignature(definitionId: string | undefined | null) {
  const name = definitionId ? getCardDefinition(definitionId)?.name : undefined;
  return Boolean(name && SIGNATURES[name]);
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
    rectOf: (id) => boxOf(document.querySelector(`[data-card-instance-id="${CSS.escape(id)}"]`)) ?? remembered.get(id) ?? null,
    enemyCards: () => Array.from(document.querySelectorAll(`${mine ? '.ko-opponent-board-row' : '.ko-player-board-row'} [data-card-instance-id]`)).map(boxOf).filter((b): b is Box => Boolean(b)),
    goldBox: () => boxOf(document.querySelector(mine ? '.ko-player-stats [data-resource="gold"]' : '.ko-opponent-stats [data-resource="gold"]')),
    deckBox: () => boxOf(document.querySelector(`[data-zone-deck="${mine ? 'player' : 'opponent'}"]`)),
    handBox: () => boxOf(document.querySelector(mine ? '[role="region"][aria-label="손패"]' : '.ko-opponent-hand')),
    graveBox: () => boxOf(document.querySelector(`[data-zone-grave="${mine ? 'player' : 'opponent'}"]`)),
    championBox: () => boxOf(document.querySelector(`[data-sig-champion="${mine ? 'player' : 'opponent'}"]`)),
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
  const name = getCardDefinition(options.definitionId)?.name;
  const entrance = name ? SIGNATURES[name] : undefined;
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
  if (!options.short) entrance.pre?.(ctx);

  let hitAt: number | null = null;
  let posted = false, withEffects = false, released = false;
  const sourced = () => Boolean(signatureEffects(id)?.silenced.some((other) => other !== id))
    || (signatureEffects(id)?.events ?? []).some((e) => isEffectOf(e, id));
  const post = () => {
    if (posted || scene.cleared) return;
    posted = true;
    withEffects = sourced();
    onSignatureEffects(id, null);
    hitAt = performance.now() + Math.max(80, entrance.post({ ...ctx, landing: 0 }) - HANDOFF_LEAD);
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
  window.setTimeout(finish, after);
  window.setTimeout(finish, 4000);
}
setLateSignatureHandler(runLate);

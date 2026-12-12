/**
 * 대전 이펙트 묶음 2(2026-12-12) — 화면에 실제로 그리는 부분.
 * 모두 body 위에 잠깐 떴다 사라지는 가벼운 DOM 조각이다(transform·opacity만 움직임, blend/filter 없음).
 * '움직임 줄이기'면 위치 표시만 짧게 하거나 건너뛴다. 그래픽 품질 LOW면 입자 수를 줄인다.
 */
import { readCombatPreferences } from './combat-preferences';
import { audioManager } from '@/audio/audio-manager';
import { multiKoLabel, type EventFx } from './battle-event-fx-plan';
import './battle-fx-2.css';

type Rect = { left: number; top: number; width: number; height: number };
export type FxLocator = {
  card: (id: string) => Rect | null;
  cardElement: (id: string) => HTMLElement | null;
  handCard: (id: string) => Rect | null;
  hand: (playerId: string) => Rect | null;
  gold: (playerId: string) => Rect | null;
  champion: (playerId: string) => Rect | null;
  ability: (playerId: string) => HTMLElement | null;
  board: () => Rect | null;
};

function prefs() {
  const p = readCombatPreferences();
  return { reduced: p.reducedMotion, low: p.quality === 'LOW' };
}
function el(className: string, style: Record<string, string> = {}, html = '') {
  const node = document.createElement('div');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries(style)) node.style.setProperty(k, v);
  if (html) node.innerHTML = html;
  document.body.appendChild(node);
  return node;
}
function play(node: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
  try { const a = node.animate(frames, { fill: 'both', ...options }); a.onfinish = () => node.remove(); }
  catch { node.remove(); return; }
  window.setTimeout(() => node.remove(), Number(options.duration ?? 0) + Number(options.delay ?? 0) + 400);
}
const center = (r: Rect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
function sound(file: string, volume: number) {
  try { if (!document.hidden) audioManager.playImpactOverlay(import.meta.env.BASE_URL + file, volume, 4); } catch { /* 소리는 꾸밈 */ }
}

/** 4. 능력 발동: 금빛 테두리 + '발동' 꼬리표, 발동 표시 튐 */
export function fxFired(rect: Rect, label: string, element?: HTMLElement | null, delay = 0) {
  const { reduced } = prefs();
  const box = el('ko-fx-fired', { left: `${rect.left - 3}px`, top: `${rect.top - 3}px`, width: `${rect.width + 6}px`, height: `${rect.height + 6}px` }, `<b>${label}</b>`);
  play(box, reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
    { opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'scale(1)', offset: .18 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'scale(1.02)' },
  ], { duration: reduced ? 500 : 900, delay, easing: 'ease-out' });
  if (element) { window.setTimeout(() => { element.dataset.koFired = 'true'; window.setTimeout(() => { delete element.dataset.koFired; }, 700); }, delay); }
  if (!reduced) window.setTimeout(() => sound('vendor/hs-mixes/ability-cast.wav', 14), delay);
}

/** 날아가는 작은 물체(카드·금화) 공통 */
function fly(className: string, from: { x: number; y: number }, to: { x: number; y: number }, size: { w: number; h: number }, duration: number, delay = 0, html = '') {
  const node = el(className, { left: `${from.x - size.w / 2}px`, top: `${from.y - size.h / 2}px`, width: `${size.w}px`, height: `${size.h}px` }, html);
  const dx = to.x - from.x, dy = to.y - from.y, lift = Math.min(80, Math.hypot(dx, dy) * .25);
  play(node, [
    { transform: 'translate(0,0) scale(.6)', opacity: 0 },
    { transform: `translate(${dx * .5}px,${dy * .5 - lift}px) scale(1.05)`, opacity: 1, offset: .5 },
    { transform: `translate(${dx}px,${dy}px) scale(.85)`, opacity: 1, offset: .92 },
    { transform: `translate(${dx}px,${dy}px) scale(.5)`, opacity: 0 },
  ], { duration, delay, easing: 'cubic-bezier(.35,.6,.3,1)' });
}
function pulse(rect: Rect | null, className: string, delay: number) {
  if (!rect) return;
  const node = el(className, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  play(node, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1.06)', offset: .35 }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 520, delay, easing: 'ease-out' });
}

/** 7. 효과로 손패에 들어온 카드: 출처에서 손패로 빛나는 카드가 날아감 */
export function fxHandGain(from: Rect | null, to: Rect | null, delay = 0) {
  const { reduced } = prefs();
  if (reduced || !to) return;
  const start = from ? center(from) : { x: window.innerWidth / 2, y: window.innerHeight * .45 };
  fly('ko-fx-hand-card', start, center(to), { w: 46, h: 64 }, 620, delay);
  pulse(to, 'ko-fx-hand-glow', delay + 560);
}

/** 9·10. 금화가 골드 칸으로 날아감 */
export function fxCoins(from: Rect | null, to: Rect | null, amount: number, delay = 0) {
  const { reduced, low } = prefs();
  if (!to) return;
  if (reduced) { pulse(to, 'ko-fx-gold-glow', delay); return; }
  const start = from ? center(from) : { x: window.innerWidth / 2, y: window.innerHeight * .45 };
  const n = Math.min(low ? 2 : 5, Math.max(1, amount * 2));
  for (let i = 0; i < n; i++) {
    const jitter = { x: start.x + (i - n / 2) * 9, y: start.y + ((i * 37) % 11) - 5 };
    fly('ko-fx-coin', jitter, center(to), { w: 16, h: 16 }, 560, delay + i * 70);
  }
  pulse(to, 'ko-fx-gold-glow', delay + 560 + n * 70);
  window.setTimeout(() => sound('vendor/kenney/interface/drop_001.wav', 24), delay + 520);
}

/** 9. 수배 선수가 쓰러짐: WANTED 종이가 반으로 찢어져 떨어지고 금화가 날아감 */
export function fxWanted(rect: Rect, toGold: Rect | null, delay = 0) {
  const { reduced } = prefs();
  const w = Math.max(56, rect.width * .8), h = w * .55, c = center(rect);
  if (!reduced) for (const side of [-1, 1]) {
    const half = el(`ko-fx-wanted ko-fx-wanted--${side < 0 ? 'l' : 'r'}`, { left: `${c.x - w / 2}px`, top: `${c.y - h / 2 - rect.height * .15}px`, width: `${w}px`, height: `${h}px` }, '<b>WANTED</b>');
    play(half, [
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${side * 6}px,0) rotate(${side * 4}deg)`, opacity: 1, offset: .2 },
      { transform: `translate(${side * 34}px,${rect.height * .5}px) rotate(${side * 28}deg)`, opacity: 0 },
    ], { duration: 900, delay, easing: 'cubic-bezier(.5,0,.8,.6)' });
  }
  window.setTimeout(() => sound('vendor/kenney/rpg/cloth_1.ogg', 30), delay);
  fxCoins(rect, toGold, 1, delay + 260);
}

/** 11. 버리기: 카드 모양 불씨가 타올라 사라짐 */
export function fxDiscard(rect: Rect | null, delay = 0) {
  const { reduced, low } = prefs();
  if (!rect) return;
  const w = Math.min(90, Math.max(46, rect.width)), h = w * 1.38, c = center(rect);
  const card = el('ko-fx-burn-card', { left: `${c.x - w / 2}px`, top: `${c.y - h / 2}px`, width: `${w}px`, height: `${h}px` });
  play(card, reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
    { opacity: 0, transform: 'translateY(10px) scale(.9)' }, { opacity: 1, transform: 'translateY(0) scale(1)', offset: .15 },
    { opacity: 1, transform: 'translateY(-6px) scale(1)', offset: .5 }, { opacity: 0, transform: 'translateY(-22px) scale(.92)' },
  ], { duration: reduced ? 400 : 1000, delay, easing: 'ease-out' });
  if (!reduced) for (let i = 0; i < (low ? 4 : 9); i++) {
    const ember = el('ko-fx-ember', { left: `${c.x - w / 2 + ((i * 41) % w)}px`, top: `${c.y + h / 4}px` });
    play(ember, [{ opacity: 0, transform: 'translate(0,0) scale(1)' }, { opacity: 1, offset: .2 }, { opacity: 0, transform: `translate(${((i % 3) - 1) * 10}px,${-h * .8 - (i % 4) * 10}px) scale(.4)` }], { duration: 900 + (i % 3) * 120, delay: delay + 200 + i * 40, easing: 'ease-out' });
  }
  window.setTimeout(() => sound('vendor/hs-mixes/card-burn.wav', 28), delay);
}

/** 12. 변신: 카드를 감싸는 연기 고리(기존 그림 바뀜 연출 위에 덧댐) */
export function fxSmoke(rect: Rect, delay = 0) {
  const { reduced, low } = prefs();
  if (reduced) return;
  const c = center(rect), n = low ? 5 : 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = rect.width * .45;
    const puff = el('ko-fx-smoke', { left: `${c.x + Math.cos(a) * r * .4 - 18}px`, top: `${c.y + Math.sin(a) * r * .55 - 18}px` });
    play(puff, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: .85, transform: 'scale(1)', offset: .3 }, { opacity: 0, transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r - 10}px) scale(1.6)` }], { duration: 820, delay: delay + i * 18, easing: 'ease-out' });
  }
}

/** 13. 업그레이드: 골드 칸에서 금화가 카드로 빨려 들어가고 카드가 빛남 */
export function fxProgram(cardRect: Rect, fromGold: Rect | null, element: HTMLElement | null, delay = 0) {
  fxCoins(fromGold, cardRect, 1, delay);
  window.setTimeout(() => fxFired(cardRect, '업그레이드!', element), delay + 560);
}

/** 15. 기절: 별이 쏟아짐 / 침묵: 글이 지워지는 보랏빛 물결 */
export function fxStun(rect: Rect, delay = 0) {
  const { reduced, low } = prefs();
  if (reduced) return;
  const c = center(rect), n = low ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const star = el('ko-fx-star', { left: `${c.x - 8}px`, top: `${rect.top - 4}px` });
    const dx = (i - (n - 1) / 2) * rect.width * .14;
    play(star, [{ opacity: 0, transform: 'translate(0,-20px) scale(.5) rotate(0)' }, { opacity: 1, transform: `translate(${dx}px,${rect.height * .1}px) scale(1.1) rotate(90deg)`, offset: .45 }, { opacity: 0, transform: `translate(${dx * 1.3}px,${rect.height * .32}px) scale(.6) rotate(200deg)` }], { duration: 760, delay: delay + i * 45, easing: 'ease-out' });
  }
}
export function fxSilence(rect: Rect, delay = 0) {
  const { reduced } = prefs();
  if (reduced) return;
  const wave = el('ko-fx-silence', { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  play(wave, [{ opacity: 0, transform: 'translateY(-100%) scaleY(.4)' }, { opacity: 1, transform: 'translateY(0) scaleY(1)', offset: .45 }, { opacity: 0, transform: 'translateY(60%) scaleY(.5)' }], { duration: 700, delay, easing: 'ease-in-out' });
}

/** 6. 카운트다운: 숫자가 째깍 넘어감 / 0에서 터짐 */
export function fxTick(rect: Rect, value: number, delay = 0) {
  const { reduced } = prefs();
  const c = center(rect);
  const node = el('ko-fx-tick', { left: `${c.x}px`, top: `${c.y}px` }, String(value));
  play(node, reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
    { opacity: 0, transform: 'scale(1.6) rotateX(90deg)' }, { opacity: 1, transform: 'scale(1) rotateX(0)', offset: .25 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'scale(.8)' },
  ], { duration: reduced ? 500 : 900, delay, easing: 'ease-out' });
  window.setTimeout(() => sound('vendor/hs-mixes/rope-tick.wav', 26), delay);
}
export function fxCountdownBurst(rect: Rect, delay = 0) {
  const { reduced } = prefs();
  if (reduced) return;
  const c = center(rect);
  for (let i = 0; i < 2; i++) {
    const ring = el('ko-fx-burst-ring', { left: `${c.x}px`, top: `${c.y}px` });
    play(ring, [{ opacity: 1, transform: 'scale(.4)' }, { opacity: 0, transform: `scale(${4 + i * 1.6})` }], { duration: 620, delay: delay + i * 120, easing: 'ease-out' });
  }
}

/** 17. 연속 KO 도장 */
export function fxMultiKo(board: Rect | null, count: number, delay = 0) {
  const { reduced } = prefs();
  const c = board ? center(board) : { x: window.innerWidth / 2, y: window.innerHeight * .45 };
  const stamp = el('ko-fx-multiko', { left: `${c.x}px`, top: `${c.y}px` }, `<b>${multiKoLabel(count)}</b>`);
  play(stamp, reduced ? [{ opacity: 1, transform: 'translate(-50%,-50%)' }, { opacity: 0, transform: 'translate(-50%,-50%)' }] : [
    { opacity: 0, transform: 'translate(-50%,-50%) scale(2.4) rotate(-12deg)' },
    { opacity: 1, transform: 'translate(-50%,-50%) scale(.95) rotate(-6deg)', offset: .16 },
    { opacity: 1, transform: 'translate(-50%,-50%) scale(1) rotate(-6deg)', offset: .75 },
    { opacity: 0, transform: 'translate(-50%,-56%) scale(1.04) rotate(-6deg)' },
  ], { duration: reduced ? 800 : 1500, delay, easing: 'cubic-bezier(.2,.9,.3,1)' });
  window.setTimeout(() => sound('vendor/hs-mixes/impact-heavy.wav', 30), delay + 120);
}

/** 21. 큰 한 방(남는 데미지 3 이상): 금 테두리 고리 + '오버킬 +N' */
export function fxOverkill(rect: Rect | null, excess: number, delay = 0) {
  const { reduced } = prefs();
  if (!rect) return;
  const c = center(rect);
  const tag = el('ko-fx-overkill', { left: `${c.x}px`, top: `${rect.top}px` }, `오버킬 <b>+${excess}</b>`);
  play(tag, [{ opacity: 0, transform: 'translate(-50%,-30%) scale(.7)' }, { opacity: 1, transform: 'translate(-50%,-110%) scale(1.05)', offset: .25 }, { opacity: 1, offset: .75 }, { opacity: 0, transform: 'translate(-50%,-150%) scale(1)' }], { duration: reduced ? 700 : 1200, delay, easing: 'ease-out' });
  if (!reduced) {
    const ring = el('ko-fx-burst-ring ko-fx-burst-ring--gold', { left: `${c.x}px`, top: `${c.y}px` });
    play(ring, [{ opacity: 1, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(6)' }], { duration: 640, delay, easing: 'ease-out' });
  }
}

/** 19. 챔피언 능력이 바뀜: 능력 버튼이 뒤집히며 빛남 */
export function fxAbilityChanged(button: HTMLElement | null, delay = 0) {
  if (!button) return;
  const { reduced } = prefs();
  window.setTimeout(() => {
    try { button.animate(reduced ? [{ opacity: .4 }, { opacity: 1 }] : [{ transform: 'rotateX(0)' }, { transform: 'rotateX(90deg)', offset: .45 }, { transform: 'rotateX(0)' }], { duration: reduced ? 400 : 620, easing: 'ease-in-out' }); } catch { /* 꾸밈 */ }
    pulse(button.getBoundingClientRect(), 'ko-fx-ability-glow', 300);
    sound('vendor/hs-mixes/ability-cast.wav', 20);
  }, delay);
}

/** 20. 항복: 초상화가 어두워지고 '항복' 깃발이 내려옴 */
export function fxSurrender(portrait: Rect | null) {
  if (!portrait) return;
  const { reduced } = prefs();
  const veil = el('ko-fx-surrender', { left: `${portrait.left}px`, top: `${portrait.top}px`, width: `${portrait.width}px`, height: `${portrait.height}px` }, '<b>항복</b>');
  play(veil, reduced ? [{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }] : [
    { opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .85 }, { opacity: 0 },
  ], { duration: 1800, easing: 'ease-out' });
}

/** 계획(battle-event-fx-plan)대로 한꺼번에 띄운다. 같은 순간 여러 개면 조금씩 늦춘다. */
export function runEventFx(list: EventFx[], at: FxLocator, baseDelay = 220) {
  if (typeof document === 'undefined' || document.hidden || !list.length) return;
  let firedIndex = 0;
  for (const fx of list) {
    try {
      switch (fx.kind) {
        case 'fired': { const r = at.card(fx.cardId); if (r) fxFired(r, fx.label, at.cardElement(fx.cardId), baseDelay + 140 * firedIndex++); break; }
        case 'hand-gain': {
          const from = (fx.fromBoardCardId && at.card(fx.fromBoardCardId)) || (fx.sourceCardId && at.card(fx.sourceCardId)) || null;
          fxHandGain(from, at.handCard(fx.cardId) ?? at.hand(fx.playerId), baseDelay + 120); break;
        }
        case 'coin': fxCoins((fx.sourceCardId && at.card(fx.sourceCardId)) || (fx.fromChampionOf && at.champion(fx.fromChampionOf)) || null, at.gold(fx.playerId), fx.amount, baseDelay + 200); break;
        case 'wanted': { const r = at.card(fx.cardId); if (r) fxWanted(r, at.gold(fx.rewardPlayerId), baseDelay + 420); break; }
        case 'discard': fxDiscard(at.handCard(fx.cardId) ?? at.hand(fx.playerId), baseDelay); break;
        case 'transform': { const r = at.card(fx.cardId); if (r) fxSmoke(r, baseDelay); break; }
        case 'program': { const r = at.card(fx.cardId); if (r) fxProgram(r, at.gold(fx.playerId), at.cardElement(fx.cardId), baseDelay); break; }
        case 'stun': { const r = at.card(fx.cardId); if (r) fxStun(r, baseDelay + 260); break; }
        case 'silence': { const r = at.card(fx.cardId); if (r) fxSilence(r, baseDelay + 260); break; }
        case 'tick': { const r = at.card(fx.cardId); if (r) fxTick(r, fx.value, baseDelay); break; }
        case 'countdown-burst': { const r = at.card(fx.cardId); if (r) fxCountdownBurst(r, baseDelay); break; }
        case 'multi-ko': fxMultiKo(at.board(), fx.count, baseDelay + 650); break;
        case 'overkill': fxOverkill(fx.cardId ? at.card(fx.cardId) : fx.playerId ? at.champion(fx.playerId) : null, fx.excess, baseDelay + 300); break;
        case 'ability-changed': fxAbilityChanged(at.ability(fx.playerId), baseDelay); break;
        case 'surrender': fxSurrender(at.champion(fx.playerId)); break;
      }
    } catch { /* 연출 하나가 실패해도 경기는 그대로 */ }
  }
}

/** 8. 도발에 막힘: 도발 선수의 방패가 '쾅' 빛나며 흔들림 */
export function fxTauntDeny(elements: HTMLElement[]) {
  const { reduced } = prefs();
  for (const element of elements) {
    const r = element.getBoundingClientRect();
    if (!r.width) continue;
    const shield = el('ko-fx-taunt', { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    play(shield, [{ opacity: 0, transform: 'scale(1.15)' }, { opacity: 1, transform: 'scale(1)', offset: .2 }, { opacity: 0, transform: 'scale(1.04)' }], { duration: reduced ? 500 : 760, easing: 'ease-out' });
    if (!reduced) try { element.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 320, easing: 'ease-out' }); } catch { /* 꾸밈 */ }
  }
  sound('vendor/hs-mixes/armor.wav', 30);
}

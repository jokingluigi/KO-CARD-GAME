import { audioManager } from '../audio/audio-manager';
import { readCombatPreferences } from './combat-preferences';
import { spawnKoStamp } from './hit-feel';
import { particleCanvas, type Particle } from './battle-event-fx';
import { haptic } from '../lib/haptics';
import { viewportHeight, viewportWidth } from '../lib/viewport-size';
import './hit-feel-4.css';
import { fxRoot } from '../lib/fx-root';

/**
 * 타격감 4차 (2026-12-13) — 화면·소리 연출 전용. 게임 규칙·카드 정보와 무관하다.
 * 모두 transform·opacity만 움직이고(큰 층에 filter·blend 없음), 작은 조각만 잠깐 만든다.
 * '움직임 줄이기'면 흔들림·날아감은 건너뛰고 소리와 짧은 표시만 남긴다.
 */
function prefs() {
  if (typeof document === 'undefined') return { reduced: true, low: true, flash: 0 };
  const p = readCombatPreferences();
  const media = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { reduced: p.reducedMotion || media, low: p.quality === 'LOW', flash: p.flash };
}
const live = () => typeof document !== 'undefined' && !document.hidden;
const px = (n: number) => `${Math.round(n)}px`;
function layer(className: string, style: Record<string, string> = {}, html = '') {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries(style)) el.style.setProperty(k, v);
  if (html) el.innerHTML = html;
  fxRoot().appendChild(el);
  return el;
}
function play(el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
  let done = false;
  const end = () => { if (!done) { done = true; el.remove(); } };
  try { el.animate(frames, { fill: 'both', ...options }).onfinish = end; } catch { end(); return el; }
  window.setTimeout(end, Number(options.duration ?? 0) + Number(options.delay ?? 0) + 300);
  return el;
}
const panAt = (x: number) => Math.max(-.7, Math.min(.7, (x / Math.max(1, viewportWidth()) - .5) * 1.4));

// ─────────────────────────────── 소리 2·4. 연달아 맞으면 '틱'이 한 음씩 높아진다 (광역·연타)
let chain = { at: 0, step: 0 };
/** 0.45초 안에 이어진 타격이면 한 단계씩 높은 음. 첫 타는 조용히(원래 타격음만). */
export function chainHit(x: number) {
  if (!live()) return 0;
  const now = performance.now();
  chain = now - chain.at < 450 ? { at: now, step: chain.step + 1 } : { at: now, step: 0 };
  if (chain.step > 0) try { audioManager.comboTick(chain.step, 52, panAt(x)); } catch { /* 소리 */ }
  return chain.step;
}

// ─────────────────────────────── 화면 5. 기술 데미지에 맞은 카드: 순간 번쩍(짧게 멈춘 듯) → 움찔
/** 맞은 카드 위에 주황빛 흰 막이 잠깐 '멈춘 듯' 붙었다가 사라진다. 큰 데미지일수록 오래 멈춘다. */
export function effectHitFlash(target: HTMLElement | null | undefined, damage: number) {
  const { reduced, flash } = prefs();
  if (!live() || !target || damage <= 0 || flash <= 0) return;
  const r = target.getBoundingClientRect();
  if (!r.width) return;
  const hold = damage >= 10 ? 90 : damage >= 6 ? 70 : 45;
  const el = layer('kh4-flash', { left: px(r.left), top: px(r.top), width: px(r.width), height: px(r.height) });
  const peak = Math.min(1, (.55 + Math.min(.35, damage * .04)) * flash);
  const total = hold + (reduced ? 120 : 180);
  play(el, [
    { opacity: peak }, { opacity: peak, offset: hold / total }, { opacity: 0 },
  ], { duration: total, easing: 'ease-out' });
}

// ─────────────────────────────── 화면 9. 카드 그림만 액자 안에서 출렁
/** 맞은 방향으로 그림만 밀렸다가 돌아온다(틀은 그대로). dx,dy 는 때린 방향. */
export function artRecoil(card: HTMLElement | null | undefined, dx: number, dy: number, damage: number) {
  const { reduced } = prefs();
  if (!live() || reduced || !card || damage <= 0) return;
  const art = card.querySelector<HTMLElement>('img');
  if (!art) return;
  const len = Math.hypot(dx, dy) || 1, push = Math.min(7, 2 + damage * .5);
  const x = (dx / len) * push, y = (dy / len) * push;
  try {
    art.animate([
      { translate: '0px 0px', scale: '1' },
      { translate: `${x.toFixed(1)}px ${y.toFixed(1)}px`, scale: String(1 + Math.min(.08, damage * .01)), offset: .18 },
      { translate: `${(-x * .35).toFixed(1)}px ${(-y * .35).toFixed(1)}px`, scale: '1.01', offset: .5 },
      { translate: `${(x * .12).toFixed(1)}px ${(y * .12).toFixed(1)}px`, scale: '1', offset: .78 },
      { translate: '0px 0px', scale: '1' },
    ], { duration: 360 + Math.min(200, damage * 20), easing: 'ease-out' });
  } catch { /* 연출 */ }
}

// ─────────────────────────────── 화면 12. 내가 맞으면 '맞은 쪽' 화면 가장자리가 주황빛으로
/** 공격이 온 방향(출처 위치)의 가장자리만 은은한 주황 띠. 빨간 피 색은 쓰지 않는다. */
export function hurtEdge(fromX: number | undefined, fromY: number | undefined, targetX: number, targetY: number, damage: number) {
  const { flash } = prefs();
  if (!live() || damage <= 0 || flash <= 0) return;
  const sx = fromX ?? targetX, sy = fromY ?? targetY - 200;
  const dx = sx - targetX, dy = sy - targetY;
  const side = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'top' : 'bottom') : (dx < 0 ? 'left' : 'right');
  const el = layer(`kh4-edge kh4-edge--${side}`);
  const peak = Math.min(1, (.45 + damage * .06) * flash);
  play(el, [{ opacity: 0 }, { opacity: peak, offset: .12 }, { opacity: peak * .5, offset: .45 }, { opacity: 0 }],
    { duration: damage >= 6 ? 760 : 520, easing: 'ease-out' });
}

// ─────────────────────────────── 화면 11. 내 챔피언이 크게 맞으면 손패·내 정보도 출렁
export function handJolt(damage: number) {
  const { reduced } = prefs();
  if (!live() || reduced || damage < 3) return;
  const drop = Math.min(10, 3 + damage * .6);
  const frames = (d: number): Keyframe[] => [
    { translate: '0px 0px' }, { translate: `0px ${d.toFixed(1)}px`, offset: .16 },
    { translate: `0px ${(-d * .35).toFixed(1)}px`, offset: .45 }, { translate: `0px ${(d * .12).toFixed(1)}px`, offset: .72 }, { translate: '0px 0px' },
  ];
  const nodes: Array<[string, number, number]> = [['.ko-hand-cards', drop, 0], ['.ko-player-stats', drop * .6, 30]];
  for (const [selector, d, delay] of nodes) {
    const node = document.querySelector<HTMLElement>(selector);
    try { node?.animate(frames(d), { duration: 460, delay, easing: 'ease-out' }); } catch { /* 연출 */ }
  }
}

// ─────────────────────────────── 화면 13. 판 위 떠다니는 먼지가 충격파에 밀려난다
export function scatterMotes(x: number, y: number, power: number) {
  const { reduced } = prefs();
  if (!live() || reduced || power < 5) return;
  const box = document.querySelector<HTMLElement>('.ko-felt-motes');
  const motes = box?.querySelectorAll<HTMLElement>('i');
  if (!box || !motes?.length) return;
  // 렉 대책: 먼지마다 위치를 재지 않고(매번 화면 계산) 판 상자 한 번만 재서 고르게 나눠 계산한다
  const b = box.getBoundingClientRect();
  motes.forEach((mote, i) => {
    const mx = b.left + b.width * (i + .5) / motes.length, my = b.top + b.height * (.3 + (i % 3) * .2);
    const dx = mx - x, dy = my - y, d = Math.hypot(dx, dy) || 1;
    const push = Math.min(90, 22 + power * 5) * Math.max(.25, 1 - d / 700);
    try {
      mote.animate([
        { translate: '0px 0px' },
        { translate: `${(dx / d * push).toFixed(1)}px ${(dy / d * push).toFixed(1)}px`, offset: .3 },
        { translate: '0px 0px' },
      ], { duration: 1600, easing: 'cubic-bezier(.15,.8,.3,1)' });
    } catch { /* 연출 */ }
  });
}

// ─────────────────────────────── 소리 6. 처치 확인 '퉁' (K.O. 도장과 같이)
export function killConfirm(x: number, heavy = false) {
  if (!live()) return;
  try { audioManager.killThump(heavy ? 84 : 72, panAt(x), heavy); } catch { /* 소리 */ }
}

// ─────────────────────────────── 화면 12(지난 목록). 넘치게 맞으면 판 밖으로 튕겨 날아간다
/** 남는 데미지가 5 이상: 카드 모양 잔상이 맞은 방향으로 빙글 날아가 사라진다(진짜 카드는 그대로 부서짐). */
export function overkillFling(rect: { left: number; top: number; width: number; height: number } | null | undefined, dx: number, dy: number, source?: HTMLElement | null) {
  const { reduced, low } = prefs();
  if (!live() || reduced || low || !rect?.width) return;
  const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const far = Math.max(viewportWidth(), viewportHeight()) * .75;
  let ghost: HTMLElement;
  const img = source?.querySelector<HTMLImageElement>('img');
  if (img?.src) {
    ghost = layer('kh4-fling kh4-fling--art', { left: px(rect.left), top: px(rect.top), width: px(rect.width), height: px(rect.height) });
    const pic = document.createElement('img');
    pic.src = img.src; pic.alt = ''; pic.decoding = 'async';
    ghost.appendChild(pic);
  } else ghost = layer('kh4-fling', { left: px(rect.left), top: px(rect.top), width: px(rect.width), height: px(rect.height) });
  const spin = (ux >= 0 ? 1 : -1) * (360 + Math.random() * 240);
  play(ghost, [
    { opacity: .9, transform: 'translate(0,0) rotate(0deg) scale(1)' },
    { opacity: .85, transform: `translate(${(ux * far * .35).toFixed(0)}px,${(uy * far * .35 - 40).toFixed(0)}px) rotate(${(spin * .35).toFixed(0)}deg) scale(.9)`, offset: .3 },
    { opacity: 0, transform: `translate(${(ux * far).toFixed(0)}px,${(uy * far + 60).toFixed(0)}px) rotate(${spin.toFixed(0)}deg) scale(.7)` },
  ], { duration: 720, easing: 'cubic-bezier(.2,.6,.4,1)' });
}

// ─────────────────────────────── 기술 데미지로 쓰러뜨림 → K.O. 도장 + 처치음 (+넘치면 날아감)
export function koFromEffect(rect: { left: number; top: number; width: number; height: number } | null, excess: number, from: { x: number; y: number } | null, delay = 0) {
  if (!rect) return;
  window.setTimeout(() => {
    if (!live()) return;
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    spawnKoStamp(cx, cy + rect.height * .2);
    if (excess >= 5) {
      const ox = from?.x ?? viewportWidth() / 2, oy = from?.y ?? (cy < viewportHeight() / 2 ? viewportHeight() : 0);
      overkillFling(rect, cx - ox, cy - oy);
    }
  }, delay);
}

// ─────────────────────────────── 숫자 3. 이번 턴 총 데미지 (상대에게 준 데미지가 쌓인다)
// 렉 대책: 표는 한 번만 만들고 계속 다시 쓴다(매번 만들고 지우면 화면 계산이 다시 돌아 끊겼다).
let tally = { total: 0, hits: 0, fade: 0, shown: false };
let tallyNode: HTMLElement | null = null;
function tallyElement() {
  if (tallyNode?.isConnected) return tallyNode;
  tallyNode = document.createElement('div');
  tallyNode.className = 'kh4-tally';
  tallyNode.setAttribute('aria-hidden', 'true');
  tallyNode.innerHTML = '<small>이번 턴</small><b></b><small>데미지</small>';
  tallyNode.style.opacity = '0';
  fxRoot().appendChild(tallyNode);
  return tallyNode;
}
function setTallyVisible(node: HTMLElement, visible: boolean, stamp = false) {
  const { reduced } = prefs();
  tally.shown = visible;
  try {
    node.getAnimations().forEach((a) => a.cancel());
    if (reduced) { node.style.opacity = visible ? '1' : '0'; return; }
    const frames: Keyframe[] = visible
      ? [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }]
      : stamp
        ? [{ opacity: 1, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.22)', offset: .15 }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: 0, transform: 'translateY(-14px)' }]
        : [{ opacity: 1 }, { opacity: 0 }];
    node.style.opacity = visible ? '1' : '0';
    node.animate(frames, { duration: visible ? 220 : stamp ? 900 : 160, easing: 'ease-out' });
  } catch { node.style.opacity = visible ? '1' : '0'; }
}
export function noteTurnDamage(amount: number, x: number, y: number) {
  if (!live() || amount <= 0) return;
  // 화면 위쪽 절반 = 상대 쪽 (내 쪽이 맞은 데미지는 세지 않는다)
  if (y > viewportHeight() * .5) return;
  tally.total += amount; tally.hits += 1;
  if (tally.hits < 2) return;
  const { reduced } = prefs();
  const node = tallyElement();
  if (!tally.shown) setTallyVisible(node, true);
  const value = node.querySelector('b');
  if (value) {
    value.textContent = String(tally.total);
    if (!reduced) try { value.animate([{ transform: 'scale(1.7)' }, { transform: 'scale(.92)', offset: .35 }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' }); } catch { /* 연출 */ }
  }
  node.dataset.big = tally.total >= 10 ? 'true' : 'false';
  window.clearTimeout(tally.fade);
  // 마지막 타격 1.8초 뒤: 한 번 '쾅' 찍고 사라진다
  tally.fade = window.setTimeout(() => { if (tally.shown) setTallyVisible(node, false, true); }, 1800);
}
export function resetTurnDamage() {
  window.clearTimeout(tally.fade);
  if (tallyNode && tally.shown) setTallyVisible(tallyNode, false);
  tally = { total: 0, hits: 0, fade: 0, shown: false };
}

// ─────────────────────────────── 화면 6. 큰 타격 천장 먼지: DOM 조각 대신 캔버스 한 장(절반 해상도)
export function quakeDustCanvas(count: number) {
  const W = viewportWidth(), H = viewportHeight();
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const big = Math.random() < .25;
    const x0 = Math.random() * W, fall = H * (.35 + Math.random() * .55), drift = (Math.random() - .5) * 60;
    const spin = (Math.random() - .5) * 6;
    particles.push({
      kind: big ? 'chunk' : 'dust',
      delay: 120 + Math.random() * 500,
      life: 900 + Math.random() * 900,
      at: (k) => {
        const e = k * k * (1.6 - .6 * k); // 처음엔 천천히, 점점 빨리 떨어진다
        return { x: x0 + drift * k, y: -12 + fall * e, s: big ? 1.2 : 1, a: k < .08 ? k / .08 : k > .7 ? (1 - k) / .3 : .95, r: spin * k };
      },
    });
  }
  particleCanvas(particles, 0, .5);
}

// ─────────────────────────────── 진동 17. 조준이 '잡을 수 있는' 대상에 걸리면 톡
export function aimLethalLock(x: number) {
  if (!live()) return;
  haptic('aim');
  try { audioManager.comboTick(5, 34, panAt(x)); } catch { /* 소리 */ }
}

/**
 * 대전 이펙트 묶음 2(2026-12-12) — 화면에 실제로 그리는 부분.
 * 모두 body 위에 잠깐 떴다 사라지는 가벼운 DOM 조각이다(transform·opacity만 움직임, blend/filter 없음).
 * '움직임 줄이기'면 위치 표시만 짧게 하거나 건너뛴다. 그래픽 품질 LOW면 입자 수를 줄인다.
 */
import { readCombatPreferences } from './combat-preferences';
import { audioManager } from '@/audio/audio-manager';
import { multiKoLabel, type EventFx } from './battle-event-fx-plan';
import { KEYWORD_NAMES } from './keyword-fx';
import { koFromEffect } from './hit-feel-4';
import './battle-fx-2.css';
import { fxRoot } from '../lib/fx-root';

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
  deck?: (playerId: string) => HTMLElement | null;
  grave?: (playerId: string) => HTMLElement | null;
  handCardElement?: (id: string) => HTMLElement | null;
};

function prefs() {
  const p = readCombatPreferences();
  return { reduced: p.reducedMotion, low: p.quality === 'LOW' };
}
let batchLayer: HTMLDivElement | null = null;
/**
 * 렉 대책: 입자 여러 개를 body에 하나씩 붙이면 매번 화면 계산이 다시 돌아 휴대폰에서 끊겼다.
 * 한 연출의 조각들은 화면 밖에서 한 상자(layer)에 다 만든 뒤 한 번에 붙인다.
 */
function batch(run: () => void) {
  if (batchLayer) { run(); return; }
  const layer = document.createElement('div');
  layer.className = 'ko-fx-layer';
  layer.setAttribute('aria-hidden', 'true');
  batchLayer = layer;
  try { run(); } finally { batchLayer = null; }
  if (!layer.childElementCount) return;
  fxRoot().appendChild(layer);
  window.setTimeout(() => layer.remove(), 2600);
}
function el(className: string, style: Record<string, string> = {}, html = '') {
  const node = document.createElement('div');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries(style)) node.style.setProperty(k, v);
  if (html) node.innerHTML = html;
  (batchLayer ?? fxRoot()).appendChild(node);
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


/**
 * 렉 대책 2: 금화·불씨·연기·별처럼 작은 조각이 여러 개인 연출은 DOM 조각 대신
 * '효과가 닿는 상자만 한' 캔버스 하나에 그린다(AGENTS.md: 화면 전체 캔버스 금지, 비율 1).
 */
type Sprite = HTMLCanvasElement;
const spriteCache = new Map<string, Sprite>();
type SpriteKind = 'coin' | 'ember' | 'smoke' | 'star' | 'shard' | 'dust' | 'chunk';
function sprite(kind: SpriteKind): Sprite {
  const hit = spriteCache.get(kind); if (hit) return hit;
  const size = kind === 'smoke' ? 48 : kind === 'star' ? 18 : kind === 'coin' ? 16 : kind === 'shard' ? 12 : kind === 'chunk' ? 8 : kind === 'dust' ? 5 : 10;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!; const h = size / 2;
  if (kind === 'coin') { const gr = g.createRadialGradient(h * .7, h * .6, 1, h, h, h); gr.addColorStop(0, '#fff2c0'); gr.addColorStop(.35, '#f0c85a'); gr.addColorStop(.8, '#b8862a'); gr.addColorStop(1, '#5a3d0c'); g.fillStyle = gr; g.beginPath(); g.arc(h, h, h - .5, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'ember') { const gr = g.createRadialGradient(h, h, 0, h, h, h); gr.addColorStop(0, '#ffe2a0'); gr.addColorStop(.35, '#ff9a2e'); gr.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, size, size); }
  else if (kind === 'smoke') { const gr = g.createRadialGradient(h, h, 0, h, h, h); gr.addColorStop(0, 'rgba(225,215,195,.8)'); gr.addColorStop(.55, 'rgba(150,140,125,.35)'); gr.addColorStop(1, 'rgba(120,110,100,0)'); g.fillStyle = gr; g.fillRect(0, 0, size, size); }
  else if (kind === 'dust') { g.fillStyle = 'rgba(214,196,160,.9)'; g.beginPath(); g.arc(h, h, h * .8, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'chunk') { g.fillStyle = '#6d5f4b'; g.beginPath(); g.moveTo(1, 2); g.lineTo(size - 1, 0); g.lineTo(size, size - 2); g.lineTo(2, size); g.closePath(); g.fill(); }
  else if (kind === 'shard') { g.fillStyle = '#e9d6a6'; g.beginPath(); g.moveTo(h, 0); g.lineTo(size, h * .8); g.lineTo(h * .7, size); g.lineTo(0, h * .6); g.closePath(); g.fill(); g.strokeStyle = '#8a6a38'; g.stroke(); }
  else { g.fillStyle = '#ffe27a'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? h * .42 : h; g.lineTo(h + Math.cos(a) * r, h + Math.sin(a) * r); } g.closePath(); g.fill(); }
  spriteCache.set(kind, c); return c;
}
const canvasPool: HTMLCanvasElement[] = [];
export type Particle = { kind: SpriteKind; delay: number; life: number; at: (k: number) => { x: number; y: number; s: number; a: number; r?: number } };
/**
 * 입자들이 지나가는 범위만 덮는 캔버스 하나에 그린다. 모두 끝나면 캔버스를 지운다.
 * scale: 화면 넓게 퍼지는 먼지처럼 범위가 큰 연출은 0.5(가로세로 절반 해상도 → 그릴 점 1/4)로 가볍게.
 */
export function particleCanvas(particles: Particle[], startDelay = 0, scale = 1) {
  if (!particles.length) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of particles) for (const k of [0, .25, .5, .75, 1]) { const q = p.at(k); minX = Math.min(minX, q.x); minY = Math.min(minY, q.y); maxX = Math.max(maxX, q.x); maxY = Math.max(maxY, q.y); }
  const pad = 40, left = Math.max(0, minX - pad), top = Math.max(0, minY - pad);
  const width = Math.min(window.innerWidth, maxX + pad) - left, height = Math.min(window.innerHeight, maxY + pad) - top;
  if (width <= 0 || height <= 0) return;
  // 캔버스는 만들 때 비용이 커서 다 쓴 것을 최대 3장까지 다시 쓴다
  const canvas = canvasPool.pop() ?? document.createElement('canvas');
  canvas.className = 'ko-fx-canvas'; canvas.setAttribute('aria-hidden', 'true');
  const res = Math.max(.25, Math.min(1, scale));
  canvas.width = Math.ceil(width * res); canvas.height = Math.ceil(height * res);
  canvas.style.left = `${left}px`; canvas.style.top = `${top}px`; canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const total = Math.max(...particles.map(p => p.delay + p.life));
  let released = false;
  const release = () => { if (released) return; released = true; canvas.remove(); if (canvasPool.length < 3) canvasPool.push(canvas); };
  window.setTimeout(() => {
    fxRoot().appendChild(canvas);
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = now - t0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(res, 0, 0, res, 0, 0);
      for (const p of particles) {
        const k = (t - p.delay) / p.life; if (k < 0 || k > 1) continue;
        const q = p.at(k), img = sprite(p.kind), w = img.width * q.s;
        ctx.globalAlpha = Math.max(0, Math.min(1, q.a));
        if (q.r) { ctx.save(); ctx.translate(q.x - left, q.y - top); ctx.rotate(q.r); ctx.drawImage(img, -w / 2, -w / 2, w, w); ctx.restore(); }
        else ctx.drawImage(img, q.x - left - w / 2, q.y - top - w / 2, w, w);
      }
      ctx.globalAlpha = 1;
      if (t < total && canvas.isConnected) requestAnimationFrame(frame); else release();
    };
    requestAnimationFrame(frame);
    window.setTimeout(release, total + 500);
  }, startDelay);
}
const easeOut = (k: number) => 1 - (1 - k) * (1 - k);

/** 4. 능력 발동: 금빛 테두리 + '발동' 꼬리표, 발동 표시 튐 */
export function fxFired(rect: Rect, label: string, element?: HTMLElement | null, delay = 0, step = 0) {
  const { reduced } = prefs();
  const box = el('ko-fx-fired', { left: `${rect.left - 3}px`, top: `${rect.top - 3}px`, width: `${rect.width + 6}px`, height: `${rect.height + 6}px` }, `<b>${label}</b>`);
  play(box, reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
    { opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'scale(1)', offset: .18 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'scale(1.02)' },
  ], { duration: reduced ? 500 : 900, delay, easing: 'ease-out' });
  if (element) { window.setTimeout(() => { element.dataset.koFired = 'true'; window.setTimeout(() => { delete element.dataset.koFired; }, 700); }, delay); }
  if (!reduced) window.setTimeout(() => sound('vendor/hs-mixes/ability-cast.wav', 14), delay);
  // 4차 14. 발동이 이어지면 '도·레·미'처럼 한 음씩 높아지는 틱 (발라트로식 연쇄 쾌감)
  if (step > 0) window.setTimeout(() => { try { if (!document.hidden) audioManager.comboTick(step, 46); } catch { /* 소리 */ } }, delay);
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
  batch(() => {
  const { reduced } = prefs();
  if (reduced || !to) return;
  const start = from ? center(from) : { x: window.innerWidth / 2, y: window.innerHeight * .45 };
  fly('ko-fx-hand-card', start, center(to), { w: 46, h: 64 }, 620, delay);
  pulse(to, 'ko-fx-hand-glow', delay + 560);
  });
}

/** 9·10. 금화가 골드 칸으로 날아감 */
export function fxCoins(from: Rect | null, to: Rect | null, amount: number, delay = 0) {
  batch(() => {
  const { reduced, low } = prefs();
  if (!to) return;
  if (reduced) { pulse(to, 'ko-fx-gold-glow', delay); return; }
  const start = from ? center(from) : { x: window.innerWidth / 2, y: window.innerHeight * .45 };
  const n = Math.min(low ? 2 : 3, Math.max(1, amount));
  const end = center(to);
  particleCanvas(Array.from({ length: n }, (_, i): Particle => {
    const sx = start.x + (i - n / 2) * 10, sy = start.y + ((i * 37) % 11) - 5, lift = Math.min(80, Math.hypot(end.x - sx, end.y - sy) * .25);
    return { kind: 'coin', delay: i * 70, life: 560, at: k => { const e = easeOut(k); return { x: sx + (end.x - sx) * e, y: sy + (end.y - sy) * e - Math.sin(Math.PI * k) * lift, s: k < .9 ? .8 + .3 * Math.sin(Math.PI * k) : .6, a: k < .1 ? k * 10 : k > .92 ? (1 - k) * 12 : 1 }; } };
  }), delay);
  pulse(to, 'ko-fx-gold-glow', delay + 560 + n * 70);
  window.setTimeout(() => sound('vendor/kenney/interface/drop_001.wav', 24), delay + 520);
  });
}

/** 9. 수배 선수가 쓰러짐: WANTED 종이가 반으로 찢어져 떨어지고 금화가 날아감 */
export function fxWanted(rect: Rect, toGold: Rect | null, delay = 0) {
  batch(() => {
  const { reduced } = prefs();
  const w = Math.max(56, rect.width * .8), h = w * .55, c = center(rect);
  if (!reduced) for (const side of [-1, 1]) {
    // 렉 대책: 잘라내기(clip-path) 대신 반쪽짜리 상자 두 개로 만든다
    const half = el(`ko-fx-wanted ko-fx-wanted--${side < 0 ? 'l' : 'r'}`, { left: `${side < 0 ? c.x - w / 2 : c.x}px`, top: `${c.y - h / 2 - rect.height * .15}px`, width: `${w / 2}px`, height: `${h}px` }, `<b style="width:${w}px;left:${side < 0 ? 0 : -w / 2}px">WANTED</b>`);
    play(half, [
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${side * 6}px,0) rotate(${side * 4}deg)`, opacity: 1, offset: .2 },
      { transform: `translate(${side * 34}px,${rect.height * .5}px) rotate(${side * 28}deg)`, opacity: 0 },
    ], { duration: 900, delay, easing: 'cubic-bezier(.5,0,.8,.6)' });
  }
  window.setTimeout(() => sound('vendor/kenney/rpg/cloth_1.ogg', 30), delay);
  fxCoins(rect, toGold, 1, delay + 260);
  });
}

/** 11. 버리기: 카드 모양 불씨가 타올라 사라짐 */
export function fxDiscard(rect: Rect | null, delay = 0) {
  batch(() => {
  const { reduced, low } = prefs();
  if (!rect) return;
  const w = Math.min(90, Math.max(46, rect.width)), h = w * 1.38, c = center(rect);
  const card = el('ko-fx-burn-card', { left: `${c.x - w / 2}px`, top: `${c.y - h / 2}px`, width: `${w}px`, height: `${h}px` });
  play(card, reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
    { opacity: 0, transform: 'translateY(10px) scale(.9)' }, { opacity: 1, transform: 'translateY(0) scale(1)', offset: .15 },
    { opacity: 1, transform: 'translateY(-6px) scale(1)', offset: .5 }, { opacity: 0, transform: 'translateY(-22px) scale(.92)' },
  ], { duration: reduced ? 400 : 1000, delay, easing: 'ease-out' });
  if (!reduced) particleCanvas(Array.from({ length: low ? 4 : 8 }, (_, i): Particle => {
    const sx = c.x - w / 2 + ((i * 41) % w), sy = c.y + h / 4, dx = ((i % 3) - 1) * 12, rise = h * .8 + (i % 4) * 10;
    return { kind: 'ember', delay: 200 + i * 40, life: 900 + (i % 3) * 120, at: k => ({ x: sx + dx * k, y: sy - rise * easeOut(k), s: 1.2 - .6 * k, a: k < .2 ? k * 5 : 1 - k }) };
  }), delay);
  window.setTimeout(() => sound('vendor/hs-mixes/card-burn.wav', 28), delay);
  });
}

/** 12. 변신: 카드를 감싸는 연기 고리(기존 그림 바뀜 연출 위에 덧댐) */
export function fxSmoke(rect: Rect, delay = 0) {
  batch(() => {
  const { reduced, low } = prefs();
  if (reduced) return;
  const c = center(rect), n = low ? 4 : 6;
  particleCanvas(Array.from({ length: n + 4 }, (_, i): Particle => {
    const a = (i / (n + 4)) * Math.PI * 2, r = rect.width * .45, sx = c.x + Math.cos(a) * r * .4, sy = c.y + Math.sin(a) * r * .55;
    return { kind: 'smoke', delay: i * 18, life: 820, at: k => ({ x: sx + Math.cos(a) * r * easeOut(k), y: sy + (Math.sin(a) * r - 10) * easeOut(k), s: .6 + k, a: k < .3 ? k * 2.8 : (1 - k) * 1.2 }) };
  }), delay);
  });
}

/** 13. 업그레이드: 골드 칸에서 금화가 카드로 빨려 들어가고 카드가 빛남 */
export function fxProgram(cardRect: Rect, fromGold: Rect | null, element: HTMLElement | null, delay = 0) {
  fxCoins(fromGold, cardRect, 1, delay);
  window.setTimeout(() => fxFired(cardRect, '업그레이드!', element), delay + 560);
}

/** 15. 기절: 별이 쏟아짐 / 침묵: 글이 지워지는 보랏빛 물결 */
export function fxStun(rect: Rect, delay = 0) {
  batch(() => {
  const { reduced, low } = prefs();
  if (reduced) return;
  const c = center(rect), n = low ? 3 : 5;
  particleCanvas(Array.from({ length: n + 2 }, (_, i): Particle => {
    const dx = (i - (n + 1) / 2) * rect.width * .14, sx = c.x, sy = rect.top - 20;
    return { kind: 'star', delay: i * 45, life: 760, at: k => ({ x: sx + dx * 1.3 * k, y: sy + (rect.height * .32 + 20) * easeOut(k), s: .6 + .6 * Math.sin(Math.PI * k), a: k < .2 ? k * 5 : 1 - Math.max(0, k - .5) * 2, r: k * 3.5 }) };
  }), delay);
  });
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
  batch(() => {
  const { reduced } = prefs();
  if (reduced) return;
  const c = center(rect);
  for (let i = 0; i < 2; i++) {
    const ring = el('ko-fx-burst-ring', { left: `${c.x}px`, top: `${c.y}px` });
    play(ring, [{ opacity: 1, transform: 'scale(.4)' }, { opacity: 0, transform: `scale(${4 + i * 1.6})` }], { duration: 620, delay: delay + i * 120, easing: 'ease-out' });
  }
  });
}

/** 17. 연속 KO 도장 */
export function fxMultiKo(board: Rect | null, count: number, delay = 0, label?: string) {
  const { reduced } = prefs();
  const c = board ? center(board) : { x: window.innerWidth / 2, y: window.innerHeight * .45 };
  const stamp = el('ko-fx-multiko', { left: `${c.x}px`, top: `${c.y}px` }, `<b>${label ?? multiKoLabel(count)}</b>`);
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


/** 3차-2. 키워드를 새로 얻음: 도발이면 방패가 생기고, 그 밖엔 금빛 고리 + '○○ 획득' */
export function fxKeywordGain(rect: Rect, label: string, keyword: string, delay = 0) {
  const { reduced } = prefs();
  window.setTimeout(() => batch(() => {
    if (keyword === 'TAUNT') {
      const shield = el('ko-fx-taunt', { left: `${rect.left - 6}px`, top: `${rect.top - 6}px`, width: `${rect.width + 12}px`, height: `${rect.height + 12}px` });
      play(shield, reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1.04)', offset: .35 }, { opacity: 0, transform: 'scale(1)' }], { duration: 800, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    } else pulse(rect, 'ko-fx-ability-glow', 0);
    const tag = el('ko-fx-overkill ko-fx-gain-tag', { left: `${rect.left + rect.width / 2}px`, top: `${rect.top}px` }, `<b>${label}</b> 획득`);
    play(tag, [{ opacity: 0, transform: 'translate(-50%,-30%) scale(.7)' }, { opacity: 1, transform: 'translate(-50%,-110%) scale(1)', offset: .25 }, { opacity: 1, offset: .75 }, { opacity: 0, transform: 'translate(-50%,-140%)' }], { duration: reduced ? 700 : 1100, easing: 'ease-out' });
    sound(keyword === 'TAUNT' || keyword === 'ARMOR' ? 'vendor/hs-mixes/armor.wav' : 'vendor/hs-mixes/ability-cast.wav', 22);
  }), delay);
}

/** 3차-3. 키워드가 지워짐: 표시가 조각나 떨어짐 */
export function fxKeywordLost(rect: Rect, count: number, delay = 0) {
  const { reduced, low } = prefs();
  if (reduced) return;
  const c = center(rect), n = Math.min(low ? 4 : 8, 3 + count * 2);
  particleCanvas(Array.from({ length: n }, (_, i): Particle => {
    const sx = c.x + (i - n / 2) * rect.width * .09, sy = rect.top + rect.height * .25, dx = (i - n / 2) * 6;
    return { kind: 'shard', delay: i * 25, life: 700, at: k => ({ x: sx + dx * k, y: sy + rect.height * .55 * k * k, s: 1 - .3 * k, a: 1 - k, r: k * (i % 2 ? 4 : -4) }) };
  }), delay);
}

/** 3차-4. 손패 비용이 바뀜: 비용 보석이 톡 튐(싸지면 초록, 비싸지면 주황 고리) */
export function fxCostChange(costElement: HTMLElement | null, cheaper: boolean, delay = 0) {
  if (!costElement) return;
  const { reduced } = prefs();
  window.setTimeout(() => {
    try { costElement.animate(reduced ? [{ opacity: .3 }, { opacity: 1 }] : [{ scale: '1' }, { scale: '1.7', offset: .3 }, { scale: '1' }], { duration: 520, easing: 'cubic-bezier(.2,1.5,.4,1)' }); } catch { /* 꾸밈 */ }
    const r = costElement.getBoundingClientRect();
    if (r.width) batch(() => { const ring = el(`ko-fx-burst-ring ${cheaper ? 'ko-fx-burst-ring--green' : ''}`, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px` }); play(ring, [{ opacity: 1, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(2.2)' }], { duration: 480, easing: 'ease-out' }); });
  }, delay);
}

/** 3차-6. 카드가 덱으로 섞여 들어감 */
export function fxDeckInsert(from: Rect | null, deck: HTMLElement | null, delay = 0) {
  const { reduced } = prefs();
  if (!deck || reduced) return;
  const to = deck.getBoundingClientRect();
  if (!to.width) return;
  batch(() => {
    const start = from ? center(from) : { x: window.innerWidth / 2, y: window.innerHeight * .45 };
    fly('ko-fx-hand-card', start, center(to), { w: 40, h: 56 }, 620, delay);
  });
  window.setTimeout(() => { try { deck.animate([{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], { duration: 300, easing: 'ease-out' }); } catch { /* 꾸밈 */ } sound('vendor/hs-mixes/card-draw.wav', 22); }, delay + 600);
}

/** 3차-7. 묘지에 카드가 들어감: 숫자 칸이 톡 튐 */
export function fxGrave(grave: HTMLElement | null, delay = 0) {
  if (!grave) return;
  window.setTimeout(() => { try { grave.animate([{ scale: '1' }, { scale: '1.14', offset: .35 }, { scale: '1' }], { duration: 360, easing: 'ease-out' }); } catch { /* 꾸밈 */ } }, delay);
}

/** 계획(battle-event-fx-plan)대로 한꺼번에 띄운다. 같은 순간 여러 개면 조금씩 늦춘다. */
export function runEventFx(list: EventFx[], at: FxLocator, baseDelay = 220) {
  if (typeof document === 'undefined' || document.hidden || !list.length) return;
  let firedIndex = 0;
  for (const fx of list) {
    try {
      switch (fx.kind) {
        case 'fired': { const r = at.card(fx.cardId); if (r) { const step = firedIndex++; fxFired(r, fx.label, at.cardElement(fx.cardId), baseDelay + 140 * step, step); } break; }
        case 'ko': { const r = at.card(fx.cardId); if (r) koFromEffect(r, fx.excess, fx.from ?? null, baseDelay + 120); break; }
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
        case 'board-clear': fxMultiKo(at.board(), fx.count, baseDelay + 650, '싹쓸이!'); break;
        case 'keyword-gain': { const r = at.card(fx.cardId); if (r) fxKeywordGain(r, KEYWORD_NAMES[fx.keyword] ?? fx.keyword, fx.keyword, baseDelay + 320); break; }
        case 'keyword-lost': { const r = at.card(fx.cardId); if (r) fxKeywordLost(r, fx.count, baseDelay + 300); break; }
        case 'cost-change': fxCostChange(at.handCardElement?.(fx.cardId)?.querySelector<HTMLElement>('[data-card-stat="cost"]') ?? null, fx.cheaper, baseDelay + 200); break;
        case 'deck-insert': fxDeckInsert(fx.fromCardId ? at.card(fx.fromCardId) : null, at.deck?.(fx.playerId) ?? null, baseDelay + 200); break;
        case 'grave': fxGrave(at.grave?.(fx.playerId) ?? null, baseDelay + 500); break;
        case 'deck-low': sound('vendor/hs-mixes/rope-tick.wav', 18); break;
      }
    } catch { /* 연출 하나가 실패해도 경기는 그대로 */ }
  }
}

/** 8. 도발에 막힘: 도발 선수의 방패가 '쾅' 빛나며 흔들림 */
export function fxTauntDeny(elements: HTMLElement[]) {
  batch(() => {
  const { reduced } = prefs();
  for (const element of elements) {
    const r = element.getBoundingClientRect();
    if (!r.width) continue;
    const shield = el('ko-fx-taunt', { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    play(shield, [{ opacity: 0, transform: 'scale(1.15)' }, { opacity: 1, transform: 'scale(1)', offset: .2 }, { opacity: 0, transform: 'scale(1.04)' }], { duration: reduced ? 500 : 760, easing: 'ease-out' });
    if (!reduced) try { element.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 320, easing: 'ease-out' }); } catch { /* 꾸밈 */ }
  }
  sound('vendor/hs-mixes/armor.wav', 30);
  });
}

/** 3차-10. '턴 종료'를 누른 순간: 버튼이 뒤집히고 판 위로 빛 줄기가 한 번 지나감 */
export function fxEndTurnPress(button: HTMLElement) {
  const { reduced } = prefs();
  try { button.animate(reduced ? [{ opacity: .5 }, { opacity: 1 }] : [{ transform: 'perspective(400px) rotateX(0)' }, { transform: 'perspective(400px) rotateX(-180deg)', offset: .5 }, { transform: 'perspective(400px) rotateX(-360deg)' }], { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)' }); } catch { /* 꾸밈 */ }
  if (reduced) return;
  const r = button.getBoundingClientRect();
  batch(() => {
    const sweep = el('ko-fx-turn-sweep', { top: `${r.top + r.height / 2 - 40}px` });
    play(sweep, [{ transform: 'translateX(-60%)', opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'translateX(60%)', opacity: 0 }], { duration: 640, easing: 'ease-in-out' });
  });
  sound('vendor/hs-mixes/board-knock.wav', 26);
}

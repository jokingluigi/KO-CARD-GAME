import manifest from '../../../public/vendor/vfx/manifest.json';
import { fxRoot } from '../../lib/fx-root';
import { gpuDraw, gpuFlush, gpuReady, gpuSpark, gpuUnderTo, type GlKind, type Layer, type PalName } from './gpu';

/**
 * 고유 연출용 이펙트 그리기 판 (화면 표시 전용).
 * - 그림: public/vendor/vfx (Unity Labs·Effekseer·OpenGameArt CC0 원본을 우리 색으로 다시 칠한 플립북, scripts/build-signature-vfx.py)
 * - 연출이 도는 동안에만 캔버스가 생기고, 입자가 다 사라지면 스스로 멈추고 지워진다.
 * - 'add' 그림은 빛을 더하고(검정 = 투명), 'normal' 그림(연기·파편)은 그냥 덮는다.
 */

export type SheetKey = keyof typeof manifest;
type SheetInfo = { file: string; cols: number; rows: number; frames: number; blend: string };
const SHEETS = manifest as Record<SheetKey, SheetInfo>;
const images = new Map<SheetKey, HTMLImageElement>();

const base = () => (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

/** 쓸 그림을 미리 받는다(카드가 손에 들어왔을 때·연출 시작 때). */
export function preloadSheets(keys: readonly SheetKey[]) {
  if (typeof Image === 'undefined') return;
  for (const key of keys) {
    if (images.has(key)) continue;
    const image = new Image();
    image.decoding = 'async';
    image.src = `${base()}vendor/vfx/${SHEETS[key].file}`;
    images.set(key, image);
  }
}
export const allSheets = () => Object.keys(SHEETS) as SheetKey[];

export type Spec = {
  /** 그림(플립북). gl만 쓰는 이펙트는 비워도 된다 */
  sheet?: SheetKey;
  /** 그래픽 칩으로 그리는 이펙트(gpu.ts). size = 지름, gh = 세로/가로 비율, p = 종류별 조절값 */
  gl?: GlKind; pal?: PalName; gh?: number; p?: readonly [number, number, number, number];
  /** 이 네모(화면 좌표 상자) 안은 비운다: 카드를 가리지 않게 '카드 뒤'처럼 */
  hole?: { left: number; top: number; width: number; height: number };
  /** 날아가는 방향으로 돌린다(혜성) */
  follow?: boolean;
  /** 그래픽 칩으로 그리는 알갱이: 0 불티, 1 반짝, 2 눈송이, 3 눈 결정 */
  dot?: 0 | 1 | 2 | 3;
  x: number; y: number;
  /** 지름(px). size1이 있으면 수명 동안 size → size1 */
  size: number; size1?: number;
  /** 가로·세로 비율(납작한 바닥 고리 등) */
  sx?: number; sy?: number;
  /** 바닥에 눕힌 것처럼: 돌린 다음 세로로 납작하게(마법진이 돌아도 납작하게 유지) */
  flat?: number;
  vx?: number; vy?: number; ax?: number; ay?: number; drag?: number;
  rot?: number; vrot?: number;
  life: number; delay?: number;
  alpha?: number;
  /** 0~1: 이 지점까지 서서히 나타남 / 이 지점부터 사라짐 */
  fadeIn?: number; fadeOut?: number;
  /** 'life' = 수명에 맞춰 플립북 전체 재생, 숫자 = 그 칸에 고정 */
  frame?: 'life' | number;
  /** 크기 변화 곡선: out = 처음에 빨리 커짐(터짐), in = 나중에 빨리 */
  ease?: 'out' | 'in' | 'linear';
  /** 날아가는 방향으로 늘이기(불티·파편 잔상) */
  stretch?: number;
  /** 다 쓰면 부를 일 */
  onDone?: () => void;
};
type P = Spec & { age: number; vx: number; vy: number; rot: number; seed: number };

const TONE: Record<string, PalName> = { blood: 'blood', crimson: 'crimson', ember: 'ember', gold: 'gold', green: 'green', mint: 'mint', neon: 'neon', pale: 'pale', steel: 'steel', violet: 'violet', cyan: 'cyan', white: 'pale', rainbow: 'gold' };
const RAINBOW: PalName[] = ['crimson', 'ember', 'gold', 'green', 'cyan', 'violet', 'neon'];
/**
 * 예전 납작한 그림 → 같은 뜻의 계산 이펙트(2026-12-26).
 * 카드마다 짜 둔 위치·박자는 그대로 두고 '재질'만 바꾸므로 모든 연출이 한꺼번에 좋아진다. 표에 없는 그림(깃털·금화 등 물건)은 그대로 그림으로 그린다.
 * 돌려주는 값: 지름 배율 k, 자라는 그림이면 fix(크기를 끝 크기로 고정하고 안에서 자라게)
 */
type Swap = { gl: GlKind; k: number; gh?: number; p: readonly [number, number, number, number]; fix?: boolean; a?: number };
const SWAP: Record<string, Swap | { dot: 0 | 1 }> = {
  spark: { dot: 0 }, twinkle: { dot: 1 },
  shock: { gl: 'ring', k: 1.15, p: [1, 1, 1, 0], fix: true, a: 1.3 },
  ring: { gl: 'ring', k: 1.1, p: [.7, 1.5, 0, 0], fix: true, a: 1.8 },
  boom: { gl: 'ring', k: 1.1, p: [1.2, 2.4, 1, 0], fix: true, a: 1.2 },
  airburst: { gl: 'burst', k: 1.15, p: [2, .5, 1.3, 0], fix: true, a: 1.2 },
  burst: { gl: 'burst', k: 1.15, p: [2, .6, 1, 0], fix: true, a: 1.3 },
  blast: { gl: 'burst', k: 1.2, p: [1, 1, .4, .5], fix: true, a: 1.2 },
  fire: { gl: 'burst', k: 1.1, p: [1, 1, .2, 1.1], a: 1.1 },
  spike: { gl: 'burst', k: 1.3, p: [2, .3, 1.8, 0], fix: true },
  flare: { gl: 'flare', k: 1.5, p: [1, 0, 0, 0], fix: true },
  swirl: { gl: 'vortex', k: 1.1, p: [4, 2.2, 0, 1], a: 1.2 },
  aura: { gl: 'vortex', k: 1.1, p: [2, 1.3, 0, -1], a: 1.1 },
  circle: { gl: 'rune', k: 1.05, p: [5, 2, 24, 1], a: 1.15 },
  rune: { gl: 'rune', k: 1.05, p: [6, 2, 30, 1], a: 1.15 },
  swing: { gl: 'slash', k: 1.05, p: [1, .7, 0, 0], fix: true },
  claw: { gl: 'slash', k: 1.1, gh: .34, p: [.9, .3, 0, 0] },
  thunder: { gl: 'bolt', k: 1, p: [.55, 1, 2, 14] },
  bolt: { gl: 'bolt', k: 1, p: [.5, 1.3, 3, 18] },
  eyes: { gl: 'eyes', k: 1.1, gh: .5, p: [1, 1, 0, 0] },
  glow: { gl: 'light', k: 1.25, p: [0, 0, 0, 0], a: .8 },
};
const RUNES: Record<string, readonly [number, number, number, number]> = { crimson: [5, 2, 24, 1], gold: [8, 3, 32, 1], green: [6, 2, 28, 1], violet: [3, 1, 20, 1], pale: [7, 3, 30, 1] };
const swapOf = (sheet: SheetKey) => { const i = sheet.lastIndexOf('-'); const s = SWAP[sheet.slice(0, i)]; const tone = TONE[sheet.slice(i + 1)]; return s && tone ? { s, tone, name: sheet.slice(0, i), color: sheet.slice(i + 1) } : null; };

const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
const easeIn = (t: number) => t * t;

let rafId = 0;
let lastT = 0;
const stages = new Set<Stage>();

function tick(now: number) {
  const dt = Math.min(50, now - (lastT || now));
  lastT = now;
  for (const stage of stages) stage.step(dt);
  gpuFlush();
  rafId = [...stages].some((s) => s.busy) ? requestAnimationFrame(tick) : 0;
  if (!rafId) lastT = 0;
}

export class Stage {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private list: P[] = [];
  private dpr: number;
  private frozenUntil = 0;
  private fadeFrom = 0;
  private fadeMs = 0;
  private emitters = new Set<() => void>();
  destroyed = false;
  private closing = false;
  /** 카드 뒤 층이면 'under' */
  private layer: Layer = 'over';
  private gpu = false;
  get busy() { return this.list.length > 0 || this.emitters.size > 0; }

  /** parent가 있으면 그 안 맨 아래(날아오는 카드 뒤), 없으면 화면 맨 위 층 z */
  private ox = 0;
  private oy = 0;

  /**
   * parent가 있으면 그 안 맨 아래(날아오는 카드 뒤), 없으면 화면 맨 위 층 z.
   * box: 이펙트가 닿는 상자만큼만 캔버스를 만든다(렉 방지 — 화면 전체를 매번 다시 그리지 않게).
   * 해상도는 1배(연기·빛은 부드러워서 2배가 필요 없다).
   */
  constructor(opts: { z?: number; parent?: HTMLElement | null; low?: boolean; layer?: Layer; box?: { left: number; top: number; width: number; height: number } }) {
    this.dpr = 1;
    const vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.max(0, Math.floor(opts.box?.left ?? 0)), top = Math.max(0, Math.floor(opts.box?.top ?? 0));
    const right = Math.min(vw, Math.ceil(opts.box ? opts.box.left + opts.box.width : vw)), bottom = Math.min(vh, Math.ceil(opts.box ? opts.box.top + opts.box.height : vh));
    this.ox = left; this.oy = top;
    const c = document.createElement('canvas');
    c.className = 'ko-sig-vfx';
    c.setAttribute('aria-hidden', 'true');
    Object.assign(c.style, { position: 'fixed', left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px`, pointerEvents: 'none', zIndex: String(opts.z ?? 300) });
    c.width = Math.max(1, right - left);
    c.height = Math.max(1, bottom - top);
    if (opts.parent?.isConnected) opts.parent.prepend(c); else fxRoot().appendChild(c);
    this.canvas = c;
    this.ctx = c.getContext('2d');
    this.gpu = gpuReady();
    if (opts.layer) this.layer = opts.layer;
    if (opts.parent?.isConnected && this.gpu) { this.layer = 'under'; gpuUnderTo(opts.parent); }
    stages.add(this);
  }

  /** 받쳐 둔 층이 사라질 때(날아온 카드 층) 캔버스를 화면 층으로 옮긴다 */
  moveToBody(z: number) {
    if (this.destroyed) return;
    this.canvas.style.zIndex = String(z);
    fxRoot().appendChild(this.canvas);
    if (this.layer === 'under') gpuUnderTo(null);
  }

  spawn(spec: Spec) {
    if (this.destroyed) return;
    if (!spec.sheet && !this.gpu) return;
    this.list.push({ vx: 0, vy: 0, rot: 0, age: -(spec.delay ?? 0), seed: Math.random() * 7, ...spec });
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  /** 끝날 때까지 every ms마다 fn을 부르는 뿌리개. 돌려준 함수로 멈춘다. */
  emit(every: number, fn: () => void, maxMs = 6000) {
    let alive = true;
    const started = performance.now();
    const loop = () => {
      if (!alive || this.destroyed || performance.now() - started > maxMs) return;
      fn();
      window.setTimeout(loop, every);
    };
    loop();
    if (!rafId) rafId = requestAnimationFrame(tick);
    const stop = () => { alive = false; this.emitters.delete(stop); };
    this.emitters.add(stop);
    return stop;
  }

  /** 남은 입자를 ms 동안 서서히 지우고 판을 닫는다 */
  fadeAll(ms: number) { this.fadeFrom = performance.now(); this.fadeMs = ms; for (const stop of [...this.emitters]) stop(); this.closing = true; }

  /** 맞는 순간 잠깐 멈칫(입자만 멈춘다) */
  hitStop(ms: number) { this.frozenUntil = performance.now() + ms; }

  step(dt: number) {
    if (this.destroyed) return;
    const g = this.ctx;
    if (!g) return;
    // 도중에 그래픽 칩 방식을 끄면(너무 느린 기기) 그 순간부터 예전 그림으로 이어 그린다
    if (this.gpu && !gpuReady()) this.gpu = false;
    const frozen = performance.now() < this.frozenUntil;
    const w = this.canvas.width, h = this.canvas.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    const k = this.dpr;
    const fadeK = this.fadeMs ? Math.max(0, 1 - (performance.now() - this.fadeFrom) / this.fadeMs) : 1;
    if (this.fadeMs && fadeK <= 0) { this.destroy(); return; }
    const next: P[] = [];
    for (const p of this.list) {
      if (!frozen) {
        p.age += dt;
        if (p.age > 0) {
          const drag = p.drag ? Math.pow(1 - p.drag, dt) : 1;
          p.vx = (p.vx + (p.ax ?? 0) * dt) * drag;
          p.vy = (p.vy + (p.ay ?? 0) * dt) * drag;
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.rot += (p.vrot ?? 0) * dt;
        }
      }
      if (p.age >= p.life) { p.onDone?.(); continue; }
      next.push(p);
      if (p.age < 0) continue;
      if (this.gpu && this.drawGpu(p, fadeK)) continue;
      if (!p.sheet) continue;
      const image = images.get(p.sheet);
      if (!image?.complete || !image.naturalWidth) continue;
      const info = SHEETS[p.sheet];
      const t = p.age / p.life;
      const e = p.ease === 'in' ? easeIn(t) : p.ease === 'linear' ? t : easeOut(t);
      const size = p.size + ((p.size1 ?? p.size) - p.size) * e;
      const fi = p.fadeIn ?? 0.08, fo = p.fadeOut ?? 0.6;
      let a = fadeK * (p.alpha ?? 1) * (t < fi ? t / fi : t > fo ? Math.max(0, (1 - t) / (1 - fo)) : 1);
      if (a <= 0.003) continue;
      const frame = p.frame === undefined || p.frame === 'life' ? Math.min(info.frames - 1, Math.floor(t * info.frames)) : p.frame;
      const fw = image.naturalWidth / info.cols, fh = image.naturalHeight / info.rows;
      const sxp = (frame % info.cols) * fw, syp = Math.floor(frame / info.cols) * fh;
      let dw = size * (p.sx ?? 1), dh = size * (fh / fw) * (p.sy ?? 1);
      let rot = p.rot;
      if (p.stretch) {
        const v = Math.hypot(p.vx, p.vy);
        dh *= 1 + v * p.stretch;
        rot = Math.atan2(p.vy, p.vx) + Math.PI / 2;
      }
      g.globalCompositeOperation = info.blend === 'add' ? 'lighter' : 'source-over';
      g.globalAlpha = Math.min(1, a);
      g.setTransform(k, 0, 0, k, (p.x - this.ox) * k, (p.y - this.oy) * k);
      if (p.flat) g.scale(1, p.flat);
      if (rot) g.rotate(rot);
      g.drawImage(image, sxp, syp, fw, fh, -dw / 2, -dh / 2, dw, dh);
    }
    this.list = next;
    if (!next.length && !this.emitters.size && this.closing) this.destroy();
  }

  /** 계산 이펙트로 그릴 수 있으면 그리고 true */
  private drawGpu(p: P, fadeK: number): boolean {
    const t = p.age / p.life;
    const e = p.ease === 'in' ? easeIn(t) : p.ease === 'linear' ? t : easeOut(t);
    const fi = p.fadeIn ?? .08, fo = p.fadeOut ?? .6;
    const fade = fadeK * (t < fi ? t / fi : t > fo ? Math.max(0, (1 - t) / (1 - fo)) : 1);
    const size = p.size + ((p.size1 ?? p.size) - p.size) * e;
    const sw = p.sheet ? swapOf(p.sheet) : null;
    const dot = p.dot ?? (sw && 'dot' in sw.s ? sw.s.dot : undefined);
    if (dot !== undefined) {
      const pal = p.pal ?? (sw?.color === 'rainbow' ? RAINBOW[Math.floor(p.seed)] : sw?.tone) ?? 'gold';
      const v = Math.hypot(p.vx, p.vy), long = dot === 0 ? 1 + Math.min(3.2, v * (p.stretch ?? .8) * 1.5) : 1;
      const w = size * (dot === 0 ? .26 : .62), h = dot === 0 ? w * 1.25 * long : w;
      gpuSpark(this.layer, { x: p.x, y: p.y, w, h, rot: dot === 0 ? Math.atan2(p.vy, p.vx) + Math.PI / 2 * -1 : p.rot, alpha: fade * (p.alpha ?? 1), pal, shape: dot });
      return true;
    }
    if (p.gl) {
      const w = size / 2 * (p.sx ?? 1), H = p.hole;
      gpuDraw(this.layer, { kind: p.gl, x: p.x, y: p.y, w, h: w * (p.gh ?? 1) * (p.sy ?? 1), rot: p.follow ? Math.atan2(p.vy, p.vx) : p.rot, flat: p.flat, t, alpha: fade * (p.alpha ?? 1), pal: p.pal ?? 'gold', seed: p.seed, p: p.p,
        ...(H ? { hole: { x: H.left + H.width / 2, y: H.top + H.height / 2, w: H.width / 2, h: H.height / 2 } } : {}) });
      return true;
    }
    if (!sw || 'dot' in sw.s) return false;
    const s = sw.s;
    const grow = s.fix ? Math.max(p.size, p.size1 ?? p.size) : size;
    const back = Boolean(s.fix && p.size1 !== undefined && p.size1 < p.size);
    let w = grow * s.k / 2 * (s.gl === 'bolt' ? 1 : Math.min(3, p.sx ?? 1)), h = w * (s.gh ?? 1), flat = p.flat, rot = p.rot, params = s.p, x = p.x, y = p.y;
    if (s.gl === 'bolt') { const info = SHEETS[p.sheet!], image = images.get(p.sheet!); const ratio = image?.naturalWidth ? (image.naturalHeight / info.rows) / (image.naturalWidth / info.cols) : 8; h = grow * ratio * (p.sy ?? 1) / 2; w = Math.max(Math.min(w * 1.6, 120), Math.min(h * .3, 90)); }
    else if (s.gl === 'eyes') { params = [Math.min(1, Math.max(.08, p.sy ?? 1)), 1, 0, 0]; }
    else if (s.gl === 'slash') { h *= 1; }
    else if (p.sy !== undefined) { if (p.sy < 1) flat = (flat ?? 1) * p.sy; else h *= p.sy; }
    if (s.gl === 'rune') { const r = RUNES[sw.color] ?? s.p; params = [r[0], r[1], r[2], Math.min(1, p.age / 420)]; }
    if (p.stretch && s.gl === 'light') { const v = Math.hypot(p.vx, p.vy); h *= 1 + v * p.stretch; rot = Math.atan2(p.vy, p.vx) + Math.PI / 2; }
    gpuDraw(this.layer, { kind: s.gl, x, y, w, h, rot, flat, t: back ? 1 - t : t, alpha: fade * Math.min(1, (p.alpha ?? 1) * (s.a ?? 1)), pal: sw.tone, seed: p.seed, p: params });
    return true;
  }

  /** 더 뿌릴 게 없다: 남은 입자가 다 사라지면 캔버스를 치운다 */
  close() { this.closing = true; if (!this.busy) this.destroy(); }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const stop of [...this.emitters]) stop();
    stages.delete(this);
    this.canvas.remove();
  }
}

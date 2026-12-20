import manifest from '../../../public/vendor/vfx/manifest.json';
import { fxRoot } from '../../lib/fx-root';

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
  sheet: SheetKey;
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
type P = Required<Pick<Spec, 'sheet' | 'x' | 'y' | 'size' | 'life'>> & Spec & { age: number; vx: number; vy: number; rot: number };

const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
const easeIn = (t: number) => t * t;

let rafId = 0;
let lastT = 0;
const stages = new Set<Stage>();

function tick(now: number) {
  const dt = Math.min(50, now - (lastT || now));
  lastT = now;
  for (const stage of stages) stage.step(dt);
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
  get busy() { return this.list.length > 0 || this.emitters.size > 0; }

  /** parent가 있으면 그 안 맨 아래(날아오는 카드 뒤), 없으면 화면 맨 위 층 z */
  private ox = 0;
  private oy = 0;

  /**
   * parent가 있으면 그 안 맨 아래(날아오는 카드 뒤), 없으면 화면 맨 위 층 z.
   * box: 이펙트가 닿는 상자만큼만 캔버스를 만든다(렉 방지 — 화면 전체를 매번 다시 그리지 않게).
   * 해상도는 1배(연기·빛은 부드러워서 2배가 필요 없다).
   */
  constructor(opts: { z?: number; parent?: HTMLElement | null; low?: boolean; box?: { left: number; top: number; width: number; height: number } }) {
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
    stages.add(this);
  }

  /** 받쳐 둔 층이 사라질 때(날아온 카드 층) 캔버스를 화면 층으로 옮긴다 */
  moveToBody(z: number) {
    if (this.destroyed) return;
    this.canvas.style.zIndex = String(z);
    fxRoot().appendChild(this.canvas);
  }

  spawn(spec: Spec) {
    if (this.destroyed) return;
    this.list.push({ vx: 0, vy: 0, rot: 0, age: -(spec.delay ?? 0), ...spec });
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

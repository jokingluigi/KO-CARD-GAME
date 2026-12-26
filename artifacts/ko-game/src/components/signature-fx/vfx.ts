import manifest from '../../../public/vendor/vfx/manifest.json';
import { fxRoot } from '../../lib/fx-root';
import { gpuDraw, gpuFlush, gpuReady, gpuSpark, gpuSprite, gpuUnderTo, gpuUpload, type GlKind, type Layer, type PalName } from './gpu';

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
    image.addEventListener('load', () => gpuUpload(image), { once: true });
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
type P = Spec & { debris: boolean; age: number; vx: number; vy: number; rot: number; seed: number };

/** 물건 그림(도는 금화·카드 등)은 장면을 섞으면 겹쳐 보이고, 가장자리를 비우면 모서리가 닳는다 → 그대로 */
/** 흙먼지 그림은 '바닥에서 솟는 기둥' 모양이라 가운데가 아니라 밑동을 자리에 맞춘다(아래쪽 챔피언 초상화로 흘러내려 보이던 문제) */
const RISE = .92;
const OBJECTS = new Set(['coin', 'card', 'page', 'flag', 'bone', 'confetti', 'feather', 'shards', 'glass', 'rubble', 'ink', 'juice', 'tome', 'crest', 'foam', 'spark', 'gear', 'chain', 'sword', 'gift', 'crystal', 'poster', 'paw', 'heart', 'star', 'skull', 'crescent', 'moon', 'bubble', 'reticle', 'circle', 'rune', 'glyph', 'eye', 'twinkle']);
const familyOf = (sheet: SheetKey) => sheet.slice(0, sheet.indexOf('-'));

const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
const easeIn = (t: number) => t * t;

/** 챔피언 초상화 자리: 카드에서 튄 작은 조각은 여기 닿기 전에 사라진다(초상화에서 뭔가 터진 것처럼 보이던 문제). 초상화가 직접 맞을 때 난 조각은 그대로 보인다 */
let shelter: Array<{ left: number; top: number; width: number; height: number }> = [];
export function setShelter(boxes: Array<{ left: number; top: number; width: number; height: number } | null>) { shelter = boxes.filter((b): b is NonNullable<typeof b> => Boolean(b)); }
function gap(x: number, y: number) {
  let near = 1e9;
  for (const b of shelter) near = Math.min(near, Math.hypot(Math.max(b.left - x, 0, x - b.left - b.width), Math.max(b.top - y, 0, y - b.top - b.height)));
  return near;
}
let rafId = 0;
let lastT = 0;
const stages = new Set<Stage>();

function tick(now: number) {
  const dt = Math.min(50, now - (lastT || now));
  lastT = now;
  const js0 = import.meta.env?.DEV ? performance.now() : 0;
  for (const stage of stages) stage.step(dt);
  gpuFlush();
  if (import.meta.env?.DEV) (window as { __koGpuJs?: number[] }).__koGpuJs?.push(performance.now() - js0);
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
  private full: [number, number] = [1, 1];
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
    // 그래픽 칩으로 그릴 때는 이 캔버스를 쓰지 않는다 → 1칸짜리로 두고 숨긴다(예전엔 매 프레임 지우고 합치는 비용이 있었다)
    this.full = [Math.max(1, right - left), Math.max(1, bottom - top)];
    this.gpu = gpuReady();
    if (this.gpu) { c.width = c.height = 1; c.style.display = 'none'; } else [c.width, c.height] = this.full;
    if (opts.parent?.isConnected) opts.parent.prepend(c); else fxRoot().appendChild(c);
    this.canvas = c;
    this.ctx = c.getContext('2d');
    if (opts.layer) this.layer = opts.layer;
    if (opts.parent?.isConnected && this.gpu) { this.layer = 'under'; gpuUnderTo(opts.parent); }
    else if (opts.z === 237 && this.gpu) { this.layer = 'under'; gpuUnderTo(null); }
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
    this.list.push({ debris: spec.size < 70 && Boolean(spec.ay || spec.drag) && shelter.length > 0 && gap(spec.x, spec.y) > 0, vx: 0, vy: 0, rot: 0, age: -(spec.delay ?? 0), seed: Math.random() * 7, ...spec });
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
    if (this.gpu && !gpuReady()) { this.gpu = false; [this.canvas.width, this.canvas.height] = this.full; this.canvas.style.display = ''; }
    const frozen = performance.now() < this.frozenUntil;
    const w = this.canvas.width, h = this.canvas.height;
    if (!this.gpu) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); }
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
      const veil = p.debris ? Math.min(1, gap(p.x, p.y) / 26) : 1;
      if (veil <= 0) continue;
      if (this.gpu && this.drawGpu(p, (fadeK * veil))) continue;
      if (!p.sheet) continue;
      const image = images.get(p.sheet);
      if (!image?.complete || !image.naturalWidth) continue;
      const info = SHEETS[p.sheet];
      const t = p.age / p.life;
      const e = p.ease === 'in' ? easeIn(t) : p.ease === 'linear' ? t : easeOut(t);
      const size = p.size + ((p.size1 ?? p.size) - p.size) * e;
      const fi = p.fadeIn ?? 0.08, fo = p.fadeOut ?? 0.6;
      let a = (fadeK * veil) * (p.alpha ?? 1) * (t < fi ? t / fi : t > fo ? Math.max(0, (1 - t) / (1 - fo)) : 1);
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
      g.drawImage(image, sxp, syp, fw, fh, -dw / 2, p.sheet === 'dust-pale' ? -dh * RISE : -dh / 2, dw, dh);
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
    const size = p.size + ((p.size1 ?? p.size) - p.size) * e, alpha = fade * (p.alpha ?? 1);
    if (p.dot !== undefined) {
      const v = Math.hypot(p.vx, p.vy), long = p.dot === 0 ? 1 + Math.min(3.2, v * (p.stretch ?? .8) * 1.5) : 1;
      const w = size * (p.dot === 0 ? .26 : .62), h = p.dot === 0 ? w * 1.25 * long : w;
      gpuSpark(this.layer, { x: p.x, y: p.y, w, h, rot: p.dot === 0 ? Math.atan2(p.vy, p.vx) - Math.PI / 2 : p.rot, alpha, pal: p.pal ?? 'gold', shape: p.dot });
      return true;
    }
    if (p.gl) {
      const w = size / 2 * (p.sx ?? 1);
      gpuDraw(this.layer, { kind: p.gl, x: p.x, y: p.y, w, h: w * (p.gh ?? 1) * (p.sy ?? 1), rot: p.rot, flat: p.flat, t, alpha, pal: p.pal ?? 'gold', seed: p.seed, p: p.p });
      return true;
    }
    if (!p.sheet) return true;
    const image = images.get(p.sheet);
    if (!image?.complete || !image.naturalWidth) return true;
    // 자리·크기·회전 계산은 예전 그리기(step)와 똑같다
    const info = SHEETS[p.sheet], object = OBJECTS.has(familyOf(p.sheet));
    const live = p.frame === undefined || p.frame === 'life';
    const at = live ? t * (info.frames - (object ? 0 : 1)) : p.frame as number;
    const f0 = Math.min(info.frames - 1, Math.floor(at)), next = Math.min(info.frames - 1, f0 + 1), mix = live && !object && next > f0 ? at - f0 : 0;
    const cell = (f: number) => [(f % info.cols) / info.cols, Math.floor(f / info.cols) / info.rows, 1 / info.cols, 1 / info.rows] as const;
    const dw = size * (p.sx ?? 1);
    let dh = size * ((image.naturalHeight / info.rows) / (image.naturalWidth / info.cols)) * (p.sy ?? 1), rot = p.rot;
    if (p.stretch) { dh *= 1 + Math.hypot(p.vx, p.vy) * p.stretch; rot = Math.atan2(p.vy, p.vx) + Math.PI / 2; }
    const n = cell(next);
    gpuSprite(this.layer, { image, x: p.x, y: p.sheet === 'dust-pale' && !rot ? p.y - dh * (RISE - .5) : p.y, w: dw / 2, h: dh / 2, rot, flat: p.flat ?? 1, alpha, add: info.blend === 'add', seed: p.seed, a: cell(f0), bx: n[0], by: n[1], mix, feather: object ? 0 : .03 });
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

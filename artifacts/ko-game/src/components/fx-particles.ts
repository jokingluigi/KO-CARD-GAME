import { readCombatPreferences } from './combat-preferences';
import type { MissileVariant } from './effect-missile-model';
import { fxRoot } from '../lib/fx-root';

/**
 * 하스스톤식 효과 입자 엔진 (화면 표시 전용, 경기 결과에 영향 없음).
 * - 그림: Kenney Particle Pack (CC0, public/vendor/kenney-particles) 흰색 알파 그림을 색만 입혀 쓴다.
 * - 화면 전체를 덮는 캔버스 1장, 입자가 있을 때만 돌아가고 없으면 스스로 멈춘다.
 * - 그래픽 품질에 따라 입자 수·해상도를 줄인다. 움직임 줄이기면 아무것도 그리지 않는다.
 */

const TEXTURES = ['glow', 'fire', 'flame', 'smoke', 'smoke2', 'spark', 'twinkle', 'flare', 'ring', 'burst', 'streak', 'swirl', 'halo'] as const;
type Tex = typeof TEXTURES[number];
type Blend = 'lighter' | 'source-over';
type Particle = {
  tex: Tex; color: string; blend: Blend;
  x: number; y: number; vx: number; vy: number; gy: number; drag: number;
  size0: number; size1: number; alpha0: number; alpha1: number;
  rot: number; vrot: number; life: number; age: number; delay: number;
  /** 0~1 진행에서 투명도가 최대가 되는 지점(그 전엔 서서히 나타남) */
  peak?: number;
};
type Missile = {
  variant: MissileVariant; sx: number; sy: number; cx: number; cy: number; tx: number; ty: number;
  travel: number; age: number; power: number; emitted: number; done: boolean;
};

const images = new Map<Tex, HTMLImageElement>();
const tinted = new Map<string, HTMLCanvasElement>();
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let particles: Particle[] = [];
let missiles: Missile[] = [];
let frame = 0;
let last = 0;
let scale = 1;

function settings() {
  const prefs = readCombatPreferences();
  const quality = prefs.quality;
  return {
    reduced: prefs.reducedMotion || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true),
    cap: quality === 'LOW' ? 110 : quality === 'MEDIUM' ? 240 : 420,
    density: quality === 'LOW' ? 0.45 : quality === 'MEDIUM' ? 0.75 : 1,
    dpr: Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, quality === 'HIGH' ? 2 : quality === 'MEDIUM' ? 1.5 : 1),
  };
}

/** 그림을 미리 받아 둔다(대전 화면이 열릴 때 한 번). */
export function preloadFx(): void {
  if (typeof Image === 'undefined') return;
  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');
  for (const name of TEXTURES) {
    if (images.has(name)) continue;
    const image = new Image();
    image.decoding = 'async';
    image.src = `${base}vendor/kenney-particles/${name}.png`;
    images.set(name, image);
  }
}

function texture(name: Tex, color: string): HTMLCanvasElement | null {
  const key = `${name}|${color}`;
  const cached = tinted.get(key);
  if (cached) return cached;
  const image = images.get(name);
  if (!image?.complete || !image.naturalWidth) return null;
  const c = document.createElement('canvas');
  c.width = image.naturalWidth; c.height = image.naturalHeight;
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  tinted.set(key, c);
  return c;
}

function ensureCanvas(dpr: number) {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'ko-fx-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '238' });
    ctx = canvas.getContext('2d');
  }
  if (!canvas.isConnected) fxRoot().appendChild(canvas);
  const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  scale = dpr;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
function add(p: Partial<Particle> & Pick<Particle, 'tex' | 'color' | 'x' | 'y' | 'life' | 'size0'>) {
  const s = settings();
  if (particles.length >= s.cap) return;
  particles.push({ blend: 'lighter', vx: 0, vy: 0, gy: 0, drag: 0, size1: p.size0, alpha0: 1, alpha1: 0, rot: rand(0, Math.PI * 2), vrot: 0, age: 0, delay: 0, ...p });
}

const PALETTE: Record<MissileVariant, { core: string; glow: string; trail: string; spark: string; smoke: string }> = {
  DAMAGE: { core: '#ffe3a8', glow: '#ff8f2e', trail: '#ff7a1f', spark: '#ffc372', smoke: '#2b1d14' },
  HEAL: { core: '#f2fff8', glow: '#79dcb0', trail: '#9fe9c6', spark: '#d6fbe8', smoke: '#1c3a30' },
  BUFF: { core: '#fff3d6', glow: '#e0ad55', trail: '#f0c376', spark: '#ffe4a6', smoke: '#3a2c14' },
  DEBUFF: { core: '#f4eeff', glow: '#a487e6', trail: '#c2a8f2', spark: '#e2d6ff', smoke: '#241a3a' },
};

function point(m: Missile, t: number) {
  return { x: (1 - t) * (1 - t) * m.sx + 2 * (1 - t) * t * m.cx + t * t * m.tx, y: (1 - t) * (1 - t) * m.sy + 2 * (1 - t) * t * m.cy + t * t * m.ty };
}

/** 출처 → 대상으로 날아가는 효과. 도착하면 자동으로 impactFx가 터진다. */
export function launchFx(variant: MissileVariant, sx: number, sy: number, tx: number, ty: number, mx: number, my: number, travel: number, power = 1): void {
  if (typeof document === 'undefined' || document.hidden || travel <= 0) return;
  const s = settings();
  if (s.reduced) return;
  preloadFx();
  // 지나가는 중간점(mx,my)을 실제로 지나도록 곡선 조절점을 잡는다.
  missiles.push({ variant, sx, sy, cx: 2 * mx - (sx + tx) / 2, cy: 2 * my - (sy + ty) / 2, tx, ty, travel, age: 0, power, emitted: 0, done: false });
  start();
}

/** 맞은 자리의 터짐. power 1 = 보통, 2~3 = 큰 한 방. */
export function impactFx(variant: MissileVariant, x: number, y: number, power = 1): void {
  if (typeof document === 'undefined' || document.hidden) return;
  const s = settings();
  if (s.reduced) return;
  preloadFx();
  const c = PALETTE[variant];
  const p = Math.max(0.7, Math.min(3, power));
  const n = (k: number) => Math.max(1, Math.round(k * s.density * Math.min(1.6, p)));
  if (variant === 'DAMAGE') {
    add({ tex: 'glow', color: '#fff0cc', x, y, life: 240, size0: 60 * p, size1: 190 * p, alpha0: 1 });
    add({ tex: 'burst', color: '#ffb347', x, y, life: 460, size0: 80 * p, size1: 210 * p, alpha0: 1, vrot: rand(-0.002, 0.002) });
    add({ tex: 'burst', color: '#ff7a1f', x, y, life: 520, size0: 60 * p, size1: 170 * p, alpha0: 0.8, vrot: rand(-0.003, 0.003) });
    add({ tex: 'ring', color: '#ffd08a', x, y, life: 440, size0: 40 * p, size1: 250 * p, alpha0: 0.85 });
    for (let i = 0; i < n(7); i++) add({ tex: 'flame', color: c.trail, x, y, life: rand(380, 560), size0: rand(26, 42) * p, size1: rand(50, 80) * p, alpha0: 0.85, vx: rand(-0.18, 0.18), vy: rand(-0.22, 0.05), vrot: rand(-0.004, 0.004) });
    for (let i = 0; i < n(16); i++) {
      const a = rand(0, Math.PI * 2), v = rand(0.35, 1.05) * Math.min(1.4, p);
      add({ tex: 'spark', color: c.spark, x, y, life: rand(520, 860), size0: rand(10, 18), size1: 3, alpha0: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.15, gy: 0.0011, drag: 0.0022 });
    }
    for (let i = 0; i < n(3); i++) add({ tex: i % 2 ? 'smoke' : 'smoke2', color: c.smoke, blend: 'source-over', x: x + rand(-18, 18), y: y + rand(-12, 6), life: rand(700, 1000), delay: 120, size0: 60 * p, size1: rand(130, 170) * p, alpha0: 0.18, vx: rand(-0.04, 0.04), vy: rand(-0.07, -0.02), vrot: rand(-0.001, 0.001), peak: 0.15 });
  } else if (variant === 'HEAL') {
    add({ tex: 'halo', color: c.glow, x, y, life: 620, size0: 50, size1: 170 * p, alpha0: 0.9 });
    add({ tex: 'glow', color: c.core, x, y, life: 320, size0: 40, size1: 130 * p, alpha0: 1 });
    for (let i = 0; i < n(10); i++) add({ tex: 'twinkle', color: c.spark, x: x + rand(-40, 40) * p, y: y + rand(-10, 30), life: rand(600, 900), size0: rand(10, 20), size1: 2, alpha0: 1, vy: rand(-0.12, -0.05), vx: rand(-0.02, 0.02), delay: rand(0, 200), peak: 0.2 });
  } else if (variant === 'BUFF') {
    add({ tex: 'flare', color: c.core, x, y, life: 520, size0: 40, size1: 160 * p, alpha0: 1, vrot: 0.004 });
    add({ tex: 'glow', color: c.glow, x, y, life: 360, size0: 40, size1: 120 * p, alpha0: 0.8 });
    add({ tex: 'ring', color: c.glow, x, y, life: 480, size0: 30, size1: 170 * p, alpha0: 0.8 });
    for (let i = 0; i < n(8); i++) {
      const a = (i / 8) * Math.PI * 2;
      add({ tex: 'twinkle', color: c.spark, x, y, life: rand(420, 620), size0: rand(10, 16), size1: 2, vx: Math.cos(a) * 0.28, vy: Math.sin(a) * 0.28, drag: 0.003 });
    }
  } else {
    add({ tex: 'swirl', color: c.trail, x, y, life: 600, size0: 170 * p, size1: 30, alpha0: 1, vrot: 0.012, peak: 0.2 });
    add({ tex: 'glow', color: c.glow, x, y, life: 360, size0: 50, size1: 120 * p, alpha0: 0.85 });
    for (let i = 0; i < n(3); i++) add({ tex: 'smoke', color: c.smoke, blend: 'source-over', x: x + rand(-10, 10), y, life: rand(600, 800), size0: 40, size1: 110 * p, alpha0: 0.45, vy: rand(-0.05, -0.02), peak: 0.2 });
  }
  start();
}

function emitTrail(m: Missile, dt: number) {
  const s = settings();
  const c = PALETTE[m.variant];
  const t = Math.min(1, m.age / m.travel);
  const head = point(m, t);
  const prev = point(m, Math.max(0, t - 0.04));
  const back = { x: prev.x - head.x, y: prev.y - head.y };
  const len = Math.hypot(back.x, back.y) || 1;
  const bx = back.x / len, by = back.y / len;
  m.emitted += dt * 0.2 * s.density;
  while (m.emitted >= 1) {
    m.emitted -= 1;
    if (m.variant === 'DAMAGE') {
      add({ tex: Math.random() < 0.5 ? 'flame' : 'fire', color: c.trail, x: head.x + rand(-4, 4), y: head.y + rand(-4, 4), life: rand(220, 340), size0: rand(22, 34) * m.power, size1: 6, alpha0: 0.9, vx: bx * 0.12 + rand(-0.03, 0.03), vy: by * 0.12 + rand(-0.03, 0.03), vrot: rand(-0.01, 0.01) });
      if (Math.random() < 0.35) add({ tex: 'smoke2', color: c.smoke, blend: 'source-over', x: head.x, y: head.y, life: rand(420, 600), size0: 14, size1: 38, alpha0: 0.35, vx: bx * 0.05, vy: by * 0.05 - 0.02, peak: 0.2 });
      if (Math.random() < 0.3) add({ tex: 'spark', color: c.spark, x: head.x, y: head.y, life: rand(260, 420), size0: 9, size1: 2, vx: bx * 0.2 + rand(-0.12, 0.12), vy: by * 0.2 + rand(-0.12, 0.12) });
    } else if (m.variant === 'DEBUFF') {
      add({ tex: 'streak', color: c.trail, x: head.x, y: head.y, life: rand(220, 320), size0: 30, size1: 12, alpha0: 0.75, rot: Math.atan2(by, bx) + Math.PI / 2 });
      if (Math.random() < 0.3) add({ tex: 'smoke2', color: c.smoke, blend: 'source-over', x: head.x, y: head.y, life: 500, size0: 12, size1: 30, alpha0: 0.3, peak: 0.2 });
    } else {
      add({ tex: 'twinkle', color: c.spark, x: head.x + rand(-5, 5), y: head.y + rand(-5, 5), life: rand(300, 480), size0: rand(8, 14), size1: 2, alpha0: 1, vx: bx * 0.06, vy: by * 0.06 + (m.variant === 'HEAL' ? -0.03 : 0) });
      add({ tex: 'glow', color: c.trail, x: head.x, y: head.y, life: 200, size0: 16, size1: 6, alpha0: 0.5 });
    }
  }
}

function drawMissileHead(g: CanvasRenderingContext2D, m: Missile, now: number) {
  const c = PALETTE[m.variant];
  const t = Math.min(1, m.age / m.travel);
  const { x, y } = point(m, t);
  const p = m.power;
  const appear = Math.min(1, m.age / 60);
  const sprite = (tex: Tex, color: string, size: number, alpha: number, rot = 0) => {
    const img = texture(tex, color);
    if (!img) return;
    g.globalAlpha = alpha * appear;
    g.save(); g.translate(x * scale, y * scale); g.rotate(rot);
    g.drawImage(img, -size * scale / 2, -size * scale / 2, size * scale, size * scale);
    g.restore();
  };
  g.globalCompositeOperation = 'lighter';
  if (m.variant === 'DAMAGE') {
    sprite('glow', c.glow, 96 * p, 0.7);
    sprite('fire', c.trail, 56 * p, 1, now * 0.012);
    sprite('fire', c.spark, 40 * p, 0.8, -now * 0.009);
    sprite('glow', c.core, 28 * p, 1);
  } else if (m.variant === 'HEAL') {
    sprite('halo', c.glow, 60, 0.8, now * 0.004);
    sprite('glow', c.core, 26, 1);
  } else if (m.variant === 'BUFF') {
    sprite('glow', c.glow, 58, 0.75);
    sprite('flare', c.core, 44, 1, now * 0.006);
  } else {
    sprite('glow', c.glow, 50, 0.7);
    sprite('swirl', c.trail, 54, 1, now * 0.02);
    sprite('glow', c.core, 20, 1);
  }
}

function start() {
  if (frame || typeof window === 'undefined') return;
  last = performance.now();
  frame = window.requestAnimationFrame(tick);
}

function tick(now: number) {
  frame = 0;
  const dt = Math.min(50, now - last);
  last = now;
  const s = settings();
  if (document.hidden || s.reduced) { particles = []; missiles = []; if (canvas) canvas.remove(); return; }
  ensureCanvas(s.dpr);
  const g = ctx;
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas!.width, canvas!.height);

  for (const m of missiles) {
    m.age += dt;
    if (m.age >= m.travel) {
      if (!m.done) { m.done = true; impactFx(m.variant, m.tx, m.ty, m.power); }
      continue;
    }
    emitTrail(m, dt);
  }
  missiles = missiles.filter((m) => !m.done);

  particles = particles.filter((p) => {
    if (p.delay > 0) { p.delay -= dt; return true; }
    p.age += dt;
    if (p.age >= p.life) return false;
    const k = Math.pow(1 - p.drag, dt);
    p.vx *= k; p.vy = p.vy * k + p.gy * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vrot * dt;
    const t = p.age / p.life;
    const img = texture(p.tex, p.color);
    if (!img) return true;
    const size = (p.size0 + (p.size1 - p.size0) * (1 - Math.pow(1 - t, 2))) * scale;
    const fadeIn = p.peak ? Math.min(1, t / p.peak) : 1;
    const alpha = Math.max(0, (p.alpha0 + (p.alpha1 - p.alpha0) * t) * fadeIn);
    g.globalCompositeOperation = p.blend;
    g.globalAlpha = alpha;
    g.save(); g.translate(p.x * scale, p.y * scale); g.rotate(p.rot);
    g.drawImage(img, -size / 2, -size / 2, size, size);
    g.restore();
    return true;
  });
  for (const m of missiles) drawMissileHead(g, m, now);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

  if (particles.length || missiles.length) frame = window.requestAnimationFrame(tick);
  else if (canvas) canvas.remove();
}

/** 2026-12-18 고유 연출용: 입자를 직접 뿌린다 (그래픽 품질·움직임 줄이기 설정을 그대로 따른다). */
export type FxTex = Tex;
export type FxSpec = Partial<Particle> & Pick<Particle, 'tex' | 'color' | 'x' | 'y' | 'life' | 'size0'>;
export function sprinkleFx(list: FxSpec[]): void {
  if (typeof document === 'undefined' || document.hidden) return;
  if (settings().reduced) return;
  preloadFx();
  for (const p of list) add(p);
  start();
}
/** 품질 낮음 0.45 · 보통 0.75 · 높음 1 */
export function fxDensity(): number { return settings().density; }

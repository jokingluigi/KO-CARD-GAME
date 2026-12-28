import { readCombatPreferences } from './combat-preferences';
import { shardPolygons } from './battle-moments';
import type { BreakStyle } from './strike-model';
import { fxRoot } from '../lib/fx-root';

/**
 * 판에서 사라지는 카드의 마지막 모습 (2026-12-29, 화면 표시 전용).
 * - cut: 칼에 맞음 → 베인 선을 따라 두 동강이 미끄러져 떨어진다
 * - burn: 불·저주·독 → 맞은 자리부터 가장자리가 타들어 가며 재가 된다
 * - knock: 주먹·망치·총 → 금이 간 채 빙글 돌며 판 밖으로 날아간다(장외!)
 * - shatter: 파괴·얼음 → 산산조각
 * - dissolve: 데미지 효과 → 부스러져 가라앉는다
 * 카드 얼굴은 한 번만 그려 두고(작은 캔버스) 조각을 옮겨 그린다. 예전엔 카드 전체를 24번 복제했다.
 */
type Box = { left: number; top: number; width: number; height: number };
export type Tone = 'ember' | 'violet' | 'crimson' | 'green' | 'ice' | 'gold' | 'ink';
const TONES: Record<Tone, { hot: string; edge: [number, number, number]; line: string }> = {
  ember: { hot: '#fff0c0', edge: [255, 128, 28], line: '#ffb45a' }, violet: { hot: '#f0dcff', edge: [160, 74, 255], line: '#c79bff' }, crimson: { hot: '#ffd9cf', edge: [214, 26, 38], line: '#ff7466' },
  green: { hot: '#f1ffd0', edge: [116, 214, 60], line: '#b7f08a' }, ice: { hot: '#ffffff', edge: [130, 208, 255], line: '#dff5ff' }, gold: { hot: '#fffbe6', edge: [255, 196, 84], line: '#ffe6a8' }, ink: { hot: '#fffaf0', edge: [232, 222, 204], line: '#fff6e4' },
};

const round = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };

/** 화면에 보이던 카드 얼굴을 캔버스에 그대로 옮겨 그린다(그림·틀·이름·공격력·체력) */
function paintFace(node: Element | null | undefined, w: number, h: number, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d');
  if (!g) return c;
  g.scale(k, k);
  round(g, 0, 0, w, h, 9); g.save(); g.clip();
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const base = node?.getBoundingClientRect();
  const sx = base?.width ? w / base.width : 1, sy = base?.height ? h / base.height : 1;
  const at = (el: Element) => { const r = el.getBoundingClientRect(); return { x: (r.left - base!.left) * sx, y: (r.top - base!.top) * sy, w: r.width * sx, h: r.height * sy }; };
  const img = node?.querySelector<HTMLImageElement>('.ko-card-art-depth img, img');
  if (img?.complete && img.naturalWidth && base?.width) {
    // 필드 카드 그림은 '통째로 넣고 키우기'(contain), 아직 못 잰 새 그림만 '꽉 채우기'(cover)
    const whole = img.style.objectFit === 'contain', b = at(img), cover = Math[whole ? 'min' : 'max'](b.w / img.naturalWidth, b.h / img.naturalHeight), iw = img.naturalWidth * cover, ih = img.naturalHeight * cover;
    try { g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); g.drawImage(img, b.x + (b.w - iw) * .5, b.y + (b.h - ih) * (whole ? .5 : .18), iw, ih); g.restore(); } catch { g.restore(); }
  }
  // 필드 카드와 같은 조명(field-frame.css): 검은 바탕을 짙은 녹색 무대로 밝힌다
  g.globalCompositeOperation = 'lighten';
  const bg = g.createRadialGradient(w * .5, h * .36, 0, w * .5, h * .36, h * .8);
  bg.addColorStop(0, '#1a2721'); bg.addColorStop(.38, '#17221d'); bg.addColorStop(.7, '#1b2822'); bg.addColorStop(1, '#26362e');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
  const sh = g.createLinearGradient(0, h * .56, 0, h); sh.addColorStop(0, 'rgba(8,7,6,0)'); sh.addColorStop(.32, 'rgba(8,7,6,.5)'); sh.addColorStop(1, 'rgba(8,7,6,.88)');
  g.fillStyle = sh; g.fillRect(0, h * .5, w, h * .5);
  g.restore();
  g.lineWidth = 2; g.strokeStyle = '#4a4336'; round(g, 1, 1, w - 2, h - 2, 8); g.stroke();
  if (node && base?.width) {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const text = (s: string, x: number, y: number, size: number, color: string, font: string) => { g.font = `900 ${size}px ${font}`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); };
    const name = node.querySelector<HTMLElement>('[data-card-name]');
    if (name) { const b = at(name), inner = name.firstElementChild ?? name, f = getComputedStyle(inner), s = name.textContent?.trim() ?? ''; text(s, b.x + b.w / 2, b.y + b.h / 2, (parseFloat(f.fontSize) || 11) * sx, '#fbf5e8', f.fontFamily); }
    for (const stat of ['attack', 'health'] as const) {
      const span = node.querySelector<HTMLElement>(`[data-card-stat="${stat}"]`), gem = span?.parentElement;
      if (!span || !gem) continue;
      const b = at(gem), r = Math.max(4, b.w / 2);
      g.beginPath(); g.arc(b.x + b.w / 2, b.y + b.h / 2, r, 0, 7); const gem2 = g.createRadialGradient(b.x + b.w * .36, b.y + b.h * .28, 0, b.x + b.w * .36, b.y + b.h * .28, r * 1.6), [c0, c1, c2] = stat === 'attack' ? ['#a8823a', '#5b421a', '#2b1d0a'] : ['#c04a38', '#7a1f18', '#360b08']; gem2.addColorStop(0, c0); gem2.addColorStop(.46, c1); gem2.addColorStop(.82, c2); g.fillStyle = gem2; g.fill(); g.lineWidth = 1.5; g.strokeStyle = stat === 'attack' ? '#e6c47c' : '#ec8a74'; g.stroke();
      const digit = span.firstElementChild ?? span, f = getComputedStyle(digit); text(span.textContent?.trim() ?? '', b.x + b.w / 2, b.y + b.h / 2 + 1, (parseFloat(f.fontSize) || 15) * sx, stat === 'attack' ? '#fff3cf' : '#fff1ec', f.fontFamily);
    }
  }
  return c;
}

/** 부드러운 무작위 결(타들어 가는 모양) */
function grain(w: number, h: number) {
  const out = new Float32Array(w * h), layers = [5, 10, 21].map((n) => ({ n, g: Float32Array.from({ length: (n + 1) * (n + 2) * 2 }, () => Math.random()) }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0, a = .55;
    for (const { n, g } of layers) {
      const fx = x / w * n, fy = y / w * n, ix = Math.floor(fx), iy = Math.floor(fy), m = n + 1; let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const q = (i: number, j: number) => g[(j * m + i) % g.length];
      v += a * ((q(ix, iy) * (1 - tx) + q(ix + 1, iy) * tx) * (1 - ty) + (q(ix, iy + 1) * (1 - tx) + q(ix + 1, iy + 1) * tx) * ty); a *= .5;
    }
    out[y * w + x] = v / .96;
  }
  return out;
}
const ease = (t: number) => 1 - (1 - t) ** 3;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** 부서지는 연출을 시작한다. 연출을 못 하면 false(예전 CSS 동작을 그대로 쓴다). */
export function breakCard({ source, box, style, tone, dx = 0, dy = -1, damage = 3 }: { source?: Element | null; box: Box; style: BreakStyle; tone: Tone; dx?: number; dy?: number; damage?: number }): boolean {
  if (typeof document === 'undefined' || document.hidden || !box.width) return false;
  const prefs = readCombatPreferences();
  if (prefs.reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
  const low = prefs.quality === 'LOW', { width: w, height: h } = box, T = TONES[tone];
  const vw = window.innerWidth, vh = window.innerHeight, len = Math.hypot(dx, dy) || 1;
  // 장외: 맞은 방향 + 가까운 옆쪽으로. 위로 똑바로 날면 상대 챔피언 초상화를 가린다
  const out = Math.abs(dx) > len * .35 ? Math.sign(dx) : box.left + w / 2 < vw / 2 ? -1 : 1;
  // PC(가로 화면)는 초상화가 양옆에 있다 → 옆이 아니라 맞은 방향(위/아래)으로 튕겨 낸다
  const wide = vw > vh, vert = dy >= 0 ? 1 : -1;
  const spread = style === 'knock' && wide ? { l: w * 1.6, r: w * 1.6, t: vert < 0 ? h * 2.4 : h * .5, b: vert > 0 ? h * 2.2 : h * .5 } : style === 'knock' ? { l: out < 0 ? box.left + w : w * .5, r: out > 0 ? vw - box.left : w * .5, t: h * 1.1, b: h * .9 } : { l: w * .9, r: w * .9, t: h * .55, b: h * .95 };
  const L = Math.max(0, Math.floor(box.left - spread.l)), R = Math.min(vw, Math.ceil(box.left + w + spread.r)), U = Math.max(0, Math.floor(box.top - spread.t)), D = Math.min(vh, Math.ceil(box.top + h + spread.b));
  const k = Math.min(window.devicePixelRatio || 1, low ? 1 : 1.75, Math.sqrt(700_000 / Math.max(1, (R - L) * (D - U))));
  const canvas = document.createElement('canvas');
  canvas.className = 'ko-card-break'; canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round((R - L) * k); canvas.height = Math.round((D - U) * k);
  Object.assign(canvas.style, { position: 'fixed', left: `${L}px`, top: `${U}px`, width: `${R - L}px`, height: `${D - U}px`, zIndex: '231', pointerEvents: 'none' });
  const g = canvas.getContext('2d');
  if (!g) return false;
  const face = paintFace(source, w, h, Math.min(2, Math.max(1, k * 1.15)));
  fxRoot().appendChild(canvas);
  const X = box.left - L, Y = box.top - U;
  const at = (cx: number, cy: number, rot: number, sx = 1, sy = sx) => { const c = Math.cos(rot) * k, s = Math.sin(rot) * k; g.setTransform(c * sx, s * sx, -s * sy, c * sy, (X + cx) * k, (Y + cy) * k); };
  const total = style === 'cut' ? 820 : style === 'burn' ? 900 : style === 'knock' ? 760 : style === 'shatter' ? 820 : 760;

  // 튀는 부스러기(불티·파편). 색은 무기 색
  type Bit = { x: number; y: number; vx: number; vy: number; g: number; s: number; t0: number; life: number; r: number; vr: number; glow: boolean };
  const bits: Bit[] = [];
  const bit = (x: number, y: number, vx: number, vy: number, o: Partial<Bit> = {}) => { bits.push({ x, y, vx, vy, g: .0012, s: 2 + Math.random() * 3, t0: 0, life: 420 + Math.random() * 300, r: Math.random() * 6, vr: (Math.random() - .5) * .02, glow: true, ...o }); };
  const drawBits = (now: number) => {
    for (const b of bits) {
      const t = now - b.t0; if (t < 0 || t > b.life) continue;
      const f = t / b.life; at(b.x + b.vx * t, b.y + b.vy * t + b.g * t * t * .5, b.r + b.vr * t);
      g.globalAlpha = f < .6 ? 1 : (1 - f) / .4; g.fillStyle = b.glow ? (f < .35 ? T.hot : `rgb(${T.edge.join(',')})`) : '#2a251e';
      const s = b.s * (1 - f * .45); g.beginPath(); g.moveTo(-s, -s * .4); g.lineTo(s * .4, -s * .8); g.lineTo(s, s * .3); g.lineTo(-s * .3, s * .7); g.fill();
    }
    g.globalAlpha = 1;
  };
  let draw: (t: number) => void;

  if (style === 'cut') {
    // 베인 선: 칼자국 그림과 같은 대각선
    const slope = (dx >= 0 ? 1 : -1) * (.55 + Math.random() * .25), a = Math.atan(slope), nx = -Math.sin(a), ny = Math.cos(a), ux = Math.cos(a), uy = Math.sin(a);
    const half = (sign: number) => { const F = 400; g.beginPath(); g.moveTo(-ux * F, -uy * F); g.lineTo(ux * F, uy * F); g.lineTo(ux * F + nx * F * sign, uy * F + ny * F * sign); g.lineTo(-ux * F + nx * F * sign, -uy * F + ny * F * sign); g.closePath(); g.clip(); };
    for (let i = 0; i < (low ? 6 : 14); i++) { const p = (Math.random() - .5) * w * 1.1; bit(w / 2 + ux * p, h / 2 + uy * p, nx * (Math.random() - .5) * .25 + ux * .08, -.05 - Math.random() * .16, { t0: 60, glow: i % 3 > 0 }); }
    draw = (t) => {
      const p = clamp((t - 70) / (total - 70)), slide = ease(clamp(p * 1.7)), fade = p < .55 ? 1 : 1 - (p - .55) / .45;
      for (const s of [-1, 1]) {
        const fall = s > 0 ? 150 * p * p : 60 * p * p, gapW = (3 + 15 * slide) * s;
        at(w / 2 + ux * slide * 13 * s + nx * gapW, h / 2 + uy * slide * 13 * s + ny * gapW + fall, s * (.05 + .3 * p) * p * (slope > 0 ? 1 : -1));
        g.save(); half(s); g.globalAlpha = fade; g.drawImage(face, -w / 2, -h / 2, w, h);
        g.fillStyle = `rgba(6,6,8,${.1 + .5 * p})`; g.globalCompositeOperation = 'source-atop'; g.fillRect(-w, -h, w * 2, h * 2);
        g.globalCompositeOperation = 'source-over'; g.restore();
        // 달아오른 단면
        const hot = clamp(1 - p * 2.2); if (hot > 0) { const e = Math.min(w / 2 / Math.abs(ux), h / 2 / Math.max(.01, Math.abs(uy))); g.globalAlpha = hot; g.strokeStyle = T.line; g.lineWidth = 3.4 * hot + .4; g.beginPath(); g.moveTo(-ux * e, -uy * e); g.lineTo(ux * e, uy * e); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.stroke(); g.globalAlpha = 1; }
      }
      drawBits(t);
    };
  } else if (style === 'burn') {
    const mw = low ? 44 : 64, mh = Math.round(mw * h / w), nz = grain(mw, mh), th = new Float32Array(mw * mh);
    const hx = mw * (.5 - dx / len * .2), hy = mh * (.5 - dy / len * .28);
    let min = 9, max = -9; for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const v = nz[y * mw + x] * .62 + Math.hypot((x - hx) / mw, (y - hy) / mh * 1.1) * .62; th[y * mw + x] = v; if (v < min) min = v; if (v > max) max = v; }
    const small = () => { const c = document.createElement('canvas'); c.width = mw; c.height = mh; return c; };
    const mask = small(), glow = small(), mg = mask.getContext('2d')!, gg = glow.getContext('2d')!, md = mg.createImageData(mw, mh), gd = gg.createImageData(mw, mh);
    const sheet = document.createElement('canvas'); sheet.width = face.width; sheet.height = face.height; const sg = sheet.getContext('2d')!;
    const [er, eg, eb] = T.edge, dark = tone === 'ink';
    for (let i = 0; i < (low ? 10 : 30); i++) { const x = Math.random(), y = Math.random(), when = (th[Math.floor(y * (mh - 1)) * mw + Math.floor(x * (mw - 1))] - min) / (max - min); bit(x * w, y * h, (Math.random() - .5) * .05, -.03 - Math.random() * .06, { t0: 40 + when * total * .72, g: -.00012, s: 1.4 + Math.random() * 2.2, life: 380 + Math.random() * 320 }); }
    draw = (t) => {
      const p = clamp(t / (total * .86)), cutAt = min - .1 + (max - min + .2) * (p * p * .35 + p * .65), M = md.data, G = gd.data;
      for (let i = 0; i < th.length; i++) {
        const d = th[i] - cutAt, o = i * 4;
        M[o + 3] = d <= 0 ? 0 : d < .025 ? d / .025 * 255 : 255;
        // 타들어 가는 띠: 바깥은 그을린 색, 안쪽 선은 하얗게
        const e = d > -.012 && d < .1 ? 1 - Math.max(0, d) / .1 : 0, hot = e > .72 ? (e - .72) / .28 : 0;
        G[o] = er + (255 - er) * hot; G[o + 1] = eg + (255 - eg) * hot; G[o + 2] = eb + (245 - eb) * hot; G[o + 3] = e * e * 255;
      }
      mg.putImageData(md, 0, 0); gg.putImageData(gd, 0, 0);
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, sheet.width, sheet.height); sg.drawImage(face, 0, 0);
      sg.fillStyle = `rgba(8,5,4,${.62 * p})`; sg.fillRect(0, 0, sheet.width, sheet.height);
      sg.drawImage(glow, 0, 0, sheet.width, sheet.height);
      sg.globalCompositeOperation = 'destination-in'; sg.drawImage(mask, 0, 0, sheet.width, sheet.height);
      at(w / 2, h / 2 - 5 * p, 0, 1 - .02 * p); g.drawImage(sheet, -w / 2, -h / 2, w, h);
      if (!dark) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5; g.drawImage(glow, -w / 2, -h / 2, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      drawBits(t);
    };
  } else if (style === 'knock') {
    // 장외: 뒤집히며(앞뒤로 도는 것처럼 폭이 좁아졌다 넓어짐) 옆으로 날아가고, 잔상 두 장이 따라간다
    const far = out > 0 ? vw - box.left + w * .4 : box.left + w * 1.4, up = -h * (.42 + Math.min(.3, damage * .03)), spin = out * (2.4 + Math.random() * 1.6), cracked = document.createElement('canvas');
    cracked.width = face.width; cracked.height = face.height; const cg = cracked.getContext('2d')!; cg.drawImage(face, 0, 0); cg.scale(face.width / w, face.height / h);
    cg.translate(w * .5, h * .46); cg.lineCap = 'round';
    for (let i = 0; i < 8; i++) { let a = i / 8 * 6.28 + Math.random() * .5, x = 0, y = 0; cg.beginPath(); cg.moveTo(0, 0); for (let j = 0; j < 5; j++) { a += (Math.random() - .5) * .8; const st = w * (.1 + Math.random() * .08); x += Math.cos(a) * st; y += Math.sin(a) * st; cg.lineTo(x, y); } cg.lineWidth = 3; cg.strokeStyle = 'rgba(0,0,0,.9)'; cg.stroke(); cg.lineWidth = 1; cg.strokeStyle = 'rgba(255,240,214,.75)'; cg.stroke(); }
    for (let i = 0; i < (low ? 5 : 12); i++) bit(w * Math.random(), h * Math.random(), out * (.05 + Math.random() * .3), -.05 - Math.random() * .3, { glow: false, s: 3 + Math.random() * 4, g: .0018 });
    const pose = wide ? (t: number) => { const p = clamp((t - 40) / (total - 40)); return { p, x: w / 2 + (out * .5 + dx / len) * w * .9 * p, y: h / 2 + vert * h * 1.9 * (p * .75 + p * p * .25), r: spin * p, s: 1 + .2 * Math.sin(p * Math.PI) - .25 * p }; } : (t: number) => { const p = clamp((t - 40) / (total - 40)); return { p, x: w / 2 + out * far * (p * .55 + p * p * .45), y: h / 2 + up * Math.sin(Math.min(1, p * 1.25) * Math.PI) + 60 * p * p, r: spin * p, s: 1 + .16 * Math.sin(p * Math.PI) - .2 * p }; };
    draw = (t) => {
      for (const [lag, alpha] of low ? [[0, 1]] as const : [[70, .18], [36, .34], [0, 1]] as const) {
        if (lag && t < lag + 60) continue; const q = pose(t - lag), flip = Math.cos(q.p * 5.2);
        at(q.x, q.y, q.r, q.s * (Math.abs(flip) * .82 + .18), q.s); g.globalAlpha = alpha * (q.p > .82 ? (1 - q.p) / .18 : 1); g.drawImage(cracked, -w / 2, -h / 2, w, h);
        if (flip < 0) { g.fillStyle = 'rgba(10,8,6,.55)'; round(g, -w / 2, -h / 2, w, h, 9); g.fill(); }
      }
      g.globalAlpha = 1; drawBits(t);
    };
  } else {
    const soft = style === 'dissolve', polys = shardPolygons(w, h, low ? 2 : soft ? 4 : 3, low ? 3 : soft ? 5 : 4, Math.floor(Math.random() * 1e6) + 1);
    const hx = w * (.5 - dx / len * .2), hy = h * (.45 - dy / len * .2);
    const parts = polys.map((poly) => {
      const cx = poly.reduce((s, q) => s + q[0], 0) / 3, cy = poly.reduce((s, q) => s + q[1], 0) / 3, d = Math.max(1, Math.hypot(cx - hx, cy - hy)), push = soft ? .02 + Math.random() * .05 : .09 + Math.random() * .16;
      return { poly, cx, cy, vx: (cx - hx) / d * push + dx / len * (soft ? .02 : .06), vy: (cy - hy) / d * push - (soft ? .01 : .07 + Math.random() * .08) + dy / len * .03, vr: (Math.random() - .5) * (soft ? .003 : .009), t0: soft ? cy / h * 160 + Math.random() * 90 : Math.random() * 25, life: total * (.62 + Math.random() * .3) };
    });
    for (let i = 0; i < (low ? 5 : 14); i++) { const a = Math.random() * 6.28; bit(hx, hy, Math.cos(a) * (soft ? .08 : .3) * Math.random(), Math.sin(a) * (soft ? .08 : .3) * Math.random() - .06, { glow: !soft && i % 2 > 0, s: 2 + Math.random() * 3 }); }
    draw = (t) => {
      for (const q of parts) {
        const e = Math.max(0, t - q.t0), f = e / q.life; if (f >= 1) continue;
        at(q.cx + q.vx * e, q.cy + q.vy * e + (soft ? .0005 : .00085) * e * e, q.vr * e, 1 - f * .18);
        g.save(); g.beginPath(); q.poly.forEach(([x, y], i) => (i ? g.lineTo(x - q.cx, y - q.cy) : g.moveTo(x - q.cx, y - q.cy))); g.closePath(); g.clip();
        g.globalAlpha = f < .6 ? 1 : 1 - (f - .6) / .4; g.drawImage(face, -q.cx, -q.cy, w, h);
        g.fillStyle = `rgba(8,7,8,${.55 * f})`; g.fillRect(-w, -h, w * 2, h * 2); g.restore();
        const lip = clamp(1 - f * 5); if (lip > 0) { g.globalAlpha = lip * .8; g.lineWidth = soft ? .7 : 1; g.strokeStyle = T.line; g.stroke(); g.globalAlpha = 1; }
      }
      drawBits(t);
    };
  }

  const start = performance.now(); let raf = 0;
  const stop = () => { cancelAnimationFrame(raf); canvas.remove(); };
  const frame = () => {
    const t = performance.now() - start;
    if (t > total + 120 || !canvas.isConnected) { stop(); return; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    draw(t); raf = requestAnimationFrame(frame);
  };
  frame();
  window.setTimeout(stop, total + 900);
  return true;
}

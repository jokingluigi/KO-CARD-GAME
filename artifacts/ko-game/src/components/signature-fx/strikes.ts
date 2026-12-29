import { audioManager } from '../../audio/audio-manager';
import { getCardDefinition } from '../../game';
import { readCombatPreferences } from '../combat-preferences';
import { prefersReducedMotion } from '../presentation-config';
import { strikeFlight, strikeKindOf, type StrikeKind } from '../strike-model';
import { rand, VENDOR, type Box } from './kit';
import { preloadSheets, Stage, type SheetKey, type Spec } from './vfx';

/**
 * 무기별 타격 연출 (화면 표시 전용).
 * 층은 'hit'(공격 카드 위, 데미지 숫자 아래). 모양 = 무기, 남는 자국 = 맞은 카드 위에 1초쯤 남는 흔적.
 */
type Pt = { x: number; y: number };
type Ctx = {
  s: Stage;
  /** 맞은 카드 가운데 / 실제로 닿은 자리(가운데 쪽으로 당긴 것) / 때린 쪽 */
  C: Pt; H: Pt; from: Pt;
  /** 카드 너비, 세기 배율, 날아온 각도 */
  V: number; k: number; A: number;
  low: boolean; heavy: boolean;
};
type Strike = { sheets: SheetKey[]; hit: (c: Ctx) => void; /** 날아가는 것 */ shot?: (c: Ctx, ms: number) => void; sound?: [string, number, number] };

const TAU = Math.PI * 2;
const n = (c: Ctx, hi: number) => (c.low ? Math.ceil(hi / 2) : hi);
const put = (c: Ctx, at: Pt, spec: Partial<Spec> & { size: number; life: number }) => c.s.spawn({ x: at.x, y: at.y, ...spec });
/** 초승달은 바깥으로 불룩하다 → 가운데가 카드 한복판을 지나도록 안쪽으로 당긴다 */
const inward = (p: Pt, size: number, rot: number, flip?: boolean): Pt => { const x = size * (flip ? .075 : -.075), y = size * .075, co = Math.cos(rot), si = Math.sin(rot); return { x: p.x + x * co - y * si, y: p.y + x * si + y * co }; };
/** 칼자국 한 줄. flip = 반대 방향 */
const cut = (c: Ctx, sheet: SheetKey, rot: number, o: { size?: number; delay?: number; flip?: boolean; life?: number; at?: Pt; alpha?: number } = {}) =>
  put(c, inward(o.at ?? c.C, c.V * 2.15 * c.k * (o.size ?? 1), rot, o.flip), { sheet, size: c.V * 2.15 * c.k * (o.size ?? 1), sx: o.flip ? -1 : 1, sy: 1, rot: rot || .001, life: o.life ?? 300, delay: o.delay ?? 0, frame: 'life', fadeIn: .001, fadeOut: .8, ease: 'out', alpha: o.alpha ?? 1 });
/** 베인 자리에 남는 짙은 틈 */
const scar = (c: Ctx, rot: number, o: { size?: number; flip?: boolean; delay?: number; sheet?: SheetKey; frame?: number } = {}) =>
  put(c, o.sheet ? c.C : inward(c.C, c.V * 1.72 * (o.size ?? 1), rot, o.flip), { sheet: o.sheet ?? 'cut-ink', frame: o.frame ?? 5, size: c.V * 1.72 * (o.size ?? 1), sx: o.flip ? -1 : 1, rot: rot || .001, life: 900, delay: (o.delay ?? 0) + 70, alpha: .85, fadeIn: .02, fadeOut: .45 });
const rake = (c: Ctx, sheet: SheetKey, rot: number, o: { size?: number; delay?: number; flip?: boolean } = {}) =>
  put(c, c.C, { sheet, size: c.V * 2 * c.k * (o.size ?? 1), sx: o.flip ? -1 : 1, rot: rot || .001, life: 330, delay: o.delay ?? 0, frame: 'life', fadeIn: .001, fadeOut: .8 });
const punch = (c: Ctx, sheet: SheetKey, o: { size?: number; delay?: number; at?: Pt; life?: number } = {}) =>
  put(c, o.at ?? c.H, { sheet, size: c.V * 1.7 * c.k * (o.size ?? 1), rot: rand(0, TAU), life: o.life ?? 270, delay: o.delay ?? 0, frame: 'life', fadeIn: .001, fadeOut: .85 });
const mark = (c: Ctx, sheet: SheetKey, o: { size?: number; delay?: number; life?: number; at?: Pt; alpha?: number } = {}) =>
  put(c, o.at ?? c.H, { sheet, frame: Math.random() < .5 ? 0 : 1, size: c.V * .95 * Math.min(1.25, c.k) * (o.size ?? 1), rot: rand(-.6, .6) || .1, life: o.life ?? 1000, delay: (o.delay ?? 0) + 95, alpha: o.alpha ?? .92, fadeIn: .01, fadeOut: .5 });
/** 조각 튀기: 맞은 방향으로 부채꼴(spread) */
const spray = (c: Ctx, sheet: SheetKey, count: number, o: { size?: number; speed?: number; spread?: number; frames?: number; ay?: number; at?: Pt; life?: number; stretch?: number; delay?: number; spin?: number; up?: number } = {}) => {
  const m = n(c, count), sp = (o.speed ?? .55) * c.k;
  for (let i = 0; i < m; i++) {
    const a = c.A + ((i + .5) / m - .5) * (o.spread ?? 3.4) + rand(-.25, .25), v = sp * rand(.55, 1.1);
    put(c, o.at ?? c.H, { sheet, frame: o.frames ? i % o.frames : undefined, size: c.V * (o.size ?? .2) * rand(.75, 1.25), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up ?? .12), ay: o.ay ?? .0018, drag: .0016, rot: rand(0, TAU), vrot: o.stretch ? 0 : rand(-1, 1) * (o.spin ?? .016), stretch: o.stretch, life: (o.life ?? 620) * rand(.8, 1.15), delay: o.delay ?? 0, fadeIn: .01, fadeOut: .7, ease: 'linear' });
  }
};
const dots = (c: Ctx, pal: NonNullable<Spec['pal']>, count: number, o: { speed?: number; spread?: number; size?: number; at?: Pt; delay?: number; ay?: number; dir?: number } = {}) => {
  const m = n(c, count);
  for (let i = 0; i < m; i++) {
    const a = (o.dir ?? c.A) + ((i + .5) / m - .5) * (o.spread ?? 2.6) + rand(-.2, .2), v = (o.speed ?? .8) * c.k * rand(.45, 1.1);
    put(c, o.at ?? c.H, { dot: 0, pal, size: (o.size ?? 13) * rand(.7, 1.3), vx: Math.cos(a) * v, vy: Math.sin(a) * v - .06, ay: o.ay ?? .0012, drag: .003, stretch: .8, life: rand(260, 480), delay: o.delay ?? 0, fadeIn: .01, fadeOut: .5, ease: 'linear' });
  }
};
const smoke = (c: Ctx, sheet: SheetKey, count = 2, o: { size?: number; alpha?: number; delay?: number; at?: Pt; life?: number } = {}) => {
  for (let i = 0; i < n(c, count); i++) put(c, { x: (o.at ?? c.H).x + rand(-.25, .25) * c.V, y: (o.at ?? c.H).y + rand(-.15, .15) * c.V }, { sheet, size: c.V * .9 * (o.size ?? 1), size1: c.V * 1.55 * (o.size ?? 1) * c.k, rot: rand(0, TAU), vy: -.03, life: o.life ?? 720, delay: (o.delay ?? 40) + i * 40, alpha: o.alpha ?? .55, frame: 'life', fadeIn: .08, fadeOut: .4, ease: 'out' });
};
/** 카드 밑에서 양옆으로 깔리는 흙먼지 */
const dust = (c: Ctx, size = 1) => {
  for (const side of [-1, 1]) put(c, { x: c.C.x + side * c.V * .3, y: c.C.y + c.V * .74 }, { sheet: 'smoke-steel', size: c.V * .5 * size, size1: c.V * 1.15 * size * c.k, sy: .55, vx: side * .09, rot: rand(-.4, .4), life: 640, delay: 20, alpha: .42, frame: 'life', fadeIn: .05, fadeOut: .3, ease: 'out' });
};
const rocks = (c: Ctx, size = 1) => put(c, c.H, { sheet: 'rubble', size: c.V * 1.15 * c.k * size, size1: c.V * 1.75 * c.k * size, rot: rand(0, TAU), life: 560, frame: 'life', fadeIn: .01, fadeOut: .7, ease: 'out' });
/** 나를 떠나 상대에게 날아가는 것 하나 */
const fly = (c: Ctx, ms: number, spec: Partial<Spec> & { size: number }, off = 0, delay = 0) => {
  const dx = c.H.x - c.from.x + off, dy = c.H.y - c.from.y, t = Math.max(30, ms - delay);
  put(c, c.from, { rot: c.A || .001, vx: dx / t, vy: dy / t, life: t, delay, fadeIn: .01, fadeOut: .98, ease: 'linear', frame: 0, ...spec });
};
const trail = (c: Ctx, ms: number, make: (at: Pt, i: number) => void, steps = 7) => { for (let i = 1; i <= n(c, steps); i++) { const f = i / (n(c, steps) + 1); make({ x: c.from.x + (c.H.x - c.from.x) * f, y: c.from.y + (c.H.y - c.from.y) * f }, f * ms); } };
const muzzle = (c: Ctx, sheet: SheetKey, size = .8) => put(c, c.from, { sheet, size: c.V * size, rot: rand(0, TAU), life: 130, frame: 'life', fadeIn: .001, fadeOut: .8 });

/**
 * 무기 소리(2026-12-29): 예전엔 짧은 소리 12개를 50가지 무기가 나눠 썼다. 이제 무기마다 따로 만든 소리(vendor/ko-mix/w-*.mp3, 2~3가지 변주)를 쓴다.
 * [파일, 크기, 높낮이]. 맞는 순간의 '무게'(데미지 크기)는 combat-hit 소리가 맡고, 이 소리는 '무엇으로 때렸는지'를 맡는다.
 */
const W = (name: string, volume = 74, pitch = 1): [string, number, number] => [`ko-mix/w-${name}.mp3`, volume, pitch];

const STRIKES: Record<StrikeKind, Strike> = {
  blade: { sheets: ['cut-steel', 'cut-ink'], sound: W('blade'), hit: (c) => { const f = Math.random() < .5, r = rand(-.25, .2); cut(c, 'cut-steel', r, { flip: f }); scar(c, r, { flip: f }); dots(c, 'pale', 9); } },
  great: { sheets: ['cut-steel', 'cut-pale', 'cut-ink', 'shards-stone', 'mark-dent', 'smoke-steel'], sound: W('great'), hit: (c) => { const f = Math.random() < .5; cut(c, 'cut-steel', .1, { flip: f, size: 1.22, life: 360 }); cut(c, 'cut-pale', .3, { flip: f, size: .9, delay: 45, alpha: .8 }); scar(c, .1, { flip: f, size: 1.12 }); spray(c, 'shards-stone', 6, { frames: 2, size: .15 }); dust(c); dots(c, 'pale', 10); } },
  scythe: { sheets: ['cut-crimson', 'cut-ink', 'spark-crimson'], sound: W('scythe'), hit: (c) => { const f = Math.random() < .5; cut(c, 'cut-crimson', -.15, { flip: f, size: 1.28, life: 380 }); cut(c, 'cut-crimson', .35, { flip: !f, size: .82, delay: 70 }); scar(c, -.15, { flip: f, size: 1.15 }); dots(c, 'crimson', 14, { size: 15 }); } },
  dagger: { sheets: ['cut-steel', 'cut-ink'], sound: W('dagger'), hit: (c) => { cut(c, 'cut-steel', .3, { size: .82, life: 230 }); cut(c, 'cut-steel', -.3, { size: .82, flip: true, delay: 80, life: 230 }); scar(c, .3, { size: .72 }); scar(c, -.3, { size: .72, flip: true, delay: 80 }); dots(c, 'steel', 8); } },
  moon: { sheets: ['cut-pale', 'cut-ink', 'crescent-pale', 'feather-pale'], sound: W('scythe', 70, 1.18), hit: (c) => { cut(c, 'cut-pale', -.2, { size: 1.1, life: 380 }); put(c, { x: c.C.x, y: c.C.y - c.V * .1 }, { sheet: 'crescent-pale', size: c.V * .7, size1: c.V * 1.1, rot: -.5, vrot: .0014, life: 520, alpha: .7, fadeIn: .1, fadeOut: .4 }); scar(c, -.2); spray(c, 'feather-pale', 6, { frames: 4, size: .18, speed: .3, ay: .0004, life: 820 }); } },
  claw: { sheets: ['rake-pale', 'rake-ink'], sound: W('claw'), hit: (c) => { const f = Math.random() < .5; rake(c, 'rake-pale', rand(-.15, .15), { flip: f }); scar(c, .02, { flip: f, sheet: 'rake-ink', size: 1.02, frame: 5 }); dots(c, 'pale', 8); } },
  clawRed: { sheets: ['rake-crimson', 'rake-ink', 'spark-crimson'], sound: W('claw', 78, 0.84), hit: (c) => { rake(c, 'rake-crimson', .1, { size: 1.12 }); rake(c, 'rake-crimson', -.1, { size: 1.05, flip: true, delay: 85 }); scar(c, .1, { sheet: 'rake-ink', size: 1.05 }); scar(c, -.1, { sheet: 'rake-ink', flip: true, delay: 85 }); dots(c, 'crimson', 12); } },
  neon: { sheets: ['rake-neon', 'cut-neon', 'spark-neon'], sound: W('claw', 72, 1.2), hit: (c) => { rake(c, 'rake-neon', .1); cut(c, 'cut-neon', .4, { flip: true, delay: 70, size: .95 }); spray(c, 'spark-neon', 7, { size: .13, stretch: 1.2, speed: .8, ay: 0, life: 380 }); } },
  bite: { sheets: ['rake-pale', 'bone-ivory', 'smoke-green', 'mark-acid'], sound: W('bite'), hit: (c) => { put(c, { x: c.C.x, y: c.C.y - c.V * .2 }, { sheet: 'rake-pale', size: c.V * 1.35 * c.k, rot: -.55, life: 260, frame: 'life', fadeIn: .001, fadeOut: .8 }); put(c, { x: c.C.x, y: c.C.y + c.V * .25 }, { sheet: 'rake-pale', size: c.V * 1.35 * c.k, rot: 2.6, life: 260, delay: 30, frame: 'life', fadeIn: .001, fadeOut: .8 }); mark(c, 'mark-acid', { size: .8, alpha: .7 }); smoke(c, 'smoke-green', 2, { alpha: .5 }); spray(c, 'bone-ivory', 4, { frames: 4, size: .16 }); } },
  chain: { sheets: ['chain-steel', 'cut-steel', 'rake-ink', 'cut-ink'], sound: W('chain'), hit: (c) => { const L = Math.hypot(c.H.x - c.from.x, c.H.y - c.from.y), m = { x: (c.H.x + c.from.x) / 2, y: (c.H.y + c.from.y) / 2 }; put(c, m, { sheet: 'chain-steel', size: Math.max(c.V, L), rot: c.A || .001, life: 260, fadeIn: .02, fadeOut: .55 }); cut(c, 'cut-steel', .5, { size: .95 }); scar(c, .5, { size: .95 }); dots(c, 'steel', 8); } },
  string: { sheets: ['pierce-crimson', 'cut-ink'], sound: W('string'), hit: (c) => { for (let i = 0; i < n(c, 5); i++) { const a = (i / 5) * Math.PI + rand(-.15, .15); put(c, { x: c.C.x + rand(-.15, .15) * c.V, y: c.C.y + rand(-.2, .2) * c.V }, { sheet: 'pierce-crimson', size: c.V * 2.1 * c.k, sy: .42, rot: a || .001, life: 300, delay: i * 32, frame: 'life', fadeIn: .001, fadeOut: .8 }); } dots(c, 'crimson', 8, { spread: TAU }); } },
  spear: { sheets: ['pierce-steel', 'mark-hole'], sound: W('stab'), hit: (c) => { put(c, c.C, { sheet: 'pierce-steel', size: c.V * 2.5 * c.k, rot: c.A || .001, life: 320, frame: 'life', fadeIn: .001, fadeOut: .85 }); mark(c, 'mark-hole', { at: c.C, size: .8 }); dots(c, 'steel', 9, { spread: 1.1, speed: 1 }); } },
  arrow: { sheets: ['pierce-gold', 'mark-hole', 'feather-pale'], sound: W('arrow'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'pierce-gold', size: c.V * .95, sy: .8 }); },
    hit: (c) => { put(c, c.H, { sheet: 'pierce-gold', size: c.V * 1.7 * c.k, rot: c.A || .001, life: 280, frame: 'life', fadeIn: .001, fadeOut: .85 }); mark(c, 'mark-hole', { size: .66 }); spray(c, 'feather-pale', 3, { frames: 4, size: .13, speed: .25, life: 700 }); dots(c, 'gold', 6, { spread: 1.4 }); } },
  gun: { sheets: ['punch-gold', 'pierce-gold', 'mark-hole', 'smoke-steel'], sound: W('gun'),
    shot: (c, ms) => { for (let i = 0; i < 3; i++) { fly(c, ms, { sheet: 'pierce-gold', size: c.V * .7, sy: .5, delay: i * 45 }, (i - 1) * c.V * .22, 0); } muzzle(c, 'punch-gold', .85); },
    hit: (c) => { for (let i = 0; i < 3; i++) { const at = { x: c.C.x + (i - 1) * c.V * .24 + rand(-.05, .05) * c.V, y: c.C.y + (i % 2 ? -.2 : .14) * c.V }; mark(c, 'mark-hole', { at, size: .52, delay: i * 45 }); punch(c, 'punch-gold', { at, size: .42, delay: i * 45, life: 190 }); } dots(c, 'gold', 9, { spread: 2 }); smoke(c, 'smoke-steel', 1, { size: .7, at: c.from, alpha: .4 }); } },
  cannon: { sheets: ['blast-ember', 'punch-ember', 'orb-ember', 'mark-char', 'rubble', 'smoke-char'], sound: W('cannon', 80),
    shot: (c, ms) => { fly(c, ms, { sheet: 'orb-ember', size: c.V * .5, frame: 'life' }); muzzle(c, 'punch-ember', 1.1); smoke(c, 'smoke-char', 2, { at: c.from, size: .7, alpha: .4 }); },
    hit: (c) => { punch(c, 'punch-ember', { size: 1.25 }); put(c, c.H, { sheet: 'blast-ember', size: c.V * 1.5 * c.k, size1: c.V * 2.2 * c.k, rot: rand(0, TAU), life: 640, frame: 'life', fadeIn: .01, fadeOut: .7 }); mark(c, 'mark-char', { size: 1.1, delay: 80 }); rocks(c); } },
  beam: { sheets: ['punch-ice', 'crystal-ice', 'pierce-steel', 'mark-frost'], sound: W('beam'),
    shot: (c, ms) => { const L = Math.hypot(c.H.x - c.from.x, c.H.y - c.from.y), m = { x: (c.H.x + c.from.x) / 2, y: (c.H.y + c.from.y) / 2 }; put(c, m, { sheet: 'pierce-steel', frame: 1, size: L * 1.35, sy: 1.5 * c.V / L, rot: c.A || .001, life: ms + 150, fadeIn: .1, fadeOut: .5 }); muzzle(c, 'punch-ice', 1); },
    hit: (c) => { punch(c, 'punch-ice', { size: 1.3 }); spray(c, 'crystal-ice', 9, { size: .22, speed: .7 }); mark(c, 'mark-frost', { size: 1 }); dots(c, 'ice', 12, { spread: TAU }); } },
  sling: { sheets: ['shards-stone', 'punch-pale', 'mark-dent'], sound: W('stone'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'shards-stone', size: c.V * .3, vrot: .03 }); },
    hit: (c) => { punch(c, 'punch-pale', { size: .8 }); mark(c, 'mark-dent', { size: .75 }); spray(c, 'shards-stone', 5, { frames: 2, size: .13 }); } },
  fist: { sheets: ['punch-pale', 'mark-dent', 'smoke-steel'], sound: W('fist'), hit: (c) => { punch(c, 'punch-pale', { size: 1.1 }); mark(c, 'mark-dent', { size: .95, alpha: .8 }); if (c.heavy) { punch(c, 'punch-pale', { size: .7, delay: 90, at: { x: c.H.x + rand(-.25, .25) * c.V, y: c.H.y - c.V * .2 } }); dust(c); } } },
  smash: { sheets: ['punch-pale', 'mark-dent', 'rubble', 'shards-stone', 'smoke-steel'], sound: W('smash', 80), hit: (c) => { punch(c, 'punch-pale', { size: 1.25, at: c.C }); mark(c, 'mark-dent', { size: 1.5, at: c.C }); rocks(c, 1.1); spray(c, 'shards-stone', 9, { frames: 2, size: .19, spread: TAU, speed: .65, up: .3 }); dust(c, 1.3); } },
  kick: { sheets: ['cut-pale', 'punch-pale', 'mark-dent'], sound: W('kick'), hit: (c) => { const f = Math.random() < .5; cut(c, 'cut-pale', f ? .8 : -.8, { flip: f, size: 1.08, life: 260, alpha: .9 }); punch(c, 'punch-pale', { size: .82, delay: 45, at: c.C }); mark(c, 'mark-dent', { size: .8, at: c.C, delay: 45, alpha: .75 }); } },
  wind: { sheets: ['cut-pale', 'punch-pale', 'speedlines', 'smoke-steel'], sound: W('wind'), hit: (c) => { for (let i = 0; i < 3; i++) cut(c, 'cut-pale', c.A + i * 2.1, { size: .8 + i * .12, delay: i * 40, life: 340, alpha: .75 }); put(c, c.C, { sheet: 'speedlines', size: c.V * 1.8 * c.k, size1: c.V * 3 * c.k, rot: rand(0, TAU), life: 300, alpha: .5, fadeIn: .01, fadeOut: .4 }); punch(c, 'punch-pale', { size: .6, at: c.C }); dust(c, 1.2); } },
  hammer: { sheets: ['punch-gold', 'mark-dent', 'rubble', 'shards-stone', 'smoke-steel'], sound: W('hammer', 78), hit: (c) => { punch(c, 'punch-gold', { size: 1.12, at: c.C }); mark(c, 'mark-dent', { size: 1.4, at: c.C }); rocks(c); spray(c, 'shards-stone', 7, { frames: 2, size: .17, spread: TAU, up: .28 }); dust(c, 1.2); } },
  forge: { sheets: ['punch-ember', 'mark-dent', 'mark-char', 'spark-ember', 'rubble'], sound: W('forge', 78), hit: (c) => { punch(c, 'punch-ember', { size: 1.15, at: c.C }); mark(c, 'mark-char', { size: .85, at: c.C }); mark(c, 'mark-dent', { size: 1.25, at: c.C }); dots(c, 'ember', 22, { spread: TAU, speed: 1, size: 16 }); } },
  shield: { sheets: ['punch-ice', 'mark-dent', 'shock-steel', 'smoke-steel'], sound: W('shield'), hit: (c) => { put(c, c.H, { sheet: 'shock-steel', size: c.V * .7, size1: c.V * 1.9 * c.k, life: 280, alpha: .7, fadeIn: .01, fadeOut: .3 }); punch(c, 'punch-ice', { size: .85 }); mark(c, 'mark-dent', { size: 1.1 }); dust(c); } },
  sweep: { sheets: ['cut-pale', 'smoke-steel', 'smoke-char', 'shards-stone'], sound: W('sweep'), hit: (c) => { cut(c, 'cut-pale', .9, { size: 1.05, alpha: .7 }); smoke(c, 'smoke-char', 3, { size: 1.1, alpha: .6 }); dust(c, 1.4); spray(c, 'shards-stone', 4, { frames: 2, size: .1 }); } },
  fire: { sheets: ['fire-ember', 'punch-ember', 'orb-ember', 'mark-char', 'spark-ember'], sound: W('fire'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'orb-ember', size: c.V * .5, frame: 'life' }); trail(c, ms, (at, d) => put(c, at, { sheet: 'spark-ember', size: c.V * .22, vy: -.05, rot: rand(0, TAU), life: 260, delay: d, fadeOut: .2 })); },
    hit: (c) => { punch(c, 'punch-ember', { size: .95 }); mark(c, 'mark-char', { size: 1.05, delay: 60 }); for (let i = 0; i < n(c, 4); i++) put(c, { x: c.C.x + (i - 1.5) * c.V * .24, y: c.C.y + c.V * rand(-.1, .4) }, { sheet: 'fire-ember', size: c.V * rand(.75, 1.05) * c.k, sx: i % 2 ? -1 : 1, vy: -.09, rot: .001, life: 560, delay: 30 + i * 35, frame: 'life', fadeIn: .05, fadeOut: .5 }); dots(c, 'ember', 14, { spread: 2.4, dir: -Math.PI / 2, ay: -.0002, speed: .45 }); } },
  crimson: { sheets: ['fire-crimson', 'punch-crimson', 'circle-crimson', 'mark-char'], sound: W('crimson', 80),
    shot: (c, ms) => { put(c, c.C, { sheet: 'circle-crimson', size: c.V * .6, size1: c.V * 1.5, vrot: .004, life: ms + 240, alpha: .8, fadeIn: .2, fadeOut: .6 }); },
    hit: (c) => { punch(c, 'punch-crimson', { at: c.C }); for (let i = 0; i < n(c, 4); i++) put(c, { x: c.C.x + (i - 1.5) * c.V * .26, y: c.C.y + c.V * rand(.05, .45) }, { sheet: 'fire-crimson', size: c.V * rand(.8, 1.1) * c.k, sx: i % 2 ? -1 : 1, vy: -.1, rot: .001, life: 560, delay: i * 35, frame: 'life', fadeIn: .05, fadeOut: .5 }); mark(c, 'mark-char', { size: .9, at: c.C, delay: 60 }); } },
  firework: { sheets: ['punch-gold', 'confetti', 'star-gold', 'boom-ember', 'mark-char', 'spark-ember'], sound: W('firework'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'spark-ember', size: c.V * .3, stretch: 1.4 }); },
    hit: (c) => { for (let i = 0; i < 3; i++) { const at = { x: c.C.x + (i - 1) * c.V * .42, y: c.C.y + rand(-.4, .3) * c.V }; punch(c, 'punch-gold', { at, size: .7, delay: i * 80 }); dots(c, i === 0 ? 'ember' : i === 1 ? 'mint' : 'neon', 12, { at, spread: TAU, delay: i * 80, speed: .8, size: 15 }); } spray(c, 'confetti', 10, { frames: 6, size: .1, spread: TAU, up: .3, life: 900 }); mark(c, 'mark-char', { size: .7 }); } },
  ice: { sheets: ['punch-ice', 'crystal-ice', 'spikes-ice', 'mark-frost'], sound: W('ice'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'crystal-ice', size: c.V * .42, rot: c.A + Math.PI / 2 }); trail(c, ms, (at, d) => put(c, at, { dot: 2, pal: 'ice', size: 9, life: 150, delay: d })); },
    hit: (c) => { mark(c, 'mark-frost', { size: 1.35, at: c.C }); punch(c, 'punch-ice'); put(c, { x: c.C.x, y: c.C.y + c.V * .12 }, { sheet: 'spikes-ice', size: c.V * .8, size1: c.V * 1.25 * c.k, life: 520, rot: .001, alpha: .95, fadeIn: .02, fadeOut: .5, ease: 'out' }); spray(c, 'crystal-ice', 7, { size: .18, speed: .6 }); } },
  crystal: { sheets: ['punch-ice', 'crystal-ice', 'crystal-silver', 'crystal-gold', 'mark-dent'], sound: W('crystal', 78), hit: (c) => { punch(c, 'punch-ice', { size: 1.15, at: c.C }); mark(c, 'mark-dent', { size: 1.3, at: c.C }); spray(c, 'crystal-ice', 6, { size: .28, spread: TAU, speed: .6 }); spray(c, 'crystal-silver', 6, { size: .22, spread: TAU, speed: .75 }); spray(c, 'crystal-gold', 4, { size: .16, spread: TAU, speed: .7 }); } },
  thunder: { sheets: ['bolt-gold', 'punch-gold', 'mark-char', 'thunder-ember'], sound: W('thunder', 82), hit: (c) => { const H = c.V * 2.1; for (let i = 0; i < 2; i++) put(c, { x: c.C.x + (i ? c.V * .18 : 0), y: c.C.y - H * .46 }, { sheet: 'bolt-gold', frame: i * 2, size: H * .26, rot: i ? .1 : -.04, life: 190, delay: i * 95, fadeIn: .01, fadeOut: .5 }); punch(c, 'punch-gold', { at: c.C, size: 1.1 }); punch(c, 'punch-gold', { at: c.C, size: .8, delay: 95 }); mark(c, 'mark-char', { at: c.C, size: .8 }); dots(c, 'gold', 14, { spread: TAU }); } },
  dark: { sheets: ['splash-violet', 'punch-violet', 'orb-violet', 'smoke-violet', 'puff-violet'], sound: W('dark', 80),
    shot: (c, ms) => { fly(c, ms, { sheet: 'orb-violet', size: c.V * .52, frame: 'life' }); trail(c, ms, (at, d) => put(c, at, { sheet: 'puff-violet', size: c.V * .3, life: 340, delay: d, frame: 'life', alpha: .7 }), 5); },
    hit: (c) => { punch(c, 'punch-violet'); put(c, c.C, { sheet: 'splash-violet', size: c.V * 1.3 * c.k, size1: c.V * 2 * c.k, rot: rand(0, TAU), life: 460, frame: 'life', fadeIn: .01, fadeOut: .6 }); smoke(c, 'smoke-violet', 3, { alpha: .75 }); } },
  feather: { sheets: ['cut-violet', 'cut-ink', 'feather-dark'], sound: W('feather', 76, 0.88), hit: (c) => { cut(c, 'cut-violet', -.1, { size: 1.12, life: 360 }); cut(c, 'cut-violet', .3, { size: .85, flip: true, delay: 75 }); scar(c, -.1); spray(c, 'feather-dark', 9, { frames: 4, size: .22, speed: .4, spread: TAU, ay: .0004, life: 900 }); } },
  plume: { sheets: ['cut-pale', 'cut-ink', 'feather-pale'], sound: W('feather', 74, 1.12), hit: (c) => { cut(c, 'cut-pale', .1, { life: 360 }); scar(c, .1); spray(c, 'feather-pale', 9, { frames: 4, size: .2, speed: .4, spread: TAU, ay: .0004, life: 900 }); } },
  blood: { sheets: ['pierce-crimson', 'spikes-crimson', 'punch-crimson', 'spark-crimson', 'mark-hole'], sound: W('blood'), hit: (c) => { put(c, c.C, { sheet: 'pierce-crimson', size: c.V * 2.2 * c.k, rot: c.A || .001, life: 320, frame: 'life', fadeIn: .001, fadeOut: .85 }); put(c, { x: c.C.x, y: c.C.y + c.V * .15 }, { sheet: 'spikes-crimson', size: c.V * .7, size1: c.V * 1.2 * c.k, rot: .001, life: 480, delay: 40, fadeIn: .02, fadeOut: .5 }); mark(c, 'mark-hole', { at: c.C, size: .75 }); spray(c, 'spark-crimson', 8, { size: .11, stretch: .8, speed: .6 }); } },
  poison: { sheets: ['punch-green', 'smoke-green', 'mark-acid', 'bubble-mint'], sound: W('poison'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'bubble-mint', size: c.V * .36, vrot: .01 }); },
    hit: (c) => { mark(c, 'mark-acid', { size: 1.25, at: c.C, life: 1200 }); punch(c, 'punch-green', { size: .85 }); smoke(c, 'smoke-green', 3, { alpha: .8 }); for (let i = 0; i < n(c, 5); i++) put(c, { x: c.C.x + rand(-.35, .35) * c.V, y: c.C.y + rand(-.2, .4) * c.V }, { sheet: 'bubble-mint', size: c.V * rand(.08, .17), vy: -.07, life: 560, delay: 80 + i * 60, alpha: .85, fadeIn: .1, fadeOut: .8 }); } },
  nature: { sheets: ['cut-pale', 'punch-green', 'swirl-green', 'spark-green'], sound: W('nature'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'spark-green', size: c.V * .4, stretch: .4 }); },
    hit: (c) => { put(c, c.C, { sheet: 'swirl-green', size: c.V * .8, size1: c.V * 1.9 * c.k, vrot: .012, life: 460, fadeIn: .05, fadeOut: .5 }); punch(c, 'punch-green', { size: .85 }); dots(c, 'green', 14, { spread: TAU, size: 15 }); } },
  soul: { sheets: ['skull-green', 'smoke-green', 'punch-green', 'spark-green'], sound: W('soul', 80),
    shot: (c, ms) => { fly(c, ms, { sheet: 'skull-green', size: c.V * .5, rot: .001 }); trail(c, ms, (at, d) => put(c, at, { sheet: 'spark-green', size: c.V * .24, life: 300, delay: d, rot: rand(0, TAU) }), 5); },
    hit: (c) => { punch(c, 'punch-green', { size: .9 }); put(c, { x: c.C.x, y: c.C.y - c.V * .1 }, { sheet: 'skull-green', size: c.V * .7, size1: c.V * 1.35, vy: -.06, rot: .001, life: 560, fadeIn: .04, fadeOut: .35, ease: 'out' }); smoke(c, 'smoke-green', 3, { alpha: .75 }); } },
  holy: { sheets: ['pillar-gold', 'punch-gold', 'halo-rays-gold', 'feather-pale'], sound: W('holy'), hit: (c) => { put(c, { x: c.C.x, y: c.C.y - c.V * .35 }, { sheet: 'pillar-gold', size: c.V * .55, sy: .8, rot: .001, life: 380, alpha: .8, fadeIn: .05, fadeOut: .4 }); put(c, c.C, { sheet: 'halo-rays-gold', size: c.V * .9, size1: c.V * 1.9 * c.k, vrot: .001, life: 440, fadeIn: .02, fadeOut: .4 }); punch(c, 'punch-gold', { size: .85, at: c.C }); spray(c, 'feather-pale', 6, { frames: 4, size: .17, speed: .3, ay: .0003, spread: TAU, life: 850 }); } },
  ink: { sheets: ['punch-pale', 'cut-ink', 'ink-splat', 'smoke-ink'], sound: W('ink'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'ink-splat', size: c.V * .34, vrot: .02 }); },
    hit: (c) => { punch(c, 'punch-pale', { size: 1.05, at: c.C }); cut(c, 'cut-ink', .2, { size: 1.05, delay: 30, life: 380 }); put(c, c.C, { sheet: 'ink-splat', frame: 1, size: c.V * .6, size1: c.V * 1.55 * c.k, rot: rand(0, TAU), life: 1000, fadeIn: .01, fadeOut: .55, ease: 'out' }); smoke(c, 'smoke-ink', 2, { alpha: .6 }); spray(c, 'ink-splat', 6, { frames: 4, size: .17, spread: TAU, speed: .5 }); } },
  water: { sheets: ['punch-ice', 'bubble-mint', 'cut-steel'], sound: W('water'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'bubble-mint', size: c.V * .5 }); },
    hit: (c) => { cut(c, 'cut-steel', c.A + .4, { size: .9, life: 340 }); cut(c, 'cut-steel', c.A + 2.6, { size: .9, life: 340, delay: 40 }); punch(c, 'punch-ice', { size: .9 }); spray(c, 'bubble-mint', 10, { size: .14, spread: TAU, up: .25, life: 760 }); dots(c, 'cyan', 12, { spread: TAU, ay: .0022 }); } },
  card: { sheets: ['card-gold', 'cut-gold', 'cut-ink'], sound: W('card'),
    shot: (c, ms) => { for (let i = 0; i < 3; i++) fly(c, ms, { sheet: 'card-gold', frame: i, size: c.V * .28, vrot: .035 }, (i - 1) * c.V * .3); },
    hit: (c) => { for (let i = 0; i < 3; i++) { cut(c, 'cut-gold', -.5 + i * .5, { size: .72, delay: i * 45, flip: i === 1, life: 230 }); scar(c, -.5 + i * .5, { size: .62, delay: i * 45, flip: i === 1 }); } spray(c, 'card-gold', 5, { frames: 5, size: .2, speed: .45, spread: TAU, life: 800, spin: .025 }); } },
  coin: { sheets: ['coin-gold', 'punch-gold', 'mark-dent'], sound: W('coin'),
    shot: (c, ms) => { for (let i = 0; i < 2; i++) fly(c, ms, { sheet: 'coin-gold', frame: 'life', size: c.V * .28, delay: 0 }, (i ? 1 : -1) * c.V * .12); },
    hit: (c) => { punch(c, 'punch-gold', { size: .85 }); mark(c, 'mark-dent', { size: .7, alpha: .7 }); const m = n(c, 9); for (let i = 0; i < m; i++) put(c, c.H, { sheet: 'coin-gold', frame: 'life', size: c.V * rand(.14, .22), vx: rand(-.35, .35) * c.k, vy: rand(-.7, -.25), ay: .0024, life: rand(620, 900), rot: rand(-.4, .4), fadeIn: .01, fadeOut: .8, ease: 'linear' }); } },
  page: { sheets: ['page-pale', 'cut-pale', 'cut-ink'], sound: W('page'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'page-pale', size: c.V * .34, vrot: .02 }); },
    hit: (c) => { cut(c, 'cut-pale', .2, { size: .85 }); cut(c, 'cut-pale', -.4, { size: .75, flip: true, delay: 60 }); scar(c, .2, { size: .75 }); spray(c, 'page-pale', 8, { frames: 4, size: .24, speed: .42, spread: TAU, ay: .0005, life: 950, spin: .01 }); } },
  gear: { sheets: ['gear-steel', 'punch-ember', 'mark-dent', 'spark-steel'], sound: W('gear'), hit: (c) => { punch(c, 'punch-ember', { size: .9 }); mark(c, 'mark-dent', { size: 1 }); spray(c, 'gear-steel', 5, { size: .24, speed: .55, spread: TAU, up: .25, life: 800, spin: .02 }); dots(c, 'ember', 18, { spread: 2.2, speed: 1.1 }); } },
  orb: { sheets: ['bubble-gold', 'punch-gold', 'mark-dent', 'glass-shard'], sound: W('orb'),
    shot: (c, ms) => { for (let i = 0; i < 3; i++) fly(c, ms, { sheet: 'bubble-gold', size: c.V * (.32 - i * .05) }, (i - 1) * c.V * .2); },
    hit: (c) => { punch(c, 'punch-gold', { size: .9 }); mark(c, 'mark-dent', { size: .85 }); const m = n(c, 7); for (let i = 0; i < m; i++) put(c, c.H, { sheet: 'bubble-gold', size: c.V * rand(.12, .24), vx: rand(-.45, .45) * c.k, vy: rand(-.6, -.15), ay: .0022, life: rand(620, 860), fadeIn: .01, fadeOut: .8, ease: 'linear' }); } },
  tomato: { sheets: ['juice-tomato', 'punch-crimson'], sound: W('tomato'), hit: (c) => { punch(c, 'punch-crimson', { size: .85, at: c.C }); put(c, c.C, { sheet: 'juice-tomato', frame: 0, size: c.V * .5, size1: c.V * 1.5 * c.k, rot: rand(0, TAU), life: 1100, fadeIn: .01, fadeOut: .55, ease: 'out' }); spray(c, 'juice-tomato', 8, { frames: 4, size: .22, spread: TAU, speed: .55, life: 760 }); } },
  star: { sheets: ['star-gold', 'punch-gold', 'mark-dent'], sound: W('pop'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'star-gold', size: c.V * .36, vrot: .03 }); },
    hit: (c) => { punch(c, 'punch-gold', { size: 1 }); mark(c, 'mark-dent', { size: .75, alpha: .7 }); spray(c, 'star-gold', 8, { size: .19, spread: TAU, speed: .5, up: .25, life: 820, spin: .02 }); } },
  heart: { sheets: ['heart-pink', 'cut-neon', 'spark-neon'], sound: W('pop', 70, 1.22),
    shot: (c, ms) => { fly(c, ms, { sheet: 'heart-pink', size: c.V * .4, rot: .001 }); },
    hit: (c) => { put(c, c.C, { sheet: 'heart-pink', size: c.V * .5, size1: c.V * 1.35 * c.k, rot: .001, life: 480, fadeIn: .02, fadeOut: .35 }); spray(c, 'heart-pink', 7, { size: .2, spread: TAU, speed: .35, ay: -.0002, life: 760, spin: .004 }); dots(c, 'neon', 10, { spread: TAU }); } },
  glass: { sheets: ['glass-shard', 'punch-pale', 'mark-dent'], sound: W('glass'),
    shot: (c, ms) => { fly(c, ms, { sheet: 'glass-shard', size: c.V * .3, vrot: .03 }); },
    hit: (c) => { punch(c, 'punch-pale', { size: .9, at: c.C }); mark(c, 'mark-dent', { size: 1.35, at: c.C }); spray(c, 'glass-shard', 12, { frames: 4, size: .2, spread: TAU, speed: .7, up: .2, life: 760 }); } },
};

function context(options: { contact: Pt; target: Box; source: Box; damage: number; finisher?: boolean; /** 소리는 따로 틀었음 */ silent?: boolean }): Ctx | null {
  if (typeof document === 'undefined' || document.hidden) return null;
  const prefs = readCombatPreferences();
  if (prefs.reducedMotion || prefersReducedMotion()) return null;
  const { target: t, source: q } = options, V = Math.min(t.width, t.height * .8);
  const C = { x: t.left + t.width / 2, y: t.top + t.height / 2 }, F = { x: q.left + q.width / 2, y: q.top + q.height / 2 };
  const A = Math.atan2(C.y - F.y, C.x - F.x), d = Math.hypot(C.x - F.x, C.y - F.y) || 1, r = Math.min(q.height * .42, d * .4);
  const dmg = Math.max(0, options.damage), k = options.finisher ? 1.4 : .84 + Math.min(.42, dmg * .045);
  const pad = V * 2.4, left = Math.min(C.x - pad, F.x - V), top = Math.min(C.y - pad, F.y - V);
  const s = new Stage({ z: 240, low: prefs.quality === 'LOW', layer: 'hit', box: { left, top, width: Math.max(C.x + pad, F.x + V) - left, height: Math.max(C.y + pad, F.y + V) - top } });
  return { s, C, H: { x: options.contact.x + (C.x - options.contact.x) * .6, y: options.contact.y + (C.y - options.contact.y) * .6 }, from: { x: F.x + Math.cos(A) * r, y: F.y + Math.sin(A) * r }, V, k, A, low: prefs.quality === 'LOW', heavy: dmg >= 6 || Boolean(options.finisher) };
}
type Options = Parameters<typeof context>[0];

/** 쏘는·던지는 무기: 맞기 ms 전에 부른다 */
export function strikeLaunch(kind: StrikeKind, options: Options, ms = strikeFlight(kind)) {
  const strike = STRIKES[kind];
  if (!strike.shot || ms <= 0) return;
  const c = context(options);
  if (!c) return;
  preloadSheets(strike.sheets);
  strike.shot(c, ms); c.s.close();
}
/** 맞는 순간 */
export function strikeHit(kind: StrikeKind, options: Options) {
  const strike = STRIKES[kind];
  const c = context(options);
  if (!c) return;
  preloadSheets(strike.sheets);
  strike.hit(c); c.s.close();
  if (!options.silent) strikeSound(kind, c.C.x, options.damage, options.finisher);
}
/** 무기 소리만. 공격은 휴대폰 소리 지연만큼 앞당겨 '퍽'과 한 몸으로 틀어야 해서 그림과 따로 부른다 */
export function strikeSound(kind: StrikeKind, x: number, damage: number, finisher = false) {
  const sound = STRIKES[kind].sound;
  if (!sound || damage <= 0 || typeof window === 'undefined' || document.hidden) return;
  // 데미지 1~2 는 가볍게, 6 이상은 묵직하고 살짝 낮게
  const weight = Math.min(1, Math.max(0, damage) / 8), level = sound[1] * (.55 + weight * .45), pitch = sound[2] * (1.06 - weight * .1);
  try { audioManager.playImpactOverlay(VENDOR(sound[0]), Math.round(level), finisher ? 9 : 5, {
    pan: Math.max(-.6, Math.min(.6, (x / Math.max(1, window.innerWidth) - .5) * 1.2)), pitch: pitch * rand(.97, 1.03),
  }); } catch { /* 소리 */ }
}
/** 카드 능력으로 준 데미지(투사체): 그 카드의 무기로 날아가 터진다 */
const strikers = new Map<string, StrikeKind>();
export function noteStriker(instanceId: string, definitionId: string) {
  if (strikers.has(instanceId)) return;
  const d = getCardDefinition(definitionId);
  if (!d || d.cardType === 'TECHNIQUE') return;
  strikers.set(instanceId, strikeKindOf(d));
  if (strikers.size > 160) strikers.delete(strikers.keys().next().value!);
}
type EffectCue = { sourceCardInstanceId?: string; left: number; top: number; sourceLeft?: number; sourceTop?: number; targetWidth?: number; value?: number };
export const effectStrikeKind = (cue: { sourceCardInstanceId?: string }) => (cue.sourceCardInstanceId ? strikers.get(cue.sourceCardInstanceId) ?? null : null);
function effectOptions(cue: EffectCue): Options {
  const w = Math.max(60, Math.min(170, cue.targetWidth ?? 92)), h = w * 1.4, sx = cue.sourceLeft ?? cue.left, sy = cue.sourceTop ?? cue.top + 1;
  const len = Math.hypot(cue.left - sx, cue.top - sy) || 1;
  return { contact: { x: cue.left - (cue.left - sx) / len * h * .3, y: cue.top - (cue.top - sy) / len * h * .3 }, target: { left: cue.left - w / 2, top: cue.top - h / 2, width: w, height: h }, source: { left: sx - w / 2, top: sy - h / 2, width: w, height: h }, damage: cue.value ?? 1 };
}
/** 능력 데미지가 날아가는 모습. 몸으로 싸우는 카드는 칼바람·돌멩이를 던진다 */
export function strikeEffectLaunch(kind: StrikeKind, cue: EffectCue, travel: number) {
  const o = effectOptions(cue);
  if (STRIKES[kind].shot) { strikeLaunch(kind, o, travel); return; }
  const c = context(o);
  if (!c) return;
  const first = STRIKES[kind].sheets[0], blade = /^(cut|rake|pierce)-/.test(first), sheet: SheetKey = blade ? first : 'shards-stone';
  preloadSheets([...STRIKES[kind].sheets, sheet]);
  fly(c, travel, blade ? { sheet, frame: first.startsWith('pierce') ? 0 : 3, size: c.V * 1.1, rot: first.startsWith('pierce') ? c.A : c.A + .78 } : { sheet, size: c.V * .32, vrot: .03 });
  c.s.close();
}
export const strikeEffectHit = (kind: StrikeKind, cue: EffectCue) => strikeHit(kind, effectOptions(cue));
/** 내려앉을 때 살짝 따라 나오는 그 카드다운 것(몸으로 싸우는 카드는 흙먼지만) */
const ENTRY: Partial<Record<StrikeKind, [SheetKey, number, number, number?]>> = {
  coin: ['coin-gold', 6, .17], page: ['page-pale', 6, .2, 4], gear: ['gear-steel', 4, .19], orb: ['bubble-gold', 6, .15], star: ['star-gold', 6, .16], heart: ['heart-pink', 5, .17], card: ['card-gold', 5, .2, 5], feather: ['feather-dark', 7, .2, 4], plume: ['feather-pale', 7, .18, 4],
  ice: ['crystal-ice', 6, .17], crystal: ['crystal-ice', 7, .2], poison: ['bubble-mint', 7, .11], water: ['bubble-mint', 8, .13], tomato: ['juice-tomato', 5, .17, 4], glass: ['glass-shard', 6, .16, 4], ink: ['ink-splat', 5, .17, 4], sling: ['shards-stone', 5, .12, 2],
};
const ENTRY_DOTS: Partial<Record<StrikeKind, NonNullable<Spec['pal']>>> = { fire: 'ember', forge: 'ember', crimson: 'crimson', firework: 'gold', thunder: 'gold', holy: 'gold', nature: 'green', soul: 'green', dark: 'violet', neon: 'neon', beam: 'ice', blood: 'crimson' };
function sweep(c: Ctx, box: Box, w: number) {
  const S = c.V * (1.05 + w * .16);
  for (const side of [-1, 1]) {
    put(c, { x: c.C.x + side * (c.V * .5 + S * .1), y: box.top + box.height - S * .1 }, { sheet: 'smoke-steel', size: S * .35, size1: S * .8, sy: .55, vx: side * .08, rot: rand(-.3, .3) || .1, life: 520 + w * 40, alpha: .34, frame: 'life', fadeIn: .05, fadeOut: .3, ease: 'out' });
    put(c, { x: c.C.x + side * (c.V * .44 + S * .46), y: box.top + box.height - S * .27 }, { sheet: 'land-dust', size: S, sx: side, rot: .001, life: 400 + w * 50, frame: 'life', fadeIn: .001, fadeOut: .8 });
  }
}
/** 챔피언 초상화가 쿵 내려앉을 때: 발밑 양옆 먼지만(초상화는 가리지 않는다) */
export function landSweep(box: Box, weight = 2) {
  const c = context({ contact: { x: box.left + box.width / 2, y: box.top + box.height }, target: box, source: { ...box, top: box.top - box.height }, damage: 0 });
  if (!c) return;
  preloadSheets(['land-dust', 'smoke-steel']);
  c.k = 1; sweep(c, box, weight); c.s.close();
}
/** 카드가 판에 내려앉는 순간: 발밑에서 밀려나는 먼지 + 무거우면 돌가루와 금. 되면 true */
export function landFx(definitionId: string | null | undefined, box: Box, weight: number): boolean {
  const d = definitionId ? getCardDefinition(definitionId) : undefined, kind = strikeKindOf(d);
  const c = context({ contact: { x: box.left + box.width / 2, y: box.top + box.height }, target: box, source: { ...box, top: box.top - box.height }, damage: 0 });
  if (!c) return false;
  const w = Math.max(0, Math.min(5, weight)), V = c.V, foot = { x: c.C.x, y: box.top + box.height * .93 }, up = -Math.PI / 2;
  preloadSheets(['land-dust', 'shards-stone', 'mark-dent', 'smoke-steel']);
  c.k = 1;
  if (w >= 3) put(c, { x: foot.x, y: foot.y }, { sheet: 'mark-dent', frame: w >= 4 ? 1 : 0, size: V * (1.5 + w * .14), flat: .42, rot: rand(0, TAU) || .1, life: 1100, alpha: .8, fadeIn: .01, fadeOut: .5 });
  // 양옆 모서리에서 바깥으로 쓸려 나간다(카드도, 아래 챔피언 초상화도 가리지 않는다)
  sweep(c, box, w);
  if (w >= 2.5) spray(c, 'shards-stone', Math.round(w * 2), { frames: 2, size: .1, at: foot, speed: .42, spread: TAU, up: .32, ay: .0026, life: 560 });
  const extra = ENTRY[kind], pal = ENTRY_DOTS[kind];
  if (extra) {
    preloadSheets([extra[0]]);
    const m = n(c, extra[1]);
    for (let i = 0; i < m; i++) { const side = i % 2 ? 1 : -1; put(c, { x: foot.x + side * V * rand(.3, .5), y: foot.y - V * rand(0, .25) }, { sheet: extra[0], frame: extra[0] === 'coin-gold' ? 'life' : extra[3] ? i % extra[3] : 0, size: V * extra[2] * rand(.8, 1.2), vx: side * rand(.05, .2), vy: -rand(.16, .36), ay: .0011, drag: .001, rot: rand(0, TAU), vrot: extra[0] === 'coin-gold' ? 0 : side * rand(.003, .012), life: rand(620, 900), fadeIn: .02, fadeOut: .65, ease: 'linear' }); }
  }
  if (pal) for (const side of [-1, 1]) dots(c, pal, 6, { at: { x: foot.x + side * V * .42, y: foot.y - V * .1 }, dir: up + side * .5, spread: 1, speed: .45, size: 12, ay: .0004 });
  c.s.close();
  return true;
}
export const strikeSounds = () => [...new Set(Object.values(STRIKES).map((s) => s.sound?.[0]).filter((v): v is string => Boolean(v)))];
export const strikeSheets = (kind: StrikeKind) => STRIKES[kind].sheets;
/** 손·판에 보이는 카드의 타격 그림을 미리 받는다 */
export function preloadStrike(definitionId: string | null | undefined) {
  const d = definitionId ? getCardDefinition(definitionId) : undefined;
  if (!d || d.cardType === 'TECHNIQUE') return;
  const strike = STRIKES[strikeKindOf(d)];
  preloadSheets([...strike.sheets, 'land-dust', 'mark-dent', 'shards-stone', 'smoke-steel']);
  if (strike.sound) try { audioManager.preloadImpactBuffers([VENDOR(strike.sound[0])]); } catch { /* 소리 */ }
}

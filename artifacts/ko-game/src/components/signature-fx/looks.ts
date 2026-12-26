import type { PalName } from './gpu';
import type { StyleName } from './styles';
import { rand, type Box, type Scene } from './kit';
import { Stage, type Spec } from './vfx';

/**
 * 카드 성질별 '터지는 방식' (2026-12-26). styles.ts의 상징 모양(깃털·금화·톱니…) 뒤에 깔리는 빛·불·충격의 재질을 맡는다.
 * 같은 효과를 색만 바꾸지 않도록, 성질마다 쓰는 재료와 박자가 다르다:
 *   불 = 불덩이가 위로 솟음 / 피 = 액체가 튀고 바닥이 갈라짐 / 번개 = 내리꽂힘 / 검 = 베인 선이 먼저, 한 박자 뒤 터짐
 *   신성 = 빛기둥·빛줄기(폭발 없음) / 공허 = 먼저 빨아들였다가 뒤집혀 터짐 / 서리 = 결정이 자라남 / 금속 = 불꽃만 튀고 충격파 / …
 */
type P = { x: number; y: number };
type Element = 'fire' | 'liquid' | 'storm' | 'cut' | 'holy' | 'cosmos' | 'frost' | 'metal' | 'quake' | 'beast' | 'magic' | 'treasure' | 'shot' | 'shade' | 'firework' | 'moon' | 'poof' | 'wind' | 'snow';
type Look = { el: Element; pal: PalName; pal2: PalName };

const LOOK: Record<StyleName, readonly [Element, PalName, PalName]> = {
  moon: ['moon', 'pale', 'violet'], wolf: ['beast', 'pale', 'ember'], claw: ['beast', 'ember', 'gold'], clawNeon: ['beast', 'neon', 'cyan'], roar: ['quake', 'ember', 'gold'],
  bolt: ['storm', 'steel', 'ember'], gear: ['metal', 'cyan', 'steel'], cards: ['magic', 'gold', 'crimson'], sword: ['cut', 'gold', 'pale'], coins: ['treasure', 'gold', 'ember'],
  orbs: ['cosmos', 'cyan', 'gold'], gun: ['shot', 'ember', 'gold'], foam: ['liquid', 'gold', 'pale'], joker: ['magic', 'violet', 'gold'], ink: ['shade', 'steel', 'gold'],
  firework: ['firework', 'gold', 'neon'], star: ['holy', 'gold', 'ember'], paw: ['poof', 'mint', 'pale'], lucha: ['quake', 'gold', 'crimson'], toxic: ['liquid', 'green', 'mint'],
  souls: ['shade', 'green', 'mint'], blood: ['liquid', 'blood', 'crimson'], wings: ['shade', 'blood', 'crimson'], holy: ['holy', 'pale', 'gold'], rain: ['storm', 'violet', 'neon'],
  shades: ['shade', 'violet', 'steel'], punch: ['metal', 'ember', 'gold'], tomato: ['liquid', 'crimson', 'ember'], wave: ['liquid', 'cyan', 'ice'], hunt: ['shot', 'crimson', 'gold'],
  dragon: ['fire', 'crimson', 'blood'], gale: ['wind', 'mint', 'pale'], tome: ['magic', 'green', 'gold'], starkiller: ['beast', 'crimson', 'blood'], poster: ['shot', 'gold', 'crimson'],
  lab: ['storm', 'green', 'mint'], mutant: ['liquid', 'blood', 'crimson'], runestone: ['quake', 'green', 'pale'], diamond: ['frost', 'ice', 'pale'], observer: ['cosmos', 'gold', 'pale'],
  idol: ['firework', 'neon', 'gold'], argent: ['cut', 'steel', 'pale'], command: ['fire', 'ember', 'gold'], void: ['cosmos', 'violet', 'neon'], authority: ['holy', 'green', 'gold'],
  rage: ['fire', 'blood', 'crimson'], scythe: ['cut', 'crimson', 'gold'], molt: ['beast', 'blood', 'crimson'], gift: ['snow', 'ice', 'gold'],
};
export const lookOf = (style: StyleName): Look => { const [el, pal, pal2] = LOOK[style]; return { el, pal, pal2 }; };

/** 사방으로 튀는 불티(그래픽 칩 알갱이라 많이 써도 가볍다) */
function sparks(stage: Stage, scene: Scene, c: P, n: number, V: number, pal: PalName, speed: number, extra: Partial<Spec> = {}, up = 0) {
  const count = scene.low ? Math.ceil(n * .45) : n;
  for (let i = 0; i < count; i++) {
    const a = rand(0, 6.283), v = speed * rand(.25, 1) ** 1.3 * V / 100;
    stage.spawn({ dot: 0, pal, x: c.x, y: c.y, size: rand(9, 19), vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, ay: .0011, drag: .0028, stretch: 2.4, life: rand(420, 980), alpha: 1, fadeIn: .01, fadeOut: .55, ...extra });
  }
}
/** 떠오르며 남는 잔불 */
function motes(stage: Stage, scene: Scene, c: P, n: number, V: number, pal: PalName, delay = 120, dot: 0 | 1 | 2 | 3 = 0) {
  const count = scene.low ? Math.ceil(n * .5) : n;
  for (let i = 0; i < count; i++) stage.spawn({ dot, pal, x: c.x + rand(-1, 1) * V, y: c.y + rand(-.3, .7) * V, size: rand(6, 13), vx: rand(-.03, .03), vy: -rand(.03, .13), life: rand(800, 1500), delay: delay + rand(0, 260), alpha: .9, fadeIn: .15, fadeOut: .5, vrot: rand(-.003, .003) });
}

/** '쾅': c = 터지는 곳, V = 카드 너비, k = 크기, quiet면 대상 여럿에 닿는 것(가볍게) */
export function lookImpact(stage: Stage, scene: Scene, style: StyleName, c: P, V: number, k: number, quiet = false) {
  const { el, pal, pal2 } = lookOf(style), D = V * k, floor = { x: c.x, y: c.y + V * .6 };
  const s = (spec: Omit<Spec, 'x' | 'y'> & Partial<P>) => stage.spawn({ x: c.x, y: c.y, ...spec });
  const flash = (p: PalName, size: number, life = 300, delay = 0) => s({ gl: 'flare', pal: p, size: D * size, life, delay, fadeIn: .001, fadeOut: .7 });
  const glow = (p: PalName, size: number, life = 700, alpha = .7, delay = 0) => s({ gl: 'light', pal: p, size: D * size, life, delay, alpha, fadeIn: .02, fadeOut: .15 });
  const wave = (p: PalName, size: number, life = 620, delay = 0, shape: readonly [number, number, number, number] = [1, 1, 1, 0], flat = .42) => stage.spawn({ x: floor.x, y: floor.y, gl: 'ring', pal: p, size: D * size, flat, life, delay, p: shape, fadeIn: .01, fadeOut: .8 });
  const crack = (p: PalName, size: number, arms = 9, heat = 1, delay = 0) => { if (!quiet) stage.spawn({ x: floor.x, y: floor.y, gl: 'crack', pal: p, size: D * size, flat: .48, life: 1250, delay, p: [arms, 1, heat, 0], fadeIn: .001, fadeOut: .72 }); };
  switch (el) {
    case 'fire':
      crack(pal, 3.6, 9, 1.1);
      glow(pal, 4.2, 900);
      s({ gl: 'burst', pal, size: D * 3.4, life: 900, p: [2, .8, .6, .7], fadeIn: .001, fadeOut: .8 });
      for (let i = 0; i < (quiet ? 1 : 3); i++) s({ gl: 'burst', pal: i ? pal2 : pal, x: c.x + (i - 1) * D * .65, y: c.y + D * .25, size: D * 1.9, life: 820, delay: 60 + i * 50, p: [1, 1, .3, 1.2], fadeIn: .01, fadeOut: .7 });
      flash(pal, 3); wave(pal2, 4.4);
      sparks(stage, scene, c, quiet ? 20 : 54, V, pal, .9, {}, .12); motes(stage, scene, c, quiet ? 6 : 22, V, pal);
      break;
    case 'liquid':
      crack(pal, 3, 7, .7);
      glow(pal, 3.6, 700, .5);
      s({ gl: 'splash', pal, size: D * 4.8, life: 900, p: [1, 1, 0, 0], fadeIn: .001, fadeOut: .7 });
      s({ gl: 'splash', pal: pal2, size: D * 3.4, life: 760, delay: 70, rot: 1.9, p: [1, 1, 0, 0], fadeIn: .001, fadeOut: .7 });
      flash(pal2, 2.2, 220); wave(pal, 4, 700, 0, [1.3, 2.2, 0, 0]);
      sparks(stage, scene, c, quiet ? 14 : 36, V, pal2, .75, { ay: .0026, stretch: 1.4, size: 15 }, .2);
      break;
    case 'storm': {
      const top = D * 3.6;
      const hit = (dx: number, delay: number, p: PalName, w = 1) => stage.spawn({ x: c.x + dx, y: c.y + V * .6 - top / 2, gl: 'bolt', pal: p, size: D * 1.5 * w, gh: top / (D * 1.5 * w), life: 340, delay, p: [.55, 1.5, 4, 22], fadeIn: .001, fadeOut: .5 });
      crack(pal, 3.4, 11, 1);
      hit(0, 0, pal, 1.2); hit(D * .5, 90, pal2, .8); if (!quiet) { hit(-D * .6, 170, pal, .8); hit(D * .1, 260, pal2, 1); }
      flash(pal, 3.6, 260); flash(pal2, 2.4, 220, 180); glow(pal, 4.4, 620, .8);
      wave(pal, 4.6, 520, 0, [.8, 2.6, 0, 0]); sparks(stage, scene, floor, quiet ? 16 : 46, V, pal, 1, {}, .25);
      break;
    }
    case 'cut': {
      // 베인 선이 먼저 지나가고, 한 박자 뒤 그 선을 따라 터진다
      const a = rand(-.7, -.4), B = quiet ? 60 : 110;
      s({ gl: 'slash', pal, size: D * 3.6, rot: a, life: 460, p: [1.1, .42, 0, 0], fadeIn: .001, fadeOut: .7 });
      s({ gl: 'slash', pal: pal2, size: D * 3.2, rot: a + 2.5, life: 440, delay: 60, p: [.9, .5, 0, 0], fadeIn: .001, fadeOut: .7 });
      if (!quiet) s({ gl: 'slash', pal, size: D * 4.2, rot: a + 1.3, life: 480, delay: 110, p: [1.2, .3, 0, 0], fadeIn: .001, fadeOut: .7 });
      flash(pal, 3, 280, B); glow(pal, 3.4, 640, .7, B); crack(pal, 3, 5, 1, B); wave(pal, 4, 560, B, [.6, .3, 0, 0]);
      scene.later(() => { for (const dir of [0, Math.PI]) for (let i = 0; i < (quiet ? 8 : 22); i++) { const q = a + dir + rand(-.3, .3), v = rand(.3, 1.2) * V / 100; stage.spawn({ dot: 0, pal, x: c.x, y: c.y, size: rand(9, 17), vx: Math.cos(q) * v, vy: Math.sin(q) * v, ay: .0008, drag: .003, stretch: 3, life: rand(360, 760), alpha: 1, fadeIn: .01, fadeOut: .5 }); } }, B);
      break;
    }
    case 'holy':
      stage.spawn({ x: c.x, y: c.y + V * .7 - D * 2, gl: 'beam', pal, size: D * 2.6, gh: 4 / 2.6, life: 1100, p: [.8, 1, 0, 0], fadeIn: .02, fadeOut: .5 });
      s({ gl: 'rays', pal: pal2, size: D * 5, life: 1300, p: [2, 2, .05, 0], vrot: .0002, alpha: .85, fadeIn: .06, fadeOut: .3 });
      flash(pal, 3.4, 420); wave(pal2, 4.4, 900, 0, [.7, .1, 1, 0]); wave(pal, 3.2, 900, 160, [.5, .1, 0, 0]);
      motes(stage, scene, c, quiet ? 10 : 36, V * 1.2, pal, 40, 1); sparks(stage, scene, c, quiet ? 8 : 18, V, pal2, .5, { ay: -.0002 });
      break;
    case 'cosmos':
      // 안으로 빨아들였다가 뒤집혀 터짐
      s({ gl: 'vortex', pal, size: D * 4.4, size1: D * 1.2, life: 300, p: [4, 2.4, 1, 1], ease: 'in', fadeIn: .05, fadeOut: .85 });
      s({ gl: 'vortex', pal, size: D * 1.4, size1: D * 5, life: 900, delay: 230, p: [4, 2.6, .6, -1], fadeIn: .01, fadeOut: .25 });
      s({ gl: 'ring', pal: pal2, size: D * 5, life: 640, delay: 230, p: [1.1, .5, 1, 0], fadeIn: .001, fadeOut: .8 });
      flash(pal2, 3.6, 340, 220); glow(pal, 4, 800, .7, 220);
      scene.later(() => { sparks(stage, scene, c, quiet ? 12 : 34, V, pal2, .8, { ay: 0 }); motes(stage, scene, c, quiet ? 6 : 16, V * 1.3, pal, 0, 1); }, 230);
      break;
    case 'frost':
      s({ gl: 'burst', pal, size: D * 3.2, life: 760, p: [3, .15, 2.4, 0], fadeIn: .001, fadeOut: .7 });
      s({ gl: 'rays', pal, size: D * 4, life: 700, p: [3, 0, .05, 0], fadeIn: .001, fadeOut: .2, alpha: .8 });
      flash(pal2, 3, 320); crack(pal, 3.4, 12, .8); wave(pal, 4.4, 620, 0, [.6, .2, 1, 0]);
      sparks(stage, scene, c, quiet ? 14 : 40, V, pal, .85); motes(stage, scene, c, quiet ? 8 : 24, V, pal2, 80, 1);
      break;
    case 'metal':
      flash(pal, 3.2, 200); wave(pal2, 5, 440, 0, [1.4, .15, 1, 0]); s({ gl: 'ring', pal, size: D * 3.4, life: 380, p: [.8, .1, 0, 0], fadeIn: .001, fadeOut: .7 });
      glow(pal, 3.4, 460); crack(pal, 2.8, 6, .8);
      sparks(stage, scene, c, quiet ? 24 : 70, V, pal, 1.25, { ay: .002, stretch: 3 }, .1);
      break;
    case 'quake':
      crack(pal, 4.6, 11, 1.2); wave(pal2, 5.4, 760, 0, [1.5, 1.6, 1, 0]); wave(pal, 4, 700, 110, [.8, 1.8, 0, 0]);
      flash(pal, 2.6, 240); glow(pal, 4, 1100, .6);
      for (let i = 0; i < (quiet ? 1 : 4); i++) stage.spawn({ gl: 'burst', pal, x: floor.x + (i - 1.5) * D * .7, y: floor.y - D * .25, size: D * 1.3, gh: 1.3, life: 640, delay: 40 + i * 45, p: [2, .8, 1, 1.4], fadeIn: .01, fadeOut: .6 });
      sparks(stage, scene, floor, quiet ? 14 : 44, V, pal, .8, { ay: .0018 }, .35);
      break;
    case 'beast':
      for (let i = -1; i <= 1; i++) s({ gl: 'slash', pal, x: c.x + i * D * .42, y: c.y + i * D * .1, size: D * 3, rot: -1.05, life: 480, delay: (i + 1) * 34, p: [1.05, .22, 0, 0], fadeIn: .001, fadeOut: .7 });
      flash(pal, 2.6, 240, 60); glow(pal, 3.6, 620, .6, 40); crack(pal2, 3.2, 8, .9, 60); wave(pal2, 4, 560, 60, [.8, 1.6, 0, 0]);
      sparks(stage, scene, c, quiet ? 14 : 40, V, pal, .95, { delay: 60 });
      break;
    case 'magic':
      s({ gl: 'rune', pal, size: D * 1.6, size1: D * 3.4, vrot: .0014, life: 850, p: [5, 2, 24, 1], fadeIn: .02, fadeOut: .35 });
      stage.spawn({ x: floor.x, y: floor.y, gl: 'rune', pal: pal2, size: D * 2, size1: D * 4.2, vrot: -.001, flat: .42, life: 950, p: [7, 3, 32, 1], fadeIn: .02, fadeOut: .35, alpha: .8 });
      flash(pal, 3, 320); glow(pal, 3.4, 700); s({ gl: 'burst', pal, size: D * 2.6, life: 620, p: [2, .4, 1.4, 0], fadeIn: .001, fadeOut: .7 });
      motes(stage, scene, c, quiet ? 10 : 30, V, pal2, 30, 1); sparks(stage, scene, c, quiet ? 10 : 24, V, pal, .7);
      break;
    case 'treasure':
      s({ gl: 'rays', pal, size: D * 4.6, life: 1000, p: [3, 3, .04, 0], alpha: .9, fadeIn: .02, fadeOut: .3 }); flash(pal, 3.2, 360); wave(pal, 4.2, 640, 0, [.7, .2, 1, 0]);
      for (let i = 0; i < (scene.low ? 14 : quiet ? 14 : 46); i++) stage.spawn({ dot: 0, pal, x: c.x + rand(-.3, .3) * V, y: c.y + V * .5, size: rand(9, 16), vx: rand(-.32, .32), vy: -rand(.45, 1.05), ay: .0026, stretch: 1.8, life: rand(620, 980), delay: rand(0, 220), alpha: 1, fadeIn: .01, fadeOut: .6 });
      motes(stage, scene, c, quiet ? 8 : 22, V, pal, 120, 1); glow(pal, 3.6, 800, .7);
      break;
    case 'shot':
      flash(pal, 3.6, 170); s({ gl: 'burst', pal, size: D * 2.2, life: 420, p: [2, .5, 1.8, 0], fadeIn: .001, fadeOut: .7 }); wave(pal, 3.6, 420, 0, [.8, 1.2, 1, 0]);
      glow(pal, 3.2, 420, .8); crack(pal, 2.4, 8, .8); sparks(stage, scene, c, quiet ? 18 : 48, V, pal, 1.2, { stretch: 3.2 }); motes(stage, scene, c, quiet ? 4 : 12, V * .7, pal);
      break;
    case 'shade':
      s({ gl: 'vortex', pal, size: D * 1.6, size1: D * 4, life: 1100, p: [2, 1.7, .9, -1], fadeIn: .02, fadeOut: .35 });
      for (let i = 0; i < (quiet ? 2 : 5); i++) stage.spawn({ gl: 'comet', pal: i % 2 ? pal2 : pal, x: c.x, y: c.y, size: D * 1.7, gh: .5, rot: i * 1.257 - 1.57, vx: Math.cos(i * 1.257 - 1.57) * D / 640, vy: Math.sin(i * 1.257 - 1.57) * D / 640, life: 760, p: [1.6, .7, 1, 0], alpha: .9, fadeIn: .02, fadeOut: .35 });
      flash(pal, 2.4, 300); wave(pal, 4.4, 860, 0, [1.2, 2.4, 0, 0]); glow(pal, 3.6, 900, .6); motes(stage, scene, c, quiet ? 8 : 28, V * 1.1, pal2, 60);
      break;
    case 'firework': {
      const pop = (p: PalName, x: number, y: number, delay: number, n: number) => { stage.spawn({ gl: 'flare', pal: p, x, y, size: D * 2, life: 300, delay, fadeIn: .001, fadeOut: .7 }); scene.later(() => { for (let i = 0; i < n; i++) { const a = i / n * 6.283, v = .42 * V / 100 * (i % 2 ? 1 : .62); stage.spawn({ dot: 0, pal: p, x, y, size: 15, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: .0004, drag: .0022, stretch: 3, life: rand(700, 950), alpha: 1, fadeIn: .01, fadeOut: .45 }); } }, delay); };
      const n = scene.low ? 14 : 28; pop(pal, c.x, c.y, 0, n);
      if (!quiet) { pop(pal2, c.x - D * .9, c.y - D * .8, 130, n); pop('cyan', c.x + D * .9, c.y - D * .6, 230, n); pop(pal, c.x + D * .1, c.y - D * 1.3, 330, n); }
      wave(pal, 4, 620, 0, [.6, .2, 1, 0]); glow(pal, 3.6, 760); motes(stage, scene, c, quiet ? 6 : 20, V * 1.3, pal2, 200, 1);
      break;
    }
    case 'moon':
      s({ gl: 'slash', pal, size: D * 3.6, rot: -.6, life: 560, p: [1.4, .8, 0, 0], fadeIn: .001, fadeOut: .7 }); s({ gl: 'slash', pal, size: D * 3.2, rot: 2.5, life: 560, delay: 90, p: [1.2, .8, 0, 0], fadeIn: .001, fadeOut: .7 });
      s({ gl: 'light', pal, size: D * 5, life: 1300, alpha: .7, fadeIn: .1, fadeOut: .4 }); flash(pal, 2.8, 400); wave(pal2, 4.4, 1000, 0, [.6, .1, 1, 0]); motes(stage, scene, c, quiet ? 10 : 34, V * 1.3, pal, 0, 1);
      break;
    case 'poof':
      s({ gl: 'burst', pal, size: D * 3, life: 620, p: [1, .3, .8, 0], fadeIn: .001, fadeOut: .6 }); flash(pal2, 2.4, 260); wave(pal, 3.6, 560, 0, [1, .1, 1, 0]); motes(stage, scene, c, quiet ? 10 : 28, V, pal, 0, 1); sparks(stage, scene, c, quiet ? 8 : 20, V, pal2, .6);
      break;
    case 'wind':
      for (let i = 0; i < 3; i++) stage.spawn({ gl: 'vortex', pal, x: c.x, y: floor.y - i * D * .55, size: D * (1.4 + i * .5), size1: D * (2.4 + i * .9), flat: .42, life: 900, delay: i * 50, p: [4, 2.4, 0, -1], fadeIn: .02, fadeOut: .35 });
      flash(pal2, 2.6, 260); wave(pal, 5, 560, 0, [.7, .8, 1, 0]); sparks(stage, scene, c, quiet ? 12 : 36, V, pal, 1, { ay: -.0004 }); glow(pal, 3.2, 600, .5);
      break;
    case 'snow':
      s({ gl: 'burst', pal, size: D * 3.4, life: 820, p: [2, .5, 1.2, .2], fadeIn: .001, fadeOut: .6 }); flash('pale', 3.4, 380); wave(pal, 5, 760, 0, [1, .8, 1, 0]); wave(pal2, 3.4, 700, 90, [.5, .2, 0, 0]);
      for (let i = 0; i < (scene.low ? 14 : quiet ? 14 : 44); i++) { const a = rand(0, 6.283), v = rand(.15, .75) * V / 100; stage.spawn({ dot: i % 5 ? 2 : 3, pal: i % 7 ? pal : pal2, x: c.x, y: c.y, size: i % 5 ? rand(5, 13) : rand(16, 30), vx: Math.cos(a) * v, vy: Math.sin(a) * v - .1, ay: .00035, drag: .003, vrot: rand(-.004, .004), life: rand(900, 1500), alpha: 1, fadeIn: .01, fadeOut: .5 }); }
      motes(stage, scene, c, quiet ? 6 : 16, V, pal2, 60, 1); glow(pal, 4, 800, .6);
      break;
  }
}

/** 카드 상자를 이 이펙트 네모의 좌표로(셰이더 P.xy) */
const inBox = (b: Box, size: number, z: number, w: number): readonly [number, number, number, number] => [b.width / size, b.height / size, z, w];
const AURA: Record<Element, number> = { fire: 0, liquid: 1, storm: 2, cut: 1, holy: 3, cosmos: 1, frost: 1, metal: 2, quake: 0, beast: 0, magic: 3, treasure: 3, shot: 0, shade: 1, firework: 3, moon: 1, poof: 1, wind: 1, snow: 1 };

/** 떠 있는 카드 뒤에서 타오르는 기운(카드 뒤 층) */
export function lookHover(under: Stage, style: StyleName, box: Box, delay: number, life: number) {
  const { el, pal, pal2 } = lookOf(style), c = { x: box.left + box.width / 2, y: box.top + box.height / 2 }, size = box.width * 2.1;
  if (el === 'holy' || el === 'treasure' || el === 'moon' || el === 'firework' || el === 'metal') under.spawn({ gl: 'rays', pal: pal2, ...c, size: box.width * 3.4, life, delay, p: [2, 2, .1, 0], alpha: .6, vrot: .00012, fadeIn: .25, fadeOut: .85 });
  else under.spawn({ gl: 'light', pal, ...c, size: box.width * 3, gh: 1.25, life, delay, alpha: .55, fadeIn: .25, fadeOut: .85 });
  if (el === 'frost' || el === 'snow') under.spawn({ gl: 'frost', pal, ...c, size, gh: 1.35, life: life / .68, delay, p: inBox(box, size, .22, 0), fadeIn: .1, fadeOut: .62 });
  else under.spawn({ gl: 'aura', pal, ...c, size, gh: 1.35, life, delay, p: inBox(box, size, .3, AURA[el]), fadeIn: .25, fadeOut: .8 });
}

/** 칸으로 힘이 모이는 순간(착지 ~ 쾅): 바닥 문양·빨려 드는 빛. 카드가 나타나기 전의 빈 칸을 채운다 */
export function lookCharge(stage: Stage, scene: Scene, style: StyleName, slot: Box, S: number) {
  const { el, pal, pal2 } = lookOf(style), V = slot.width, c = { x: slot.left + V / 2, y: slot.top + slot.height / 2 }, floor = { x: c.x, y: slot.top + slot.height * .95 };
  const rune = el === 'magic' || el === 'holy' || el === 'cosmos' || el === 'shade' || el === 'moon' || el === 'snow';
  if (rune) stage.spawn({ gl: el === 'cosmos' || el === 'shade' ? 'vortex' : 'rune', pal, ...floor, size: V * 1.4, size1: V * 2.9, flat: .4, vrot: .0012, life: S + 160, p: el === 'cosmos' || el === 'shade' ? [4, 2.2, .8, 1] : [6, 2, 28, 1], fadeIn: .2, fadeOut: .8, alpha: .9 });
  else stage.spawn({ gl: 'crack', pal, ...floor, size: V * 2.4, flat: .45, life: S * 1.6, delay: S * .15, p: [8, .6, .8, 0], fadeIn: .1, fadeOut: .7, alpha: .8 });
  stage.spawn({ gl: 'light', pal, ...c, size: V * 1.2, size1: V * 3.2, life: S + 60, alpha: 1, ease: 'in', fadeIn: .1, fadeOut: .92 });
  const n = scene.low ? 12 : 30;
  for (let i = 0; i < n; i++) { const a = rand(0, 6.283), r = V * rand(1.1, 1.8), life = rand(260, 420), t = Math.max(0, rand(.05, 1) * S - life); stage.spawn({ dot: 0, pal: i % 3 ? pal : pal2, x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, vx: -Math.cos(a) * r * .92 / life, vy: -Math.sin(a) * r * .92 / life, size: rand(9, 15), stretch: 2.6, life, delay: t, alpha: 1, fadeIn: .2, fadeOut: .85 }); }
}
/** 자리 잡은 카드: 모서리에 빛이 맺히고 결을 따라 빛이 훑는다 + 잠시 타오르는 테두리 */
export function lookSettled(stage: Stage, style: StyleName, slot: Box, S: number) {
  const { el, pal } = lookOf(style), c = { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 }, a = slot.width * 1.4, b = slot.width * 2.2;
  stage.spawn({ gl: 'cardlight', pal, ...c, size: a, gh: 1.35, life: 1050, delay: S, p: inBox(slot, a, 1, 0), fadeIn: .001, fadeOut: .8 });
  if (el === 'frost' || el === 'snow') stage.spawn({ gl: 'frost', pal, ...c, size: b, gh: 1.35, life: 1700, delay: S, p: inBox(slot, b, .2, 0), hole: { left: slot.left + 4, top: slot.top + 4, width: slot.width - 8, height: slot.height - 8 }, fadeIn: .02, fadeOut: .7 });
  else stage.spawn({ gl: 'aura', pal, ...c, size: b, gh: 1.35, life: 1300, delay: S, p: inBox(slot, b, .26, AURA[el]), hole: slot, fadeIn: .03, fadeOut: .35 });
}
/** 날아가는 힘: 머리가 하얗게 타고 꼬리가 흩어지는 덩어리 */
export function lookComet(stage: Stage, style: StyleName, A: P, B: P, ms: number, V: number, arc: number, delay = 0) {
  const { el, pal } = lookOf(style), ay = -8 * arc / (ms * ms), vy = (B.y - A.y - .5 * ay * ms * ms) / ms;
  stage.spawn({ gl: 'comet', pal, x: A.x, y: A.y, vx: (B.x - A.x) / ms, vy, ay, life: ms, delay, size: V * 1.9, gh: .5, follow: true, p: [el === 'liquid' || el === 'shade' ? 1.8 : 1, el === 'cut' || el === 'shot' ? .55 : .95, el === 'magic' || el === 'cosmos' ? 1 : 0, 0], fadeIn: .05, fadeOut: .97 });
}

/**
 * 일반 공격·효과 피해가 닿는 순간(모든 카드 공통). 예전의 납작한 별 모양·원 고리를 대신한다.
 * 데미지 색은 주황으로 고정(대표님 규칙). 약하면 작게 번쩍, 셀수록 불덩이·충격파·불티가 겹친다.
 */
export function combatImpact(x: number, y: number, travel: number, size: number, power: 1 | 2 | 3 | 4, low: boolean) {
  const stage = new Stage({ layer: 'hit', z: 226, box: { left: x, top: y, width: 1, height: 1 } });
  const c = { x, y };
  stage.spawn({ gl: 'flare', pal: 'ember', ...c, size: size * (.9 + power * .22), life: 170 + power * 40, fadeIn: .001, fadeOut: .7 });
  stage.spawn({ gl: 'burst', pal: 'ember', ...c, size: size * (.75 + power * .2), rot: travel, life: 300 + power * 90, p: [2, .5, 1.5, 0], fadeIn: .001, fadeOut: .7 });
  if (power >= 2) stage.spawn({ gl: 'ring', pal: 'gold', ...c, size: size * (1 + power * .3), life: 300 + power * 50, p: [.8, .8, 1, 0], fadeIn: .001, fadeOut: .7, alpha: .9 });
  if (power >= 3) { stage.spawn({ gl: 'light', pal: 'ember', ...c, size: size * 2.4, life: 520, alpha: .7, fadeIn: .01, fadeOut: .15 }); stage.spawn({ gl: 'burst', pal: 'ember', x, y: y - size * .08, size: size * 1.4, life: 720, delay: 40, p: [1, 1, .3, .9], fadeIn: .01, fadeOut: .7 }); }
  if (power >= 4) stage.spawn({ gl: 'ring', pal: 'ember', ...c, size: size * 2.8, life: 560, delay: 70, p: [1.1, 1.6, 0, 0], fadeIn: .001, fadeOut: .7 });
  const n = Math.round((8 + power * 9) * (low ? .45 : 1));
  for (let i = 0; i < n; i++) {
    // 맞은 방향으로 더 많이 튄다
    const a = Math.random() < .65 ? travel + rand(-.9, .9) : rand(0, 6.283), v = rand(.25, 1.1) * (.6 + power * .16) * size / 220;
    stage.spawn({ dot: 0, pal: i % 3 ? 'ember' : 'gold', x, y, size: rand(8, 13 + power * 2), vx: Math.cos(a) * v, vy: Math.sin(a) * v - .06, ay: .0014, drag: .003, stretch: 2.8, life: rand(260, 420 + power * 110), alpha: 1, fadeIn: .01, fadeOut: .5 });
  }
  stage.close();
  return () => stage.destroy();
}

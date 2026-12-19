import { groundCrack, radial } from './legends';
import { rand, type Scene, SFX, SYN, VENDOR } from './kit';
import type { SheetKey, Spec, Stage } from './vfx';

/**
 * 카드마다 다른 '쾅'·날아가는 것·떠 있을 때 상징 (2026-12-19 4차)
 * 대표님: "빛 이펙트를 똑같이 계속 써먹고 있다" → 같은 빛 덩어리(폭발 고리·연기 폭발·바람 터짐)를 색만 바꿔
 * 모든 카드에 깔던 것을 없애고, 카드마다 그 카드 상징 모양(초승달·발톱·톱니·트럼프·검·금화·거품·먹물·폭죽·
 * 별 계급장·발바닥·번개·해골·날개·후광 …)으로만 터지게 한다. 크기·겹 수는 그대로 크게.
 */
type P = { x: number; y: number };
/** P = 터지는 곳, V = 카드 한 장 너비, k = 크기 배율(1 = 보통, 등장 '쾅'은 1.3 안팎) */
export type HitFx = (stage: Stage, scene: Scene, P: P, V: number, k: number, quiet?: boolean) => void;
export type Style = {
  sheets: SheetKey[];
  hit: HitFx;
  /** 날아가는 것: 그림·크기(카드 너비 배율)·꼬리 그림·회전·플립북 재생 */
  proj: { sheet: SheetKey; size: number; trail: SheetKey; spin?: number; frame?: 'life' | number; trailSize?: number; arc?: number; alpha?: number };
  /** 떠 있을 때 카드 뒤에서 천천히 도는 상징 */
  sigil?: { sheet: SheetKey; size: number; alpha: number; vrot?: number; frame?: number; flat?: number; dy?: number };
  /** 화면 번쩍 색 */
  flash: string;
};

const n = (scene: Scene, hi: number, lo: number) => (scene.low ? lo : hi);
const burstSparks = (stage: Stage, scene: Scene, P: P, sheet: SheetKey, count: number, sp: number, extra: Partial<Spec> = {}) =>
  radial(stage, n(scene, count, Math.ceil(count / 2)), (a) => ({ sheet, x: P.x, y: P.y, size: rand(10, 16), vx: Math.cos(a) * rand(sp * .6, sp), vy: Math.sin(a) * rand(sp * .6, sp) - .08, ay: .0009, drag: .003, stretch: 2, life: rand(450, 750), alpha: 1, fadeIn: .01, fadeOut: .5, ...extra }));
const ring = (stage: Stage, sheet: SheetKey, P: P, V: number, k: number, a0: number, a1: number, life: number, alpha: number, extra: Partial<Spec> = {}) =>
  stage.spawn({ sheet, x: P.x, y: P.y, size: V * a0 * k, size1: V * a1 * k, life, alpha, frame: 'life', ...extra });
/** 베기 궤적 한 번(플립북). rot = 기울기 */
const swing = (stage: Stage, sheet: SheetKey, P: P, V: number, k: number, rot: number, delay = 0, alpha = 1, life = 300) =>
  stage.spawn({ sheet, x: P.x, y: P.y, size: V * 2.2 * k, rot, life, delay, alpha, frame: 'life', fadeIn: .01, fadeOut: .3 });
const flare = (stage: Stage, sheet: SheetKey, P: P, V: number, k: number, s0 = .6, s1 = 2.2, life = 260, alpha = 1, delay = 0) =>
  stage.spawn({ sheet, x: P.x, y: P.y, size: V * s0 * k, size1: V * s1 * k, rot: rand(0, 6.28), life, delay, alpha, fadeIn: .01, fadeOut: .45, ease: 'out' });
const dust = (stage: Stage, P: P, V: number, k: number, sheet: SheetKey = 'dust-ring') =>
  stage.spawn({ sheet, x: P.x, y: P.y + V * .55, size: V * 1.1 * k, size1: V * 2.4 * k, sy: .4, life: 700, alpha: .7, frame: 'life', ease: 'out' });
const sfx = (scene: Scene, quiet: boolean | undefined, url: string, vol: number, pitch?: number) => { if (!quiet) scene.sound(url, vol, 0, 7, pitch); };

const S0 = {
  /** 하녀 판도라: 초승달이 뒤에서 차오르고, 달빛 베기 두 줄 + 흰 깃털이 나선으로 흩어짐 */
  moon: {
    sheets: ['crescent-pale', 'swing-pale', 'feather-pale', 'twinkle-pale', 'ring-pale', 'smoke-violet'],
    flash: '240,236,226',
    proj: { sheet: 'crescent-pale', size: .42, trail: 'feather-pale', spin: .012, trailSize: .14 },
    sigil: { sheet: 'crescent-pale', size: 1.2, alpha: .32, vrot: .0002, dy: -.35 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'crescent-pale', x: P.x, y: P.y - V * .3 * k, size: V * .9 * k, size1: V * 1.7 * k, rot: -.4, vrot: .0012, life: 900, alpha: .7, fadeIn: .05, fadeOut: .55, ease: 'out' });
      swing(stage, 'swing-pale', P, V, k, -.6);
      swing(stage, 'swing-pale', P, V, k * .85, 2.4, 70, .9);
      radial(stage, n(scene, 16, 8), (a, i) => ({ sheet: 'feather-pale', frame: i % 4, x: P.x, y: P.y, size: V * rand(.14, .22) * k, vx: Math.cos(a + 1.2) * .32 * k, vy: Math.sin(a + 1.2) * .26 * k, ay: .00025, drag: .003, rot: a, vrot: rand(-.012, .012), life: rand(800, 1100), alpha: 1, fadeIn: .02, fadeOut: .6, ease: 'linear' }));
      for (let i = 0; i < 4; i++) flare(stage, 'twinkle-pale', { x: P.x + rand(-.7, .7) * V * k, y: P.y + rand(-.6, .3) * V * k }, V, k, .1, .5, 420, 1, i * 60);
      ring(stage, 'ring-pale', { x: P.x, y: P.y + V * .5 }, V, k, 1.1, 2.6, 560, .4, { sy: .34 });
      sfx(scene, quiet, VENDOR('kenney/interface/glass_001.wav'), 44, .8);
    },
  },
  /** 늑대인간: 달빛 아래 거대한 발톱 세 줄이 땅을 갈라 놓고, 포효 고리 두 겹 */
  wolf: {
    sheets: ['claw-ember', 'swing-pale', 'crescent-pale', 'ring-pale', 'rubble', 'shards-obsidian', 'thunder-ember', 'dust-ring'],
    flash: '236,230,214',
    proj: { sheet: 'swing-pale', size: .9, trail: 'spark-gold', frame: 'life', spin: .02 },
    sigil: { sheet: 'crescent-pale', size: 1.1, alpha: .3, vrot: -.0002, dy: -.4 },
    hit: (stage, scene, P, V, k, quiet) => {
      const L = V * 1.9 * k;
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'claw-ember', x: P.x + (i - 1) * V * .32 * k, y: P.y + (i - 1) * V * .05, size: L, sy: 1.4, rot: -.95, life: 360, delay: i * 40, alpha: 1, fadeIn: .02, fadeOut: .5 });
      for (let i = 0; i < 3; i++) groundCrack(stage, P.x + (i - 1) * V * .3 * k, P.y + V * .6, -.95 + Math.PI / 2 + rand(-.2, .2), V * 1.1 * k, 800, .5, 100);
      stage.spawn({ sheet: 'rubble', x: P.x, y: P.y + V * .35, size: V * 1.4 * k, size1: V * 1.9 * k, life: 620, alpha: 1, frame: 'life' });
      radial(stage, n(scene, 8, 4), (a) => ({ sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: P.x, y: P.y + V * .4, size: V * rand(.1, .18) * k, vx: Math.cos(a) * .45 * k, vy: -Math.abs(Math.sin(a)) * .5 - .25, ay: .0022, vrot: .015, life: 700, alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' }));
      for (let i = 0; i < 2; i++) ring(stage, 'ring-pale', { x: P.x, y: P.y - V * .2 }, V, k, 1.2 + i * .4, 3 + i * .6, 600, .35 - i * .1, { delay: 120 + i * 120 });
      sfx(scene, quiet, VENDOR('kenney/rpg/knife_slice.ogg'), 60, .8);
    },
  },
  /** 떼껄룩: 불붙은 발톱이 X자로 두 번 할퀴고, 옆으로 불꽃이 날림 */
  claw: {
    sheets: ['claw-ember', 'swing-ember', 'fire-ember', 'spark-ember', 'orb-ember', 'star-gold'],
    flash: '255,190,120',
    proj: { sheet: 'orb-ember', size: .5, trail: 'spark-ember', frame: 'life', spin: .01 },
    sigil: { sheet: 'swing-ember', size: 1.9, alpha: .4, vrot: .002, frame: 9 },
    hit: (stage, scene, P, V, k, quiet) => {
      const L = V * 1.6 * k;
      for (const [dir, t] of [[1, 0], [-1, 110]] as const) for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'claw-ember', x: P.x + (i - 1) * V * .22 * k, y: P.y + (i - 1) * V * .04, size: L, sy: 1.3, rot: dir * -.9, life: 320, delay: t + i * 35, alpha: 1, fadeIn: .02, fadeOut: .5 });
      swing(stage, 'swing-ember', P, V, k, .3, 0);
      swing(stage, 'swing-ember', P, V, k, 3.4, 110);
      for (const side of [-1, 1]) for (let i = 0; i < n(scene, 3, 2); i++) stage.spawn({ sheet: 'fire-ember', x: P.x + side * V * .3, y: P.y + rand(-.3, .3) * V, size: V * rand(.8, 1.1) * k, sx: -side, vx: side * .25, vy: -.05, life: 520, delay: i * 50, alpha: .9, frame: 'life', fadeIn: .02, fadeOut: .5 });
      burstSparks(stage, scene, P, 'spark-ember', 18, .8 * k);
      sfx(scene, quiet, VENDOR('kenney/rpg/knife_slice.ogg'), 58, 1.1);
    },
  },
  /** 떼껄룩(에스페란사): 네온 발톱 X + 화면이 지직거리듯 가로 줄이 번쩍 */
  clawNeon: {
    sheets: ['claw-neon', 'swing-neon', 'flare-cyan', 'flare-neon', 'spark-neon', 'twinkle-neon', 'pillar-gold'],
    flash: '255,170,230',
    proj: { sheet: 'twinkle-neon', size: .7, trail: 'spark-neon', spin: .03 },
    sigil: { sheet: 'swing-neon', size: 1.9, alpha: .45, vrot: -.002, frame: 9 },
    hit: (stage, scene, P, V, k, quiet) => {
      const L = V * 1.6 * k;
      for (const [dir, t] of [[1, 0], [-1, 100]] as const) for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'claw-neon', x: P.x + (i - 1) * V * .22 * k, y: P.y, size: L, sy: 1.3, rot: dir * -.9, life: 300, delay: t + i * 30, alpha: 1, fadeIn: .02, fadeOut: .5 });
      swing(stage, 'swing-neon', P, V, k, -.4);
      flare(stage, 'flare-neon', P, V, k, .5, 2.4, 260);
      // 지직: 가로 빛줄이 위아래로 몇 번
      for (let i = 0; i < n(scene, 6, 3); i++) stage.spawn({ sheet: i % 2 ? 'flare-cyan' : 'flare-neon', x: P.x + rand(-.3, .3) * V, y: P.y + rand(-.8, .8) * V * k, size: V * .4, sx: 6 * k, sy: .08, life: 90, delay: 60 + i * 45, alpha: .9, fadeIn: .01, fadeOut: .5 });
      burstSparks(stage, scene, P, 'spark-neon', 16, .8 * k);
      for (let i = 0; i < 3; i++) flare(stage, 'twinkle-neon', { x: P.x + rand(-.6, .6) * V * k, y: P.y + rand(-.6, .6) * V * k }, V, k, .1, .55, 380, 1, 120 + i * 50);
      sfx(scene, quiet, VENDOR('kenney/scifi/force_field_000.ogg'), 46, 1.4);
    },
  },
  /** RM우디르·하늘을 떨구는 자: 땅이 갈라지고 돌무더기, 포효가 공기를 찢는 집중선 */
  roar: {
    sheets: ['rubble', 'thunder-ember', 'ring-pale', 'speedlines', 'dust-pale', 'shards-obsidian', 'flare-gold'],
    flash: '255,236,200',
    proj: { sheet: 'shards-obsidian', size: .32, trail: 'spark-gold', spin: .02, frame: 1 },
    sigil: { sheet: 'speedlines', size: 2.4, alpha: .18, vrot: .0006 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'speedlines', x: P.x, y: P.y, size: V * 2.6 * k, size1: V * 3.6 * k, rot: rand(0, 6.28), life: 420, alpha: .55, fadeIn: .01, fadeOut: .5 });
      for (let i = 0; i < n(scene, 7, 4); i++) groundCrack(stage, P.x, P.y + V * .6, rand(0, Math.PI * 2), V * rand(.9, 1.5) * k, 800, .55, 0, .8);
      stage.spawn({ sheet: 'rubble', x: P.x, y: P.y + V * .35, size: V * 1.5 * k, size1: V * 2 * k, life: 640, alpha: 1, frame: 'life' });
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * 1.3 * k, size1: V * 3 * k, sy: .42, life: 800, alpha: .65, frame: 'life', ease: 'out' });
      for (let i = 0; i < 2; i++) ring(stage, 'ring-pale', { x: P.x, y: P.y - V * .2 }, V, k, 1.3 + i * .4, 3.2 + i * .6, 520, .2 - i * .06, { delay: 60 + i * 120 });
      flare(stage, 'flare-gold', { x: P.x, y: P.y + V * .4 }, V, k, .6, 2.4, 260);
      radial(stage, n(scene, 9, 5), (a) => ({ sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: P.x, y: P.y + V * .4, size: V * rand(.12, .22) * k, vx: Math.cos(a) * rand(.3, .6) * k, vy: -Math.abs(Math.sin(a)) * .5 - .3, ay: .0024, vrot: rand(-.02, .02), rot: rand(0, 6.28), life: rand(620, 850), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' }));
      sfx(scene, quiet, VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 66, .8);
    },
  },
  /** 하늘을 떨구는 자: 하늘에서 번개가 내리꽂히고 땅이 갈라짐 */
  bolt: {
    sheets: ['bolt-pale', 'flare-pale', 'rubble', 'thunder-ember', 'dust-pale', 'shards-obsidian', 'ring-pale'],
    flash: '230,236,255',
    proj: { sheet: 'shards-obsidian', size: .3, trail: 'spark-steel', spin: .02, frame: 2 },
    sigil: { sheet: 'bolt-pale', size: .5, alpha: .25, dy: -.2 },
    hit: (stage, scene, P, V, k, quiet) => {
      const len = V * 3.6 * k;
      for (let i = 0; i < 2; i++) stage.spawn({ sheet: 'bolt-pale', x: P.x + (i ? 1 : -1) * V * .08, y: P.y - len / 2 + V * .3, size: V * .5 * k, sy: len / (V * .5 * k * 4), sx: i ? -1 : 1, life: 200, delay: i * 50, alpha: 1, fadeIn: .01, fadeOut: .5 });
      flare(stage, 'flare-pale', { x: P.x, y: P.y + V * .3 }, V, k, .8, 2.8, 300);
      for (let i = 0; i < n(scene, 6, 3); i++) groundCrack(stage, P.x, P.y + V * .6, rand(0, Math.PI * 2), V * rand(.8, 1.3) * k, 700, .5, 40, .7);
      stage.spawn({ sheet: 'rubble', x: P.x, y: P.y + V * .35, size: V * 1.4 * k, size1: V * 1.9 * k, life: 600, alpha: 1, frame: 'life' });
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * 1.2 * k, size1: V * 2.8 * k, sy: .42, life: 760, alpha: .6, frame: 'life', ease: 'out' });
      burstSparks(stage, scene, P, 'spark-steel', 14, .7 * k);
      sfx(scene, quiet, VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 56, .7);
    },
  },
  /** 디 오리진: 톱니바퀴들이 돌며 튕겨 나가고, 전기 줄기가 파박 */
  gear: {
    sheets: ['gear-steel', 'thunder-steel', 'ring-steel', 'spark-steel', 'flare-cyan', 'shards-obsidian'],
    flash: '200,236,244',
    proj: { sheet: 'gear-steel', size: .32, trail: 'spark-steel', spin: .03 },
    sigil: { sheet: 'gear-steel', size: 1.3, alpha: .35, vrot: .0012 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'gear-steel', x: P.x, y: P.y, size: V * 1.1 * k, size1: V * 1.7 * k, vrot: .012, life: 520, alpha: .5, fadeIn: .02, fadeOut: .5, ease: 'out' });
      radial(stage, n(scene, 7, 4), (a) => ({ sheet: 'gear-steel', x: P.x, y: P.y, size: V * rand(.16, .28) * k, vx: Math.cos(a) * rand(.35, .6) * k, vy: Math.sin(a) * rand(.35, .6) * k - .15, ay: .0016, vrot: rand(-.03, .03), life: rand(650, 900), alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' }));
      for (let i = 0; i < n(scene, 5, 3); i++) { const a = rand(0, 6.28), L = V * rand(.7, 1.1) * k; stage.spawn({ sheet: 'thunder-steel', x: P.x + Math.cos(a) * L / 2, y: P.y + Math.sin(a) * L / 2, size: V * .22, sy: L / (V * .22 * 8), rot: a + Math.PI / 2, life: 140, delay: i * 40, alpha: 1, fadeIn: .01, fadeOut: .4 }); }
      ring(stage, 'ring-steel', P, V, k, 1.2, 2.6, 520, .8);
      flare(stage, 'flare-cyan', P, V, k, .4, 1.8, 220, .9);
      burstSparks(stage, scene, P, 'spark-steel', 18, .8 * k);
      sfx(scene, quiet, VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 56);
    },
  },
  /** 로지양: 트럼프 카드가 부채처럼 촤르르 터져 나감 */
  cards: {
    sheets: ['card-gold', 'twinkle-gold', 'star-gold', 'swirl-gold'],
    flash: '255,236,190',
    proj: { sheet: 'card-gold', size: .34, trail: 'twinkle-gold', spin: .03, frame: 0, trailSize: .16 },
    sigil: { sheet: 'swirl-gold', size: 1.7, alpha: .35, vrot: .003 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'swirl-gold', x: P.x, y: P.y, size: V * .8 * k, size1: V * 2.2 * k, vrot: .02, life: 520, alpha: .8, fadeIn: .02, fadeOut: .5, ease: 'out' });
      radial(stage, n(scene, 14, 7), (a, i) => ({ sheet: 'card-gold', frame: i % 5, x: P.x, y: P.y, size: V * rand(.3, .42) * k, vx: Math.cos(a) * rand(.35, .6) * k, vy: Math.sin(a) * rand(.35, .6) * k - .12, ay: .0012, drag: .002, rot: a, vrot: rand(-.02, .02), life: rand(800, 1000), alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
      for (let i = 0; i < 5; i++) flare(stage, 'twinkle-gold', { x: P.x + rand(-.8, .8) * V * k, y: P.y + rand(-.7, .5) * V * k }, V, k, .12, .6, 420, 1, i * 50);
      sfx(scene, quiet, SFX('card-draw.wav'), 54, 1.2);
    },
  },
  /** 리온: 금빛 장검이 꽂히듯 번쩍, X자 검격 두 줄 */
  sword: {
    sheets: ['sword-gold', 'swing-gold', 'flare-gold', 'pillar-gold', 'spark-gold'],
    flash: '255,240,210',
    proj: { sheet: 'sword-gold', size: .9, trail: 'spark-gold' },
    sigil: { sheet: 'sword-gold', size: 1.8, alpha: .28, dy: 0 },
    hit: (stage, scene, P, V, k, quiet) => {
      swing(stage, 'swing-gold', P, V, k * 1.35, -.8);
      swing(stage, 'swing-gold', P, V, k * 1.35, 2.3, 90);
      // 장검이 위에서 내리꽂힘
      stage.spawn({ sheet: 'sword-gold', x: P.x, y: P.y - V * 1.3 * k, size: V * 2.6 * k, sy: 1, rot: Math.PI / 2, vy: V * 1.1 * k / 110, life: 110, alpha: 1, fadeIn: .05, fadeOut: 1, ease: 'linear' });
      stage.spawn({ sheet: 'sword-gold', x: P.x, y: P.y - V * .2 * k, size: V * 2.6 * k, rot: Math.PI / 2, life: 700, delay: 110, alpha: 1, fadeIn: .01, fadeOut: .5 });
      flare(stage, 'flare-gold', { x: P.x, y: P.y + V * .5 * k }, V, k, .8, 2.6, 300, 1, 110);
      stage.spawn({ sheet: 'pillar-gold', x: P.x, y: P.y - V * .6, size: V * .5 * k, sy: V * 3 * k / (V * .5 * k * 4), life: 260, delay: 110, alpha: .9, fadeIn: .01, fadeOut: .5 });
      burstSparks(stage, scene, { x: P.x, y: P.y + V * .4 }, 'spark-gold', 16, .7 * k);
      sfx(scene, quiet, VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 58, .7);
    },
  },
  /** 브리간다: 금화가 분수처럼 촤르르 */
  coins: {
    sheets: ['coin-gold', 'flare-gold', 'twinkle-gold', 'foam-gold'],
    flash: '255,230,170',
    proj: { sheet: 'coin-gold', size: .3, trail: 'twinkle-gold', frame: 'life', trailSize: .12 },
    sigil: { sheet: 'coin-gold', size: .9, alpha: .3, frame: 0 },
    hit: (stage, scene, P, V, k, quiet) => {
      flare(stage, 'flare-gold', P, V, k, .5, 2, 260);
      stage.spawn({ sheet: 'foam-gold', frame: 1, x: P.x, y: P.y, size: V * 1.6 * k, life: 420, alpha: .7, fadeIn: .02, fadeOut: .6 });
      for (let i = 0; i < n(scene, 24, 12); i++) {
        const a = -Math.PI / 2 + rand(-1.1, 1.1), sp = rand(.4, .85) * k;
        stage.spawn({ sheet: 'coin-gold', frame: 'life', x: P.x, y: P.y, size: V * rand(.16, .24) * k, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: .0024, life: rand(800, 1100), delay: rand(0, 120), alpha: 1, fadeIn: .02, fadeOut: .8, ease: 'linear' });
      }
      for (let i = 0; i < 4; i++) flare(stage, 'twinkle-gold', { x: P.x + rand(-.8, .8) * V * k, y: P.y - rand(.2, 1) * V * k }, V, k, .1, .5, 400, 1, 100 + i * 60);
      sfx(scene, quiet, VENDOR('kenney/rpg/handle_coins.ogg'), 64);
    },
  },
  /** 무지개 구슬마스터: 여섯 색 구슬이 돌다가 한꺼번에 깨지며 무지개 불티 */
  orbs: {
    sheets: ['glow-ember', 'glow-gold', 'glow-green', 'glow-cyan', 'glow-neon', 'glow-mint', 'spark-rainbow', 'circle-gold', 'flare-gold'],
    flash: '255,240,210',
    proj: { sheet: 'glow-neon', size: .55, trail: 'spark-rainbow' },
    sigil: { sheet: 'circle-gold', size: 1.8, alpha: .4, vrot: .0015, flat: .5, dy: .45 },
    hit: (stage, scene, P, V, k, quiet) => {
      const cols: SheetKey[] = ['glow-ember', 'glow-gold', 'glow-green', 'glow-cyan', 'glow-neon', 'glow-mint'];
      cols.forEach((sheet, i) => {
        const a = (i / 6) * Math.PI * 2, r = V * .7 * k;
        stage.spawn({ sheet, x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r * .7, size: V * .5 * k, size1: V * .9 * k, life: 360, alpha: 1, fadeIn: .01, fadeOut: .5 });
        radial(stage, n(scene, 6, 3), (b) => ({ sheet: 'spark-rainbow', frame: i, x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r * .7, size: rand(11, 16), vx: Math.cos(b) * .5 * k, vy: Math.sin(b) * .5 * k, ay: .0008, drag: .003, stretch: 1.8, life: rand(500, 750), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      });
      stage.spawn({ sheet: 'circle-gold', x: P.x, y: P.y, size: V * 1.2 * k, size1: V * 2.2 * k, vrot: .004, life: 700, alpha: .8, fadeIn: .01, fadeOut: .5 });
      flare(stage, 'flare-gold', P, V, k, .5, 2, 240);
      sfx(scene, quiet, VENDOR('kenney/interface/glass_001.wav'), 50, 1.3);
    },
  },
  /** 소버린: '탕' 총구 섬광 + 화약 연기 고리 + 튀는 탄피 불티 */
  gun: {
    sheets: ['flare-pale', 'flare-gold', 'smoke-char', 'dust-pale', 'spark-gold', 'pillar-gold'],
    flash: '255,240,210',
    proj: { sheet: 'pillar-gold', size: .16, trail: 'smoke-char', arc: 0, trailSize: .4 },
    sigil: { sheet: 'flare-gold', size: .9, alpha: .18, vrot: .001 },
    hit: (stage, scene, P, V, k, quiet) => {
      flare(stage, 'flare-pale', P, V, k, .6, 2.6, 160);
      flare(stage, 'flare-gold', P, V, k, .4, 1.6, 240, 1, 30);
      radial(stage, n(scene, 10, 6), (a) => ({ sheet: 'smoke-char', x: P.x + Math.cos(a) * V * .3, y: P.y + Math.sin(a) * V * .2, size: V * .5 * k, size1: V * 1.1 * k, vx: Math.cos(a) * .18 * k, vy: Math.sin(a) * .12 * k - .02, drag: .004, rot: rand(0, 6.28), life: 1000, alpha: .7, fadeIn: .02, fadeOut: .5, ease: 'linear' }));
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y, size: V * .9 * k, size1: V * 2.4 * k, life: 640, alpha: .5, frame: 'life', ease: 'out' });
      burstSparks(stage, scene, P, 'spark-gold', 14, .9 * k, { ay: .002 });
      sfx(scene, quiet, SFX('combat-hit-6-9.wav'), 66);
    },
  },
  /** 위마리: 금빛 술 거품이 '촥' 튀고 방울이 보글보글 솟음 */
  foam: {
    sheets: ['foam-gold', 'bubble-gold', 'twinkle-gold', 'flare-gold'],
    flash: '255,236,190',
    proj: { sheet: 'bubble-gold', size: .36, trail: 'bubble-gold', trailSize: .1 },
    sigil: { sheet: 'bubble-gold', size: .5, alpha: .3, dy: -.3 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < 4; i++) stage.spawn({ sheet: 'foam-gold', frame: i, x: P.x + (i - 1.5) * V * .32 * k, y: P.y + rand(-.1, .3) * V, size: V * rand(1.4, 1.8) * k, rot: rand(-.5, .5), life: 620, delay: i * 35, alpha: .9, fadeIn: .02, fadeOut: .6 });
      flare(stage, 'flare-gold', P, V, k, .5, 2, 240);
      for (let i = 0; i < n(scene, 32, 14); i++) stage.spawn({ sheet: 'bubble-gold', x: P.x + rand(-.9, .9) * V * k, y: P.y + rand(-.1, .5) * V, size: V * rand(.1, .24) * k, vy: -rand(.12, .3), vx: rand(-.06, .06), life: rand(700, 1100), delay: rand(0, 200), alpha: 1, fadeIn: .05, fadeOut: .5 });
      for (let i = 0; i < 3; i++) flare(stage, 'twinkle-gold', { x: P.x + rand(-.6, .6) * V * k, y: P.y - rand(.2, .8) * V * k }, V, k, .1, .5, 380, 1, 120 + i * 70);
      sfx(scene, quiet, VENDOR('kenney/interface/glass_001.wav'), 48);
    },
  },
  /** 조킹루이지: 보랏빛 구슬이 펑 하며 트럼프가 쏟아짐 */
  joker: {
    sheets: ['orb-violet', 'puff-violet', 'card-gold', 'spark-rainbow', 'circle-violet'],
    flash: '230,200,255',
    proj: { sheet: 'card-gold', size: .34, trail: 'spark-rainbow', spin: .035, frame: 2 },
    sigil: { sheet: 'circle-violet', size: 1.7, alpha: .45, vrot: -.0015, flat: .5, dy: .45 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'puff-violet', x: P.x, y: P.y, size: V * 1.4 * k, size1: V * 2.4 * k, life: 640, alpha: 1, frame: 'life', ease: 'out' });
      stage.spawn({ sheet: 'orb-violet', x: P.x, y: P.y, size: V * 1.1 * k, size1: V * .3, life: 220, alpha: 1, frame: 'life', fadeIn: .01, fadeOut: .5, ease: 'in' });
      radial(stage, n(scene, 10, 5), (a, i) => ({ sheet: 'card-gold', frame: (i % 4) + 1, x: P.x, y: P.y, size: V * rand(.28, .36) * k, vx: Math.cos(a) * .5 * k, vy: Math.sin(a) * .5 * k - .1, ay: .0012, rot: a, vrot: rand(-.03, .03), life: 900, alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
      burstSparks(stage, scene, P, 'spark-rainbow', 14, .7 * k, { frame: Math.floor(rand(0, 6)) });
      sfx(scene, quiet, VENDOR('kenney/scifi/force_field_000.ogg'), 44, 1.6);
    },
  },
  /** 조킹루이지(마피아): 검은 먹물이 바닥에 '탁' 번지고, 금빛 테가 한 번 반짝 */
  ink: {
    sheets: ['ink-splat', 'smoke-ink', 'ring-pale', 'twinkle-gold', 'flare-gold', 'spark-gold', 'swing-pale'],
    flash: '255,236,200',
    proj: { sheet: 'smoke-ink', size: .5, trail: 'smoke-ink', trailSize: .3 },
    sigil: { sheet: 'ink-splat', size: 1.6, alpha: .5, frame: 0, flat: .5, dy: .45 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < 2; i++) stage.spawn({ sheet: 'ink-splat', frame: i * 2, x: P.x, y: P.y + V * .2, size: V * .8 * k, size1: V * (2.8 - i * .5) * k, rot: rand(0, 6.28), life: 1000, delay: i * 60, alpha: 1, fadeIn: .01, fadeOut: .55, ease: 'out' });
      radial(stage, n(scene, 8, 4), (a) => ({ sheet: 'smoke-ink', x: P.x, y: P.y, size: V * .5 * k, size1: V * 1.1 * k, vx: Math.cos(a) * .2 * k, vy: Math.sin(a) * .14 * k, drag: .004, rot: rand(0, 6.28), life: 900, alpha: .9, fadeIn: .02, fadeOut: .5, ease: 'linear' }));
      ring(stage, 'ring-pale', P, V, k, 1.2, 2.2, 460, .35);
      flare(stage, 'flare-gold', { x: P.x + V * .2 * k, y: P.y - V * .3 * k }, V, k, .4, 2, 300, 1, 160);
      burstSparks(stage, scene, P, 'spark-gold', 16, .75 * k);
      swing(stage, 'swing-pale', P, V, k * 1.1, .5, 40, .7);
      flare(stage, 'twinkle-gold', { x: P.x + V * .2 * k, y: P.y - V * .3 * k }, V, k, .2, .8, 420, 1, 160);
      sfx(scene, quiet, VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 60);
    },
  },
  /** 퀘스쳔·나토마토 폭죽: 하늘에서 여러 색 폭죽이 팡팡 */
  firework: {
    sheets: ['flare-neon', 'flare-gold', 'flare-cyan', 'spark-rainbow', 'twinkle-gold'],
    flash: '240,220,255',
    proj: { sheet: 'flare-neon', size: .4, trail: 'spark-rainbow', spin: .02 },
    sigil: { sheet: 'twinkle-neon', size: .7, alpha: .5, vrot: .002, dy: -.4 },
    hit: (stage, scene, P, V, k, quiet) => {
      const cols: SheetKey[] = ['flare-neon', 'flare-gold', 'flare-cyan'];
      for (let j = 0; j < 3; j++) {
        const Q = { x: P.x + (j - 1) * V * .55 * k, y: P.y - V * rand(.1, .5) * k }, t = j * 110;
        flare(stage, cols[j], Q, V, k, .3, 1.6, 260, 1, t);
        for (let i = 0; i < n(scene, 14, 7); i++) { const a = (i / 14) * Math.PI * 2; stage.spawn({ sheet: 'spark-rainbow', frame: (i + j * 2) % 6, x: Q.x, y: Q.y, size: rand(11, 15), vx: Math.cos(a) * .42 * k, vy: Math.sin(a) * .42 * k, ay: .0008, drag: .003, stretch: 1.5, life: rand(600, 850), delay: t, alpha: 1, fadeIn: .01, fadeOut: .5 }); }
        scene.later(() => sfx(scene, quiet, VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 34, 1.7), t);
      }
    },
  },
  /** 피 스타 세븐: 커다란 별 계급장이 '쾅' 찍히고, 작은 별 일곱 개가 둘러 퍼짐 */
  star: {
    sheets: ['star-gold', 'flare-gold', 'twinkle-gold', 'halo-rays-gold'],
    flash: '255,236,190',
    proj: { sheet: 'star-gold', size: .4, trail: 'twinkle-gold', spin: .02, trailSize: .14 },
    sigil: { sheet: 'star-gold', size: 1.1, alpha: .35, vrot: .0008 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'star-gold', x: P.x, y: P.y, size: V * 2.4 * k, size1: V * 1.1 * k, life: 160, alpha: 1, fadeIn: .2, fadeOut: 1, ease: 'out' });
      stage.spawn({ sheet: 'star-gold', x: P.x, y: P.y, size: V * 1.1 * k, size1: V * 1.3 * k, life: 600, delay: 150, alpha: 1, fadeIn: .01, fadeOut: .5 });
      stage.spawn({ sheet: 'halo-rays-gold', x: P.x, y: P.y, size: V * 1 * k, size1: V * 2.6 * k, vrot: .003, life: 560, delay: 150, alpha: .8, fadeIn: .01, fadeOut: .5, ease: 'out' });
      flare(stage, 'flare-gold', P, V, k, .5, 2.2, 260, 1, 150);
      for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i / 7) * Math.PI * 2; stage.spawn({ sheet: 'star-gold', x: P.x, y: P.y, size: V * .26 * k, vx: Math.cos(a) * .35 * k, vy: Math.sin(a) * .35 * k, drag: .005, vrot: .02, life: 760, delay: 150, alpha: 1, fadeIn: .01, fadeOut: .5 }); }
      sfx(scene, quiet, SYN('crowd-stomp-clap.mp3'), 40);
    },
  },
  /** 헬퍼: 민트빛 발바닥 도장이 콩콩 찍히고 방울이 퐁퐁 */
  paw: {
    sheets: ['paw-mint', 'bubble-mint', 'twinkle-mint', 'flare-mint'],
    flash: '210,255,236',
    proj: { sheet: 'paw-mint', size: .3, trail: 'bubble-mint', spin: .01, trailSize: .1 },
    sigil: { sheet: 'paw-mint', size: .7, alpha: .3, vrot: .0006 },
    hit: (stage, scene, P, V, k, quiet) => {
      flare(stage, 'flare-mint', P, V, k, .4, 1.8, 240);
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * .55, r = V * .65 * k; stage.spawn({ sheet: 'paw-mint', x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r * .8, size: V * .5 * k, size1: V * .32 * k, rot: a + Math.PI / 2, life: 560, delay: i * 55, alpha: 1, fadeIn: .02, fadeOut: .5, ease: 'out' }); }
      stage.spawn({ sheet: 'paw-mint', x: P.x, y: P.y, size: V * 1.2 * k, size1: V * .8 * k, life: 500, alpha: .9, fadeIn: .01, fadeOut: .5, ease: 'out' });
      for (let i = 0; i < n(scene, 14, 7); i++) stage.spawn({ sheet: 'bubble-mint', x: P.x + rand(-.7, .7) * V * k, y: P.y + rand(-.3, .4) * V, size: V * rand(.07, .15) * k, vy: -rand(.08, .2), life: rand(600, 900), delay: rand(0, 200), alpha: 1, fadeIn: .05, fadeOut: .5 });
      for (let i = 0; i < 3; i++) flare(stage, 'twinkle-mint', { x: P.x + rand(-.6, .6) * V * k, y: P.y - rand(.2, .8) * V * k }, V, k, .1, .5, 380, 1, 100 + i * 70);
      sfx(scene, quiet, VENDOR('kenney/interface/bong_001.wav'), 46, 1.2);
    },
  },
  /** 나토마토(에스페란사): 루차도르 내려찍기 — 집중선 + 별 폭죽 + 링 바닥 먼지 */
  lucha: {
    sheets: ['speedlines', 'star-gold', 'flare-gold', 'spark-rainbow', 'dust-pale', 'twinkle-gold'],
    flash: '255,236,190',
    proj: { sheet: 'star-gold', size: .38, trail: 'spark-rainbow', spin: .03 },
    sigil: { sheet: 'speedlines', size: 2.2, alpha: .16, vrot: -.0006 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'speedlines', x: P.x, y: P.y, size: V * 2.6 * k, size1: V * 3.8 * k, life: 420, alpha: .6, fadeIn: .01, fadeOut: .5 });
      flare(stage, 'flare-gold', P, V, k, .6, 2.6, 280);
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * 1.2 * k, size1: V * 3 * k, sy: .4, life: 760, alpha: .6, frame: 'life', ease: 'out' });
      radial(stage, n(scene, 10, 5), (a) => ({ sheet: 'star-gold', x: P.x, y: P.y, size: V * rand(.14, .22) * k, vx: Math.cos(a) * .45 * k, vy: Math.sin(a) * .45 * k - .1, ay: .0008, drag: .003, vrot: .02, life: rand(650, 900), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      burstSparks(stage, scene, P, 'spark-rainbow', 16, .8 * k, { frame: Math.floor(rand(0, 6)) });
      sfx(scene, quiet, VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 66);
    },
  },
  /** 좀비 구슬마스터: 독안개 속에서 해골이 '훅' 떠오름 */
  toxic: {
    sheets: ['skull-green', 'smoke-green', 'flare-green', 'spark-green', 'swirl-green'],
    flash: '210,250,190',
    proj: { sheet: 'skull-green', size: .34, trail: 'smoke-green', trailSize: .3 },
    sigil: { sheet: 'skull-green', size: .8, alpha: .3, dy: -.3 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'skull-green', x: P.x, y: P.y, size: V * .6 * k, size1: V * 1.4 * k, vy: -.08, life: 700, alpha: 1, fadeIn: .05, fadeOut: .55, ease: 'out' });
      radial(stage, n(scene, 9, 5), (a) => ({ sheet: 'smoke-green', x: P.x, y: P.y, size: V * .5 * k, size1: V * 1.2 * k, vx: Math.cos(a) * .22 * k, vy: Math.sin(a) * .15 * k - .04, drag: .004, rot: rand(0, 6.28), life: 950, alpha: .75, fadeIn: .02, fadeOut: .5, ease: 'linear' }));
      stage.spawn({ sheet: 'swirl-green', x: P.x, y: P.y, size: V * .6 * k, size1: V * 2 * k, vrot: -.015, life: 560, alpha: .8, fadeIn: .02, fadeOut: .5, ease: 'out' });
      flare(stage, 'flare-green', P, V, k, .4, 1.8, 240, .9);
      burstSparks(stage, scene, P, 'spark-green', 14, .6 * k, { ay: -.0004 });
      sfx(scene, quiet, SYN('crowd-murmur.wav'), 30, .6);
    },
  },
  /** 오메가 좀비: 연둣빛 영혼 소용돌이 + 해골 셋이 솟아오름 */
  souls: {
    sheets: ['swirl-green', 'skull-green', 'circle-green', 'rubble', 'spark-green', 'flare-green'],
    flash: '210,250,190',
    proj: { sheet: 'swirl-green', size: .45, trail: 'spark-green', spin: .03 },
    sigil: { sheet: 'swirl-green', size: 1.6, alpha: .4, vrot: -.003 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'swirl-green', x: P.x, y: P.y, size: V * 2.4 * k, size1: V * .8 * k, vrot: .02, life: 460, alpha: .9, fadeIn: .02, fadeOut: .5, ease: 'in' });
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'skull-green', x: P.x + (i - 1) * V * .45 * k, y: P.y + V * .2, size: V * .4 * k, size1: V * .7 * k, vy: -.16, life: 800, delay: 120 + i * 80, alpha: 1, fadeIn: .1, fadeOut: .5 });
      stage.spawn({ sheet: 'circle-green', x: P.x, y: P.y + V * .5, size: V * 1.2 * k, size1: V * 2.6 * k, flat: .34, vrot: .004, life: 800, alpha: .85, fadeIn: .02, fadeOut: .55, ease: 'out' });
      stage.spawn({ sheet: 'rubble', x: P.x, y: P.y + V * .35, size: V * 1.3 * k, size1: V * 1.7 * k, life: 560, alpha: .9, frame: 'life' });
      flare(stage, 'flare-green', P, V, k, .5, 2.2, 260, .9, 100);
      burstSparks(stage, scene, P, 'spark-green', 16, .7 * k);
      sfx(scene, quiet, SFX('summon-bass-heavy.wav'), 56, .8);
    },
  },
  /** 판도라(폭주): 검붉은 가시가 사방으로 찌르고, 피안개가 확 번짐 */
  blood: {
    sheets: ['spike-blood', 'blast-blood', 'plume-blood', 'ring-blood', 'flare-crimson', 'spark-crimson', 'swirl-crimson'],
    flash: '255,200,190',
    proj: { sheet: 'spike-blood', size: .5, trail: 'spark-crimson', spin: .04 },
    sigil: { sheet: 'swirl-crimson', size: 1.6, alpha: .45, vrot: .003 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'spike-blood', x: P.x, y: P.y, size: V * .8 * k, size1: V * 2.6 * k, rot: rand(0, 6.28), life: 320, alpha: 1, fadeIn: .01, fadeOut: .5, ease: 'out' });
      stage.spawn({ sheet: 'blast-blood', x: P.x, y: P.y, size: V * 1.5 * k, size1: V * 2.3 * k, life: 640, alpha: .8, frame: 'life' });
      stage.spawn({ sheet: 'plume-blood', x: P.x, y: P.y + V * .5, size: V * 1.2 * k, size1: V * 2.8 * k, sy: .42, life: 800, alpha: .8, frame: 'life', ease: 'out' });
      stage.spawn({ sheet: 'swirl-crimson', x: P.x, y: P.y, size: V * .6 * k, size1: V * 2.2 * k, vrot: .02, life: 520, alpha: .8, fadeIn: .01, fadeOut: .5, ease: 'out' });
      flare(stage, 'flare-crimson', P, V, k, .5, 2.2, 240);
      burstSparks(stage, scene, P, 'spark-crimson', 18, .85 * k);
      sfx(scene, quiet, SFX('heartbeat.wav'), 64, .8);
    },
  },
  /** 벨모르트(강림): 검은 날개짓 — 깃털 폭풍 + 붉은 번개 */
  wings: {
    sheets: ['feather-dark', 'ring-blood', 'thunder-blood', 'flare-crimson', 'smoke-blood', 'spark-crimson', 'swirl-crimson'],
    flash: '255,200,190',
    proj: { sheet: 'feather-dark', size: .32, trail: 'spark-crimson', spin: .02, frame: 1 },
    sigil: { sheet: 'feather-dark', size: 1, alpha: .45, frame: 0, dy: -.2 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'swirl-crimson', x: P.x, y: P.y, size: V * .8 * k, size1: V * 2.6 * k, vrot: -.02, life: 600, alpha: .9, fadeIn: .01, fadeOut: .5, ease: 'out' });
      radial(stage, n(scene, 28, 14), (a) => ({ sheet: 'feather-dark', frame: Math.floor(rand(0, 4)), x: P.x, y: P.y, size: V * rand(.3, .46) * k, vx: Math.cos(a) * rand(.4, .8) * k, vy: Math.sin(a) * .4 * k - .05, ay: .0004, drag: .004, rot: a, vrot: rand(-.02, .02), life: rand(800, 1100), alpha: 1, fadeIn: .01, fadeOut: .55, ease: 'linear' }));
      for (let i = 0; i < n(scene, 4, 2); i++) { const a = rand(0, 6.28), L = V * rand(1.1, 1.7) * k; stage.spawn({ sheet: 'thunder-blood', x: P.x + Math.cos(a) * L / 2, y: P.y + Math.sin(a) * L / 2, size: V * .34, sy: L / (V * .26 * 8), rot: a + Math.PI / 2, life: 160, delay: i * 50, alpha: 1, fadeIn: .01, fadeOut: .4 }); }
      ring(stage, 'ring-blood', { x: P.x, y: P.y + V * .5 }, V, k, 1.3, 3, 620, .75, { sy: .36 });
      flare(stage, 'flare-crimson', P, V, k, .7, 2.8, 280);
      sfx(scene, quiet, SYN('dodge-whoosh.mp3'), 54, .55);
    },
  },
  /** 리온(각성): 하늘에서 금빛 빛기둥 + 빛살 후광 */
  holy: {
    sheets: ['pillar-gold', 'halo-rays-gold', 'flare-gold', 'swing-gold', 'spark-gold', 'twinkle-gold'],
    flash: '255,240,210',
    proj: { sheet: 'halo-rays-gold', size: .5, trail: 'spark-gold', spin: .02 },
    sigil: { sheet: 'halo-rays-gold', size: 1.8, alpha: .35, vrot: .0008, dy: -.3 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'pillar-gold', x: P.x, y: P.y - V * 1.2, size: V * .9 * k, sy: V * 4 * k / (V * .9 * k * 4), life: 420, alpha: 1, fadeIn: .02, fadeOut: .5 });
      stage.spawn({ sheet: 'halo-rays-gold', x: P.x, y: P.y, size: V * .8 * k, size1: V * 3 * k, vrot: .004, life: 600, alpha: .95, fadeIn: .01, fadeOut: .5, ease: 'out' });
      swing(stage, 'swing-gold', P, V, k, -1.2, 60);
      flare(stage, 'flare-gold', P, V, k, .6, 2.6, 300);
      for (let i = 0; i < 5; i++) flare(stage, 'twinkle-gold', { x: P.x + rand(-.8, .8) * V * k, y: P.y - rand(0, 1) * V * k }, V, k, .12, .6, 420, 1, 100 + i * 50);
      burstSparks(stage, scene, P, 'spark-gold', 16, .75 * k);
      sfx(scene, quiet, SYN('crowd-roar.mp3'), 34);
    },
  },
  /** 위마리(각성): 금빛 빗줄기가 쏟아지고 후광이 열림 */
  rain: {
    sheets: ['pillar-gold', 'halo-rays-gold', 'bubble-gold', 'twinkle-gold', 'flare-gold', 'foam-gold'],
    flash: '255,240,210',
    proj: { sheet: 'twinkle-gold', size: .6, trail: 'bubble-gold', spin: .02, trailSize: .1 },
    sigil: { sheet: 'halo-rays-gold', size: 1.5, alpha: .3, vrot: -.0008, dy: -.35 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < n(scene, 10, 5); i++) { const x = P.x + rand(-1, 1) * V * k, w = rand(10, 16), len = V * rand(.6, 1.1); stage.spawn({ sheet: 'pillar-gold', x, y: P.y - V * 1.4, size: w, sy: len / (w * 4), vy: 1.1, life: 300, delay: i * 25, alpha: .9, fadeIn: .05, fadeOut: .3, ease: 'linear' }); }
      stage.spawn({ sheet: 'halo-rays-gold', x: P.x, y: P.y, size: V * 1 * k, size1: V * 3.4 * k, vrot: -.003, life: 700, delay: 200, alpha: 1, fadeIn: .01, fadeOut: .5, ease: 'out' });
      stage.spawn({ sheet: 'foam-gold', frame: 2, x: P.x, y: P.y + V * .3, size: V * 1.6 * k, life: 500, delay: 200, alpha: .8, fadeIn: .02, fadeOut: .6 });
      for (let i = 0; i < n(scene, 14, 7); i++) stage.spawn({ sheet: 'bubble-gold', x: P.x + rand(-.7, .7) * V * k, y: P.y + rand(0, .5) * V, size: V * rand(.07, .15) * k, vy: -rand(.1, .25), life: rand(700, 1000), delay: 200 + rand(0, 200), alpha: 1, fadeIn: .05, fadeOut: .5 });
      flare(stage, 'flare-gold', P, V, k, .7, 2.8, 300, 1, 200);
      sfx(scene, quiet, SYN('stat-up.mp3'), 50, .9);
    },
  },
  /** 보디가드: 선글라스 반짝(짧게) */
  shades: {
    sheets: ['twinkle-pale', 'flare-pale', 'dust-ring'],
    flash: '240,236,226',
    proj: { sheet: 'twinkle-pale', size: .5, trail: 'spark-gold', spin: .02 },
    hit: (stage, scene, P, V, k, quiet) => {
      flare(stage, 'flare-pale', P, V, k, .3, 1.4, 200, .9);
      flare(stage, 'twinkle-pale', { x: P.x + V * .12, y: P.y - V * .3 }, V, k, .2, .9, 360);
      dust(stage, P, V, k * .8);
      sfx(scene, quiet, VENDOR('kenney/interface/glass_001.wav'), 34, 1.4);
    },
  },
  /** 뇌진탕 펀치: 주먹 충격 — 하얀 섬광 + 집중선 + 공기 고리 */
  punch: {
    sheets: ['flare-pale', 'speedlines', 'ring-pale', 'dust-pale', 'spark-gold'],
    flash: '255,250,240',
    proj: { sheet: 'flare-pale', size: .4, trail: 'spark-gold' },
    hit: (stage, scene, P, V, k, quiet) => {
      flare(stage, 'flare-pale', P, V, k, .8, 3, 220);
      stage.spawn({ sheet: 'speedlines', x: P.x, y: P.y, size: V * 2.4 * k, size1: V * 3.4 * k, life: 360, alpha: .6, fadeIn: .01, fadeOut: .5 });
      for (let i = 0; i < 3; i++) ring(stage, 'ring-pale', P, V, k, .8 + i * .3, 2.4 + i * .6, 420, .4 - i * .1, { delay: i * 70 });
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y, size: V * k, size1: V * 2.6 * k, life: 600, alpha: .5, frame: 'life', ease: 'out' });
      burstSparks(stage, scene, P, 'spark-gold', 16, .9 * k);
      sfx(scene, quiet, VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 70);
    },
  },
  /** 라 토마티나: 토마토가 '퍽' 터져 주황 즙이 튐 */
  tomato: {
    sheets: ['orb-ember', 'blast-ember', 'foam-gold', 'spark-ember', 'fire-ember'],
    flash: '255,190,120',
    proj: { sheet: 'orb-ember', size: .5, trail: 'spark-ember', frame: 'life' },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'blast-ember', x: P.x, y: P.y, size: V * 1.2 * k, size1: V * 2.2 * k, life: 560, alpha: .85, frame: 'life' });
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'foam-gold', frame: i, x: P.x + (i - 1) * V * .3, y: P.y, size: V * 1.1 * k, rot: rand(0, 6.28), life: 480, delay: i * 30, alpha: .8, fadeIn: .02, fadeOut: .6 });
      radial(stage, n(scene, 12, 6), (a) => ({ sheet: 'orb-ember', frame: Math.floor(rand(0, 8)), x: P.x, y: P.y, size: V * rand(.1, .18) * k, vx: Math.cos(a) * rand(.35, .6) * k, vy: Math.sin(a) * rand(.35, .6) * k - .15, ay: .002, life: rand(600, 850), alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
      burstSparks(stage, scene, P, 'spark-ember', 14, .8 * k);
      sfx(scene, quiet, VENDOR('fx-sfx/fire-impact.mp3'), 56, 1.2);
    },
  },
  /** 파도(라스트 서퍼) */
  wave: {
    sheets: ['splash-violet', 'swing-steel', 'flare-cyan', 'spark-steel', 'ring-steel'],
    flash: '200,240,250',
    proj: { sheet: 'swing-steel', size: .9, trail: 'spark-steel', frame: 'life' },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'splash-violet', x: P.x, y: P.y, size: V * 1.4 * k, size1: V * 2.4 * k, life: 560, alpha: .9, frame: 'life' });
      swing(stage, 'swing-steel', P, V, k * 1.2, 1.4);
      swing(stage, 'swing-steel', P, V, k, -1.7, 80);
      ring(stage, 'ring-steel', P, V, k, 1.2, 2.6, 500, .8);
      flare(stage, 'flare-cyan', P, V, k, .4, 1.8, 220, .9);
      burstSparks(stage, scene, P, 'spark-steel', 16, .8 * k);
      sfx(scene, quiet, VENDOR('kenney/scifi/force_field_000.ogg'), 46, .8);
    },
  },
} satisfies Record<string, Style>;
export type StyleName = keyof typeof S0;
export const STYLES: Record<StyleName, Style> = S0;
export const styleSheets = (s: StyleName): SheetKey[] => [...STYLES[s].sheets, STYLES[s].proj.sheet, STYLES[s].proj.trail, ...(STYLES[s].sigil ? [STYLES[s].sigil!.sheet] : [])];

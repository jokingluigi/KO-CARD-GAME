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

/**
 * 여러 카드가 같이 쓰던 재료는 정말 그 카드다운 경우에만 남긴다(2026-12-26).
 * 별 모양 섬광이 49가지 중 44가지, 불티가 28가지에 깔려 있어 색만 다른 같은 폭발로 보였다.
 */
const FITS: Record<'flare' | 'twinkle' | 'ring' | 'sparks' | 'swing', ReadonlySet<string>> = {
  flare: new Set(['gun', 'punch', 'shades', 'bolt']),
  twinkle: new Set(['star', 'shades']),
  ring: new Set(['roar', 'punch', 'wave']),
  swing: new Set(['moon', 'sword', 'hunt', 'gale', 'scythe', 'rage', 'argent', 'wave']),
  sparks: new Set(['claw', 'gun', 'gear', 'joker', 'argent']),
};
let current = '';
const fits = (kind: keyof typeof FITS) => !current || FITS[kind].has(current);

const n = (scene: Scene, hi: number, lo: number) => (scene.low ? lo : hi);
const burstSparks = (stage: Stage, scene: Scene, P: P, sheet: SheetKey, count: number, sp: number, extra: Partial<Spec> = {}) =>
  fits('sparks') && radial(stage, n(scene, count, Math.ceil(count / 2)), (a) => ({ sheet, x: P.x, y: P.y, size: rand(10, 16), vx: Math.cos(a) * rand(sp * .6, sp), vy: Math.sin(a) * rand(sp * .6, sp) - .08, ay: .0009, drag: .003, stretch: 2, life: rand(450, 750), alpha: 1, fadeIn: .01, fadeOut: .5, ...extra }));
const ring = (stage: Stage, sheet: SheetKey, P: P, V: number, k: number, a0: number, a1: number, life: number, alpha: number, extra: Partial<Spec> = {}) =>
  fits('ring') && stage.spawn({ sheet, x: P.x, y: P.y, size: V * a0 * k, size1: V * a1 * k, life, alpha, frame: 'life', ...extra });
/** 베기 궤적 한 번(플립북). rot = 기울기 */
const swing = (stage: Stage, sheet: SheetKey, P: P, V: number, k: number, rot: number, delay = 0, alpha = 1, life = 300) =>
  fits('swing') && stage.spawn({ sheet, x: P.x, y: P.y, size: V * 2.2 * k, rot, life, delay, alpha, frame: 'life', fadeIn: .01, fadeOut: .3 });
const flare = (stage: Stage, sheet: SheetKey, P: P, V: number, k: number, s0 = .6, s1 = 2.2, life = 260, alpha = 1, delay = 0) =>
  fits(sheet.startsWith('twinkle') ? 'twinkle' : 'flare') && stage.spawn({ sheet, x: P.x, y: P.y, size: V * s0 * k, size1: V * s1 * k, rot: rand(0, 6.28), life, delay, alpha, fadeIn: .01, fadeOut: .45, ease: 'out' });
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
    sheets: ['claw-ember', 'swing-pale', 'crescent-pale', 'ring-pale', 'rubble', 'shards-stone', 'thunder-ember', 'dust-ring'],
    flash: '236,230,214',
    proj: { sheet: 'swing-pale', size: .9, trail: 'spark-gold', frame: 'life', spin: .02 },
    sigil: { sheet: 'crescent-pale', size: 1.1, alpha: .3, vrot: -.0002, dy: -.4 },
    hit: (stage, scene, P, V, k, quiet) => {
      const L = V * 1.9 * k;
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'claw-ember', x: P.x + (i - 1) * V * .32 * k, y: P.y + (i - 1) * V * .05, size: L, sy: 1.4, rot: -.95, life: 360, delay: i * 40, alpha: 1, fadeIn: .02, fadeOut: .5 });
      for (let i = 0; i < 3; i++) groundCrack(stage, P.x + (i - 1) * V * .3 * k, P.y + V * .6, -.95 + Math.PI / 2 + rand(-.2, .2), V * 1.1 * k, 800, .5, 100);
      stage.spawn({ sheet: 'rubble', x: P.x, y: P.y + V * .35, size: V * 1.4 * k, size1: V * 1.9 * k, life: 620, alpha: 1, frame: 'life' });
      radial(stage, n(scene, 8, 4), (a) => ({ sheet: 'shards-stone', frame: Math.floor(rand(0, 4)), x: P.x, y: P.y + V * .4, size: V * rand(.1, .18) * k, vx: Math.cos(a) * .45 * k, vy: -Math.abs(Math.sin(a)) * .5 - .25, ay: .0022, vrot: .015, life: 700, alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' }));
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
    sheets: ['rubble', 'thunder-ember', 'ring-pale', 'speedlines', 'dust-pale', 'shards-stone', 'flare-gold'],
    flash: '255,236,200',
    proj: { sheet: 'shards-stone', size: .32, trail: 'spark-gold', spin: .02, frame: 1 },
    sigil: { sheet: 'speedlines', size: 2.4, alpha: .18, vrot: .0006 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'speedlines', x: P.x, y: P.y, size: V * 2.6 * k, size1: V * 3.6 * k, rot: rand(0, 6.28), life: 420, alpha: .55, fadeIn: .01, fadeOut: .5 });
      for (let i = 0; i < n(scene, 7, 4); i++) groundCrack(stage, P.x, P.y + V * .6, rand(0, Math.PI * 2), V * rand(.9, 1.5) * k, 800, .55, 0, .8);
      stage.spawn({ sheet: 'rubble', x: P.x, y: P.y + V * .35, size: V * 1.5 * k, size1: V * 2 * k, life: 640, alpha: 1, frame: 'life' });
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * 1.3 * k, size1: V * 3 * k, sy: .42, life: 800, alpha: .65, frame: 'life', ease: 'out' });
      for (let i = 0; i < 2; i++) ring(stage, 'ring-pale', { x: P.x, y: P.y - V * .2 }, V, k, 1.3 + i * .4, 3.2 + i * .6, 520, .2 - i * .06, { delay: 60 + i * 120 });
      flare(stage, 'flare-gold', { x: P.x, y: P.y + V * .4 }, V, k, .6, 2.4, 260);
      radial(stage, n(scene, 9, 5), (a) => ({ sheet: 'shards-stone', frame: Math.floor(rand(0, 4)), x: P.x, y: P.y + V * .4, size: V * rand(.12, .22) * k, vx: Math.cos(a) * rand(.3, .6) * k, vy: -Math.abs(Math.sin(a)) * .5 - .3, ay: .0024, vrot: rand(-.02, .02), rot: rand(0, 6.28), life: rand(620, 850), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' }));
      sfx(scene, quiet, VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 66, .8);
    },
  },
  /** 하늘을 떨구는 자: 하늘에서 번개가 내리꽂히고 땅이 갈라짐 */
  bolt: {
    sheets: ['bolt-pale', 'flare-pale', 'rubble', 'thunder-ember', 'dust-pale', 'shards-stone', 'ring-pale'],
    flash: '230,236,255',
    proj: { sheet: 'shards-stone', size: .3, trail: 'spark-steel', spin: .02, frame: 2 },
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
      sfx(scene, quiet, VENDOR('hs-mixes/card-draw.wav'), 54, 1.2);
    },
  },
  /** 리온: 금빛 장검이 꽂히듯 번쩍, X자 검격 두 줄 */
  sword: {
    sheets: ['sword-gold', 'swing-gold', 'flare-gold', 'pillar-gold', 'spark-gold'],
    flash: '255,240,210',
    proj: { sheet: 'sword-gold', size: .9, trail: 'spark-gold' },
    sigil: { sheet: 'swing-gold', size: .01, alpha: 0 },
    hit: (stage, scene, P, V, k, quiet) => {
      swing(stage, 'swing-gold', P, V, k * 1.35, -.8);
      swing(stage, 'swing-gold', P, V, k * 1.35, 2.3, 90);
      // 장검이 위에서 내리꽂힘
      stage.spawn({ sheet: 'sword-gold', x: P.x + V * .46 * k, y: P.y - V * 1.72 * k, size: V * 2.6 * k, sy: 1, rot: Math.PI / 2 + .1, vy: V * 1.1 * k / 110, life: 110, alpha: 1, fadeIn: .05, fadeOut: 1, ease: 'linear' });
      stage.spawn({ sheet: 'sword-gold', x: P.x + V * .46 * k, y: P.y - V * .62 * k, size: V * 2.6 * k, rot: Math.PI / 2 + .1, life: 700, delay: 110, alpha: 1, fadeIn: .01, fadeOut: .5 });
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
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * .9 * k, size1: V * 2.4 * k, sy: .5, life: 640, alpha: .5, frame: 'life', ease: 'out' });
      burstSparks(stage, scene, P, 'spark-gold', 14, .9 * k, { ay: .002 });
      sfx(scene, quiet, SFX('combat-hit-6-9.wav'), 66);
    },
  },
  /** 위마리: 금빛 술 거품이 '촥' 튀고 방울이 보글보글 솟음 */
  foam: {
    sheets: ['foam-gold', 'bubble-gold', 'twinkle-gold', 'flare-gold'],
    flash: '255,236,190',
    proj: { sheet: 'bubble-gold', size: .36, trail: 'bubble-gold', trailSize: .1 },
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
      for (let i = 0; i < 2; i++) stage.spawn({ sheet: 'ink-splat', frame: i * 2, x: P.x, y: P.y + V * .55, sy: .62, size: V * .8 * k, size1: V * (2.8 - i * .5) * k, rot: rand(0, 6.28), life: 1000, delay: i * 60, alpha: 1, fadeIn: .01, fadeOut: .55, ease: 'out' });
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
    sheets: ['star-gold', 'flare-gold', 'twinkle-gold'],
    flash: '255,236,190',
    proj: { sheet: 'star-gold', size: .4, trail: 'twinkle-gold', spin: .02, trailSize: .14 },
    sigil: { sheet: 'star-gold', size: 1.1, alpha: .35, vrot: .0008 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'star-gold', x: P.x, y: P.y - V * .62 * k, size: V * 2 * k, size1: V * .5 * k, rot: -.5, vrot: .5 / 170, life: 170, alpha: 1, fadeIn: .25, fadeOut: 1, ease: 'in' }); // 커다란 별이 돌며 날아와 카드 위쪽에 계급장처럼 박힘(카드 그림은 가리지 않음)
      stage.spawn({ sheet: 'star-gold', x: P.x, y: P.y - V * .62 * k, size: V * .62 * k, size1: V * .5 * k, life: 760, delay: 165, alpha: 1, fadeIn: .01, fadeOut: .5 });
      stage.spawn({ sheet: 'flare-gold', x: P.x, y: P.y - V * .62 * k, size: V * .5 * k, size1: V * 1.9 * k, life: 240, delay: 160, alpha: 1, fadeIn: .01, fadeOut: .4, ease: 'out' });
      for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i / 7) * Math.PI * 2; stage.spawn({ sheet: 'star-gold', x: P.x, y: P.y - V * .62 * k, size: V * .2 * k, vx: Math.cos(a) * .35 * k, vy: Math.sin(a) * .35 * k, drag: .005, vrot: .02, life: 760, delay: 150, alpha: 1, fadeIn: .01, fadeOut: .5 }); }
      sfx(scene, quiet, SYN('crowd-stomp-clap.mp3'), 40);
    },
  },
  /** 헬퍼: 민트빛 발바닥 도장이 콩콩 찍히고 방울이 퐁퐁 */
  paw: {
    sheets: ['paw-mint', 'bubble-mint', 'twinkle-mint', 'flare-mint'],
    flash: '210,255,236',
    proj: { sheet: 'paw-mint', size: .3, trail: 'bubble-mint', spin: .01, trailSize: .1 },
    hit: (stage, scene, P, V, k, quiet) => {
      flare(stage, 'flare-mint', P, V, k, .4, 1.8, 240);
      // 발도장이 카드 둘레에 콩·콩·콩 차례로 찍히고, 마지막 큰 도장이 카드 아래에 '쿵'
      for (let i = 0; i < 4; i++) stage.spawn({ sheet: 'paw-mint', x: P.x + [-.78, .72, -.62, .8][i] * V * k, y: P.y + [-.4, -.5, .38, .3][i] * V * k, size: V * .62 * k, size1: V * .44 * k, rot: [-.35, .3, -.2, .25][i], life: 620, delay: i * 65, alpha: .95, fadeIn: .02, fadeOut: .55, ease: 'out' });
      stage.spawn({ sheet: 'paw-mint', x: P.x, y: P.y + V * .1, size: V * 1.5 * k, size1: V * 1.05 * k, life: 420, delay: 40, alpha: .6, fadeIn: .02, fadeOut: .35, ease: 'out' });
      for (let i = 0; i < n(scene, 14, 7); i++) stage.spawn({ sheet: 'bubble-mint', x: P.x + rand(-.7, .7) * V * k, y: P.y + rand(-.3, .4) * V, size: V * rand(.07, .15) * k, vy: -rand(.08, .2), life: rand(600, 900), delay: rand(0, 200), alpha: 1, fadeIn: .05, fadeOut: .5 });
      for (let i = 0; i < 3; i++) flare(stage, 'twinkle-mint', { x: P.x + rand(-.6, .6) * V * k, y: P.y - rand(.2, .8) * V * k }, V, k, .1, .5, 380, 1, 100 + i * 70);
      sfx(scene, quiet, VENDOR('kenney/interface/bong_001.wav'), 46, 1.2);
    },
  },
  /** 나토마토(에스페란사): 루차도르 내려찍기 — 집중선 + 별 폭죽 + 링 바닥 먼지 */
  lucha: {
    sheets: ['speedlines', 'star-gold', 'confetti', 'spark-rainbow', 'dust-pale'],
    flash: '255,236,190',
    proj: { sheet: 'star-gold', size: .38, trail: 'spark-rainbow', spin: .03 },
    sigil: { sheet: 'speedlines', size: 2.2, alpha: .16, vrot: -.0006 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'speedlines', x: P.x, y: P.y, size: V * 2.6 * k, size1: V * 3.8 * k, life: 420, alpha: .6, fadeIn: .01, fadeOut: .5 });
      // 멕시코 축제 색종이가 양옆 폭죽 통에서 '팡' 솟았다가 팔랑팔랑 떨어짐
      for (const side of [-1, 1]) for (let i = 0; i < n(scene, 13, 7); i++) stage.spawn({ sheet: 'confetti', frame: [0, 1, 4, 5][Math.floor(rand(0, 4))], x: P.x + side * V * .7, y: P.y + V * .6, size: V * rand(.11, .18) * k, vx: -side * rand(-.12, .3) * k, vy: -rand(.45, .95) * k, ay: .0011, drag: .0022, rot: rand(0, 6.28), vrot: rand(-.012, .012), life: rand(900, 1300), alpha: 1, fadeIn: .01, fadeOut: .3 });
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
      sfx(scene, quiet, VENDOR('hs-mixes/heartbeat.wav'), 64, .8);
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
    sheets: ['pillar-gold', 'bubble-gold', 'twinkle-gold', 'flare-gold', 'foam-gold'],
    flash: '255,240,210',
    proj: { sheet: 'twinkle-gold', size: .6, trail: 'bubble-gold', spin: .02, trailSize: .1 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < n(scene, 10, 5); i++) { const x = P.x + rand(-1, 1) * V * k, w = rand(10, 16), len = V * rand(.6, 1.1); stage.spawn({ sheet: 'pillar-gold', x, y: P.y - V * 1.4, size: w, sy: len / (w * 4), vy: 1.1, life: 300, delay: i * 25, alpha: .9, fadeIn: .05, fadeOut: .3, ease: 'linear' }); }
      // 떨어진 술이 왕관 모양으로 튀어 오름
      for (let i = 0; i < 5; i++) stage.spawn({ sheet: 'foam-gold', frame: i % 4, x: P.x + (i - 2) * V * .36 * k, y: P.y + V * (.32 - Math.abs(i - 2) * -.03), size: V * .5 * k, size1: V * 1.25 * k, vy: -.07, rot: (i - 2) * .3, life: 620, delay: 190 + i * 22, alpha: .95, fadeIn: .02, fadeOut: .55, ease: 'out' });
      stage.spawn({ sheet: 'foam-gold', frame: 2, x: P.x, y: P.y + V * .3, size: V * 1.6 * k, life: 500, delay: 200, alpha: .8, fadeIn: .02, fadeOut: .6 });
      for (let i = 0; i < n(scene, 14, 7); i++) stage.spawn({ sheet: 'bubble-gold', x: P.x + rand(-.7, .7) * V * k, y: P.y + rand(0, .5) * V, size: V * rand(.07, .15) * k, vy: -rand(.1, .25), life: rand(700, 1000), delay: 200 + rand(0, 200), alpha: 1, fadeIn: .05, fadeOut: .5 });
      flare(stage, 'flare-gold', P, V, k, .7, 2.8, 300, 1, 200);
      sfx(scene, quiet, SYN('stat-up.mp3'), 50, .9);
    },
  },
  /** 보디가드: 선글라스 반짝(짧게) */
  shades: {
    sheets: ['twinkle-pale', 'flare-pale', 'dust-ring', 'smoke-ink'],
    flash: '240,236,226',
    proj: { sheet: 'twinkle-pale', size: .5, trail: 'spark-gold', spin: .02 },
    hit: (stage, scene, P, V, k, quiet) => {
      // 먹빛 연기가 양옆으로 '스윽' 갈라지고, 그 사이에서 선글라스가 한 번 번뜩임
      for (let i = 0; i < n(scene, 10, 6); i++) { const side = i % 2 ? 1 : -1; stage.spawn({ sheet: 'smoke-ink', x: P.x + side * V * .15, y: P.y + rand(-.6, .6) * V, size: V * .8 * k, size1: V * 1.5 * k, vx: side * rand(.16, .34) * k, drag: .003, rot: rand(0, 6.28), life: rand(700, 950), alpha: .85, fadeIn: .02, fadeOut: .6, ease: 'out' }); }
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
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * k, size1: V * 2.6 * k, sy: .5, life: 600, alpha: .5, frame: 'life', ease: 'out' });
      burstSparks(stage, scene, P, 'spark-gold', 16, .9 * k);
      sfx(scene, quiet, VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 70);
    },
  },
  /** 라 토마티나: 토마토가 '퍽' 터져 주황 즙이 튐 */
  tomato: {
    sheets: ['orb-ember', 'blast-ember', 'juice-tomato', 'spark-ember', 'fire-ember'],
    flash: '255,190,120',
    proj: { sheet: 'orb-ember', size: .5, trail: 'spark-ember', frame: 'life' },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'blast-ember', x: P.x, y: P.y, size: V * 1.2 * k, size1: V * 2.2 * k, life: 560, alpha: .85, frame: 'life' });
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'juice-tomato', frame: i, x: P.x + (i - 1) * V * .3, y: P.y, size: V * 1.1 * k, rot: rand(0, 6.28), life: 480, delay: i * 30, alpha: .8, fadeIn: .02, fadeOut: .6 });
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

  // ── 5차(2026-12-20): 새 레전더리·챔피언 20장 ──
  /** 헌터 에델바이스: 붉은 조준경이 확 조여 들고, 뼈 도끼가 X자로 쪼갬 + 뼈 파편 */
  hunt: {
    sheets: ['reticle-crimson', 'swing-pale', 'swing-crimson', 'bone-ivory', 'spark-crimson', 'flare-crimson'],
    flash: '255,214,200',
    proj: { sheet: 'bone-ivory', size: .34, trail: 'spark-crimson', spin: .04, frame: 2 },
    sigil: { sheet: 'reticle-crimson', size: 1.3, alpha: .4, vrot: .0015 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'reticle-crimson', x: P.x, y: P.y, size: V * 2.4 * k, size1: V * .9 * k, rot: .6, vrot: -.006, life: 220, alpha: 1, fadeIn: .05, fadeOut: .05, ease: 'out' });
      stage.spawn({ sheet: 'reticle-crimson', x: P.x, y: P.y, size: V * .9 * k, size1: V * 1.1 * k, life: 520, delay: 220, alpha: 1, fadeIn: .01, fadeOut: .6 });
      swing(stage, 'swing-pale', P, V, k * 1.25, -.75, 200);
      swing(stage, 'swing-crimson', P, V, k * 1.25, 2.35, 280);
      radial(stage, n(scene, 14, 7), (a, i) => ({ sheet: 'bone-ivory', frame: i % 4, x: P.x, y: P.y, size: V * rand(.14, .24) * k, vx: Math.cos(a) * rand(.35, .65) * k, vy: Math.sin(a) * rand(.35, .65) * k - .15, ay: .0022, vrot: rand(-.03, .03), rot: rand(0, 6.28), life: rand(650, 900), delay: 230, alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
      flare(stage, 'flare-crimson', P, V, k, .5, 2.2, 240, 1, 220);
      burstSparks(stage, scene, P, 'spark-crimson', 14, .8 * k, { delay: 220 });
      sfx(scene, quiet, VENDOR('kenney/rpg/knife_slice.ogg'), 62, .7);
    },
  },
  /** 헌터 에델바이스(본모습)·전설의 드래곤: 위에서 검붉은 용의 숨결이 쏟아지고 뼈 가시·붉은 번개 */
  dragon: {
    sheets: ['fire-crimson', 'spikes-crimson', 'bone-ivory', 'thunder-blood', 'speedlines', 'flare-crimson', 'dust-pale', 'spark-crimson'],
    flash: '255,190,170',
    proj: { sheet: 'fire-crimson', size: .9, trail: 'spark-crimson', frame: 'life' },
    sigil: { sheet: 'spikes-crimson', size: 1.4, alpha: .4, dy: .3 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < n(scene, 10, 5); i++) { const x = P.x + rand(-.35, .35) * V * k; stage.spawn({ sheet: 'fire-crimson', x, y: P.y - V * 1.4 * k, size: V * rand(1, 1.4) * k, rot: Math.PI / 2 + rand(-.25, .25), vx: (P.x - x) * .002, vy: V * 1.4 * k / 260, life: 300, delay: i * 18, alpha: 1, frame: 'life', fadeIn: .02, fadeOut: .3 }); }
      stage.spawn({ sheet: 'speedlines', x: P.x, y: P.y, size: V * 2.6 * k, size1: V * 3.6 * k, life: 420, delay: 200, alpha: .5, fadeIn: .01, fadeOut: .5 });
      for (let i = 0; i < n(scene, 7, 4); i++) { const a = -Math.PI / 2 + (i - 3) * .42; stage.spawn({ sheet: 'spikes-crimson', x: P.x + Math.cos(a) * V * .5 * k, y: P.y + V * .45, size: V * .9 * k, size1: V * 1.15 * k, rot: a + Math.PI / 2, life: 560, delay: 230 + i * 20, alpha: 1, fadeIn: .05, fadeOut: .5, ease: 'out' }); }
      for (let i = 0; i < n(scene, 4, 2); i++) { const a = rand(0, 6.28), L = V * rand(1.1, 1.6) * k; stage.spawn({ sheet: 'thunder-blood', x: P.x + Math.cos(a) * L / 2, y: P.y + Math.sin(a) * L / 2, size: V * .32, sy: L / (V * .32 * 8), rot: a + Math.PI / 2, life: 150, delay: 240 + i * 50, alpha: 1, fadeIn: .01, fadeOut: .4 }); }
      radial(stage, n(scene, 10, 5), (a, i) => ({ sheet: 'bone-ivory', frame: i % 4, x: P.x, y: P.y + V * .3, size: V * rand(.12, .2) * k, vx: Math.cos(a) * .45 * k, vy: -Math.abs(Math.sin(a)) * .5 - .2, ay: .0022, vrot: .02, life: 760, delay: 240, alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * 1.2 * k, size1: V * 3 * k, sy: .4, life: 760, delay: 240, alpha: .55, frame: 'life', ease: 'out' });
      flare(stage, 'flare-crimson', P, V, k, .7, 2.8, 300, 1, 240);
      if (!quiet) { scene.sound(VENDOR('fx-sfx/fire-impact.mp3'), 64, 0, 7, .7); scene.sound(SFX('impact-very-heavy.wav'), 60, 240, 7); }
    },
  },
  /** 가람 바르케인: 바람이 휘몰아치며 큰 톱날 검이 가로로 크게 벰 */
  gale: {
    sheets: ['streak-pale', 'swing-steel', 'smoke-steel', 'spark-steel', 'flare-pale', 'dust-pale'],
    flash: '230,240,245',
    proj: { sheet: 'streak-pale', size: 1.2, trail: 'spark-steel', arc: 0, trailSize: .12 },
    sigil: { sheet: 'swing-steel', size: 1.8, alpha: .35, vrot: -.0018, frame: 9 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < n(scene, 12, 6); i++) { const y = P.y + rand(-.8, .8) * V * k, dir = i % 2 ? 1 : -1; stage.spawn({ sheet: 'streak-pale', x: P.x - dir * V * 1.4 * k, y, size: V * rand(.9, 1.5) * k, vx: dir * V * 2.8 * k / 260, life: 260, delay: i * 18, alpha: .9, fadeIn: .1, fadeOut: .4, ease: 'linear' }); }
      swing(stage, 'swing-steel', P, V, k * 1.5, 0, 90);
      swing(stage, 'swing-steel', P, V, k * 1.2, Math.PI, 170, .8);
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .5, size: V * 1 * k, size1: V * 3 * k, sx: 1.6, sy: .35, life: 700, delay: 90, alpha: .55, frame: 'life', ease: 'out' });
      flare(stage, 'flare-pale', P, V, k, .4, 1.8, 200, .9, 90);
      burstSparks(stage, scene, P, 'spark-steel', 14, .9 * k, { delay: 90 });
      sfx(scene, quiet, SYN('dodge-whoosh.mp3'), 64, 1.1);
      if (!quiet) scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 58, 90, 7, .6);
    },
  },
  /** 리브, 지식의 천사: 책장이 나선으로 촤르르 날리고, 룬 고리가 펼쳐짐 */
  tome: {
    sheets: ['page-pale', 'rune-pale', 'feather-pale', 'twinkle-pale', 'flare-pale', 'halo-rays-gold'],
    flash: '236,240,255',
    proj: { sheet: 'page-pale', size: .32, trail: 'twinkle-pale', spin: .03, frame: 1, trailSize: .14 },
    sigil: { sheet: 'rune-pale', size: 1.6, alpha: .5, vrot: .0012 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'rune-pale', x: P.x, y: P.y + V * .45, size: V * .8 * k, size1: V * 2.6 * k, flat: .34, vrot: .006, life: 900, alpha: 1, fadeIn: .02, fadeOut: .55, ease: 'out' });
      stage.spawn({ sheet: 'rune-pale', x: P.x, y: P.y, size: V * 1.6 * k, size1: V * .9 * k, vrot: -.01, life: 380, alpha: .9, fadeIn: .02, fadeOut: .5, ease: 'in' });
      radial(stage, n(scene, 18, 9), (a, i) => ({ sheet: 'page-pale', frame: i % 4, x: P.x, y: P.y, size: V * rand(.22, .32) * k, vx: Math.cos(a + .9) * rand(.3, .5) * k, vy: Math.sin(a + .9) * rand(.25, .4) * k - .08, ay: .0005, drag: .003, rot: a, vrot: rand(-.03, .03), life: rand(900, 1200), alpha: 1, fadeIn: .02, fadeOut: .55, ease: 'linear' }));
      radial(stage, n(scene, 8, 4), (a) => ({ sheet: 'feather-pale', frame: 1, x: P.x, y: P.y, size: V * .16 * k, vx: Math.cos(a) * .25 * k, vy: Math.sin(a) * .2 * k, ay: .0002, vrot: .01, life: 1000, alpha: .9, fadeIn: .02, fadeOut: .6 }));
      flare(stage, 'flare-pale', P, V, k, .5, 2, 240, .9);
      for (let i = 0; i < 4; i++) flare(stage, 'twinkle-pale', { x: P.x + rand(-.7, .7) * V * k, y: P.y + rand(-.7, .3) * V * k }, V, k, .1, .5, 420, 1, 100 + i * 60);
      sfx(scene, quiet, VENDOR('hs-mixes/card-draw.wav'), 56, .8);
      if (!quiet) scene.sound(VENDOR('kenney/interface/glass_001.wav'), 40, 80, 6, 1.2);
    },
  },
  /** 스타킬러: 사슬이 사방으로 채찍처럼 뻗고, 별 모양 처형 표식이 '쾅' */
  starkiller: {
    sheets: ['chain-steel', 'star-gold', 'swing-crimson', 'reticle-crimson', 'flare-crimson', 'spark-crimson', 'smoke-char'],
    flash: '255,210,190',
    proj: { sheet: 'star-gold', size: .36, trail: 'spark-crimson', spin: .05 },
    sigil: { sheet: 'chain-steel', size: 1.7, alpha: .35, vrot: .0008 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < n(scene, 6, 4); i++) { const a = i / 6 * Math.PI * 2 + .3, L = V * 1.3 * k; stage.spawn({ sheet: 'chain-steel', x: P.x + Math.cos(a) * L / 2, y: P.y + Math.sin(a) * L / 2, size: L * .2, size1: L, rot: a, life: 260, delay: i * 25, alpha: 1, fadeIn: .02, fadeOut: .35, ease: 'out' }); }
      stage.spawn({ sheet: 'star-gold', x: P.x, y: P.y, size: V * 2.2 * k, size1: V * .9 * k, rot: .5, vrot: .01, life: 200, delay: 160, alpha: 1, fadeIn: .1, fadeOut: .2, ease: 'in' });
      swing(stage, 'swing-crimson', P, V, k * 1.2, -.8, 300);
      swing(stage, 'swing-crimson', P, V, k * 1.2, 2.3, 360);
      stage.spawn({ sheet: 'reticle-crimson', x: P.x, y: P.y, size: V * 1.1 * k, size1: V * 1.6 * k, life: 400, delay: 300, alpha: .9, fadeIn: .01, fadeOut: .5 });
      flare(stage, 'flare-crimson', P, V, k, .6, 2.4, 260, 1, 300);
      radial(stage, n(scene, 6, 3), (a) => ({ sheet: 'smoke-char', x: P.x, y: P.y, size: V * .5 * k, size1: V * 1.1 * k, vx: Math.cos(a) * .15, vy: Math.sin(a) * .1, rot: rand(0, 6.28), life: 800, delay: 300, alpha: .6, fadeIn: .02, fadeOut: .5 }));
      burstSparks(stage, scene, P, 'spark-crimson', 16, .9 * k, { delay: 300 });
      sfx(scene, quiet, SFX('combat-hit-6-9.wav'), 64, .8);
      if (!quiet) scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 46, 0, 6, 1.3);
    },
  },
  /** 엄청난 현상수배서: WANTED 종이가 '탁' 박히고 바람에 종잇조각이 흩날림 */
  poster: {
    sheets: ['poster-wanted', 'streak-pale', 'dust-pale', 'twinkle-gold', 'page-pale'],
    flash: '255,236,200',
    proj: { sheet: 'poster-wanted', size: .4, trail: 'streak-pale', spin: .025, trailSize: .3 },
    sigil: { sheet: 'poster-wanted', size: 1.1, alpha: .28, vrot: .0003 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'poster-wanted', x: P.x, y: P.y, size: V * 2.4 * k, size1: V * 1.25 * k, rot: -.12, life: 160, alpha: 1, fadeIn: .2, fadeOut: .05, ease: 'in' });
      stage.spawn({ sheet: 'poster-wanted', x: P.x, y: P.y, size: V * 1.25 * k, rot: -.12, vrot: .0005, life: 700, delay: 160, alpha: 1, fadeIn: .01, fadeOut: .4 });
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .55, size: V * 1 * k, size1: V * 2.6 * k, sy: .5, life: 600, delay: 160, alpha: .5, frame: 'life', ease: 'out' });
      for (let i = 0; i < n(scene, 10, 5); i++) stage.spawn({ sheet: 'page-pale', frame: i % 4, x: P.x + rand(-.4, .4) * V, y: P.y + rand(-.4, .4) * V, size: V * rand(.12, .2) * k, vx: rand(.25, .55) * k, vy: rand(-.25, .05), ay: .0004, vrot: rand(-.04, .04), life: rand(800, 1100), delay: 170, alpha: 1, fadeIn: .02, fadeOut: .6, ease: 'linear' });
      for (let i = 0; i < n(scene, 8, 4); i++) { const y = P.y + rand(-.7, .7) * V * k; stage.spawn({ sheet: 'streak-pale', x: P.x - V * k, y, size: V * rand(.8, 1.2) * k, vx: V * 2.2 * k / 300, life: 300, delay: 160 + i * 25, alpha: .7, fadeIn: .1, fadeOut: .4, ease: 'linear' }); }
      flare(stage, 'twinkle-gold', { x: P.x + V * .3 * k, y: P.y - V * .45 * k }, V, k, .2, .9, 420, 1, 300);
      sfx(scene, quiet, VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 62, 1.1);
      if (!quiet) scene.sound(SYN('dodge-whoosh.mp3'), 44, 160, 6, .8);
    },
  },
  /** 프로젝트 P(피니셔): 실험 수조 유리가 산산조각 + 붉은 경보 */
  lab: {
    sheets: ['glass-shard', 'plume-blood', 'flare-crimson', 'ring-blood', 'spark-crimson', 'streak-pale'],
    flash: '255,200,190',
    proj: { sheet: 'glass-shard', size: .3, trail: 'spark-crimson', spin: .04, frame: 1 },
    sigil: { sheet: 'ring-blood', size: 1.6, alpha: .45, vrot: .002 },
    hit: (stage, scene, P, V, k, quiet) => {
      radial(stage, n(scene, 18, 9), (a, i) => ({ sheet: 'glass-shard', frame: i % 4, x: P.x, y: P.y, size: V * rand(.14, .3) * k, vx: Math.cos(a) * rand(.4, .8) * k, vy: Math.sin(a) * rand(.4, .8) * k - .1, ay: .002, vrot: rand(-.04, .04), rot: rand(0, 6.28), life: rand(600, 900), alpha: .95, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
      stage.spawn({ sheet: 'plume-blood', x: P.x, y: P.y + V * .45, size: V * 1.2 * k, size1: V * 2.6 * k, sy: .5, life: 800, alpha: .8, frame: 'life', ease: 'out' });
      for (let i = 0; i < 3; i++) flare(stage, 'flare-crimson', P, V, k, .4, 2.2 + i * .4, 160, .9, i * 160);
      ring(stage, 'ring-blood', P, V, k, 1, 2.8, 600, .7);
      burstSparks(stage, scene, P, 'spark-crimson', 14, .8 * k);
      sfx(scene, quiet, SFX('champion-glass-shatter.wav'), 62);
    },
  },
  /** 프로젝트 P(폭주): 바닥에서 검붉은 가시가 원을 그리며 솟고, 붉은 지직 줄 */
  mutant: {
    sheets: ['spikes-crimson', 'bone-ivory', 'flare-crimson', 'swing-crimson', 'spark-crimson', 'dust-pale'],
    flash: '255,190,180',
    proj: { sheet: 'swing-crimson', size: .9, trail: 'spark-crimson', frame: 'life' },
    sigil: { sheet: 'spikes-crimson', size: 1.5, alpha: .42, dy: .35 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < n(scene, 12, 6); i++) { const a = i / 12 * Math.PI * 2, r = V * .75 * k; stage.spawn({ sheet: 'spikes-crimson', x: P.x + Math.cos(a) * r, y: P.y + V * .3 + Math.sin(a) * r * .35, size: V * .5 * k, size1: V * .8 * k, life: 600, delay: i * 18, alpha: 1, fadeIn: .05, fadeOut: .5, ease: 'out' }); }
      swing(stage, 'swing-crimson', P, V, k * 1.3, .4, 60);
      swing(stage, 'swing-crimson', P, V, k * 1.1, 3.6, 130);
      for (let i = 0; i < n(scene, 6, 3); i++) stage.spawn({ sheet: 'flare-crimson', x: P.x + rand(-.3, .3) * V, y: P.y + rand(-.9, .9) * V * k, size: V * .4, sx: 6 * k, sy: .07, life: 90, delay: 80 + i * 50, alpha: .9, fadeIn: .01, fadeOut: .5 });
      radial(stage, n(scene, 8, 4), (a, i) => ({ sheet: 'bone-ivory', frame: i % 4, x: P.x, y: P.y, size: V * .14 * k, vx: Math.cos(a) * .5 * k, vy: Math.sin(a) * .5 * k - .1, ay: .002, vrot: .03, life: 700, alpha: 1, fadeIn: .01, fadeOut: .6 }));
      burstSparks(stage, scene, P, 'spark-crimson', 16, .9 * k);
      sfx(scene, quiet, VENDOR('hs-mixes/heartbeat.wav'), 60, 1.2);
      if (!quiet) scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 50, 60, 6, .6);
    },
  },
  /** 룬스달라이트 군주 루나: 바닥에서 금빛 결정 기둥이 솟고 금빛 번개 */
  runestone: {
    sheets: ['crystal-gold', 'spikes-gold', 'bolt-gold', 'flare-gold', 'spark-gold'],
    flash: '255,240,200',
    proj: { sheet: 'crystal-gold', size: .36, trail: 'spark-gold', spin: .03 },
    sigil: { sheet: 'crystal-gold', size: 1.2, alpha: .4, vrot: .0006 },
    hit: (stage, scene, P, V, k, quiet) => {
      // 결정 기둥 다섯 개가 키를 달리해 부채꼴로 솟음(겹쳐서 덩어리로 보이지 않게 벌려 세움)
      for (let i = 0; i < 5; i++) { const d = i - 2; stage.spawn({ sheet: 'crystal-gold', x: P.x + d * V * .42 * k, y: P.y + V * (.3 + Math.abs(d) * .1), size: V * .2 * k, size1: V * (.62 - Math.abs(d) * .12) * k, rot: d * .2, vy: -.05, life: 720, delay: [60, 25, 0, 40, 80][i], alpha: .95, fadeIn: .04, fadeOut: .5, ease: 'out' }); }
      stage.spawn({ sheet: 'spikes-gold', x: P.x, y: P.y + V * .1, size: V * 1.2 * k, size1: V * 1.6 * k, life: 560, alpha: 1, fadeIn: .05, fadeOut: .5, ease: 'out' });
      for (let i = 0; i < 2; i++) stage.spawn({ sheet: 'bolt-gold', x: P.x + (i ? .25 : -.25) * V, y: P.y - V * 1.1 * k, size: V * .4 * k, sy: V * 3 * k / (V * .4 * k * 4), sx: i ? -1 : 1, life: 180, delay: 120 + i * 60, alpha: 1, fadeIn: .01, fadeOut: .5 });
      flare(stage, 'flare-gold', P, V, k, .6, 2.4, 280, 1, 100);
      burstSparks(stage, scene, P, 'spark-gold', 16, .8 * k);
      sfx(scene, quiet, VENDOR('kenney/interface/glass_001.wav'), 52, .7);
      if (!quiet) scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 50, 120, 6, .8);
    },
  },
  /** 다이아몬드 군주 루나: 얼음빛 다이아 결정이 사방으로 박히고 차가운 섬광 */
  diamond: {
    sheets: ['crystal-ice', 'spikes-ice', 'glass-shard', 'flare-cyan', 'spark-steel'],
    flash: '220,244,255',
    proj: { sheet: 'crystal-ice', size: .36, trail: 'spark-steel', spin: .04 },
    sigil: { sheet: 'crystal-ice', size: 1.2, alpha: .42, vrot: -.0006 },
    hit: (stage, scene, P, V, k, quiet) => {
      radial(stage, n(scene, 12, 6), (a) => ({ sheet: 'crystal-ice', x: P.x + Math.cos(a) * V * .2, y: P.y + Math.sin(a) * V * .2, size: V * rand(.3, .5) * k, rot: a + Math.PI / 2, vx: Math.cos(a) * .45 * k, vy: Math.sin(a) * .45 * k, drag: .008, life: 760, alpha: 1, fadeIn: .02, fadeOut: .55 }));
      stage.spawn({ sheet: 'spikes-ice', x: P.x, y: P.y + V * .15, size: V * 1.1 * k, size1: V * 1.5 * k, life: 560, alpha: 1, fadeIn: .05, fadeOut: .5, ease: 'out' });
      radial(stage, n(scene, 10, 5), (a, i) => ({ sheet: 'glass-shard', frame: i % 4, x: P.x, y: P.y, size: V * .14 * k, vx: Math.cos(a) * .6 * k, vy: Math.sin(a) * .6 * k, ay: .0015, vrot: .04, life: 600, alpha: .9, fadeIn: .01, fadeOut: .6 }));
      flare(stage, 'flare-cyan', P, V, k, .6, 2.6, 280);
      burstSparks(stage, scene, P, 'spark-steel', 14, .8 * k);
      sfx(scene, quiet, VENDOR('kenney/interface/glass_001.wav'), 56, .9);
    },
  },
  /** 관찰자 리베라: 금빛 눈이 '번쩍' 뜨이고, 평행세계 고리가 겹겹이 열림 */
  observer: {
    sheets: ['eye-gold', 'ring-steel', 'gear-steel', 'twinkle-gold', 'flare-gold'],
    flash: '255,240,210',
    proj: { sheet: 'eye-gold', size: .5, trail: 'twinkle-gold', trailSize: .12 },
    sigil: { sheet: 'eye-gold', size: 1, alpha: .4, dy: -.3 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'eye-gold', x: P.x, y: P.y, size: V * 1.8 * k, sy: .05, life: 90, alpha: 1, fadeIn: .3, fadeOut: .01 });
      stage.spawn({ sheet: 'eye-gold', x: P.x, y: P.y, size: V * 1.8 * k, size1: V * 2.1 * k, life: 640, delay: 90, alpha: 1, fadeIn: .01, fadeOut: .55 });
      for (let i = 0; i < 4; i++) ring(stage, 'ring-steel', P, V, k, .6 + i * .3, 2 + i * .6, 560, .7 - i * .12, { delay: 90 + i * 70, flat: i % 2 ? .4 : 1 });
      for (const [s, vr] of [[1, .008], [.6, -.012]] as const) stage.spawn({ sheet: 'gear-steel', x: P.x + (s === 1 ? -.35 : .4) * V * k, y: P.y + (s === 1 ? .2 : -.25) * V * k, size: V * s * k, vrot: vr, life: 700, delay: 90, alpha: .5, fadeIn: .05, fadeOut: .5 });
      for (let i = 0; i < 4; i++) flare(stage, 'twinkle-gold', { x: P.x + rand(-.8, .8) * V * k, y: P.y + rand(-.7, .5) * V * k }, V, k, .1, .5, 400, 1, 150 + i * 60);
      flare(stage, 'flare-gold', P, V, k, .3, 1.6, 220, .9, 90);
      sfx(scene, quiet, VENDOR('kenney/scifi/force_field_000.ogg'), 50, 1.1);
    },
  },
  /** 스타라: 분홍 조명이 교차하고 하트·색종이가 쏟아지는 무대 */
  idol: {
    sheets: ['spot-pink', 'heart-pink', 'confetti', 'star-gold', 'twinkle-gold'],
    flash: '255,220,240',
    proj: { sheet: 'heart-pink', size: .36, trail: 'twinkle-gold', trailSize: .12 },
    sigil: { sheet: 'heart-pink', size: .9, alpha: .35 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (const s of [-1, 1]) stage.spawn({ sheet: 'spot-pink', x: P.x + s * V * .6 * k, y: P.y - V * .6 * k, size: V * 2.2 * k, rot: s * -.45, life: 900, alpha: .9, fadeIn: .05, fadeOut: .5 });
      stage.spawn({ sheet: 'heart-pink', x: P.x, y: P.y, size: V * .4 * k, size1: V * 1.6 * k, life: 500, alpha: 1, fadeIn: .02, fadeOut: .5, ease: 'out' });
      radial(stage, n(scene, 10, 5), (a) => ({ sheet: 'heart-pink', x: P.x, y: P.y, size: V * rand(.14, .24) * k, vx: Math.cos(a) * .4 * k, vy: Math.sin(a) * .4 * k - .1, drag: .004, vrot: rand(-.02, .02), life: 800, alpha: 1, fadeIn: .01, fadeOut: .5 }));
      for (let i = 0; i < n(scene, 30, 14); i++) stage.spawn({ sheet: 'confetti', frame: i % 6, x: P.x + rand(-1.2, 1.2) * V * k, y: P.y - V * rand(.8, 1.5) * k, size: V * rand(.08, .13), sy: rand(.5, 1), vx: rand(-.05, .05), vy: rand(.12, .25), vrot: rand(-.05, .05), life: rand(900, 1300), delay: rand(0, 250), alpha: 1, fadeIn: .02, fadeOut: .3, ease: 'linear' });
      for (let i = 0; i < 5; i++) flare(stage, 'twinkle-gold', { x: P.x + rand(-.9, .9) * V * k, y: P.y + rand(-.8, .4) * V * k }, V, k, .1, .55, 420, 1, 100 + i * 60);
      sfx(scene, quiet, SYN('crowd-cheer.mp3'), 40);
      if (!quiet) scene.sound(VENDOR('kenney/interface/bong_001.wav'), 44, 0, 6, 1.5);
    },
  },
  /** 아르겐튬 발테리우스: 은빛 결정 기둥이 둘러서고 은빛 후광 + 붉은 망토 베기 */
  argent: {
    sheets: ['crystal-silver', 'swing-crimson', 'flare-pale', 'ring-steel', 'spark-steel'],
    flash: '240,244,250',
    proj: { sheet: 'crystal-silver', size: .36, trail: 'spark-steel', spin: .03 },
    sigil: { sheet: 'crystal-silver', size: 1.2, alpha: .4, vrot: .0005 },
    hit: (stage, scene, P, V, k, quiet) => {
      // 은빛 결정 여섯 개가 카드 둘레에 크기를 달리해 비스듬히 꽂힘(카드를 덮지 않게 바깥으로)
      for (let i = 0; i < n(scene, 6, 4); i++) { const d = i - 2.5; stage.spawn({ sheet: 'crystal-silver', x: P.x + d * V * .5 * k, y: P.y + V * (.36 - Math.abs(d) * .07) * k, size: V * .2 * k, size1: V * [.34, .5, .3, .38, .56, .3][i] * k, rot: d * .2, life: 800, delay: Math.abs(d) * 45, alpha: .95, fadeIn: .04, fadeOut: .5, ease: 'out' }); }
      swing(stage, 'swing-crimson', P, V, k * 1.3, Math.PI / 2 + .3, 60, .85);
      ring(stage, 'ring-steel', { x: P.x, y: P.y + V * .45 }, V, k, 1, 2.8, 700, .85, { flat: .34 });
      flare(stage, 'flare-pale', P, V, k, .6, 2.4, 280);
      burstSparks(stage, scene, P, 'spark-steel', 14, .7 * k);
      sfx(scene, quiet, VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 58, .7);
    },
  },
  /** 지휘관 예거: 검붉은 군기가 꽂히고 행진 먼지 세 줄 + 경례 섬광 */
  command: {
    sheets: ['flag-crimson', 'dust-pale', 'flare-gold', 'spark-gold', 'ring-pale'],
    flash: '255,230,200',
    proj: { sheet: 'flare-gold', size: .3, trail: 'spark-gold' },
    sigil: { sheet: 'flag-crimson', size: 1.2, alpha: .4, frame: 1 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'flag-crimson', frame: 'life', x: P.x + V * .1, y: P.y - V * 1.3 * k, size: V * 1.4 * k, vy: V * 1.1 * k / 140, life: 140, alpha: 1, fadeIn: .1, fadeOut: .01, ease: 'linear' });
      stage.spawn({ sheet: 'flag-crimson', frame: 'life', x: P.x + V * .1, y: P.y - V * .2 * k, size: V * 1.4 * k, life: 900, delay: 140, alpha: 1, fadeIn: .01, fadeOut: .4 });
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'dust-pale', x: P.x + (i - 1) * V * .55 * k, y: P.y + V * .55, size: V * .7 * k, size1: V * 1.6 * k, sy: .4, life: 600, delay: 140 + i * 110, alpha: .6, frame: 'life', ease: 'out' });
      ring(stage, 'ring-pale', { x: P.x, y: P.y + V * .5 }, V, k, 1, 2.6, 520, .35, { delay: 140, sy: .34 });
      flare(stage, 'flare-gold', { x: P.x + V * .1, y: P.y - V * .35 * k }, V, k, .3, 1.6, 240, 1, 140);
      burstSparks(stage, scene, { x: P.x, y: P.y + V * .3 }, 'spark-gold', 12, .7 * k, { delay: 140 });
      if (!quiet) { scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 60, 140, 7); for (let i = 0; i < 3; i++) scene.sound(SFX('impact-heavy.wav'), 36, 140 + i * 110, 6, 1.4); }
    },
  },
  /** ??? ?? ???: 보랏빛 공허가 모든 것을 빨아들이고 보라 결정이 맴돔 */
  void: {
    sheets: ['swirl-violet', 'crystal-violet', 'smoke-ink', 'shock-violet', 'spark-neon', 'flare-neon'],
    flash: '220,200,255',
    proj: { sheet: 'crystal-violet', size: .36, trail: 'smoke-ink', spin: .03, trailSize: .25 },
    sigil: { sheet: 'swirl-violet', size: 1.7, alpha: .5, vrot: -.004 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'swirl-violet', x: P.x, y: P.y, size: V * 3 * k, size1: V * .3 * k, vrot: -.03, life: 600, alpha: 1, fadeIn: .02, fadeOut: .3, ease: 'in' });
      stage.spawn({ sheet: 'smoke-ink', x: P.x, y: P.y, size: V * 2.4 * k, size1: V * .6 * k, rot: rand(0, 6.28), life: 600, alpha: .9, fadeIn: .05, fadeOut: .3, ease: 'in' });
      radial(stage, n(scene, 10, 5), (a) => ({ sheet: 'crystal-violet', x: P.x + Math.cos(a) * V * 1.3 * k, y: P.y + Math.sin(a) * V * 1 * k, size: V * .3 * k, rot: a, vx: -Math.cos(a) * V * 1.3 * k / 600, vy: -Math.sin(a) * V * k / 600, vrot: .03, life: 600, alpha: 1, fadeIn: .1, fadeOut: .2, ease: 'linear' }));
      ring(stage, 'shock-violet', P, V, k, 3, .2, 560, .7);
      flare(stage, 'flare-neon', P, V, k, .2, 2.4, 260, .8, 560);
      sfx(scene, quiet, VENDOR('kenney/scifi/force_field_000.ogg'), 56, .5);
    },
  },
  /** 디 어쏘리티 조킹루이지: 초록 글자 띠가 흘러 들어와 복제되고 룬 고리 */
  authority: {
    sheets: ['glyph-green', 'rune-green', 'twinkle-gold', 'flare-green'],
    flash: '220,250,210',
    proj: { sheet: 'glyph-green', size: .9, trail: 'twinkle-gold', trailSize: .1 },
    sigil: { sheet: 'rune-green', size: 1.6, alpha: .5, vrot: .0012 },
    hit: (stage, scene, P, V, k, quiet) => {
      stage.spawn({ sheet: 'rune-green', x: P.x, y: P.y, size: V * .6 * k, size1: V * 2.2 * k, vrot: .008, life: 700, alpha: 1, fadeIn: .02, fadeOut: .5, ease: 'out' });
      for (let i = 0; i < n(scene, 8, 4); i++) { const a = i / 8 * Math.PI * 2, r = V * 1.2 * k; stage.spawn({ sheet: 'glyph-green', x: P.x + Math.cos(a) * r, y: P.y + Math.sin(a) * r * .8, size: V * 1 * k, rot: a, vx: -Math.cos(a) * r / 420, vy: -Math.sin(a) * r * .8 / 420, life: 420, delay: i * 20, alpha: 1, fadeIn: .1, fadeOut: .3, ease: 'linear' }); }
      flare(stage, 'flare-green', P, V, k, .4, 2, 240, .9, 380);
      for (let i = 0; i < 4; i++) flare(stage, 'twinkle-gold', { x: P.x + rand(-.6, .6) * V * k, y: P.y + rand(-.6, .4) * V * k }, V, k, .1, .5, 400, 1, 400 + i * 50);
      sfx(scene, quiet, VENDOR('hs-mixes/card-draw.wav'), 52, 1.4);
      if (!quiet) scene.sound(VENDOR('kenney/interface/glass_001.wav'), 40, 380, 6, 1.1);
    },
  },
  /** 최후의 조킹루이지: 검붉은 초승달 베기가 빙 둘러 휘몰아치고 불길 */
  rage: {
    sheets: ['swing-crimson', 'fire-crimson', 'ring-blood', 'flare-crimson', 'spark-crimson'],
    flash: '255,190,180',
    proj: { sheet: 'swing-crimson', size: 1, trail: 'spark-crimson', frame: 'life', spin: .03 },
    sigil: { sheet: 'swing-crimson', size: 1.8, alpha: .42, vrot: .003, frame: 9 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < 4; i++) swing(stage, 'swing-crimson', P, V, k * (1.5 - i * .1), i * Math.PI / 2, i * 50, 1, 260);
      for (const s of [-1, 1]) for (let i = 0; i < n(scene, 3, 2); i++) stage.spawn({ sheet: 'fire-crimson', x: P.x + s * V * .4, y: P.y + rand(-.3, .3) * V, size: V * rand(.9, 1.2) * k, sx: -s, vx: s * .25, life: 520, delay: 120 + i * 50, alpha: .9, frame: 'life', fadeIn: .02, fadeOut: .5 });
      ring(stage, 'ring-blood', { x: P.x, y: P.y + V * .5 }, V, k, 1.2, 3, 620, .8, { sy: .36, delay: 120 });
      flare(stage, 'flare-crimson', P, V, k, .6, 2.6, 280, 1, 120);
      burstSparks(stage, scene, P, 'spark-crimson', 18, 1 * k, { delay: 120 });
      sfx(scene, quiet, SYN('dodge-whoosh.mp3'), 60, .7);
      if (!quiet) scene.sound(SFX('impact-very-heavy.wav'), 58, 120, 7, .9);
    },
  },
  /** 프로젝트 P(선수): 금빛 십자 + 검붉은 큰 낫이 반원으로 휩씀 */
  scythe: {
    sheets: ['swing-crimson', 'swing-gold', 'spikes-gold', 'twinkle-gold', 'spark-crimson', 'flare-gold'],
    flash: '255,220,200',
    proj: { sheet: 'swing-gold', size: .9, trail: 'spark-crimson', frame: 'life', spin: .04 },
    sigil: { sheet: 'swing-gold', size: 1.8, alpha: .38, vrot: -.002, frame: 9 },
    hit: (stage, scene, P, V, k, quiet) => {
      swing(stage, 'swing-crimson', P, V, k * 1.6, -2.2, 0, 1, 340);
      swing(stage, 'swing-gold', P, V, k * 1.3, -2.2, 60, .9, 340);
      stage.spawn({ sheet: 'spikes-gold', x: P.x, y: P.y + V * .2, size: V * .9 * k, size1: V * 1.2 * k, life: 500, delay: 200, alpha: .9, fadeIn: .05, fadeOut: .5, ease: 'out' });
      for (let i = 0; i < 4; i++) flare(stage, 'twinkle-gold', { x: P.x + (i - 1.5) * V * .4 * k, y: P.y - V * .5 * k }, V, k, .3, 1, 420, 1, 200 + i * 40);
      flare(stage, 'flare-gold', P, V, k, .5, 2.2, 260, 1, 200);
      burstSparks(stage, scene, P, 'spark-crimson', 16, .9 * k, { delay: 200 });
      sfx(scene, quiet, VENDOR('kenney/rpg/knife_slice.ogg'), 64, .5);
    },
  },
  /** 프로젝트 P(탈피): 껍질이 쩍 갈라져 뼈 조각이 튀고 검붉은 발톱 */
  molt: {
    sheets: ['bone-ivory', 'claw-ember', 'fire-crimson', 'thunder-blood', 'spark-crimson', 'flare-crimson'],
    flash: '255,200,190',
    proj: { sheet: 'bone-ivory', size: .3, trail: 'spark-crimson', spin: .05, frame: 1 },
    sigil: { sheet: 'bone-ivory', size: .9, alpha: .35, vrot: .001, frame: 0 },
    hit: (stage, scene, P, V, k, quiet) => {
      for (let i = 0; i < n(scene, 4, 2); i++) { const a = rand(0, 6.28), L = V * rand(.8, 1.2) * k; stage.spawn({ sheet: 'thunder-blood', x: P.x + Math.cos(a) * L / 2, y: P.y + Math.sin(a) * L / 2, size: V * .26, sy: L / (V * .26 * 8), rot: a + Math.PI / 2, life: 160, delay: i * 40, alpha: 1, fadeIn: .01, fadeOut: .4 }); }
      radial(stage, n(scene, 16, 8), (a, i) => ({ sheet: 'bone-ivory', frame: i % 4, x: P.x, y: P.y, size: V * rand(.16, .28) * k, vx: Math.cos(a) * rand(.45, .75) * k, vy: Math.sin(a) * rand(.45, .75) * k - .12, ay: .0022, vrot: rand(-.04, .04), rot: rand(0, 6.28), life: rand(650, 900), delay: 140, alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'claw-ember', x: P.x + (i - 1) * V * .25 * k, y: P.y, size: V * 1.5 * k, sy: 1.3, rot: .9, life: 300, delay: 160 + i * 35, alpha: 1, fadeIn: .02, fadeOut: .5 });
      flare(stage, 'flare-crimson', P, V, k, .5, 2.2, 240, 1, 140);
      burstSparks(stage, scene, P, 'spark-crimson', 14, .8 * k, { delay: 140 });
      sfx(scene, quiet, SFX('champion-glass-shatter.wav'), 50, .8);
    },
  },
  /** 산타 로지양: 눈보라가 흩어지고 선물 상자가 튀어 오름 */
  gift: {
    sheets: ['gift-box', 'spark-steel', 'twinkle-pale', 'ring-steel', 'dust-pale', 'flare-pale'],
    flash: '226,240,255',
    proj: { sheet: 'gift-box', size: .5, trail: 'twinkle-pale', spin: .006, trailSize: .12 },
    hit: (stage, scene, P, V, k, quiet) => {
      flare(stage, 'flare-pale', P, V, k, .5, 2, 280, .9);
      ring(stage, 'ring-steel', { x: P.x, y: P.y + V * .5 }, V, k, 1.2, 2.8, 560, .55, { sy: .36 });
      stage.spawn({ sheet: 'dust-pale', x: P.x, y: P.y + V * .5, size: V * 1.2 * k, size1: V * 2.6 * k, sy: .5, life: 760, alpha: .6, frame: 'life', ease: 'out' });
      // 눈송이·눈 결정이 사방으로 흩어짐
      for (let i = 0; i < n(scene, quiet ? 14 : 40, 12); i++) { const a = rand(0, 6.283), v = rand(.12, .6) * V / 100; stage.spawn({ dot: i % 5 ? 2 : 3, pal: 'ice', x: P.x, y: P.y, size: i % 5 ? rand(5, 12) : rand(15, 27), vx: Math.cos(a) * v, vy: Math.sin(a) * v - .1, ay: .00035, drag: .003, vrot: rand(-.004, .004), life: rand(900, 1500), alpha: 1, fadeIn: .01, fadeOut: .5 }); }
      const N = quiet ? 0 : n(scene, 5, 3);
      for (let i = 0; i < N; i++) stage.spawn({ sheet: 'gift-box', x: P.x, y: P.y, size: V * rand(.26, .4) * k, vx: (i - (N - 1) / 2) * .13 * k + rand(-.03, .03), vy: -rand(.5, .75), ay: .002, rot: rand(-.3, .3), vrot: rand(-.008, .008), life: 780, alpha: 1, fadeIn: .02, fadeOut: .75, ease: 'linear' });
      sfx(scene, quiet, VENDOR('kenney/interface/glass_001.wav'), 40, 1.5);
    },
  },
} satisfies Record<string, Style>;
export type StyleName = keyof typeof S0;
/** 카드마다 자기 상징으로만 터진다. 이름표(current)는 아래 공통 도구가 '이 카드에 어울리는가'를 가리는 데 쓴다 */
export const STYLES = Object.fromEntries(Object.entries(S0).map(([name, raw]) => {
  const style: Style = raw;
  const hit: HitFx = (...args) => { current = name; try { style.hit(...args); } finally { current = ''; } };
  return [name, { ...style, hit }];
})) as Record<StyleName, Style>;
export const styleSheets = (s: StyleName): SheetKey[] => [...STYLES[s].sheets, STYLES[s].proj.sheet, STYLES[s].proj.trail, ...(STYLES[s].sigil ? [STYLES[s].sigil!.sheet] : [])];

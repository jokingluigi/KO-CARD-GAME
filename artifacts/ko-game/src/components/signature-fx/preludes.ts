import type { SigCtx } from './cards';
import { around, center, rand, screenFlash, SFX, SYN, VENDOR, type Box, type Scene } from './kit';
import type { SheetKey, Stage } from './vfx';

/**
 * 레전더리 '등장 전 장면' (2026-12-23 대표님: 다른 레전더리도 스타킬러처럼).
 * 스타킬러가 좋았던 이유 = 카드가 내려앉기 전에 '그 캐릭터가 온다'는 장면이 먼저 깔리고(어둠·심장 소리·발소리·눈),
 * 소리가 점점 커지다가 착지 '쾅'으로 터진다. 이 파일은 카드마다 그 '오기 전' 장면만 더한다.
 * - 기존 등장·효과 연출(legends.ts·legends2.ts)은 그대로 이어진다.
 * - 화면 색 막은 ko-sig-dim(효과가 터지면 liftDim으로 걷힘), 움직임은 transform·opacity·입자 캔버스만.
 * - 캔버스는 떠 있는 카드·칸 둘레만큼만(렉 방지). 효과로 소환된 짧은 판에서는 틀지 않는다.
 */

type P = { x: number; y: number };
export type Prelude = { sheets: SheetKey[]; run: (ctx: SigCtx, k: Kit) => void };
type Kit = {
  scene: Scene;
  /** 착지까지 ms */
  L: number;
  /** 착지 ms 전 시각(0 아래로는 안 내려감) */
  pre: (ms: number) => number;
  /** 떠 있는 카드 가운데·크기 */
  h: P; W: number; H: number;
  /** 칸 가운데 */
  s: P;
  /** 떠 있는 카드·칸 둘레 캔버스 */
  stage: Stage;
  /** 화면 가로 전체 띠(위아래는 카드 둘레) */
  wide: () => Stage;
  /** 착지할 때까지 일정 간격으로 */
  every: (ms: number, fn: () => void, from?: number) => void;
  /** 상대 카드처럼 떨어진 곳까지 덮는 캔버스 */
  zone: (boxes: Box[]) => Stage;
};

/** 카드 뒤(날아오는 카드 아래)에 깔리는 색 막. 착지 뒤 조금 남았다가 효과가 터지면 걷힌다 */
function mood(ctx: SigCtx, background: string, depth = .8, from = 0) {
  const { scene } = ctx, total = ctx.landing + 1400;
  const node = scene.under('ko-sig-dim', { background });
  scene.play(node, [
    { opacity: 0 },
    { opacity: 0, offset: Math.min(.4, from / total) },
    { opacity: depth, offset: Math.min(.6, (from + 420) / total) },
    { opacity: depth, offset: Math.min(.97, (ctx.landing + 500) / total) },
    { opacity: 0 },
  ], total);
}
const radialBg = (inner: string, outer: string, at = '50% 45%') => `radial-gradient(ellipse 85% 60% at ${at}, rgba(${inner}), rgba(${outer}))`;

function kit(ctx: SigCtx): Kit {
  const { scene, hover, slot } = ctx;
  const h = center(hover), s = center(slot);
  const stage = scene.vfx('prelude', around([hover, slot], hover.width * .9));
  let wideStage: Stage | null = null;
  const band = around([hover, slot], hover.width * .5);
  return {
    scene, L: ctx.landing, pre: (ms) => Math.max(0, ctx.landing - ms), h, W: hover.width, H: hover.height, s, stage,
    wide: () => (wideStage ??= scene.vfx('prelude-wide', { left: 0, top: band.top, width: window.innerWidth, height: band.height })),
    zone: (boxes) => scene.vfx('prelude-zone', around([hover, ...boxes], hover.width * .5)),
    every: (ms, fn, from = 0) => {
      scene.later(() => {
        const stop = stage.emit(scene.low ? ms * 2 : ms, fn, Math.max(60, ctx.landing - from));
        scene.later(stop, Math.max(60, ctx.landing - from));
      }, from);
    },
  };
}

const R: Record<string, Prelude> = {};

// 디 오리진 — 차가운 쇳빛으로 판이 식고, 전류가 '지직' 튀며 스캔 광선이 위아래로 훑는다 → 기계가 깨어나는 소리
R['디 오리진'] = {
  sheets: ['thunder-steel', 'spark-steel', 'glow-cyan', 'streak-pale', 'gear-steel'],
  run: (ctx, k) => {
    mood(ctx, radialBg('4,14,20,.55', '0,4,8,.96'), .85);
    k.scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 40, 40, 6, .6);
    for (const [t, side] of [[k.pre(1000), -1], [k.pre(720), 1], [k.pre(430), -1]] as const) {
      k.scene.later(() => k.stage.spawn({ sheet: 'thunder-steel', x: k.h.x + side * k.W * .62, y: k.h.y, size: k.W * .34, sy: 2.6, life: 130, alpha: .95, fadeIn: .01, fadeOut: .5 }), t);
      k.scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 30, t, 5, 1.5);
    }
    // 스캔 광선: 위 → 아래 두 번
    for (const t of [k.pre(900), k.pre(520)]) k.scene.later(() => k.stage.spawn({ sheet: 'streak-pale', x: k.h.x, y: k.h.y - k.H * .7, size: k.W * 1.8, sy: .12, vy: k.H * 1.4 / 360, life: 360, alpha: .7, fadeIn: .1, fadeOut: .3, ease: 'linear' }), t);
    // 톱니가 천천히 돌며 카드 뒤에 떠오름
    k.stage.spawn({ sheet: 'gear-steel', x: k.h.x - k.W * .45, y: k.h.y - k.H * .2, size: k.W * .5, vrot: .002, life: k.L + 200, alpha: .55, fadeIn: .3, fadeOut: .2, ease: 'linear' });
    k.stage.spawn({ sheet: 'gear-steel', x: k.h.x + k.W * .48, y: k.h.y + k.H * .25, size: k.W * .38, vrot: -.003, life: k.L + 200, alpha: .5, fadeIn: .3, fadeOut: .2, ease: 'linear' });
    k.scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 54, k.pre(260), 7, 1.2);
  },
};

// 떼껄룩 — 판이 호박빛 어둠에 잠기고, 어둠 속에서 노란 고양이 눈이 이쪽저쪽에서 번쩍 → 낮게 '휙' 스치는 그림자
R['떼껄룩'] = {
  sheets: ['eye-gold', 'smoke-char', 'glow-ember'],
  run: (ctx, k) => {
    mood(ctx, radialBg('22,10,2,.6', '4,2,0,.97'), .88);
    const dir = ctx.mine ? 1 : -1;
    for (const [t, x, y] of [[k.pre(1050), -1.4, -.2], [k.pre(760), 1.3, .3], [k.pre(480), -1.1, .45]] as const) {
      k.scene.later(() => { k.wide().spawn({ sheet: 'eye-gold', x: k.h.x + x * k.W, y: k.h.y + y * k.H, size: k.W * .55, sy: .5, life: 260, alpha: 1, fadeIn: .15, fadeOut: .4 }); }, t);
      k.scene.sound(SYN('dodge-whoosh.mp3'), 26, t + 40, 5, 1.6);
    }
    k.every(60, () => k.stage.spawn({ sheet: 'smoke-char', x: k.h.x + rand(-1, 1) * k.W, y: k.h.y + k.H * rand(.3, .6), size: k.W * .5, size1: k.W, vx: dir * .06, life: 500, alpha: .35, fadeIn: .2, fadeOut: .5, ease: 'linear' }), k.pre(800));
    k.scene.sound(VENDOR('kenney/interface/scratch_001.wav'), 44, k.pre(300), 6, .8);
  },
};

// 떼껄룩(에스페란사) — 네온 간판이 '지직' 깜빡이듯 화면이 자홍·청록으로 번쩍이고, 노이즈 줄이 스친다
R['떼껄룩(에스페란사)'] = {
  sheets: ['glow-neon', 'glow-cyan', 'streak-pale', 'eye-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('20,2,24,.55', '2,0,6,.96'), .86);
    for (const [t, c] of [[k.pre(1000), '255,60,200'], [k.pre(880), '60,230,255'], [k.pre(560), '255,60,200'], [k.pre(500), '60,230,255']] as const) {
      screenFlash(k.scene, t, c, .18, 70);
      k.scene.later(() => k.wide().spawn({ sheet: 'streak-pale', x: window.innerWidth / 2, y: k.h.y + rand(-.6, .6) * k.H, size: window.innerWidth, sy: .05, life: 90, alpha: .6, fadeIn: .01, fadeOut: .5 }), t);
      k.scene.sound(VENDOR('kenney/interface/error_001.wav'), 18, t, 4, 1.8);
    }
    k.scene.later(() => k.wide().spawn({ sheet: 'eye-gold', x: k.h.x, y: k.h.y - k.H * .62, size: k.W * .8, sy: .45, life: 300, alpha: .9, fadeIn: .1, fadeOut: .4 }), k.pre(380));
  },
};

// 피 스타 세븐 — 무대 조명이 꺼지고 관중이 술렁 → 금빛 조명 두 줄기가 이리저리 훑다가 카드에 모이며 함성
R['피 스타 세븐'] = {
  sheets: ['pillar-gold', 'twinkle-gold', 'star-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,12,4,.5', '2,1,0,.97'), .9);
    k.scene.sound(SYN('crowd-murmur.wav'), 34, 0, 5);
    for (const side of [-1, 1]) {
      k.scene.later(() => k.wide().spawn({ sheet: 'pillar-gold', x: k.h.x + side * k.W * 1.4, y: k.h.y - k.H * .2, size: k.W * .7, sy: 3, vx: -side * k.W * 1.4 / Math.max(300, k.L - 300), rot: side * .25, vrot: -side * .0004, life: Math.max(300, k.L - 200), alpha: .55, fadeIn: .2, fadeOut: .15, ease: 'linear' }), 120);
    }
    k.every(70, () => k.stage.spawn({ sheet: 'twinkle-gold', x: k.h.x + rand(-1.1, 1.1) * k.W, y: k.h.y + rand(-.8, .8) * k.H, size: rand(10, 18), life: 420, alpha: 1, fadeIn: .3, fadeOut: .5 }), 200);
    k.scene.sound(VENDOR('ko-synth/camera-shutters.mp3'), 30, k.pre(700), 5);
    k.scene.sound(SYN('crowd-cheer.mp3'), 52, k.pre(150), 7);
  },
};

// RM우디르 — 땅이 울린다: 무거운 발소리 셋이 점점 커지며 화면이 흔들리고, 천장에서 돌가루가 떨어진다
R['RM우디르'] = {
  sheets: ['rubble', 'dust-pale', 'smoke-char'],
  run: (ctx, k) => {
    mood(ctx, radialBg('14,10,4,.5', '3,2,0,.95'), .82);
    for (let i = 0; i < 3; i++) {
      const t = k.pre(1100 - i * 330);
      k.scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 60 + i * 12, t, 7, .45);
      k.scene.sound(SFX('summon-bass-heavy.wav'), 30 + i * 10, t, 6, .8);
      ctx.shake(3 + i * 3, k.h.x, k.h.y, t);
      k.scene.later(() => { for (let j = 0; j < (k.scene.low ? 3 : 6); j++) k.wide().spawn({ sheet: j % 2 ? 'rubble' : 'dust-pale', frame: j % 4, x: k.h.x + rand(-1.6, 1.6) * k.W, y: k.h.y - k.H * rand(.6, .9), size: k.W * rand(.08, .16), vy: rand(.12, .25), ay: .0012, vrot: rand(-.02, .02), life: 700, alpha: .9, fadeIn: .05, fadeOut: .4, ease: 'linear' }); }, t + 30);
    }
    k.scene.sound(SYN('tension-drums.wav'), 40, k.pre(900), 6);
  },
};

// 가람 바르케인 — 칼바람이 분다: 바람 줄기가 화면을 가로로 몇 번 베고 지나가며 '쉭쉭', 마지막에 칼집에서 검을 뽑는 소리
R['가람 바르케인'] = {
  sheets: ['streak-pale', 'swing-pale', 'smoke-steel'],
  run: (ctx, k) => {
    mood(ctx, radialBg('6,10,12,.5', '0,2,3,.95'), .82);
    const dir = ctx.mine ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const t = k.pre(1100 - i * 210), y = k.h.y + (i - 1.5) * k.H * .35;
      k.scene.later(() => k.wide().spawn({ sheet: 'streak-pale', x: dir < 0 ? window.innerWidth + 40 : -40, y, size: window.innerWidth * .7, sy: .06, vx: -dir * -window.innerWidth * 2.2 / 300, life: 300, alpha: .75, fadeIn: .1, fadeOut: .4, ease: 'linear' }), t);
      k.scene.sound(SYN('dodge-whoosh.mp3'), 34 + i * 5, t, 5, 1.2 + i * .1);
    }
    k.scene.later(() => k.stage.spawn({ sheet: 'swing-pale', x: k.h.x, y: k.h.y, size: k.W * 1.8, rot: dir * -.4, life: 240, alpha: .9, fadeIn: .02, fadeOut: .5 }), k.pre(260));
    k.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 58, k.pre(260), 7, .7);
  },
};

// 헌터 에델바이스 — 사냥이 시작된다: 붉은 조준점이 상대 필드 위를 이리저리 훑고, 숨 참는 소리 → 조준이 카드 쪽으로 '찰칵'
R['헌터 에델바이스'] = {
  sheets: ['reticle-crimson', 'glow-crimson'],
  run: (ctx, k) => {
    mood(ctx, radialBg('18,2,4,.5', '3,0,1,.96'), .86);
    const foes = ctx.enemyCards().slice(0, 3), zone = k.zone(foes);
    const spots = (foes.length ? foes : [ctx.slot]).map(center);
    spots.forEach((p, i) => {
      const t = k.pre(1050 - i * 260);
      k.scene.later(() => zone.spawn({ sheet: 'reticle-crimson', x: p.x, y: p.y, size: k.W * .9, size1: k.W * .55, vrot: .004, life: 260, alpha: .95, fadeIn: .1, fadeOut: .4, ease: 'out' }), t);
      k.scene.sound(VENDOR('kenney/interface/click_001.wav'), 30, t + 200, 5, .8);
    });
    k.scene.sound(VENDOR('ko-synth/aim-tension.wav'), 48, k.pre(1000), 6, .8);
    k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 50, k.pre(520), 6, .9);
    k.scene.later(() => k.stage.spawn({ sheet: 'reticle-crimson', x: k.h.x, y: k.h.y, size: k.W * 1.6, size1: k.W * .95, vrot: -.005, life: 320, alpha: 1, fadeIn: .1, fadeOut: .5, ease: 'out' }), k.pre(330));
    k.scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 46, k.pre(60), 6, 1.4);
  },
};

// 로지양 — 카드 섞는 소리 '촤라락': 금빛 카드들이 떠 있는 카드 둘레를 원을 그리며 돌고, 한 장씩 뒤집힌다
R['로지양'] = {
  sheets: ['card-gold', 'spark-gold', 'twinkle-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,12,2,.45', '2,1,0,.95'), .8);
    const n = k.scene.low ? 5 : 9, T = Math.max(500, k.L - 150);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, r = k.W * .95;
      k.stage.spawn({ sheet: 'card-gold', frame: 0, x: k.h.x + Math.cos(a) * r, y: k.h.y + Math.sin(a) * r * .55, size: k.W * .32, vx: -Math.sin(a) * r * 2.2 / T, vy: Math.cos(a) * r * .55 * 2.2 / T, rot: a, vrot: .01, life: T, delay: i * 30, alpha: .95, fadeIn: .15, fadeOut: .25, ease: 'linear' });
    }
    for (let i = 0; i < 4; i++) k.scene.sound(VENDOR('hs-mixes/card-draw.wav'), 32 + i * 4, k.pre(1000 - i * 200), 5, 1.2 + i * .12);
    k.every(90, () => k.stage.spawn({ sheet: 'twinkle-gold', x: k.h.x + rand(-1, 1) * k.W, y: k.h.y + rand(-.7, .7) * k.H, size: rand(10, 16), life: 380, alpha: 1, fadeIn: .3, fadeOut: .5 }));
  },
};

// 하녀 판도라 — 밤이 내린다: 판이 짙은 남보랏빛으로 식고 종이 한 번 울리며, 은은한 달빛이 카드 위로 비친다
R['하녀 판도라'] = {
  sheets: ['glow-pale', 'feather-pale', 'smoke-violet'],
  run: (ctx, k) => {
    mood(ctx, radialBg('14,10,26,.45', '2,1,6,.96'), .88);
    k.scene.sound(SYN('ko-bell.mp3'), 34, 80, 5, .7);
    // 달 자체는 착지 연출(moonRise)이 띄운다. 여기선 위에서 비치는 은은한 달빛만
    k.stage.spawn({ sheet: 'glow-pale', x: k.h.x, y: k.h.y - k.H * .5, size: k.W * 1.4, size1: k.W * 1.8, life: k.L + 300, alpha: .22, fadeIn: .4, fadeOut: .3, ease: 'linear' });
    k.every(120, () => k.stage.spawn({ sheet: 'smoke-violet', x: k.h.x + rand(-1.2, 1.2) * k.W, y: k.h.y + k.H * rand(.2, .7), size: k.W * .7, size1: k.W * 1.2, vx: rand(-.03, .03), life: 900, alpha: .4, fadeIn: .2, fadeOut: .5, ease: 'linear' }));
    k.scene.sound(SYN('ko-bell.mp3'), 40, k.pre(380), 6, .55);
  },
};

// 늑대인간 판도라 — 붉은 달빛이 번지고 거친 숨소리, 발톱이 판을 긁는 소리
R['늑대인간 판도라'] = {
  sheets: ['glow-crimson', 'claw-ember'],
  run: (ctx, k) => {
    mood(ctx, radialBg('26,2,4,.5', '4,0,0,.96'), .9);
    k.stage.spawn({ sheet: 'glow-crimson', x: k.h.x, y: k.h.y - k.H * .7, size: k.W * 1.7, life: k.L + 300, alpha: .45, fadeIn: .4, fadeOut: .3, ease: 'linear' });
    k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 56, 100, 6, .75);
    k.scene.sound(VENDOR('kenney/interface/scratch_001.wav'), 40, k.pre(600), 6, .6);
    k.scene.sound(SYN('silence-smear.mp3'), 40, k.pre(350), 6, .55);
  },
};

// 헬퍼 — 말랑한 발소리 '톡톡톡': 민트색 발자국이 판 가장자리부터 칸까지 콩콩 찍히며 다가온다
R['헬퍼'] = {
  sheets: ['paw-mint', 'twinkle-mint', 'heart-pink'],
  run: (ctx, k) => {
    mood(ctx, radialBg('4,16,14,.35', '0,3,3,.9'), .7);
    const dir = ctx.mine ? 1 : -1, n = 5;
    for (let i = 0; i < n; i++) {
      const p = i / (n - 1), t = 120 + p * Math.max(300, k.L - 420);
      const x = k.s.x - dir * k.W * (2.4 - p * 2.2), y = k.s.y + (i % 2 ? -1 : 1) * k.H * .12;
      k.scene.later(() => k.wide().spawn({ sheet: 'paw-mint', x, y, size: k.W * .26, rot: dir * 1.57, life: 700, alpha: .95, fadeIn: .05, fadeOut: .6, ease: 'out' }), t);
      k.scene.sound(VENDOR('kenney/interface/drop_001.wav'), 22 + i * 3, t, 4, 1.3 + i * .05);
    }
    k.every(110, () => k.stage.spawn({ sheet: 'twinkle-mint', x: k.h.x + rand(-1, 1) * k.W, y: k.h.y + rand(-.7, .7) * k.H, size: rand(10, 16), life: 420, alpha: 1, fadeIn: .3, fadeOut: .5 }));
    k.scene.later(() => k.stage.spawn({ sheet: 'heart-pink', x: k.h.x, y: k.h.y - k.H * .62, size: k.W * .3, size1: k.W * .4, vy: -.05, life: 420, alpha: 1, fadeIn: .1, fadeOut: .5 }), k.pre(300));
  },
};

// 엄청난 현상수배서 — 휘이잉 바람: 종이 쪼가리들이 화면을 가로질러 날리고, 현상수배서 한 장이 빙글빙글 날아든다
R['엄청난 현상수배서'] = {
  sheets: ['page-pale', 'poster-wanted', 'smoke-char'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,12,6,.45', '3,2,1,.94'), .82);
    const dir = ctx.mine ? 1 : -1;
    k.scene.sound(SYN('dodge-whoosh.mp3'), 40, 60, 5, .55);
    k.every(70, () => k.wide().spawn({ sheet: 'page-pale', frame: Math.floor(rand(0, 4)), x: dir > 0 ? -30 : window.innerWidth + 30, y: k.h.y + rand(-.9, .9) * k.H, size: k.W * rand(.14, .22), vx: dir * rand(.9, 1.4), vy: rand(-.05, .05), rot: rand(0, 6.28), vrot: rand(-.02, .02), life: 520, alpha: .9, fadeIn: .05, fadeOut: .2, ease: 'linear' }), 120);
    k.scene.later(() => k.wide().spawn({ sheet: 'poster-wanted', x: dir > 0 ? -60 : window.innerWidth + 60, y: k.h.y - k.H * .3, size: k.W * .7, vx: dir * (window.innerWidth / 2 + 60) / 520, vy: .05, rot: -dir * .8, vrot: dir * .012, life: 520, alpha: 1, fadeIn: .05, fadeOut: .25, ease: 'linear' }), k.pre(800));
    k.scene.sound(SYN('dodge-whoosh.mp3'), 52, k.pre(700), 6, .8);
    k.scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 46, k.pre(280), 6);
  },
};

// 소버린 — 정적: 바람 소리만 남고 종이 '뎅' 한 번, 심장 소리 둘 → 총잡이의 결투 직전
R['소버린'] = {
  sheets: ['dust-pale', 'smoke-char', 'flare-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('18,12,4,.45', '3,2,0,.96'), .86);
    k.scene.sound(SYN('ko-bell.mp3'), 44, 100, 6, .5);
    k.every(90, () => k.wide().spawn({ sheet: 'dust-pale', frame: Math.floor(rand(0, 4)), x: -20, y: k.s.y + rand(-.3, .6) * k.H, size: k.W * rand(.1, .2), vx: rand(.5, .8), vy: rand(-.02, .02), vrot: .01, life: 900, alpha: .6, fadeIn: .1, fadeOut: .3, ease: 'linear' }));
    k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 52, k.pre(700), 6, .7);
    k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 58, k.pre(380), 6, .72);
    k.scene.later(() => k.stage.spawn({ sheet: 'flare-gold', x: k.h.x + (ctx.mine ? 1 : -1) * k.W * .4, y: k.h.y - k.H * .1, size: k.W * .2, size1: k.W * .7, life: 160, alpha: 1, fadeIn: .1, fadeOut: .4 }), k.pre(140));
  },
};

// 무지개 구슬마스터 — 여섯 빛깔 구슬이 하나씩 켜지며 '띠링' 음계가 올라가고, 카드 둘레를 돈다
R['무지개 구슬마스터'] = {
  sheets: ['glow-ember', 'glow-gold', 'glow-green', 'glow-cyan', 'glow-neon', 'glow-mint', 'spark-rainbow'],
  run: (ctx, k) => {
    mood(ctx, radialBg('10,8,14,.45', '1,1,3,.95'), .85);
    const cols: SheetKey[] = ['glow-ember', 'glow-gold', 'glow-green', 'glow-cyan', 'glow-neon', 'glow-mint'];
    const T = Math.max(500, k.L - 80);
    cols.forEach((sheet, i) => {
      const t = Math.max(0, k.L - 1200) + i * Math.max(70, (Math.min(k.L, 1200) - 300) / 6);
      const a = i / 6 * Math.PI * 2, r = k.W * .85;
      k.scene.later(() => k.stage.spawn({ sheet, x: k.h.x + Math.cos(a) * r, y: k.h.y + Math.sin(a) * r * .6, size: k.W * .3, vx: -Math.sin(a) * r * 1.6 / T, vy: Math.cos(a) * r * .6 * 1.6 / T, life: Math.max(200, k.L - t), alpha: 1, fadeIn: .15, fadeOut: .2, ease: 'linear' }), t);
      k.scene.sound(SYN('coin-tick.mp3'), 34, t, 5, 1 + i * .12);
    });
  },
};

// 하늘을 떨구는 자 — 하늘이 어두워지고 바람이 '휘익', 위에서 불똥 섞인 별똥이 몇 줄기 떨어진다(떨어질 자리 바닥이 붉게 달아오름)
R['하늘을 떨구는 자'] = {
  sheets: ['streak-pale', 'fire-ember', 'glow-ember', 'spark-ember'],
  run: (ctx, k) => {
    mood(ctx, radialBg('20,8,2,.5', '3,1,0,.96'), .88);
    for (let i = 0; i < 3; i++) {
      const t = k.pre(1100 - i * 280), x = k.s.x + (i - 1) * k.W * 1.1;
      k.scene.later(() => {
        k.wide().spawn({ sheet: 'fire-ember', x: x + k.W * .6, y: k.h.y - k.H * 1.2, size: k.W * .5, vx: -k.W * .6 / 260, vy: k.H * 1.6 / 260, rot: 2.5, life: 260, alpha: 1, fadeIn: .05, fadeOut: .3, ease: 'linear' });
        k.wide().spawn({ sheet: 'streak-pale', x: x + k.W * .3, y: k.h.y - k.H * .6, size: k.H * 1.4, sy: .08, rot: 2.1, life: 200, alpha: .6, fadeIn: .1, fadeOut: .5 });
      }, t);
      k.scene.sound(SYN('dodge-whoosh.mp3'), 34 + i * 6, t, 5, .6);
    }
    k.scene.later(() => k.stage.spawn({ sheet: 'glow-ember', x: k.s.x, y: k.s.y + k.H * .3, size: k.W * .6, size1: k.W * 1.8, sy: .35, life: Math.max(200, 600), alpha: .55, fadeIn: .5, fadeOut: .3, ease: 'in' }), k.pre(620));
    k.scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), 46, k.pre(500), 6, .6);
  },
};

// 나토마토(에스페란사) — 링 아나운서처럼: 화면에 별 폭죽이 '팡팡', 관중 함성이 차오른다
R['나토마토(에스페란사)'] = {
  sheets: ['burst-gold', 'spark-rainbow', 'star-gold', 'confetti'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,10,4,.4', '2,1,0,.94'), .82);
    k.scene.sound(SYN('crowd-stomp-clap.mp3'), 40, 60, 5);
    for (let i = 0; i < 3; i++) {
      const t = k.pre(1050 - i * 280), x = k.h.x + (i - 1) * k.W * 1.1, y = k.h.y - k.H * rand(.5, .8);
      k.scene.later(() => { k.wide().spawn({ sheet: 'burst-gold', x, y, size: k.W * .3, size1: k.W * 1.1, life: 420, alpha: .9, frame: 'life', ease: 'out' }); for (let j = 0; j < 8; j++) k.wide().spawn({ sheet: 'spark-rainbow', frame: j % 6, x, y, size: 12, vx: Math.cos(j * .8) * .25, vy: Math.sin(j * .8) * .25, ay: .0006, stretch: 1.4, life: 500, alpha: 1, fadeIn: .02, fadeOut: .5 }); }, t);
      k.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 30, t, 5, 1.6);
    }
    k.scene.sound(SYN('crowd-roar.mp3'), 50, k.pre(260), 7);
  },
};

// 리온 — 검이 칼집에서 '스르릉' 뽑히는 소리, 금빛 검광이 X자로 두 번 스치고, 칸 위에 빛줄기가 내려꽂힐 자리를 비춘다
R['리온'] = {
  sheets: ['swing-gold', 'pillar-gold', 'spark-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,12,4,.45', '2,1,0,.95'), .84);
    k.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 46, k.pre(1100), 6, .55);
    for (const [t, rot] of [[k.pre(850), -.7], [k.pre(620), .7]] as const) {
      k.scene.later(() => k.stage.spawn({ sheet: 'swing-gold', x: k.h.x, y: k.h.y, size: k.W * 1.9, rot, life: 220, alpha: .95, fadeIn: .02, fadeOut: .5 }), t);
      k.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 52, t, 6, 1.1);
    }
    k.scene.later(() => k.stage.spawn({ sheet: 'pillar-gold', x: k.s.x, y: k.s.y - k.H * .5, size: k.W * .55, sy: 3, life: 380, alpha: .7, fadeIn: .3, fadeOut: .4 }), k.pre(420));
  },
};

// 조킹루이지(로마니 마피아) — 먹물 같은 어둠이 가장자리부터 번지고, 지팡이 '탁·탁·탁' → 모자 그림자
R['조킹루이지(로마니 마피아)'] = {
  sheets: ['smoke-ink', 'ink-splat', 'glow-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('6,5,3,.55', '0,0,0,.98'), .9);
    k.every(80, () => { const side = Math.random() < .5 ? -1 : 1; k.wide().spawn({ sheet: 'smoke-ink', x: side < 0 ? 0 : window.innerWidth, y: k.h.y + rand(-.9, .9) * k.H, size: k.W * .9, size1: k.W * 1.6, vx: -side * .12, rot: rand(0, 6.28), life: 900, alpha: .8, fadeIn: .2, fadeOut: .4, ease: 'linear' }); });
    for (let i = 0; i < 3; i++) { const t = k.pre(900 - i * 240); k.scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 40 + i * 6, t, 6, 1.4); k.scene.later(() => k.stage.spawn({ sheet: 'ink-splat', x: k.s.x + (i - 1) * k.W * .4, y: k.s.y + k.H * .42, size: k.W * .3, sy: .4, life: 500, alpha: .8, fadeIn: .02, fadeOut: .6 }), t); }
  },
};

// 블랙 마카롱(로마니 마피아) — 연기 자욱한 뒷골목: 먹빛 연기 + 동전 굴러가는 소리, 금빛 반지 반짝
R['블랙 마카롱(로마니 마피아)'] = {
  sheets: ['smoke-ink', 'smoke-char', 'twinkle-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('8,6,4,.5', '0,0,0,.97'), .88);
    k.every(90, () => k.stage.spawn({ sheet: Math.random() < .5 ? 'smoke-ink' : 'smoke-char', x: k.h.x + rand(-1.2, 1.2) * k.W, y: k.h.y + k.H * rand(.2, .8), size: k.W * .8, size1: k.W * 1.4, vy: -.03, rot: rand(0, 6.28), life: 1000, alpha: .55, fadeIn: .2, fadeOut: .5, ease: 'linear' }));
    k.scene.sound(VENDOR('kenney/rpg/handle_coins.ogg'), 36, k.pre(900), 5, .8);
    k.scene.later(() => k.stage.spawn({ sheet: 'twinkle-gold', x: k.h.x + k.W * .3, y: k.h.y + k.H * .1, size: k.W * .3, life: 360, alpha: 1, fadeIn: .3, fadeOut: .5 }), k.pre(420));
    k.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 30, k.pre(420), 5, 1.6);
  },
};

// 퀘스쳔 — 도화선이 '치이익' 타들어 가고 작은 불꽃이 하나둘 솟더니, 카드 위로 물음표 같은 불꽃
R['퀘스쳔'] = {
  sheets: ['spark-ember', 'spark-rainbow', 'burst-violet'],
  run: (ctx, k) => {
    mood(ctx, radialBg('12,6,16,.45', '2,1,3,.95'), .84);
    k.scene.sound(VENDOR('hs-mixes/rope-ignite.wav'), 40, 80, 5);
    k.every(45, () => k.stage.spawn({ sheet: 'spark-ember', x: k.h.x + rand(-.8, .8) * k.W, y: k.h.y + k.H * .7, size: rand(8, 12), vx: rand(-.05, .05), vy: -rand(.15, .3), ay: .0004, stretch: 1.4, life: 500, alpha: 1, fadeIn: .02, fadeOut: .5 }), 120);
    for (let i = 0; i < 2; i++) { const t = k.pre(800 - i * 300); k.scene.later(() => k.wide().spawn({ sheet: 'burst-violet', x: k.h.x + (i ? 1 : -1) * k.W * .9, y: k.h.y - k.H * .6, size: k.W * .3, size1: k.W * 1, life: 420, alpha: .9, frame: 'life', ease: 'out' }), t); k.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 26, t, 5, 1.8); }
  },
};

// 조킹루이지 — 무대 조명 '탁'! 보랏빛 원 조명이 떨어지고, 트럼프 카드가 공중에서 뒤집히며 흩날린다
R['조킹루이지'] = {
  sheets: ['card-gold', 'glow-neon', 'spark-rainbow'],
  run: (ctx, k) => {
    mood(ctx, radialBg('14,4,20,.45', '1,0,3,.97'), .9);
    k.scene.sound(VENDOR('kenney/interface/bong_001.wav'), 36, 100, 6, .7);
    k.stage.spawn({ sheet: 'glow-neon', x: k.h.x, y: k.h.y, size: k.W * 1.8, life: k.L + 200, alpha: .3, fadeIn: .2, fadeOut: .3, ease: 'linear' });
    k.every(110, () => k.stage.spawn({ sheet: 'card-gold', frame: 0, x: k.h.x + rand(-1.2, 1.2) * k.W, y: k.h.y - k.H * rand(.6, 1), size: k.W * .22, vy: rand(.08, .14), vx: rand(-.04, .04), rot: rand(0, 6.28), vrot: rand(-.02, .02), life: 900, alpha: .95, fadeIn: .1, fadeOut: .4, ease: 'linear' }), 150);
    k.scene.sound(VENDOR('hs-mixes/card-draw.wav'), 40, k.pre(500), 6, 1.4);
  },
};

// 도적왕 브리간다 — 어둠 속 금화 짤랑, 금빛이 여기저기서 반짝이다가 위에서 금화가 우수수
R['도적왕 브리간다'] = {
  sheets: ['coin-gold', 'twinkle-gold', 'star-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,12,2,.45', '2,1,0,.96'), .86);
    k.every(80, () => k.wide().spawn({ sheet: 'twinkle-gold', x: k.h.x + rand(-2, 2) * k.W, y: k.h.y + rand(-1, 1) * k.H, size: rand(8, 16), life: 380, alpha: 1, fadeIn: .3, fadeOut: .5 }));
    k.scene.sound(VENDOR('kenney/rpg/handle_coins.ogg'), 34, 120, 5, .9);
    k.scene.later(() => { for (let i = 0; i < (k.scene.low ? 8 : 16); i++) k.stage.spawn({ sheet: 'coin-gold', frame: 'life', x: k.h.x + rand(-1, 1) * k.W, y: k.h.y - k.H * rand(.7, 1.1), size: k.W * rand(.12, .18), vy: rand(.2, .35), ay: .0012, vrot: rand(-.02, .02), life: 700, delay: i * 25, alpha: 1, fadeIn: .05, fadeOut: .3, ease: 'linear' }); }, k.pre(650));
    k.scene.sound(VENDOR('kenney/rpg/handle_coins.ogg'), 56, k.pre(550), 6, 1.1);
  },
};

// 리브, 지식의 천사 — 하늘에서 빛줄기가 내려오고 책장 넘기는 소리, 룬 글자가 떠올라 돈다
R['리브, 지식의 천사'] = {
  sheets: ['pillar-gold', 'page-pale', 'rune-pale', 'feather-pale'],
  run: (ctx, k) => {
    mood(ctx, radialBg('14,14,24,.35', '1,1,4,.94'), .82);
    k.stage.spawn({ sheet: 'pillar-gold', x: k.h.x, y: k.h.y - k.H * .4, size: k.W * .9, sy: 3, life: k.L + 200, alpha: .5, fadeIn: .3, fadeOut: .2, ease: 'linear' });
    k.stage.spawn({ sheet: 'rune-pale', x: k.h.x, y: k.h.y, size: k.W * 1.3, size1: k.W * 1.6, vrot: .003, life: k.L + 200, alpha: .6, fadeIn: .3, fadeOut: .2, ease: 'linear' });
    k.every(100, () => k.stage.spawn({ sheet: 'page-pale', frame: Math.floor(rand(0, 4)), x: k.h.x + rand(-1, 1) * k.W, y: k.h.y - k.H * rand(.5, .9), size: k.W * .18, vy: .06, vx: rand(-.04, .04), vrot: rand(-.01, .01), life: 900, alpha: .9, fadeIn: .1, fadeOut: .4, ease: 'linear' }));
    for (let i = 0; i < 3; i++) k.scene.sound(VENDOR('hs-mixes/card-draw.wav'), 26, k.pre(1000 - i * 250), 5, .9 + i * .1);
    k.scene.sound(VENDOR('hs-mixes/legendary-riser.wav'), 36, k.pre(900), 6, 1.1);
  },
};

// 네브라, 어둠의 천사 — 검보라 깃털이 하늘에서 거꾸로 흩날리며 내려오고, 날갯짓 소리 두 번
R['네브라, 어둠의 천사'] = {
  sheets: ['feather-dark', 'smoke-violet', 'glow-neon'],
  run: (ctx, k) => {
    mood(ctx, radialBg('14,4,20,.5', '1,0,3,.97'), .9);
    k.every(70, () => k.wide().spawn({ sheet: 'feather-dark', frame: Math.floor(rand(0, 4)), x: k.h.x + rand(-2, 2) * k.W, y: k.h.y - k.H * rand(.8, 1.1), size: k.W * rand(.14, .22), vy: rand(.08, .14), vx: rand(-.05, .05), rot: rand(0, 6.28), vrot: rand(-.006, .006), life: 1200, alpha: .9, fadeIn: .1, fadeOut: .4, ease: 'linear' }));
    for (const t of [k.pre(900), k.pre(480)]) k.scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 50, t, 6, .6);
  },
};

// 카르자엘, 파괴의 천사 — 붉은 하늘이 갈라지듯 번개, 우르릉 → 불티가 비처럼
R['카르자엘, 파괴의 천사'] = {
  sheets: ['thunder-blood', 'spark-crimson', 'fire-crimson'],
  run: (ctx, k) => {
    mood(ctx, radialBg('28,4,2,.5', '4,0,0,.97'), .9);
    for (const t of [k.pre(1050), k.pre(560)]) {
      k.scene.later(() => k.wide().spawn({ sheet: 'thunder-blood', x: k.h.x + rand(-1.2, 1.2) * k.W, y: k.h.y - k.H * .3, size: k.W * .5, sy: 4, life: 140, alpha: 1, fadeIn: .01, fadeOut: .5 }), t);
      screenFlash(k.scene, t, '255,80,40', .25, 90);
      k.scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), 52, t, 6, .8);
    }
    k.every(50, () => k.wide().spawn({ sheet: 'spark-crimson', x: k.h.x + rand(-2, 2) * k.W, y: k.h.y - k.H, size: rand(8, 12), vy: rand(.25, .4), vx: rand(-.05, .05), stretch: 1.6, life: 700, alpha: 1, fadeIn: .05, fadeOut: .4 }), 200);
  },
};

// 퍼플레인 — 보랏빛 비가 쏟아진다: 빗줄기와 빗소리 같은 낮은 울림, 천둥 한 번
R['퍼플레인'] = {
  sheets: ['rain-violet', 'splash-violet', 'thunder-steel'],
  run: (ctx, k) => {
    mood(ctx, radialBg('12,4,20,.5', '1,0,3,.96'), .88);
    k.every(30, () => k.wide().spawn({ sheet: 'rain-violet', x: k.h.x + rand(-2.2, 2.2) * k.W, y: k.h.y - k.H * 1.1, size: k.W * .25, vy: .9, vx: -.08, life: 500, alpha: .7, fadeIn: .05, fadeOut: .2, ease: 'linear' }));
    k.scene.sound(SYN('silence-smear.mp3'), 34, 60, 5, .5);
    k.scene.later(() => k.wide().spawn({ sheet: 'thunder-steel', x: k.h.x + k.W * 1.2, y: k.h.y - k.H * .4, size: k.W * .4, sy: 4, life: 130, alpha: 1, fadeIn: .01, fadeOut: .5 }), k.pre(600));
    screenFlash(k.scene, k.pre(600), '200,170,255', .22, 90);
    k.scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), 48, k.pre(600), 6, .7);
  },
};

// 루나 MK.사일런스 — 기계 경고음 '삐-' 과 붉은 조준 레이저, 소리가 점점 먹먹해진다(침묵)
R['루나 MK.사일런스'] = {
  sheets: ['reticle-crimson', 'streak-pale', 'glow-cyan'],
  run: (ctx, k) => {
    mood(ctx, radialBg('4,10,16,.5', '0,1,3,.97'), .88);
    k.scene.sound(SYN('boss-siren.mp3'), 26, 80, 5, 1.3);
    const boxes = ctx.enemyCards().slice(0, 2), zone = k.zone(boxes);
    boxes.map(center).forEach((p, i) => { const t = k.pre(900 - i * 260); k.scene.later(() => zone.spawn({ sheet: 'reticle-crimson', x: p.x, y: p.y, size: k.W * .8, size1: k.W * .5, life: 260, alpha: 1, fadeIn: .1, fadeOut: .4, ease: 'out' }), t); k.scene.sound(VENDOR('kenney/interface/confirmation_001.wav'), 26, t, 5, 1.6); });
    k.scene.sound(SYN('silence-smear.mp3'), 44, k.pre(400), 6, .6);
  },
};

// 레인보우 라이더 — 질주: 속도선이 화면을 가르고 엔진처럼 낮은 울림이 커진다, 무지개 불티가 꼬리처럼
R['레인보우 라이더'] = {
  sheets: ['speedlines', 'spark-rainbow'],
  run: (ctx, k) => {
    mood(ctx, radialBg('10,8,14,.4', '1,1,2,.94'), .8);
    k.scene.later(() => k.stage.spawn({ sheet: 'speedlines', x: k.h.x, y: k.h.y, size: k.W * 3.2, size1: k.W * 1.6, life: Math.max(300, k.L - 300), alpha: .5, fadeIn: .2, fadeOut: .2, ease: 'in' }), 200);
    k.every(40, () => k.wide().spawn({ sheet: 'spark-rainbow', frame: Math.floor(rand(0, 6)), x: k.h.x + rand(-2, 2) * k.W, y: k.h.y + rand(-.8, .8) * k.H, size: 12, vx: (ctx.mine ? -1 : 1) * .6, stretch: 2.4, life: 300, alpha: 1, fadeIn: .05, fadeOut: .5 }), 200);
    k.scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 40, k.pre(1000), 6, .7);
    k.scene.sound(SYN('dodge-whoosh.mp3'), 50, k.pre(300), 6, .9);
  },
};

// 플래티넘 구슬마스터 — 골드가 쌓이는 소리: 금빛 동전 탑이 칸에서 솟고 '짤랑짤랑' 점점 빨라진다
R['플래티넘 구슬마스터'] = {
  sheets: ['coin-gold', 'twinkle-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('14,12,6,.4', '2,2,1,.95'), .84);
    for (let i = 0; i < 5; i++) { const t = k.pre(1100 - i * 190); k.scene.sound(SYN('coin-tick.mp3'), 32 + i * 4, t, 5, 1 + i * .1); k.scene.later(() => k.stage.spawn({ sheet: 'coin-gold', frame: 'life', x: k.s.x + rand(-.2, .2) * k.W, y: k.s.y + k.H * (.3 - i * .12), size: k.W * .3, life: 1200, alpha: 1, fadeIn: .05, fadeOut: .3 }), t); }
    k.every(90, () => k.stage.spawn({ sheet: 'twinkle-gold', x: k.h.x + rand(-1, 1) * k.W, y: k.h.y + rand(-.7, .7) * k.H, size: rand(10, 16), life: 380, alpha: 1, fadeIn: .3, fadeOut: .5 }));
  },
};

// 플래티넘 구슬마스터(좀비) — 녹색 독안개가 바닥을 기고, 땅 밑에서 '쿵쿵' 긁는 소리
R['플래티넘 구슬마스터(좀비)'] = {
  sheets: ['smoke-green', 'skull-green', 'glow-green'],
  run: (ctx, k) => {
    mood(ctx, radialBg('4,16,4,.5', '0,3,0,.97'), .9);
    k.every(80, () => k.wide().spawn({ sheet: 'smoke-green', x: k.s.x + rand(-2, 2) * k.W, y: k.s.y + k.H * rand(.2, .6), size: k.W * .8, size1: k.W * 1.5, vx: rand(-.05, .05), rot: rand(0, 6.28), life: 1000, alpha: .5, fadeIn: .2, fadeOut: .5, ease: 'linear' }));
    for (let i = 0; i < 3; i++) { const t = k.pre(1000 - i * 300); k.scene.sound(VENDOR('kenney/impact/impact_soft_heavy_000.ogg'), 40 + i * 8, t, 6, .6); ctx.shake(2 + i, k.s.x, k.s.y, t); }
    k.scene.later(() => k.stage.spawn({ sheet: 'skull-green', x: k.s.x, y: k.s.y, size: k.W * .5, size1: k.W * .8, life: 420, alpha: .8, fadeIn: .2, fadeOut: .5 }), k.pre(420));
  },
};

// 위마리 — 잔 부딪치는 소리 '쨍', 금빛 거품이 피어오르고 축제 분위기
R['위마리'] = {
  sheets: ['bubble-gold', 'foam-gold', 'twinkle-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,12,4,.35', '2,1,0,.9'), .72);
    k.every(60, () => k.stage.spawn({ sheet: 'bubble-gold', x: k.h.x + rand(-1.1, 1.1) * k.W, y: k.h.y + k.H * rand(.4, .9), size: k.W * rand(.06, .12), vy: -rand(.08, .16), life: 900, alpha: .9, fadeIn: .2, fadeOut: .5 }));
    for (const t of [k.pre(900), k.pre(400)]) k.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 42, t, 6, 1.2);
    k.scene.sound(SYN('crowd-cheer.mp3'), 34, k.pre(250), 6);
  },
};

/** 효과로 소환된 짧은 판은 건너뛴다. 연출을 못 트는 조건은 startSignature가 이미 걸렀다 */
export function startPrelude(name: string | undefined, ctx: SigCtx) {
  const p = name ? R[name] : undefined;
  if (!p || ctx.short || ctx.landing < 450) return;
  try { p.run(ctx, kit(ctx)); } catch { /* 연출 전용: 실패해도 게임에는 영향 없음 */ }
}
export const PRELUDE_SHEETS: Record<string, readonly SheetKey[]> = Object.fromEntries(Object.entries(R).map(([n, p]) => [n, p.sheets]));
export const PRELUDE_NAMES = Object.keys(R);

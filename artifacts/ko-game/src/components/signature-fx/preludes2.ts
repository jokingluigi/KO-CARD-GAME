import type { SigCtx } from './cards';
import { rand, screenFlash, SFX, SYN, VENDOR, type Box } from './kit';
import { kit, mood, R as LEGEND, radialBg, type Kit, type Prelude } from './preludes';
import type { SheetKey } from './vfx';

/**
 * '등장 전 장면' 2부 (2026-12-23 대표님: "챔피언 등급이나 피니셔도 그런 효과 넣으면 좋을 거 같다")
 * - CHAMPION: 챔피언 등급 선수. 대부분 피니셔·퇴장 효과로 소환되므로 '효과로 소환된 판'에서도 튼다(같은 순간 하나만).
 * - MORE: 1부에 빠졌던 레전더리.
 * - FINISHER: 피니셔 카드 화면이 깨진 뒤, 대상에게 닿기 전 0.7초 안팎의 '필살기 직전' 장면.
 */
const CHAMPION: Record<string, Prelude> = {};
const MORE: Record<string, Prelude> = {};
/** ms = 이 장면의 길이(이만큼 뒤에 피니셔 본 연출이 시작된다) */
const FINISHER: Record<string, Prelude & { ms: number }> = {};
const any4 = () => Math.floor(rand(0, 4));

/** 카드·칸으로 빨려 드는 입자 한 줌 */
function pull(k: Kit, sheet: SheetKey, to: { x: number; y: number }, r: number, size: number, life = 420, wide = false) {
  const a = rand(0, 6.28), x = to.x + Math.cos(a) * r, y = to.y + Math.sin(a) * r * .8;
  (wide ? k.wide() : k.stage).spawn({ sheet, x, y, size, size1: size * .4, vx: (to.x - x) / life, vy: (to.y - y) / life, stretch: 1.8, life, alpha: 1, fadeIn: .15, fadeOut: .2, ease: 'linear' });
}
/** 천둥 한 줄기 + 번쩍 + 우르릉 */
function strike(k: Kit, sheet: SheetKey, t: number, x: number, rgb: string, flash = .25, volume = 52) {
  k.scene.later(() => k.wide().spawn({ sheet, x, y: k.h.y - k.H * .2, size: k.W * .5, sy: 4, life: 150, alpha: 1, fadeIn: .01, fadeOut: .5 }), t);
  screenFlash(k.scene, t, rgb, flash, 90);
  k.scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), volume, t, 6, .8);
}

// ═══ 챔피언 등급 선수 ═══

// 리온(각성) — 쓰러진 동료들의 검이 하늘에서 하나씩 내려와 꽂히고, 빛이 그 검들에서 카드로 모인다
CHAMPION['리온(각성)'] = {
  sheets: ['sword-gold', 'pillar-gold', 'spark-gold', 'halo-ring-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('22,16,4,.45', '2,1,0,.97'), .9);
    [-1.35, 1.35, -.8, .8].forEach((dx, i) => {
      const t = k.pre(1050 - i * 190), x = k.h.x + dx * k.W, y = k.h.y + k.H * .45;
      k.scene.later(() => k.wide().spawn({ sheet: 'sword-gold', rot: Math.PI / 2, x, y: y - k.H * 1.1, size: k.W * .5, vy: k.H * 1.1 / 130, life: 130, alpha: 1, fadeIn: .05, fadeOut: .01, ease: 'linear' }), t);
      k.scene.later(() => k.wide().spawn({ sheet: 'sword-gold', rot: Math.PI / 2, x, y, size: k.W * .5, life: Math.max(250, k.L - t), alpha: 1, fadeIn: .01, fadeOut: .25 }), t + 130);
      k.scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 46 + i * 5, t + 120, 6, .8 + i * .08);
      ctx.shake(2 + i, x, y, t + 130);
    });
    k.stage.spawn({ sheet: 'pillar-gold', x: k.h.x, y: k.h.y - k.H * .3, size: k.W, sy: 3, life: k.L + 150, alpha: .5, fadeIn: .5, fadeOut: .15, ease: 'linear' });
    k.every(45, () => pull(k, 'spark-gold', k.h, k.W * 1.3, 14), 350);
    k.scene.later(() => k.stage.spawn({ sheet: 'halo-ring-gold', x: k.h.x, y: k.h.y, size: k.W * 2.2, size1: k.W * 1.2, life: 340, alpha: .9, fadeIn: .2, fadeOut: .4, ease: 'in' }), k.pre(360));
    k.scene.sound(VENDOR('hs-mixes/champion-riser.wav'), 50, k.pre(1000), 7);
  },
};

// 하늘을 떨구는 자(각성) — 하늘이 통째로 내려앉는다: 바위와 불덩이가 쏟아지고 화면이 점점 세게 흔들린다
CHAMPION['하늘을 떨구는 자(각성)'] = {
  sheets: ['rubble', 'fire-ember', 'glow-ember', 'dust-pale', 'thunder-ember'],
  run: (ctx, k) => {
    mood(ctx, radialBg('30,10,2,.5', '4,1,0,.97'), .92);
    strike(k, 'thunder-ember', k.pre(1050), k.h.x - k.W, '255,170,90');
    k.every(95, () => {
      const x = k.h.x + rand(-1.8, 1.8) * k.W;
      k.wide().spawn({ sheet: 'fire-ember', x: x + k.W * .4, y: k.h.y - k.H * 1.1, size: k.W * rand(.3, .55), vx: -k.W * .4 / 300, vy: k.H * 1.9 / 300, rot: 2.8, life: 300, alpha: 1, fadeIn: .05, fadeOut: .2, ease: 'linear' });
      k.wide().spawn({ sheet: 'rubble', frame: any4(), x, y: k.h.y - k.H, size: k.W * rand(.12, .26), vy: rand(.35, .6), ay: .0012, vrot: rand(-.02, .02), life: 600, alpha: 1, fadeIn: .05, fadeOut: .3, ease: 'linear' });
    }, 150);
    [900, 620, 360].forEach((b, i) => { ctx.shake(3 + i * 3, k.h.x, k.h.y, k.pre(b)); k.scene.sound(SFX('impact-heavy.wav'), 40 + i * 10, k.pre(b), 6, .7); });
    k.scene.later(() => k.stage.spawn({ sheet: 'glow-ember', x: k.s.x, y: k.s.y + k.H * .2, size: k.W * .6, size1: k.W * 2.4, sy: .4, life: 640, alpha: .7, fadeIn: .5, fadeOut: .3, ease: 'in' }), k.pre(560));
  },
};

// 여울의 보디가드 — 자동차 전조등 두 개가 어둠을 가르며 켜지고, 구둣발 소리 '뚜벅 뚜벅'
CHAMPION['여울의 보디가드'] = {
  sheets: ['flare-pale', 'glow-pale', 'streak-pale', 'smoke-char'],
  run: (ctx, k) => {
    mood(ctx, radialBg('12,12,16,.5', '0,0,1,.97'), .9);
    k.scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 36, k.pre(1100), 6, .55);
    for (const side of [-1, 1]) k.scene.later(() => {
      const x = k.h.x + side * k.W * .85, y = k.h.y + k.H * .05, life = k.pre(0) - k.pre(900);
      k.wide().spawn({ sheet: 'glow-pale', x, y, size: k.W * .5, size1: k.W * 1.5, life, alpha: .6, fadeIn: .06, fadeOut: .15, ease: 'in' });
      k.wide().spawn({ sheet: 'flare-pale', x, y, size: k.W * .5, size1: k.W * 1.2, life, alpha: 1, fadeIn: .06, fadeOut: .15, ease: 'in' });
      k.wide().spawn({ sheet: 'streak-pale', x, y, size: k.W * 2.2, sy: .05, life, alpha: .6, fadeIn: .06, fadeOut: .3 });
    }, k.pre(900));
    k.scene.sound(VENDOR('kenney/interface/click_001.wav'), 48, k.pre(900), 6, .6);
    [700, 460, 220].forEach((b, i) => k.scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 44 + i * 10, k.pre(b), 6, .8));
    k.every(130, () => k.stage.spawn({ sheet: 'smoke-char', x: k.h.x + rand(-1.2, 1.2) * k.W, y: k.h.y + k.H * .6, size: k.W * .7, size1: k.W * 1.2, vy: -.03, life: 800, alpha: .4, fadeIn: .2, fadeOut: .5 }));
  },
};

// 판도라(폭주) — 이성이 끊어진다: 심장이 점점 빨라지며 그때마다 화면이 검붉게 뛰고, 사방에서 핏빛 발톱이 어둠을 찢는다
CHAMPION['판도라(폭주)'] = {
  sheets: ['claw-crimson', 'eyes-crimson', 'swirl-crimson', 'spark-crimson'],
  run: (ctx, k) => {
    mood(ctx, radialBg('34,2,6,.5', '4,0,0,.97'), .93);
    [1080, 780, 540, 360, 230].forEach((b, i) => { k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 50 + i * 6, k.pre(b), 6, .8 + i * .12); screenFlash(k.scene, k.pre(b), '150,0,14', .16 + i * .03, 120); });
    [[800, -1, -.35, -.5], [560, 1, .1, .6], [330, 0, .35, -.2]].forEach(([b, dx, dy, rot]) => {
      k.scene.later(() => k.wide().spawn({ sheet: 'claw-crimson', x: k.h.x + dx! * k.W, y: k.h.y + dy! * k.H, size: k.W * 1.5, rot: rot!, life: 260, alpha: 1, fadeIn: .02, fadeOut: .5 }), k.pre(b!));
      k.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 50, k.pre(b!), 6, .6);
      ctx.shake(5, k.h.x, k.h.y, k.pre(b!));
    });
    k.scene.later(() => k.wide().spawn({ sheet: 'eyes-crimson', x: k.h.x, y: k.h.y - k.H * .66, size: k.W * 1.3, life: k.L - k.pre(700), alpha: 1, fadeIn: .12, fadeOut: .2 }), k.pre(700));
    k.stage.spawn({ sheet: 'swirl-crimson', x: k.h.x, y: k.h.y, size: k.W * 2.2, size1: k.W * 1.3, vrot: .006, life: k.L + 100, alpha: .55, fadeIn: .4, fadeOut: .15, ease: 'in' });
    k.every(45, () => pull(k, 'spark-crimson', k.h, k.W * 1.3, 14), 300);
  },
};

// 최후의 조킹루이지(로마니 마피아) — 마지막 총성: 먹물이 화면을 삼키고, 어둠 속 총구 불꽃이 세 번
CHAMPION['최후의 조킹루이지(로마니 마피아)'] = {
  sheets: ['smoke-ink', 'ink-splat', 'flare-gold', 'smoke-char'],
  run: (ctx, k) => {
    mood(ctx, radialBg('8,6,3,.6', '0,0,0,.99'), .94);
    k.every(70, () => { const side = Math.random() < .5 ? -1 : 1; k.wide().spawn({ sheet: 'smoke-ink', x: side < 0 ? 0 : window.innerWidth, y: k.h.y + rand(-.9, .9) * k.H, size: k.W, size1: k.W * 1.8, vx: -side * .15, rot: rand(0, 6.28), life: 900, alpha: .85, fadeIn: .2, fadeOut: .4, ease: 'linear' }); });
    [[820, -1.1, -.3], [560, 1.05, .1], [300, 0, -.6]].forEach(([b, dx, dy]) => {
      const x = k.h.x + dx! * k.W, y = k.h.y + dy! * k.H;
      k.scene.later(() => { k.wide().spawn({ sheet: 'flare-gold', x, y, size: k.W * .4, size1: k.W * 1.2, life: 130, alpha: 1, fadeIn: .02, fadeOut: .5 }); k.wide().spawn({ sheet: 'smoke-char', x, y, size: k.W * .3, size1: k.W * .8, vy: -.06, life: 600, alpha: .6, fadeIn: .05, fadeOut: .6 }); }, k.pre(b!));
      screenFlash(k.scene, k.pre(b!), '255,226,160', .3, 70);
      k.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 50, k.pre(b!), 6, 1.3);
    });
    k.scene.sound(SYN('ko-bell.mp3'), 44, 60, 6, .45);
  },
};

// 위마리(각성) — 잔치의 여신: 거대한 후광이 돌고 금빛 거품이 샘솟으며, 건배 소리가 점점 높아진다
CHAMPION['위마리(각성)'] = {
  sheets: ['halo-rays-gold', 'halo-ring-gold', 'bubble-gold', 'foam-gold', 'twinkle-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('26,18,4,.35', '3,2,0,.94'), .84);
    k.stage.spawn({ sheet: 'halo-rays-gold', x: k.h.x, y: k.h.y, size: k.W * 1.4, size1: k.W * 2.6, vrot: .0014, life: k.L + 150, alpha: .7, fadeIn: .4, fadeOut: .15, ease: 'linear' });
    k.stage.spawn({ sheet: 'halo-ring-gold', x: k.h.x, y: k.h.y, size: k.W * 1.1, size1: k.W * 2, vrot: -.002, life: k.L + 150, alpha: .7, fadeIn: .4, fadeOut: .15, ease: 'linear' });
    k.every(38, () => k.wide().spawn({ sheet: 'bubble-gold', x: k.h.x + rand(-1.8, 1.8) * k.W, y: k.h.y + k.H * rand(.5, 1), size: k.W * rand(.06, .16), vy: -rand(.16, .34), life: 800, alpha: .95, fadeIn: .15, fadeOut: .4 }));
    [950, 650, 380].forEach((b, i) => k.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 40 + i * 6, k.pre(b), 6, 1 + i * .2));
    k.scene.sound(VENDOR('hs-mixes/champion-riser.wav'), 40, k.pre(1000), 7, 1.1);
    k.scene.sound(SYN('crowd-cheer.mp3'), 44, k.pre(300), 6);
  },
};

// 오메가 좀비 — 무덤이 열린다: 초록 안개 속 해골들이 떠오르고, 땅 밑에서 '쿵… 쿵…' 두드리다 돌이 튀어 오른다
CHAMPION['오메가 좀비'] = {
  sheets: ['smoke-green', 'skull-green', 'rubble', 'circle-green', 'spark-green'],
  run: (ctx, k) => {
    mood(ctx, radialBg('4,24,6,.5', '0,4,0,.97'), .92);
    k.stage.spawn({ sheet: 'circle-green', x: k.s.x, y: k.s.y, size: k.W * 1.2, size1: k.W * 2, flat: .6, vrot: .003, life: k.L + 200, alpha: .8, fadeIn: .3, fadeOut: .2, ease: 'linear' });
    k.every(75, () => k.wide().spawn({ sheet: 'smoke-green', x: k.s.x + rand(-2.2, 2.2) * k.W, y: k.s.y + k.H * rand(0, .5), size: k.W * .8, size1: k.W * 1.6, vy: -.04, rot: rand(0, 6.28), life: 950, alpha: .5, fadeIn: .2, fadeOut: .5, ease: 'linear' }));
    [-1.3, 1.3, -.7, .7].forEach((dx, i) => k.scene.later(() => k.wide().spawn({ sheet: 'skull-green', x: k.h.x + dx * k.W, y: k.h.y + k.H * .4, size: k.W * .35, size1: k.W * .55, vy: -k.H * .7 / 800, life: 800, alpha: .6, fadeIn: .25, fadeOut: .4, ease: 'linear' }), k.pre(1000 - i * 150)));
    [920, 600, 300].forEach((b, i) => {
      k.scene.sound(VENDOR('kenney/impact/impact_soft_heavy_000.ogg'), 56 + i * 12, k.pre(b), 6, .5); ctx.shake(4 + i * 3, k.s.x, k.s.y, k.pre(b));
      k.scene.later(() => { for (let j = 0; j < (k.scene.low ? 4 : 8); j++) k.stage.spawn({ sheet: 'rubble', frame: j % 4, x: k.s.x + rand(-.5, .5) * k.W, y: k.s.y + k.H * .1, size: k.W * rand(.08, .18), vx: rand(-.2, .2), vy: -rand(.3, .6), ay: .0018, vrot: rand(-.02, .02), life: 620, alpha: 1, fadeIn: .02, fadeOut: .3, ease: 'linear' }); }, k.pre(b));
    });
  },
};

// 마왕 벨모르트(강림) — 피의 의식: 바닥에 검붉은 마법진이 켜지고 핏빛 번개가 세 번, 검은 깃털이 거꾸로 솟는다
CHAMPION['마왕 벨모르트(강림)'] = {
  sheets: ['circle-crimson', 'thunder-blood', 'feather-dark', 'eyes-crimson', 'smoke-blood', 'spark-crimson'],
  run: (ctx, k) => {
    mood(ctx, radialBg('36,2,4,.5', '4,0,0,.98'), .95);
    k.stage.spawn({ sheet: 'circle-crimson', x: k.s.x, y: k.s.y, size: k.W, size1: k.W * 2.3, flat: .6, vrot: .003, life: k.L + 250, alpha: .95, fadeIn: .3, fadeOut: .2, ease: 'linear' });
    strike(k, 'thunder-blood', k.pre(1020), k.h.x - k.W * 1.1, '170,10,16', .24, 48);
    strike(k, 'thunder-blood', k.pre(700), k.h.x + k.W * 1.1, '170,10,16', .28, 56);
    strike(k, 'thunder-blood', k.pre(300), k.h.x, '190,14,18', .34, 66);
    k.every(60, () => k.wide().spawn({ sheet: 'feather-dark', frame: any4(), x: k.h.x + rand(-2, 2) * k.W, y: k.h.y + k.H, size: k.W * rand(.14, .24), vy: -rand(.2, .4), rot: rand(0, 6.28), vrot: rand(-.008, .008), life: 900, alpha: .95, fadeIn: .1, fadeOut: .35, ease: 'linear' }), 150);
    k.every(110, () => k.stage.spawn({ sheet: 'smoke-blood', x: k.s.x + rand(-1, 1) * k.W, y: k.s.y + k.H * .2, size: k.W * .7, size1: k.W * 1.4, vy: -.05, rot: rand(0, 6.28), life: 800, alpha: .5, fadeIn: .2, fadeOut: .5 }));
    k.scene.later(() => k.wide().spawn({ sheet: 'eyes-crimson', x: k.h.x, y: k.h.y - k.H * .62, size: k.W * 1.6, life: k.L - k.pre(620), alpha: 1, fadeIn: .2, fadeOut: .2 }), k.pre(620));
    k.scene.sound(SYN('tension-drums.wav'), 46, k.pre(1000), 7, .8);
  },
};

// 헌터 에델바이스(본모습) — 사냥꾼이 사냥감이 아니었다: 조준경이 깨지고, 그 너머에서 용의 불길과 뼈가 솟는다
CHAMPION['헌터 에델바이스(본모습)'] = {
  sheets: ['reticle-crimson', 'glass-shard', 'fire-crimson', 'bone-ivory', 'eyes-crimson', 'spark-crimson'],
  run: (ctx, k) => {
    mood(ctx, radialBg('30,4,2,.5', '4,0,0,.97'), .93);
    k.stage.spawn({ sheet: 'reticle-crimson', x: k.h.x, y: k.h.y, size: k.W * 2.2, size1: k.W * 1.3, vrot: .004, life: Math.max(150, k.pre(640)), alpha: 1, fadeIn: .15, fadeOut: .03, ease: 'out' });
    k.scene.sound(VENDOR('ko-synth/aim-tension.wav'), 46, 40, 6, .8);
    const t = k.pre(640);
    k.scene.later(() => { for (let i = 0; i < (k.scene.low ? 8 : 16); i++) { const a = i / 16 * 6.28; k.stage.spawn({ sheet: 'glass-shard', frame: i % 4, x: k.h.x + Math.cos(a) * k.W * .5, y: k.h.y + Math.sin(a) * k.W * .5, size: k.W * rand(.12, .26), vx: Math.cos(a) * rand(.25, .5), vy: Math.sin(a) * rand(.25, .5), ay: .0008, vrot: rand(-.02, .02), life: 560, alpha: .6, fadeIn: .02, fadeOut: .4 }); } }, t);
    k.scene.sound(SFX('champion-glass-shatter.wav'), 60, t, 7); ctx.shake(7, k.h.x, k.h.y, t); screenFlash(k.scene, t, '255,60,50', .3, 110);
    k.every(45, () => k.wide().spawn({ sheet: 'fire-crimson', x: k.h.x + rand(-1.5, 1.5) * k.W, y: k.h.y + k.H * .75, size: k.W * rand(.5, .9), vy: -rand(.2, .36), life: 520, alpha: .95, fadeIn: .1, fadeOut: .4 }), t + 40);
    k.every(120, () => k.wide().spawn({ sheet: 'bone-ivory', frame: any4(), x: k.h.x + rand(-1.3, 1.3) * k.W, y: k.h.y + k.H * .7, size: k.W * .28, vy: -.45, ay: .0009, vrot: rand(-.015, .015), life: 700, alpha: 1, fadeIn: .05, fadeOut: .3, ease: 'linear' }), t + 60);
    k.scene.later(() => k.wide().spawn({ sheet: 'eyes-crimson', x: k.h.x, y: k.h.y - k.H * .64, size: k.W * 1.5, life: k.L - t - 80, alpha: 1, fadeIn: .15, fadeOut: .2 }), t + 80);
    k.scene.sound(VENDOR('fx-sfx/fire-launch.mp3'), 56, t + 60, 7, .7);
  },
};

// 룬스달라이트 군주 루나 — 군주 기동: 톱니가 하나씩 맞물리고 룬 문자가 켜지며 청백색 빛이 차오른다
CHAMPION['룬스달라이트 군주 루나'] = {
  sheets: ['gear-steel', 'rune-pale', 'glow-cyan', 'thunder-steel', 'spark-steel'],
  run: (ctx, k) => {
    mood(ctx, radialBg('6,18,26,.5', '0,2,5,.97'), .92);
    [[-.9, -.4, .75], [.92, -.3, .6], [-.75, .5, .55], [.8, .5, .7]].forEach(([dx, dy, s], i) => { const t = k.pre(1050 - i * 170); k.scene.later(() => k.stage.spawn({ sheet: 'gear-steel', x: k.h.x + dx! * k.W, y: k.h.y + dy! * k.H, size: k.W * s!, vrot: (i % 2 ? -1 : 1) * .004, life: k.L - t + 120, alpha: .4, fadeIn: .1, fadeOut: .15, ease: 'linear' }), t); k.scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 42 + i * 5, t, 6, .6 + i * .1); });
    k.stage.spawn({ sheet: 'rune-pale', x: k.h.x, y: k.h.y, size: k.W * 1.5, size1: k.W * 1.9, vrot: -.002, life: k.L + 150, alpha: .75, fadeIn: .4, fadeOut: .15, ease: 'linear' });
    k.every(50, () => pull(k, 'spark-steel', k.h, k.W * 1.25, 14), 350);
    strike(k, 'thunder-steel', k.pre(260), k.h.x, '190,236,255', .28);
  },
};

// 프로젝트 P(폭주) — 격리 실패: 붉은 경고등이 돌고 사이렌, 수조 유리에 금이 가다 터진다
CHAMPION['프로젝트 P(폭주)'] = {
  sheets: ['flare-crimson', 'glass-shard', 'smoke-violet', 'streak-pale', 'bubble-mint'],
  run: (ctx, k) => {
    mood(ctx, radialBg('24,2,8,.5', '3,0,1,.97'), .92);
    k.scene.sound(SYN('boss-siren.mp3'), 44, 30, 6);
    [1000, 740, 480, 220].forEach((b, i) => { screenFlash(k.scene, k.pre(b), '210,16,30', .24, 170); k.scene.later(() => k.wide().spawn({ sheet: 'flare-crimson', x: k.h.x + (i % 2 ? 1 : -1) * k.W * 1.3, y: k.h.y - k.H * .55, size: k.W * .6, size1: k.W * 1.3, life: 220, alpha: 1, fadeIn: .1, fadeOut: .5 }), k.pre(b)); });
    k.every(55, () => k.stage.spawn({ sheet: 'bubble-mint', x: k.h.x + rand(-.9, .9) * k.W, y: k.h.y + k.H * .6, size: k.W * rand(.05, .11), vy: -rand(.2, .35), life: 620, alpha: .9, fadeIn: .1, fadeOut: .4 }));
    k.scene.later(() => { for (let i = 0; i < (k.scene.low ? 8 : 16); i++) { const a = rand(0, 6.28); k.stage.spawn({ sheet: 'glass-shard', frame: i % 4, x: k.h.x + Math.cos(a) * k.W * .4, y: k.h.y + Math.sin(a) * k.H * .4, size: k.W * rand(.1, .24), vx: Math.cos(a) * rand(.3, .55), vy: Math.sin(a) * rand(.3, .55), ay: .0008, vrot: rand(-.02, .02), life: 520, alpha: .6, fadeIn: .02, fadeOut: .4 }); } }, k.pre(300));
    k.scene.sound(SFX('champion-glass-shatter.wav'), 58, k.pre(300), 7); ctx.shake(7, k.h.x, k.h.y, k.pre(300));
  },
};

// ═══ 1부에 빠졌던 레전더리 ═══ (스타킬러·마왕 벨모르트는 자기 전용 장면이 이미 있다)

// 아르겐튬 발테리우스 — 은빛 창기병: 말발굽이 가까워지고 은빛 수정이 바닥에서 돋는다
MORE['아르겐튬 발테리우스'] = {
  sheets: ['crystal-silver', 'swing-steel', 'dust-pale', 'twinkle-pale'],
  run: (ctx, k) => {
    mood(ctx, radialBg('14,16,20,.45', '1,1,3,.96'), .86);
    for (let i = 0; i < 6; i++) k.scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 26 + i * 6, k.pre(960 - i * 150), 5, i % 2 ? 1.1 : .9);
    [-1, 1, -.5, .5].forEach((dx, i) => k.scene.later(() => k.stage.spawn({ sheet: 'crystal-silver', x: k.s.x + dx * k.W, y: k.s.y + k.H * .3, size: k.W * .2, size1: k.W * .6, life: 620, alpha: .95, fadeIn: .1, fadeOut: .3, ease: 'out' }), k.pre(760 - i * 130)));
    k.every(80, () => k.stage.spawn({ sheet: 'twinkle-pale', x: k.h.x + rand(-1.1, 1.1) * k.W, y: k.h.y + rand(-.8, .8) * k.H, size: rand(10, 18), life: 360, alpha: 1, fadeIn: .3, fadeOut: .5 }));
    k.scene.later(() => k.stage.spawn({ sheet: 'swing-steel', x: k.h.x, y: k.h.y, size: k.W * 2, rot: -.5, life: 230, alpha: 1, fadeIn: .02, fadeOut: .5 }), k.pre(250));
    k.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 52, k.pre(250), 6, .7);
  },
};
// 관찰자 리베라 — 수많은 눈이 어둠 속에서 하나씩 뜬다
MORE['관찰자 리베라'] = {
  sheets: ['eye-gold', 'rune-green', 'glyph-green', 'smoke-ink'],
  run: (ctx, k) => {
    mood(ctx, radialBg('8,14,10,.5', '0,1,1,.98'), .92);
    [[-1.3, -.4], [1.2, -.1], [-.9, .5], [1, .55], [0, -.68], [-1.6, .1], [1.6, -.5]].forEach(([dx, dy], i) => { const t = k.pre(1000 - i * 110); k.scene.later(() => k.wide().spawn({ sheet: 'eye-gold', x: k.h.x + dx! * k.W, y: k.h.y + dy! * k.H, size: k.W * rand(.3, .55), sy: .6, life: k.L - t, alpha: 1, fadeIn: .1, fadeOut: .12 }), t); k.scene.sound(VENDOR('kenney/interface/drop_001.wav'), 26 + i * 2, t, 5, .5 + i * .05); });
    k.stage.spawn({ sheet: 'rune-green', x: k.h.x, y: k.h.y, size: k.W * 1.8, size1: k.W * 1.3, vrot: .003, life: k.L + 100, alpha: .6, fadeIn: .4, fadeOut: .15 });
    k.scene.sound(SYN('silence-smear.mp3'), 40, k.pre(420), 6, .5);
  },
};
// 스타라 — 별이 하나둘 켜지다 별똥별이 칸으로 떨어진다
MORE['스타라'] = {
  sheets: ['twinkle-pale', 'star-gold', 'streak-pale', 'glow-cyan'],
  run: (ctx, k) => {
    mood(ctx, radialBg('6,10,26,.4', '0,1,7,.96'), .88);
    k.every(45, () => k.wide().spawn({ sheet: 'twinkle-pale', x: k.h.x + rand(-2, 2) * k.W, y: k.h.y + rand(-1, .8) * k.H, size: rand(9, 22), life: 520, alpha: 1, fadeIn: .3, fadeOut: .5 }));
    [780, 520, 280].forEach((b, i) => { const x = k.s.x + (i - 1) * k.W * .8, dur = 260; k.scene.later(() => { k.wide().spawn({ sheet: 'star-gold', x: x + k.W, y: k.h.y - k.H, size: k.W * .3, vx: -k.W / dur, vy: k.H * 1.4 / dur, vrot: .02, life: dur, alpha: 1, fadeIn: .05, fadeOut: .2, ease: 'linear' }); k.wide().spawn({ sheet: 'streak-pale', x: x + k.W * .5, y: k.h.y - k.H * .3, size: k.H * 1.5, sy: .05, rot: 2.1, life: 220, alpha: .8, fadeIn: .1, fadeOut: .5 }); }, k.pre(b)); k.scene.sound(SYN('coin-tick.mp3'), 34, k.pre(b), 5, 1.4 + i * .15); });
    k.scene.sound(VENDOR('hs-mixes/legendary-riser.wav'), 40, k.pre(950), 6, 1.2);
  },
};
// ??? ?? ??? — 세상이 고장 난다: 화면이 뚝뚝 끊기듯 꺼졌다 켜지고, 보랏빛 소용돌이가 모든 것을 빨아들인다
MORE['??? ?? ???'] = {
  sheets: ['swirl-violet', 'orb-violet', 'spark-neon', 'streak-pale'],
  run: (ctx, k) => {
    mood(ctx, radialBg('16,2,28,.5', '0,0,2,.99'), .95);
    [980, 900, 640, 420, 380].forEach((b) => { screenFlash(k.scene, k.pre(b), '0,0,0', .85, 60); k.scene.sound(VENDOR('kenney/interface/error_001.wav'), 24, k.pre(b), 5, .5); });
    k.stage.spawn({ sheet: 'swirl-violet', x: k.h.x, y: k.h.y, size: k.W * 3, size1: k.W, vrot: .012, life: k.L + 60, alpha: .9, fadeIn: .3, fadeOut: .1, ease: 'in' });
    k.scene.later(() => k.stage.spawn({ sheet: 'orb-violet', x: k.h.x, y: k.h.y - k.H * .6, size: k.W * .2, size1: k.W * .8, life: 480, alpha: 1, fadeIn: .2, fadeOut: .15, ease: 'in' }), k.pre(500));
    k.every(35, () => pull(k, 'spark-neon', k.h, k.W * 1.7, 14, 480, true), 200);
    k.scene.sound(SYN('silence-smear.mp3'), 50, k.pre(700), 6, .4);
  },
};
// 지휘관 예거 — 출격 명령: 군기가 올라가고 북소리, 군홧발이 척척
MORE['지휘관 예거'] = {
  sheets: ['flag-crimson', 'dust-pale', 'smoke-steel'],
  run: (ctx, k) => {
    mood(ctx, radialBg('18,8,6,.45', '3,1,1,.95'), .85);
    for (const side of [-1, 1]) k.stage.spawn({ sheet: 'flag-crimson', x: k.h.x + side * k.W * .95, y: k.h.y + k.H * .3, size: k.W * .8, vy: -k.H * .45 / k.L, life: k.L + 100, alpha: 1, fadeIn: .2, fadeOut: .15, ease: 'linear' });
    k.scene.sound(SYN('tension-drums.wav'), 50, k.pre(1000), 6, 1.2);
    for (let i = 0; i < 5; i++) { k.scene.sound(SFX('impact-normal.wav'), 24 + i * 6, k.pre(900 - i * 180), 5, .7); ctx.shake(1 + i, k.h.x, k.h.y, k.pre(900 - i * 180)); }
    k.every(90, () => k.wide().spawn({ sheet: 'dust-pale', frame: any4(), x: k.s.x + rand(-2, 2) * k.W, y: k.s.y + k.H * .5, size: k.W * .3, vy: -.05, life: 600, alpha: .6, fadeIn: .1, fadeOut: .5 }));
  },
};
// 프로젝트 P / (탈피) — 배양 수조: 기포가 끓고 심장 박동에 맞춰 초록빛이 뛴다 → 탈피는 껍질이 갈라진다
const tank = (split: boolean): Prelude => ({
  sheets: ['bubble-mint', 'glow-green', 'smoke-green', ...(split ? ['glass-shard', 'swirl-green'] as SheetKey[] : [])],
  run: (ctx, k) => {
    mood(ctx, radialBg('4,22,16,.45', '0,3,2,.97'), .9);
    k.every(35, () => k.stage.spawn({ sheet: 'bubble-mint', x: k.h.x + rand(-1, 1) * k.W, y: k.h.y + k.H * .7, size: k.W * rand(.05, .13), vy: -rand(.18, .34), life: 700, alpha: .95, fadeIn: .1, fadeOut: .4 }));
    [1000, 720, 460, 220].forEach((b, i) => { k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 44 + i * 6, k.pre(b), 6, .7 + i * .06); k.scene.later(() => k.stage.spawn({ sheet: 'glow-green', x: k.h.x, y: k.h.y, size: k.W * 1.4, size1: k.W * (1.8 + i * .2), life: 260, alpha: .6, fadeIn: .15, fadeOut: .6 }), k.pre(b)); });
    if (split) {
      k.stage.spawn({ sheet: 'swirl-green', x: k.h.x, y: k.h.y, size: k.W * 2, size1: k.W * 1.2, vrot: .007, life: k.L, alpha: .5, fadeIn: .4, fadeOut: .15 });
      k.scene.later(() => { for (let i = 0; i < 12; i++) k.stage.spawn({ sheet: 'glass-shard', frame: i % 4, x: k.h.x, y: k.h.y, size: k.W * rand(.1, .2), vx: rand(-.5, .5), vy: rand(-.5, .3), ay: .001, vrot: rand(-.02, .02), life: 480, alpha: .6, fadeIn: .02, fadeOut: .4 }); }, k.pre(260));
      k.scene.sound(VENDOR('kenney/impact/impact_glass_heavy_000.ogg'), 56, k.pre(260), 6);
    }
  },
});
MORE['프로젝트 P'] = tank(false);
MORE['프로젝트 P(탈피)'] = tank(true);
// 디 어쏘리티 조킹루이지 — 판결: 황금 저울 빛 아래 법봉 '탕! 탕! 탕!'
MORE['디 어쏘리티 조킹루이지'] = {
  sheets: ['pillar-gold', 'ring-pale', 'dust-ring', 'halo-ring-gold'],
  run: (ctx, k) => {
    mood(ctx, radialBg('18,14,6,.45', '1,1,0,.97'), .9);
    k.stage.spawn({ sheet: 'pillar-gold', x: k.h.x, y: k.h.y - k.H * .3, size: k.W * 1.1, sy: 3, life: k.L + 120, alpha: .6, fadeIn: .3, fadeOut: .15, ease: 'linear' });
    [860, 560, 260].forEach((b, i) => { const t = k.pre(b); k.scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 62 + i * 10, t, 7, .9); ctx.shake(3 + i * 3, k.h.x, k.h.y, t); k.scene.later(() => k.stage.spawn({ sheet: i === 2 ? 'halo-ring-gold' : 'ring-pale', x: k.h.x, y: k.h.y, size: k.W * .7, size1: k.W * (1.8 + i * .4), life: 340, alpha: .9, fadeIn: .02, fadeOut: .6, ease: 'out' }), t); });
  },
};
// 다이아몬드 군주 루나 — 얼음 같은 다이아가 사방에서 자라나고, 빛이 이 면 저 면에서 반짝
MORE['다이아몬드 군주 루나'] = {
  sheets: ['crystal-ice', 'twinkle-pale', 'glow-cyan'],
  run: (ctx, k) => {
    mood(ctx, radialBg('8,18,28,.4', '0,3,7,.96'), .88);
    [[-1, .4], [1, .35], [-.75, -.5], [.8, -.5], [0, .62]].forEach(([dx, dy], i) => { const t = k.pre(960 - i * 150); k.scene.later(() => k.stage.spawn({ sheet: 'crystal-ice', x: k.h.x + dx! * k.W, y: k.h.y + dy! * k.H, size: k.W * .15, size1: k.W * .65, rot: rand(-.4, .4), life: k.L - t + 100, alpha: 1, fadeIn: .1, fadeOut: .15, ease: 'out' }), t); k.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 34 + i * 3, t, 5, 1 + i * .12); });
    k.every(55, () => k.stage.spawn({ sheet: 'twinkle-pale', x: k.h.x + rand(-1.2, 1.2) * k.W, y: k.h.y + rand(-.8, .8) * k.H, size: rand(12, 24), life: 300, alpha: 1, fadeIn: .3, fadeOut: .5 }));
    k.scene.sound(VENDOR('hs-mixes/legendary-riser.wav'), 38, k.pre(950), 6, 1.25);
  },
};

// ═══ 피니셔 ═══  k.h = 피니셔 카드가 터진 자리(화면 가운데), k.s = 첫 대상(없으면 같은 자리)

const FIN_BAR = (ctx: SigCtx, inner: string, outer: string, depth = .86) => mood(ctx, radialBg(inner, outer), depth, 0, 200);

// 대폭주 — 사슬이 팽팽히 당겨지다 끊어진다
FINISHER['대폭주'] = {
  ms: 780, sheets: ['chain-steel', 'eyes-crimson', 'spark-crimson'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '34,2,6,.45', '4,0,0,.97', .92);
    for (const [y, r] of [[-.4, .22], [.05, -.16], [.45, .12]] as const) k.wide().spawn({ sheet: 'chain-steel', x: k.h.x, y: k.h.y + y * k.H, size: Math.min(window.innerWidth, k.W * 3), rot: r, life: k.pre(200), alpha: .6, fadeIn: .15, fadeOut: .04 });
    [700, 480, 320].forEach((b, i) => { k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 58 + i * 8, k.pre(b), 7, .8 + i * .15); ctx.shake(2 + i * 2, k.h.x, k.h.y, k.pre(b)); });
    k.scene.later(() => { for (let i = 0; i < (k.scene.low ? 10 : 22); i++) k.wide().spawn({ sheet: 'spark-crimson', x: k.h.x + rand(-1.4, 1.4) * k.W, y: k.h.y + rand(-.4, .4) * k.H, size: 14, vx: rand(-.6, .6), vy: rand(-.5, .3), ay: .001, stretch: 2, life: 460, alpha: 1, fadeIn: .02, fadeOut: .5 }); k.wide().spawn({ sheet: 'eyes-crimson', x: k.h.x, y: k.h.y, size: k.W * 1.9, life: 300, alpha: 1, fadeIn: .08, fadeOut: .4 }); }, k.pre(200));
    k.scene.sound(SFX('impact-heavy.wav'), 64, k.pre(200), 7, 1.3); k.scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 64, k.pre(200), 7, .7);
  },
};
// 파괴의 강림 — 하늘이 갈라지고 거대한 마법진이 판 전체에 켜진다
FINISHER['파괴의 강림'] = {
  ms: 900, sheets: ['circle-crimson', 'thunder-blood', 'smoke-blood'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '38,2,4,.45', '4,0,0,.98', .94);
    k.wide().spawn({ sheet: 'circle-crimson', x: k.h.x, y: k.h.y, size: k.W, size1: k.W * 2.6, flat: .7, vrot: .003, life: k.L + 200, alpha: 1, fadeIn: .25, fadeOut: .2, ease: 'out' });
    strike(k, 'thunder-blood', k.pre(760), k.h.x - k.W, '170,10,16'); strike(k, 'thunder-blood', k.pre(480), k.h.x + k.W, '170,10,16', .28); strike(k, 'thunder-blood', k.pre(200), k.h.x, '190,14,18', .34, 64);
    k.every(60, () => k.wide().spawn({ sheet: 'smoke-blood', x: k.h.x + rand(-1.6, 1.6) * k.W, y: k.h.y + rand(-.4, .8) * k.H, size: k.W * .7, size1: k.W * 1.4, vy: -.08, rot: rand(0, 6.28), life: 700, alpha: .5, fadeIn: .2, fadeOut: .5 }));
  },
};
// 뇌진탕 펀치 — 주먹에 힘이 모인다: 불꽃이 한 점으로 빨려 들고 종이 '땡!'
FINISHER['뇌진탕 펀치'] = {
  ms: 720, sheets: ['orb-ember', 'spark-ember', 'glow-ember', 'speedlines'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '30,12,2,.4', '3,1,0,.96');
    k.scene.sound(SYN('ko-bell.mp3'), 52, 20, 7, 1);
    k.wide().spawn({ sheet: 'orb-ember', x: k.h.x, y: k.h.y, size: k.W * .2, size1: k.W * 1.1, vrot: .01, life: k.L + 60, alpha: 1, fadeIn: .15, fadeOut: .1, ease: 'in' });
    k.wide().spawn({ sheet: 'speedlines', x: k.h.x, y: k.h.y, size: k.W * 3.4, size1: k.W * 1.8, life: k.L, alpha: .55, fadeIn: .3, fadeOut: .1, ease: 'in' });
    k.every(22, () => pull(k, 'spark-ember', k.h, k.W * 1.5, 16, 340, true));
    [480, 300, 160].forEach((b, i) => ctx.shake(2 + i * 2, k.h.x, k.h.y, k.pre(b)));
    k.scene.sound(VENDOR('hs-mixes/champion-riser.wav'), 50, 0, 7, 1.5);
  },
};
// 라 토마티나 — 축제 시작: 관중 발구르기 두 번 '쿵쿵' + 토마토빛 물보라와 색종이
FINISHER['라 토마티나'] = {
  ms: 740, sheets: ['confetti', 'burst-ember'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '34,8,4,.35', '5,1,0,.94', .8);
    k.scene.sound(SYN('crowd-stomp-clap.mp3'), 58, 0, 7);
    [640, 440, 240].forEach((b, i) => { const x = k.h.x + (i - 1) * k.W * .9, y = k.h.y + (i % 2 ? .3 : -.35) * k.H; k.scene.later(() => k.wide().spawn({ sheet: 'burst-ember', x, y, size: k.W * .4, size1: k.W * 1.3, life: 360, alpha: 1, frame: 'life', ease: 'out' }), k.pre(b)); k.scene.sound(VENDOR('kenney/impact/impact_soft_heavy_000.ogg'), 50 + i * 6, k.pre(b), 6, 1.2); ctx.shake(3 + i, x, y, k.pre(b)); });
    k.every(24, () => k.wide().spawn({ sheet: 'confetti', frame: Math.floor(rand(0, 4)), x: k.h.x + rand(-2, 2) * k.W, y: k.h.y - k.H * .9, size: rand(12, 20), vy: rand(.2, .4), vx: rand(-.08, .08), vrot: rand(-.02, .02), life: 760, alpha: 1, fadeIn: .05, fadeOut: .3, ease: 'linear' }));
  },
};
// 라스트 서퍼 — 최후의 만찬: 촛불들이 일렬로 켜졌다가 한꺼번에 '훅'
FINISHER['라스트 서퍼'] = {
  ms: 860, sheets: ['fire-ember', 'glow-ember', 'smoke-violet'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '20,8,18,.45', '1,0,2,.98', .93);
    const n = 7, off = k.pre(170), gap = Math.min(k.W * .5, window.innerWidth / (n + 1));
    for (let i = 0; i < n; i++) { const x = k.h.x + (i - 3) * gap, y = k.h.y + Math.abs(i - 3) * 6, t = i * 65; k.scene.later(() => { k.wide().spawn({ sheet: 'glow-ember', x, y, size: k.W * .55, life: off - t, alpha: .5, fadeIn: .15, fadeOut: .05 }); k.wide().spawn({ sheet: 'fire-ember', x, y: y - 8, size: k.W * .3, life: off - t, alpha: 1, fadeIn: .15, fadeOut: .05 }); }, t); k.scene.sound(VENDOR('kenney/interface/drop_001.wav'), 30, t, 5, .8 + i * .08); k.scene.later(() => k.wide().spawn({ sheet: 'smoke-violet', x, y, size: k.W * .2, size1: k.W * .6, vy: -.1, life: 520, alpha: .7, fadeIn: .1, fadeOut: .6 }), off); }
    k.scene.sound(SYN('ko-bell.mp3'), 40, 40, 6, .5); k.scene.sound(SYN('silence-smear.mp3'), 50, off - 60, 7, .8);
  },
};
// 세븐 스타 래리어트 — 별 일곱 개가 차례로 '팅팅팅' 켜진다
FINISHER['세븐 스타 래리어트'] = {
  ms: 840, sheets: ['star-gold', 'twinkle-gold', 'halo-ring-gold'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '26,18,4,.35', '3,2,0,.95', .85);
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * .42, x = k.h.x + Math.cos(a) * k.W * 1.05, y = k.h.y + k.H * .25 + Math.sin(a) * k.H * .75, t = i * 85; k.scene.later(() => { k.wide().spawn({ sheet: 'star-gold', x, y, size: k.W * .7, size1: k.W * .34, rot: .4, vrot: -.002, life: k.L - t + 60, alpha: 1, fadeIn: .08, fadeOut: .12, ease: 'out' }); k.wide().spawn({ sheet: 'twinkle-gold', x, y, size: k.W * .6, life: 220, alpha: 1, fadeIn: .1, fadeOut: .6 }); }, t); k.scene.sound(SYN('coin-tick.mp3'), 42 + i * 3, t, 6, 1 + i * .1); }
    k.scene.later(() => k.wide().spawn({ sheet: 'halo-ring-gold', x: k.h.x, y: k.h.y, size: k.W * 2.6, size1: k.W, life: 220, alpha: 1, fadeIn: .15, fadeOut: .2, ease: 'in' }), k.pre(210));
    k.scene.sound(SYN('crowd-cheer.mp3'), 42, 100, 6);
  },
};
// 어셈블!!! — 조명 넷이 네 칸을 향해 '탁탁탁탁', 관중이 발을 구른다
FINISHER['어셈블!!!'] = {
  ms: 780, sheets: ['pillar-gold'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '22,16,6,.35', '2,1,0,.96', .88);
    for (let i = 0; i < 4; i++) { const t = i * 130, x = k.h.x + (i - 1.5) * k.W * .8; k.scene.later(() => k.wide().spawn({ sheet: 'pillar-gold', x, y: k.h.y, size: k.W * .7, sy: 3.2, rot: (i - 1.5) * -.12, life: k.L - t + 120, alpha: .85, fadeIn: .06, fadeOut: .15 }), t); k.scene.sound(VENDOR('kenney/interface/click_001.wav'), 54, t, 6, .5); k.scene.sound(SFX('impact-normal.wav'), 36, t, 6, .6); }
    k.scene.sound(SYN('crowd-stomp-clap.mp3'), 52, 60, 7);
  },
};
// 엘리트 호출 — 무전 '치직', 탐조등이 판을 훑고 회전 날개 소리가 다가온다
FINISHER['엘리트 호출'] = {
  ms: 800, sheets: ['streak-pale', 'reticle-gold', 'glow-pale', 'smoke-steel'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '8,14,16,.45', '0,2,3,.96', .88);
    k.scene.sound(VENDOR('kenney/interface/error_001.wav'), 30, 0, 6, 1.6); k.scene.sound(VENDOR('kenney/interface/confirmation_001.wav'), 36, 160, 6, 1.4);
    for (let i = 0; i < 8; i++) k.scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 24 + i * 5, k.pre(700 - i * 85), 5, 1.4);
    for (const side of [-1, 1]) k.wide().spawn({ sheet: 'glow-pale', x: k.h.x + side * k.W * 1.6, y: k.h.y + side * k.H * .25, size: k.W * 1.3, vx: -side * k.W * 3 / k.L, life: k.L + 60, alpha: .55, fadeIn: .15, fadeOut: .15, ease: 'linear' });
    for (let i = 0; i < 4; i++) k.scene.later(() => k.wide().spawn({ sheet: 'reticle-gold', x: k.h.x + (i - 1.5) * k.W * .8, y: k.h.y + k.H * .2, size: k.W * .9, size1: k.W * .5, vrot: .006, life: 360, alpha: 1, fadeIn: .1, fadeOut: .3, ease: 'out' }), 220 + i * 90);
  },
};
// 궁극의 언데드 — 묘비 아래서 두드리는 소리, 초록 해골 하나가 크게 떠올라 웃는다
FINISHER['궁극의 언데드'] = {
  ms: 860, sheets: ['skull-green', 'smoke-green', 'glyph-green'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '4,26,8,.4', '0,4,0,.97', .92);
    k.every(50, () => k.wide().spawn({ sheet: 'smoke-green', x: k.h.x + rand(-2, 2) * k.W, y: k.h.y + k.H * rand(.2, .8), size: k.W * .7, size1: k.W * 1.5, vy: -.09, rot: rand(0, 6.28), life: 760, alpha: .5, fadeIn: .2, fadeOut: .5 }));
    [780, 580, 400].forEach((b, i) => { k.scene.sound(VENDOR('kenney/impact/impact_soft_heavy_000.ogg'), 60 + i * 10, k.pre(b), 7, .5); ctx.shake(4 + i * 2, k.h.x, k.h.y, k.pre(b)); });
    k.scene.later(() => k.wide().spawn({ sheet: 'skull-green', x: k.h.x, y: k.h.y, size: k.W * .7, size1: k.W * 1.8, life: k.L - k.pre(520) + 60, alpha: .6, fadeIn: .25, fadeOut: .25, ease: 'in' }), k.pre(520));
    k.scene.sound(SYN('crowd-boo.mp3'), 34, k.pre(500), 6, .5);
  },
};
// 마지막 희망 — 완전한 어둠, 심장 소리 하나, 그리고 작은 빛 한 점이 커진다
FINISHER['마지막 희망'] = {
  ms: 960, sheets: ['flare-gold', 'spark-gold', 'halo-rays-gold'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '10,8,4,.6', '0,0,0,.99', .96);
    k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 64, 60, 7, .65); k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 66, 420, 7, .7);
    k.scene.later(() => { k.wide().spawn({ sheet: 'flare-gold', x: k.h.x, y: k.h.y, size: k.W * .12, size1: k.W * 1.6, life: k.L - 260, alpha: 1, fadeIn: .2, fadeOut: .08, ease: 'in' }); k.wide().spawn({ sheet: 'halo-rays-gold', x: k.h.x, y: k.h.y, size: k.W * .3, size1: k.W * 2.8, vrot: .002, life: k.L - 260, alpha: .7, fadeIn: .5, fadeOut: .08, ease: 'in' }); }, 300);
    k.every(40, () => pull(k, 'spark-gold', k.h, k.W * 1.5, 13, 420, true), 420);
    k.scene.sound(VENDOR('hs-mixes/champion-riser.wav'), 54, 200, 7, 1.2);
  },
};
// 보디가드 호출 — 검은 차가 급정거: 전조등이 스치고 문이 '쾅'
FINISHER['보디가드 호출'] = {
  ms: 760, sheets: ['flare-pale', 'streak-pale', 'smoke-char'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '14,14,18,.45', '0,0,1,.97', .9);
    const from = -k.W * 1.6, dur = 420;
    for (const dy of [-.08, .08]) { k.wide().spawn({ sheet: 'flare-pale', x: k.h.x + from, y: k.h.y + dy * k.H, size: k.W * .9, vx: -from / dur, life: dur + 200, alpha: 1, fadeIn: .1, fadeOut: .3, ease: 'out' }); k.wide().spawn({ sheet: 'streak-pale', x: k.h.x + from * .6, y: k.h.y + dy * k.H, size: k.W * 3, sy: .05, life: dur, alpha: .9, fadeIn: .1, fadeOut: .5 }); }
    k.scene.sound(SYN('dodge-whoosh.mp3'), 60, 0, 7, .6); k.scene.sound(VENDOR('kenney/interface/scratch_001.wav'), 46, 260, 6, .7);
    k.scene.later(() => { for (let i = 0; i < 8; i++) k.wide().spawn({ sheet: 'smoke-char', x: k.h.x + rand(-1, .4) * k.W, y: k.h.y + k.H * .25, size: k.W * .4, size1: k.W, vx: -.08, life: 560, alpha: .6, fadeIn: .1, fadeOut: .6 }); }, 320);
    k.scene.sound(SFX('impact-heavy.wav'), 62, k.pre(160), 7, 1.1); ctx.shake(6, k.h.x, k.h.y, k.pre(160));
  },
};
// 흉내내기 — 거울이 갈라지며 여러 색이 번갈아 비친다
FINISHER['흉내내기'] = {
  ms: 700, sheets: ['glass-shard', 'glow-neon', 'glow-cyan', 'glow-gold'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '16,8,24,.4', '1,0,3,.96', .86);
    (['glow-neon', 'glow-cyan', 'glow-gold'] as SheetKey[]).forEach((sheet, i) => { k.scene.later(() => k.wide().spawn({ sheet, x: k.h.x, y: k.h.y, size: k.W * 1.6, size1: k.W * 2.1, life: 260, alpha: .75, fadeIn: .1, fadeOut: .5 }), i * 170); k.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 40, i * 170, 6, .8 + i * .25); });
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; k.wide().spawn({ sheet: 'glass-shard', frame: i % 4, x: k.h.x + Math.cos(a) * k.W * 1.4, y: k.h.y + Math.sin(a) * k.W * 1.4, size: k.W * .28, vx: -Math.cos(a) * k.W * 1.4 / k.L, vy: -Math.sin(a) * k.W * 1.4 / k.L, vrot: .008, life: k.L, alpha: .6, fadeIn: .2, fadeOut: .1, ease: 'linear' }); }
  },
};
// 전설의 드래곤 — 거대한 날갯짓 두 번에 판이 눌리고, 어둠 속에서 용의 눈이 뜬다
FINISHER['전설의 드래곤'] = {
  ms: 940, sheets: ['eyes-crimson', 'fire-crimson', 'dust-pale'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '32,6,2,.45', '4,0,0,.98', .94);
    [860, 500].forEach((b, i) => { k.scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 80, k.pre(b), 7, .4); k.scene.sound(SYN('dodge-whoosh.mp3'), 56, k.pre(b), 7, .4); ctx.shake(5 + i * 3, k.h.x, k.h.y, k.pre(b)); k.scene.later(() => { for (let j = 0; j < (k.scene.low ? 8 : 16); j++) { const side = j % 2 ? 1 : -1; k.wide().spawn({ sheet: 'dust-pale', frame: j % 4, x: k.h.x, y: k.h.y + rand(-.3, .8) * k.H, size: k.W * rand(.2, .4), vx: side * rand(.3, .8), life: 480, alpha: .7, fadeIn: .05, fadeOut: .5 }); } }, k.pre(b)); });
    k.scene.later(() => k.wide().spawn({ sheet: 'eyes-crimson', x: k.h.x, y: k.h.y - k.H * .1, size: k.W * 1.6, size1: k.W * 2.3, life: k.L - k.pre(560) + 40, alpha: 1, fadeIn: .2, fadeOut: .12 }), k.pre(560));
    k.every(40, () => k.wide().spawn({ sheet: 'fire-crimson', x: k.h.x + rand(-1.8, 1.8) * k.W, y: k.h.y + k.H * .9, size: k.W * rand(.4, .8), vy: -rand(.15, .3), life: 480, alpha: .9, fadeIn: .1, fadeOut: .4 }), k.pre(420));
    k.scene.sound(SYN('crowd-roar.mp3'), 50, k.pre(420), 7, .45);
  },
};
// 프로젝트 P(피니셔) — 봉인 해제: 사이렌과 붉은 경고 띠가 위아래로
FINISHER['프로젝트 P'] = {
  ms: 780, sheets: ['flare-crimson', 'streak-pale', 'bubble-mint'],
  run: (ctx, k) => {
    FIN_BAR(ctx, '24,4,8,.45', '3,0,1,.97', .9);
    k.scene.sound(SYN('boss-siren.mp3'), 48, 0, 7);
    [700, 450, 200].forEach((b, i) => { screenFlash(k.scene, k.pre(b), '210,16,30', .28, 190); for (const side of [-1, 1]) k.scene.later(() => k.wide().spawn({ sheet: 'flare-crimson', x: k.h.x + side * k.W * 1.1, y: k.h.y + side * k.H * .4, size: k.W * .7, size1: k.W * 1.6, life: 220, alpha: 1, fadeIn: .1, fadeOut: .5 }), k.pre(b)); k.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 50 + i * 8, k.pre(b), 6, .9); });
    k.every(35, () => k.wide().spawn({ sheet: 'bubble-mint', x: k.h.x + rand(-1.4, 1.4) * k.W, y: k.h.y + k.H * .8, size: k.W * rand(.05, .12), vy: -rand(.25, .45), life: 620, alpha: .9, fadeIn: .1, fadeOut: .4 }));
  },
};

/** 챔피언 등급 장면은 효과로 소환돼도 튼다. 한꺼번에 여러 장이 나오면 첫 장만(렉·소리 겹침 방지) */
let championBusyUntil = 0;
export function startPrelude(name: string | undefined, ctx: SigCtx) {
  if (!name || ctx.landing < 450) return;
  const champion = CHAMPION[name];
  const scene = champion ?? (ctx.short ? undefined : LEGEND[name] ?? MORE[name]);
  if (!scene) return;
  if (champion) {
    const now = performance.now();
    if (now < championBusyUntil) return;
    championBusyUntil = now + ctx.landing;
  }
  try { scene.run(ctx, kit(ctx)); } catch { /* 연출 전용: 실패해도 게임에는 영향 없음 */ }
}
/** 피니셔 '필살기 직전' 장면. 돌려주는 값(ms) 뒤에 본 연출을 시작한다(장면이 없으면 0). */
export function startFinisherPrelude(name: string | undefined, ctx: SigCtx): number {
  const p = name ? FINISHER[name] : undefined;
  if (!p) return 0;
  try {
    const hit = (ctx.effects()?.events ?? []).find((e) => (e.type === 'DAMAGE_DEALT' || e.type === 'CARD_DESTROYED') && e.cardInstanceId && e.cardInstanceId !== ctx.instanceId);
    const slot: Box = (hit?.cardInstanceId ? ctx.rectOf(hit.cardInstanceId) : null) ?? ctx.slot;
    // 연출의 중심은 판 한가운데(양쪽 필드 사이). 카드 화면이 깨진 자리와 이어진다
    const rows = [...document.querySelectorAll('.ko-opponent-board-row .ko-board-slot, .ko-player-board-row .ko-board-slot')].map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0);
    let hover = ctx.hover;
    if (rows.length) {
      const l = Math.min(...rows.map((r) => r.left)), r = Math.max(...rows.map((b) => b.right)), t = Math.min(...rows.map((b) => b.top)), b = Math.max(...rows.map((c) => c.bottom));
      const w = Math.min(230, Math.max(130, (r - l) * .4)), h = w * 1.45;
      hover = { left: (l + r) / 2 - w / 2, top: (t + b) / 2 - h / 2, width: w, height: h };
    }
    const at = { ...ctx, slot, hover, landing: p.ms };
    p.run(at, kit(at));
    return p.ms;
  } catch { return 0; }
}
const sheetsOf = (all: Record<string, Prelude>) => Object.entries(all).map(([n, p]) => [n, p.sheets] as const);
export const PRELUDE_SHEETS: Record<string, readonly SheetKey[]> = (() => {
  const out: Record<string, SheetKey[]> = {};
  // '프로젝트 P'처럼 선수와 피니셔 이름이 같은 카드는 그림 목록을 합친다
  for (const [n, sheets] of [...sheetsOf(LEGEND), ...sheetsOf(MORE), ...sheetsOf(CHAMPION), ...sheetsOf(FINISHER)]) out[n] = [...new Set([...(out[n] ?? []), ...sheets])];
  return out;
})();
export const PRELUDE_NAMES = { legend: [...Object.keys(LEGEND), ...Object.keys(MORE)], champion: Object.keys(CHAMPION), finisher: Object.keys(FINISHER) };

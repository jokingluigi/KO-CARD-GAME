import type { SigCtx, Signature } from './cards';
import { around, center, dim, punchCard, rand, Scene, screenFlash, SFX, SYN } from './kit';
import type { SheetKey, Spec, Stage } from './vfx';

/**
 * 마왕 벨모르트 — 왕좌 강림 → 처형 (4차, 2026-12-19)
 * 대표님: 주색은 피 같은 검붉은색 / 발동보다 '등장'이 간지나야 / 등장 → 효과 발동이 한 줄기로 이어져야.
 * 흐름(한 줄기):
 *   ① 떠 있을 때: 카드 뒤에서 검붉은 기운이 소용돌이치고 연기·불티가 피어오름
 *   ② 착지(등장의 정점): 검붉은 가시 폭발 + 바닥 충격파 + 먼지 + 기둥 연기 + 파편 + 화면 흔들림
 *   ③ 이어서: 착지한 벨모르트에서 검붉은 기운이 모였다가 고른 카드로 번개와 함께 날아감(연기 꼬리)
 *   ④ 닿는 순간 '쾅' = 그 순간 카드 파괴
 * 재료(CC0): Unity Labs 연기·폭발, Effekseer 가시 폭발·충격파·번개·파편, OpenGameArt 기운·고리·공기 폭발 → 전부 검붉게 다시 칠함.
 * 렉 방지: 캔버스는 효과가 닿는 상자만(착지 칸 둘레 / 벨모르트~대상 사이), 1배 해상도.
 */

const emitters = new WeakMap<Scene, Array<() => void>>();
const stopPre = (scene: Scene) => { for (const stop of emitters.get(scene) ?? []) stop(); emitters.delete(scene); };

function radial(stage: Stage, n: number, make: (angle: number) => Spec) {
  for (let i = 0; i < n; i++) stage.spawn(make((i / n) * Math.PI * 2 + rand(-.25, .25)));
}
function victimBox(ctx: SigCtx) {
  const victim = (ctx.effects()?.events ?? []).find((e) => e.type === 'CARD_DESTROYED' && e.source?.type === 'CARD' && e.source.cardInstanceId === ctx.instanceId && e.cardInstanceId !== ctx.instanceId);
  return victim?.cardInstanceId ? ctx.rectOf(victim.cardInstanceId) : null;
}

const pre = (ctx: SigCtx) => {
  const { scene, hover } = ctx;
  const h = center(hover), W = hover.width;
  const start = Math.max(0, ctx.landing - Math.max(320, ctx.landing - ctx.hangStart + 160));
  dim(scene, start, 6000, .68, '20,2,4');
  scene.sound(SFX('legendary-riser.wav'), 50, Math.max(0, ctx.landing - 980));
  scene.later(() => {
    const under = scene.vfx('under', around([hover], W * .5));
    under.spawn({ sheet: 'aura-blood', x: h.x, y: h.y, size: W * 1.5, size1: W * 1.7, life: 6000, alpha: .9, fadeIn: .03, fadeOut: .97, frame: 'life', vrot: .0004, ease: 'linear' });
    emitters.set(scene, [
      under.emit(scene.low ? 280 : 170, () => under.spawn({
        sheet: 'smoke-blood', x: h.x + rand(-.5, .5) * W, y: hover.top + hover.height * rand(.8, 1),
        size: W * rand(.6, .8), size1: W * rand(1.2, 1.5), vy: -rand(.05, .08), vx: rand(-.02, .02), rot: rand(0, 6.28),
        life: rand(950, 1150), alpha: .95, fadeIn: .15, fadeOut: .45, ease: 'linear',
      })),
      under.emit(scene.low ? 300 : 180, () => under.spawn({
        sheet: 'spark-gold', x: h.x + rand(-.55, .55) * W, y: hover.top + hover.height * rand(.6, 1),
        size: rand(8, 12), vy: -rand(.08, .15), vx: rand(-.03, .03), life: rand(650, 950), alpha: .9, fadeIn: .1, fadeOut: .5, stretch: 1.2,
      })),
    ]);
  }, start);
};

/** ② 등장의 정점: 착지 */
const land = (ctx: SigCtx) => {
  const { scene, slot } = ctx;
  stopPre(scene);
  const c = center(slot), W = slot.width, base = slot.top + slot.height * .92;
  const stage = scene.vfx('land', around([slot], W * 2.4));
  scene.sound(SFX('impact-very-heavy.wav'), 78, 0, 8);
  scene.sound(SFX('summon-bass-massive.wav'), 72, 0, 8);
  scene.sound(SFX('impact-finisher.wav'), 52, 10, 7, .8);
  stage.hitStop(50);
  // 가시처럼 솟는 검붉은 폭발(카드 뒤쪽 바닥에서)
  stage.spawn({ sheet: 'spike-blood', x: c.x, y: base - W * .35, size: W * 1.3, size1: W * 3, sy: 1.15, life: 400, alpha: .7, fadeIn: .01, fadeOut: .35 });
  stage.spawn({ sheet: 'airburst-blood', x: c.x, y: c.y, size: W * 2.4, size1: W * 3.2, life: 420, alpha: .75, frame: 'life' });
  stage.spawn({ sheet: 'flash-white', x: c.x, y: c.y, size: W * 1.2, size1: W * 2.2, life: 130, alpha: .7, fadeIn: .01, fadeOut: .2 });
  // 바닥 충격파(납작한 고리 두 겹)
  stage.spawn({ sheet: 'shock-blood', x: c.x, y: base, size: W * .8, size1: W * 3.8, sy: .34, life: 420, alpha: .4, fadeIn: .01, fadeOut: .3 });
  stage.spawn({ sheet: 'ring-blood', x: c.x, y: base, size: W * 2.4, size1: W * 3.2, sy: .4, life: 500, delay: 40, alpha: .7, frame: 'life' });
  // 옆으로 밀려나는 먼지
  radial(stage, scene.low ? 5 : 9, (a) => {
    const dir = Math.cos(a) >= 0 ? 1 : -1, sp = rand(.25, .5);
    return { sheet: 'smoke-char', x: c.x + Math.cos(a) * W * .25, y: base + rand(-4, 4), size: W * rand(.4, .55), size1: W * rand(1, 1.3), vx: dir * sp * (.6 + Math.abs(Math.cos(a)) * .6), vy: -rand(.01, .05), drag: .005, rot: rand(0, 6.28), life: rand(650, 900), alpha: .5, fadeIn: .05, fadeOut: .3 };
  });
  // 카드 양옆에서 치솟는 검붉은 연기 기둥
  for (const side of [-1, 1]) {
    stage.spawn({ sheet: 'plume-blood', x: c.x + side * W * .62, y: base - W * .55, size: W * .9, size1: W * 1.2, vy: -.03, life: 1000, delay: 30, alpha: .85, fadeIn: .08, fadeOut: .5, frame: 'life', ease: 'linear' });
  }
  // 파편과 불티
  for (let i = 0; i < (scene.low ? 3 : 6); i++) {
    stage.spawn({ sheet: 'shards-obsidian', frame: i % 4, x: c.x + rand(-.4, .4) * W, y: base - 6, size: W * rand(.13, .22), vx: rand(-.35, .35), vy: -rand(.4, .65), ay: .002, vrot: rand(-.014, .014), rot: rand(0, 6.28), life: rand(620, 820), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' });
  }
  radial(stage, scene.low ? 6 : 12, (a) => {
    const sp = rand(.35, .8);
    return { sheet: 'spark-gold', x: c.x, y: base - W * .2, size: rand(8, 13), vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp - .1, ay: .0009, drag: .003, stretch: 1.6, life: rand(420, 650), alpha: 1, fadeIn: .01, fadeOut: .5 };
  });
  screenFlash(scene, 0, '255,210,196', .2, 90);
  punchCard(scene, document.querySelector(`[data-card-instance-id="${CSS.escape(ctx.instanceId)}"]`), 0, 1.4);
  // 착지 후 카드 둘레에서 검붉은 기운이 잠깐 피어오름(다음 단계로 이어지는 여운)
  const aura = stage.emit(scene.low ? 160 : 90, () => stage.spawn({ sheet: 'smoke-blood', x: c.x + rand(-.5, .5) * W, y: slot.top + slot.height * rand(.2, .95), size: W * .5, size1: W * .95, vy: -rand(.04, .07), rot: rand(0, 6.28), life: 700, alpha: .7, fadeIn: .15, fadeOut: .45, ease: 'linear' }), 700);
  emitters.set(scene, [aura]);
};

/** ③→④ 착지한 벨모르트에서 고른 카드로 이어지는 처형 */
const post = (ctx: SigCtx) => {
  const { scene, slot } = ctx;
  const box = victimBox(ctx);
  if (!box) { scene.closeVfx(1400); return 300; }
  const S = center(slot), T = center(box), V = box.width;
  const stage = scene.vfx('link', around([slot, box], V * 1.3));
  const CHARGE = ctx.short ? 120 : 220, TRAVEL = ctx.short ? 140 : 200, HIT = CHARGE + TRAVEL;
  const dx = T.x - S.x, dy = T.y - S.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);

  // 모임: 벨모르트 카드 위로 검붉은 기운이 응축
  scene.later(() => {
    stage.spawn({ sheet: 'aura-blood', x: S.x, y: S.y, size: slot.width * 1.6, size1: slot.width * .7, life: CHARGE - 40, alpha: 1, frame: 'life', ease: 'in' });
    stage.spawn({ sheet: 'spike-blood', x: S.x, y: S.y, size: slot.width * .6, size1: slot.width * 1.3, life: 160, delay: CHARGE - 120, alpha: .8, fadeIn: .05, fadeOut: .4 });
  }, 60);
  scene.sound(SYN('aim-tension.wav'), 34, 60);

  // 날아감: 기운 덩어리 + 연기 꼬리 + 벨모르트~대상 사이 번개
  scene.later(() => {
    stage.spawn({ sheet: 'burst-blood', x: S.x, y: S.y, size: V * 1.1, vx: dx / TRAVEL, vy: dy / TRAVEL, life: TRAVEL, alpha: 1, fadeIn: .05, fadeOut: .95, frame: 'life', ease: 'linear' });
    const steps = scene.low ? 4 : 7;
    for (let i = 0; i < steps; i++) {
      const k = i / steps;
      scene.later(() => stage.spawn({ sheet: 'smoke-blood', x: S.x + dx * k + rand(-6, 6), y: S.y + dy * k + rand(-6, 6), size: V * .55, size1: V * 1.1, rot: rand(0, 6.28), life: 520, alpha: .85, fadeIn: .1, fadeOut: .5, ease: 'linear' }), TRAVEL * k);
    }
  }, CHARGE);
  for (const [k, at] of [[0, CHARGE + 30], [1, CHARGE + 110], [2, HIT]] as const) {
    const wide = k === 2 ? .6 : .4;
    scene.later(() => stage.spawn({ sheet: 'thunder-blood', x: (S.x + T.x) / 2 + rand(-4, 4), y: (S.y + T.y) / 2, size: V * wide, sy: dist / (V * wide * 8), rot: ang + Math.PI / 2 + rand(-.03, .03), life: k === 2 ? 140 : 70, alpha: 1, fadeIn: .01, fadeOut: .3 }), at);
  }
  scene.sound(SYN('dodge-whoosh.mp3'), 46, CHARGE, 7, .8);

  // 쾅 — 이 순간 카드 파괴
  scene.later(() => {
    stage.hitStop(60);
    stage.spawn({ sheet: 'blast-blood', x: T.x, y: T.y - V * .1, size: V * 2, size1: V * 2.5, life: 820, alpha: 1, fadeIn: .01, fadeOut: .65, frame: 'life' });
    stage.spawn({ sheet: 'shock-blood', x: T.x, y: T.y, size: V * .6, size1: V * 2.7, life: 300, alpha: .45, fadeIn: .01, fadeOut: .15 });
    stage.spawn({ sheet: 'flash-white', x: T.x, y: T.y, size: V * 1, size1: V * 1.6, life: 140, alpha: .6, fadeIn: .01, fadeOut: .2 });
    radial(stage, scene.low ? 3 : 5, (a) => {
      const sp = rand(.35, .7);
      return { sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: T.x, y: T.y, size: V * rand(.14, .24), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - .15, ay: .0017, vrot: rand(-.015, .015), rot: rand(0, 6.28), life: rand(650, 820), alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' };
    });
    radial(stage, scene.low ? 5 : 9, (a) => {
      const sp = rand(.5, 1);
      return { sheet: 'spark-gold', x: T.x, y: T.y, size: rand(9, 13), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: .004, ay: .0006, stretch: 2, life: rand(340, 480), alpha: 1, fadeIn: .01, fadeOut: .5 };
    });
    ctx.shake(11, T.x, T.y, 0);
  }, HIT);
  screenFlash(scene, HIT, '255,214,200', .18, 80);
  scene.sound(SFX('impact-finisher.wav'), 74, HIT, 8);
  scene.sound(SFX('summon-bass-heavy.wav'), 62, HIT, 8);
  scene.closeVfx(HIT + 1500);
  return HIT;
};

export const BELMORT: Signature = { pre, land, post };
export const BELMORT_SHEETS: readonly SheetKey[] = ['aura-blood', 'smoke-blood', 'smoke-char', 'spark-gold', 'flash-white', 'spike-blood', 'airburst-blood', 'shock-blood', 'ring-blood', 'plume-blood', 'shards-obsidian', 'burst-blood', 'thunder-blood', 'blast-blood'];

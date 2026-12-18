import type { SigCtx, Signature } from './cards';
import { around, center, dim, punchCard, rand, Scene, screenFlash, SFX, SYN } from './kit';
import type { SheetKey, Spec, Stage } from './vfx';

/**
 * 마왕 벨모르트 — 왕좌 강림 (3차, 2026-12-19)
 * 대표님: 벨모르트의 주색은 '피 같은 검붉은색'. 왕관 그림은 뺌. 렉 → 캔버스는 효과가 닿는 상자만큼만, 큰 그림 수를 줄임.
 * 재료: Unity Labs 연기·폭발(검붉게 다시 칠함), Effekseer 충격파·번개·파편, OpenGameArt 혼돈 폭발, 금 불티.
 * 흐름: 떠 있는 동안 검붉은 연기와 금 불티 → 착지 '쿵'(먼지·흑요석 파편)
 *      → 고른 카드로 연기가 빨려 들고 검붉은 번개가 내리꽂히는 '쾅' = 그 순간 파괴.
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
/** 판은 효과가 닿는 작은 상자 두 개만: 착지 칸 둘레 / 고른 카드 둘레(+번개가 내려오는 위쪽) */
function landStage(ctx: SigCtx) {
  return ctx.scene.vfx('land', around([ctx.slot], ctx.slot.width * 1.5));
}
function hitStage(ctx: SigCtx, box: { left: number; top: number; width: number; height: number }) {
  const V = box.width;
  const bolt = { left: box.left, top: Math.max(0, box.top + box.height / 2 - V * 3.3), width: box.width, height: V * 3.3 };
  return ctx.scene.vfx('hit', around([box, bolt], V * 1.4));
}

const pre = (ctx: SigCtx) => {
  const { scene, hover } = ctx;
  const h = center(hover), W = hover.width;
  const start = Math.max(0, ctx.landing - Math.max(320, ctx.landing - ctx.hangStart + 160));
  dim(scene, start, 6000, .6, '18,2,4');
  scene.sound(SFX('legendary-riser.wav'), 48, Math.max(0, ctx.landing - 980));
  scene.later(() => {
    const zone = around([hover], W * .45);
    const under = scene.vfx('under', zone);
    const sparks = under;
    emitters.set(scene, [
      // 카드 아래에서 검붉은 연기가 피어오른다(카드 뒤)
      under.emit(scene.low ? 280 : 180, () => under.spawn({
        sheet: 'smoke-blood', x: h.x + rand(-.5, .5) * W, y: hover.top + hover.height * rand(.8, 1),
        size: W * rand(.6, .8), size1: W * rand(1.2, 1.5), vy: -rand(.04, .07), vx: rand(-.02, .02), rot: rand(0, 6.28),
        life: rand(950, 1150), alpha: .95, fadeIn: .15, fadeOut: .45, ease: 'linear',
      })),
      // 금 불티가 위로 날린다
      sparks.emit(scene.low ? 300 : 190, () => sparks.spawn({
        sheet: 'spark-gold', x: h.x + rand(-.55, .55) * W, y: hover.top + hover.height * rand(.6, 1),
        size: rand(8, 12), vy: -rand(.07, .14), vx: rand(-.03, .03), life: rand(650, 950), alpha: .9, fadeIn: .1, fadeOut: .5, stretch: 1.2,
      })),
    ]);
  }, start);
};

const land = (ctx: SigCtx) => {
  const { scene, slot } = ctx;
  stopPre(scene);
  const c = center(slot), W = slot.width, base = slot.top + slot.height * .9;
  const stage = landStage(ctx);
  scene.sound(SFX('impact-very-heavy.wav'), 74, 0, 7);
  scene.sound(SFX('summon-bass-massive.wav'), 68, 0, 7);
  stage.spawn({ sheet: 'flash-white', x: c.x, y: c.y, size: W * 1.1, size1: W * 1.8, life: 150, alpha: .8, fadeIn: .01, fadeOut: .2 });
  // 바닥 먼지: 양옆으로 밀려난다
  for (let i = 0; i < (scene.low ? 2 : 4); i++) {
    const side = i % 2 ? 1 : -1;
    stage.spawn({ sheet: 'smoke-char', x: c.x + side * rand(0, .3) * W, y: base + rand(-6, 4), size: W * rand(.4, .5), size1: W * rand(.9, 1.1), vx: side * rand(.2, .38), vy: -rand(.01, .04), drag: .0045, rot: rand(0, 6.28), life: rand(650, 850), alpha: .55, fadeIn: .05, fadeOut: .3 });
  }
  // 흑요석 파편
  for (let i = 0; i < (scene.low ? 2 : 4); i++) {
    stage.spawn({ sheet: 'shards-obsidian', frame: i % 4, x: c.x + rand(-.3, .3) * W, y: base - 4, size: W * rand(.15, .24), vx: rand(-.3, .3), vy: -rand(.35, .55), ay: .0019, vrot: rand(-.012, .012), rot: rand(0, 6.28), life: rand(600, 780), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' });
  }
  punchCard(scene, document.querySelector(`[data-card-instance-id="${CSS.escape(ctx.instanceId)}"]`), 0, 1.2);
};

const post = (ctx: SigCtx) => {
  const { scene } = ctx;
  const box = victimBox(ctx);
  if (!box) { scene.closeVfx(1200); return 260; }
  const T = center(box), V = box.width;
  const stage = hitStage(ctx, box);
  const HIT = ctx.short ? 220 : 300;

  // ① 고른 카드 둘레의 검붉은 연기가 안쪽으로 빨려 든다
  scene.later(() => {
    radial(stage, scene.low ? 4 : 6, (a) => {
      const r = V * rand(1.2, 1.5);
      return { sheet: 'smoke-blood', x: T.x + Math.cos(a) * r, y: T.y + Math.sin(a) * r * .8, size: V * 1.1, size1: V * .45, vx: -Math.cos(a) * r / 220, vy: -Math.sin(a) * r * .8 / 220, rot: rand(0, 6.28), life: 230, alpha: .95, fadeIn: .2, fadeOut: .8, ease: 'in' };
    });
  }, 40);
  scene.sound(SYN('aim-tension.wav'), 34, 60);

  // ② 검붉은 번개가 두 번 깜빡이고 세 번째에 내리꽂힌다
  const boltTop = Math.max(T.y - V * 3.2, 0);
  const boltH = T.y - boltTop;
  for (const [k, at] of [[0, HIT - 110], [1, HIT - 55], [2, HIT]] as const) {
    const wide = k === 2 ? .6 : .42;
    scene.later(() => stage.spawn({ sheet: 'thunder-blood', x: T.x + (k - 1) * V * .07, y: boltTop + boltH / 2, size: V * wide, sy: boltH / (V * wide * 8), rot: k === 1 ? .05 : -.03, life: k === 2 ? 150 : 60, alpha: 1, fadeIn: .01, fadeOut: .3 }), at);
  }
  scene.sound(SYN('dodge-whoosh.mp3'), 40, HIT - 150, 7, .8);

  // ③ 쾅 — 이 순간 카드 파괴(게임 쪽 파괴 연출이 이어서 나온다)
  scene.later(() => {
    stage.hitStop(60);
    stage.spawn({ sheet: 'blast-blood', x: T.x, y: T.y - V * .1, size: V * 2.1, size1: V * 2.6, life: 850, alpha: 1, fadeIn: .01, fadeOut: .65, frame: 'life' });
    stage.spawn({ sheet: 'burst-blood', x: T.x, y: T.y, size: V * 1.4, size1: V * 2, life: 340, alpha: .35, frame: 'life' });
    stage.spawn({ sheet: 'shock-blood', x: T.x, y: T.y, size: V * .6, size1: V * 2.7, life: 300, alpha: .35, fadeIn: .01, fadeOut: .15 });
    stage.spawn({ sheet: 'flash-white', x: T.x, y: T.y, size: V * 1, size1: V * 1.6, life: 140, alpha: .55, fadeIn: .01, fadeOut: .2 });
    radial(stage, scene.low ? 3 : 6, (a) => {
      const sp = rand(.35, .7);
      return { sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: T.x, y: T.y, size: V * rand(.15, .26), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - .15, ay: .0017, vrot: rand(-.015, .015), rot: rand(0, 6.28), life: rand(650, 820), alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' };
    });
    radial(stage, scene.low ? 6 : 10, (a) => {
      const sp = rand(.5, 1);
      return { sheet: 'spark-gold', x: T.x, y: T.y, size: rand(9, 14), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: .004, ay: .0006, stretch: 2, life: rand(340, 500), alpha: 1, fadeIn: .01, fadeOut: .5 };
    });
    for (let i = 0; i < (scene.low ? 1 : 2); i++) stage.spawn({ sheet: 'smoke-blood', x: T.x + rand(-.4, .4) * V, y: T.y + rand(-.1, .3) * V, size: V * 1.3, size1: V * 2.2, vy: -rand(.015, .03), rot: rand(0, 6.28), life: rand(1100, 1400), delay: 140, alpha: .85, fadeIn: .1, fadeOut: .5, ease: 'linear' });
    ctx.shake(12, T.x, T.y, 0);
  }, HIT);
  screenFlash(scene, HIT, '255,222,206', .22, 80);
  scene.sound(SFX('impact-finisher.wav'), 76, HIT, 8);
  scene.sound(SFX('summon-bass-massive.wav'), 66, HIT, 8);
  scene.closeVfx(HIT + 1600);
  return HIT;
};

export const BELMORT: Signature = { pre, land, post };
export const BELMORT_SHEETS: readonly SheetKey[] = ['smoke-blood', 'smoke-char', 'spark-gold', 'flash-white', 'shock-blood', 'shards-obsidian', 'burst-blood', 'thunder-blood', 'blast-blood'];

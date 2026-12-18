import type { SigCtx, Signature } from './cards';
import { center, dim, punchCard, rand, Scene, screenFlash, SFX, SYN } from './kit';
import type { Stage } from './vfx';

/**
 * 마왕 벨모르트 — 왕좌 강림 (2차, 2026-12-19)
 * 재료: Unity Labs 연기·폭발(검보라로 다시 칠함), Effekseer 충격파·번개·파편·집중선, OpenGameArt 혼돈 폭발, 금 불티.
 * 흐름: 떠 있는 동안 검보라 연기와 금 불티가 피어오름 → 착지 '쿵'(먼지 고리·흑요석 파편)
 *      → 고른 카드 둘레로 연기가 빨려 들고 하늘에서 보랏빛 번개가 내리꽂히며 왕관 낙인이 '쾅' = 그 순간 파괴.
 */

const emitters = new WeakMap<Scene, Array<() => void>>();
const stopPre = (scene: Scene) => { for (const stop of emitters.get(scene) ?? []) stop(); emitters.delete(scene); };

function radial(stage: Stage, n: number, x: number, y: number, make: (angle: number, i: number) => Parameters<Stage['spawn']>[0]) {
  for (let i = 0; i < n; i++) stage.spawn(make((i / n) * Math.PI * 2 + rand(-.2, .2), i));
}

const pre = (ctx: SigCtx) => {
  const { scene, hover } = ctx;
  const h = center(hover), W = hover.width;
  const start = Math.max(0, ctx.landing - Math.max(320, ctx.landing - ctx.hangStart + 160));
  dim(scene, start, 6000, .62, '10,4,16');
  scene.sound(SFX('legendary-riser.wav'), 48, Math.max(0, ctx.landing - 980));
  scene.later(() => {
    const under = scene.vfx('under');
    const over = scene.vfx('over');
    const stops = [
      // 카드 아래에서 검보라 연기가 계속 피어오른다(카드 뒤)
      under.emit(scene.low ? 170 : 105, () => under.spawn({
        sheet: 'smoke-violet', x: h.x + rand(-.55, .55) * W, y: hover.top + hover.height * rand(.75, 1.02),
        size: W * rand(.9, 1.3), size1: W * rand(2, 2.8), vy: -rand(.04, .08), vx: rand(-.02, .02), rot: rand(0, 6.28), vrot: rand(-.0008, .0008),
        life: rand(1300, 1700), alpha: .9, fadeIn: .15, fadeOut: .45, ease: 'linear',
      })),
      // 금 불티가 위로 날린다
      over.emit(scene.low ? 160 : 90, () => over.spawn({
        sheet: 'spark-gold', x: h.x + rand(-.6, .6) * W, y: hover.top + hover.height * rand(.6, 1),
        size: rand(8, 14), vy: -rand(.07, .16), vx: rand(-.03, .03), ax: rand(-.00005, .00005), life: rand(700, 1100), alpha: .9, fadeIn: .1, fadeOut: .5, stretch: 1.2,
      })),
    ];
    emitters.set(scene, stops);
  }, start);
};

const land = (ctx: SigCtx) => {
  const { scene, slot } = ctx;
  stopPre(scene);
  const c = center(slot), W = slot.width, base = slot.top + slot.height * .9;
  const over = scene.vfx('over');
  scene.sound(SFX('impact-very-heavy.wav'), 74, 0, 7);
  scene.sound(SFX('summon-bass-massive.wav'), 68, 0, 7);
  over.spawn({ sheet: 'flash-white', x: c.x, y: c.y, size: W * 1.2, size1: W * 2, life: 160, alpha: .8, fadeIn: .01, fadeOut: .2 });
  // 바닥 먼지 고리: 양옆으로 밀려나는 숯빛 먼지
  const puffs = scene.low ? 6 : 10;
  for (let i = 0; i < puffs; i++) {
    const side = i % 2 ? 1 : -1, sp = rand(.22, .5);
    over.spawn({ sheet: 'smoke-char', x: c.x + side * rand(0, .3) * W, y: base + rand(-6, 4), size: W * rand(.45, .6), size1: W * rand(1.2, 1.6), vx: side * sp, vy: -rand(.01, .04), drag: .0045, rot: rand(0, 6.28), life: rand(700, 950), alpha: .55, fadeIn: .05, fadeOut: .3 });
  }
  // 흑요석 파편이 튀어 오른다
  for (let i = 0; i < (scene.low ? 3 : 6); i++) {
    over.spawn({ sheet: 'shards-obsidian', frame: i % 4, x: c.x + rand(-.3, .3) * W, y: base - 4, size: W * rand(.16, .28), vx: rand(-.32, .32), vy: -rand(.35, .6), ay: .0019, vrot: rand(-.012, .012), rot: rand(0, 6.28), life: rand(650, 850), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' });
  }
  punchCard(scene, document.querySelector(`[data-card-instance-id="${CSS.escape(ctx.instanceId)}"]`), 0, 1.2);
};

const post = (ctx: SigCtx) => {
  const { scene } = ctx;
  const victim = (ctx.effects()?.events ?? []).find((e) => e.type === 'CARD_DESTROYED' && e.source?.type === 'CARD' && e.source.cardInstanceId === ctx.instanceId && e.cardInstanceId !== ctx.instanceId);
  const box = victim?.cardInstanceId ? ctx.rectOf(victim.cardInstanceId) : null;
  if (!box) { scene.closeVfx(1500); return 260; }
  const T = center(box), V = box.width;
  const over = scene.vfx('over');
  const HIT = ctx.short ? 220 : 320;
  const charge = ctx.short ? 60 : 90;

  // ① 빨려 듦: 고른 카드 둘레의 연기가 안쪽으로 모인다
  scene.later(() => {
    radial(over, scene.low ? 6 : 10, T.x, T.y, (a) => {
      const r = V * rand(1.4, 1.9);
      return { sheet: 'smoke-violet', x: T.x + Math.cos(a) * r, y: T.y + Math.sin(a) * r * .8, size: V * 1.3, size1: V * .5, vx: -Math.cos(a) * r / 240, vy: -Math.sin(a) * r * .8 / 240, rot: rand(0, 6.28), life: 260, alpha: .9, fadeIn: .2, fadeOut: .8, ease: 'in' };
    });
    over.spawn({ sheet: 'burst-violet', x: T.x, y: T.y, size: V * 1.2, size1: V * 2.2, life: HIT - charge, alpha: .8, frame: 'life', ease: 'in' });
  }, charge - 40);
  scene.sound(SYN('aim-tension.wav'), 34, charge);

  // ② 하늘에서 내리꽂히는 번개(몇 번 깜빡) + 왕관이 떨어진다
  const boltH = Math.max(T.y, 60);
  for (const [k, at] of [[0, HIT - 120], [1, HIT - 60], [2, HIT]] as const) {
    scene.later(() => over.spawn({ sheet: 'thunder-violet', x: T.x + (k - 1) * V * .08, y: T.y - boltH / 2, size: V * (k === 2 ? .75 : .5), sy: boltH / (V * (k === 2 ? .75 : .5) * 4), rot: k === 1 ? .05 : -.03, life: k === 2 ? 160 : 70, alpha: 1, fadeIn: .01, fadeOut: .3 }), at);
  }
  scene.later(() => over.spawn({ sheet: 'crown-brand', x: T.x, y: T.y - V * .95, size: V * 1.25, vy: V * .95 / 150, life: 150, alpha: 1, fadeIn: .3, fadeOut: .99, ease: 'linear' }), HIT - 150);
  scene.sound(SYN('dodge-whoosh.mp3'), 40, HIT - 160, 7, .8);

  // ③ 쾅 — 이 순간 카드 파괴(게임 쪽 파괴 연출이 이어서 나온다)
  scene.later(() => {
    over.hitStop(70);
    // 만화식 집중선
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rand(-.15, .15);
      const len = Math.max(window.innerWidth, window.innerHeight) * .55;
      const d = V * 1.3 + len * .37 / 2;
      over.spawn({ sheet: 'speedlines', x: T.x + Math.cos(a) * d, y: T.y + Math.sin(a) * d, rot: a + Math.PI / 2, size: len * .9, size1: len, sy: 1, life: 260, alpha: .5, fadeIn: .02, fadeOut: .35 });
    }
    over.spawn({ sheet: 'blast-violet', x: T.x, y: T.y - V * .1, size: V * 2.2, size1: V * 2.9, life: 950, alpha: 1, fadeIn: .01, fadeOut: .7, frame: 'life' });
    over.spawn({ sheet: 'burst-violet', x: T.x, y: T.y, size: V * 1.8, size1: V * 2.5, life: 420, alpha: 1, frame: 'life' });
    over.spawn({ sheet: 'shock-violet', x: T.x, y: T.y, size: V * .6, size1: V * 3.4, life: 340, alpha: .5, fadeIn: .01, fadeOut: .15 });
    over.spawn({ sheet: 'crown-brand', x: T.x, y: T.y, size: V * 1.45, size1: V * 1.1, life: 720, alpha: 1, fadeIn: .01, fadeOut: .35 });
    over.spawn({ sheet: 'flash-white', x: T.x, y: T.y, size: V * 1.4, size1: V * 2.4, life: 180, alpha: .9, fadeIn: .01, fadeOut: .2 });
    radial(over, scene.low ? 5 : 9, T.x, T.y, (a) => {
      const sp = rand(.35, .75);
      return { sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: T.x, y: T.y, size: V * rand(.16, .3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - .15, ay: .0017, vrot: rand(-.015, .015), rot: rand(0, 6.28), life: rand(700, 900), alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' };
    });
    radial(over, scene.low ? 8 : 16, T.x, T.y, (a) => {
      const sp = rand(.5, 1.1);
      return { sheet: 'spark-gold', x: T.x, y: T.y, size: rand(10, 16), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: .004, ay: .0006, stretch: 2.2, life: rand(380, 560), alpha: 1, fadeIn: .01, fadeOut: .5 };
    });
    for (let i = 0; i < (scene.low ? 2 : 4); i++) over.spawn({ sheet: 'smoke-violet', x: T.x + rand(-.5, .5) * V, y: T.y + rand(-.2, .4) * V, size: V * 1.6, size1: V * 3, vy: -rand(.015, .035), rot: rand(0, 6.28), life: rand(1300, 1700), delay: 140, alpha: .8, fadeIn: .1, fadeOut: .5, ease: 'linear' });
    ctx.shake(12, T.x, T.y, 0);
  }, HIT);
  screenFlash(scene, HIT, '255,240,250', .32, 90);
  scene.sound(SFX('impact-finisher.wav'), 76, HIT, 8);
  scene.sound(SFX('summon-bass-massive.wav'), 66, HIT, 8);
  scene.sound(SFX('impact-very-heavy.wav'), 60, HIT + 20, 7);
  scene.closeVfx(HIT + 1800);
  return HIT;
};

export const BELMORT: Signature = { pre, land, post };
export const BELMORT_SHEETS = ['smoke-violet', 'smoke-char', 'spark-gold', 'flash-white', 'shock-violet', 'shards-obsidian', 'burst-violet', 'thunder-violet', 'crown-brand', 'speedlines', 'blast-violet'] as const;

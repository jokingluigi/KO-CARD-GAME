import { audioManager } from '../../audio/audio-manager';
import type { SigCtx, Signature } from './cards';
import { around, center, dim, popNumber, punchCard, rand, rankStamp, Scene, screenFlash, SFX, SYN, VENDOR, type Box } from './kit';
import type { SheetKey, Spec, Stage } from './vfx';

/**
 * 레전더리 2~8번 고유 연출 (2차, 2026-12-19) — 벨모르트에서 대표님이 통과시킨 방식 그대로:
 *   ① 떠 있을 때 카드 뒤 기운  ② 칸에 닿으면 카드가 '그 카드다운 방식'으로 필드에 소환됨(그냥 딱 나타나지 않음)
 *   ③ 자리 잡는 '쾅'  ④ 그 여운에서 효과가 대상으로 이어지고, 닿는 순간 = 실제 효과 발동
 * 재료는 전부 CC0(Unity Labs·Effekseer·OpenGameArt)를 카드 색으로 다시 칠한 것(public/vendor/vfx/README.md).
 * 렉 방지: 캔버스는 효과가 닿는 상자만, 1배 해상도. 카드 자체는 위치·투명도(·잘라 보이기)만 움직인다.
 */

// ─────────────────────────────────────────── 공통 도구
const emitters = new WeakMap<Scene, Array<() => void>>();
export const keepEmit = (scene: Scene, ...stops: Array<() => void>) => emitters.set(scene, [...(emitters.get(scene) ?? []), ...stops]);
export const stopEmit = (scene: Scene) => { for (const stop of emitters.get(scene) ?? []) stop(); emitters.delete(scene); };

export function radial(stage: Stage, n: number, make: (angle: number, i: number) => Spec) {
  for (let i = 0; i < n; i++) stage.spawn(make((i / n) * Math.PI * 2 + rand(-.25, .25), i));
}
export const cardNode = (id: string) => document.querySelector<HTMLElement>(`[data-card-instance-id="${CSS.escape(id)}"]`);
/** 이 카드가 일으킨 사건 중 조건에 맞는 대상 카드 id들 */
export type Ev = NonNullable<ReturnType<SigCtx['effects']>>['events'][number];
export function targets(ctx: SigCtx, pick: (e: Ev) => string | undefined) {
  return [...new Set((ctx.effects()?.events ?? []).map(pick).filter((id): id is string => Boolean(id) && id !== ctx.instanceId))];
}
export const sourceIsMe = (ctx: SigCtx, e: { source?: { type: string; cardInstanceId?: string } }) => e.source?.type === 'CARD' && e.source.cardInstanceId === ctx.instanceId;
export function allyTarget(ctx: SigCtx) {
  return targets(ctx, (e) => (e.type === 'STAT_CHANGED' && sourceIsMe(ctx, e) && (e.delta ?? 0) > 0 ? e.cardInstanceId : undefined))[0]
    ?? targets(ctx, (e) => (e.type === 'CARD_TEXT_GRANTED' && sourceIsMe(ctx, e) ? e.cardInstanceId ?? (e.target?.type === 'CARD' ? e.target.cardInstanceId : undefined) : undefined))[0];
}
/** 칸에 닿은 카드를 숨겼다가 정해진 동작으로 등장시킨다(넘기기·정리 때는 애니메이션이 취소되며 원래대로 보인다). */
export function summonCard(ctx: SigCtx, frames: Keyframe[], ms: number) {
  const card = cardNode(ctx.instanceId);
  if (card) ctx.scene.play(card, frames, ms, 0, 'linear', false);
  return card;
}
/** 떠 있는 카드 뒤 기운(공통 틀): 어둡게 + 카드 뒤 캔버스 + 뿜는 것들 */
export function hoverAura(ctx: SigCtx, tint: string, depth: number, setup: (under: Stage, h: { x: number; y: number }, W: number, box: Box) => Array<() => void>, margin = .5) {
  const { scene, hover } = ctx;
  const start = Math.max(0, ctx.landing - Math.max(320, ctx.landing - ctx.hangStart + 160));
  dim(scene, start, 6000, depth, tint);
  scene.sound(VENDOR('hs-mixes/legendary-riser.wav'), 46, Math.max(0, ctx.landing - 980));
  scene.later(() => {
    const under = scene.vfx('under', around([hover], hover.width * margin));
    keepEmit(scene, ...setup(under, center(hover), hover.width, hover));
  }, start);
}
/**
 * 천사의 날개: 접힌 채 나타나 open ms 동안 활짝 펴지고(플립북), hold ms 머물다 사라진다. size = 양 날개 끝까지 너비.
 * 어깨가 (x, y)에 오고 카드 자리는 비어 있어 카드 그림을 가리지 않는다. shut = 접힌 채 기다리는 시간(네브라의 '감싼 날개').
 */
export type WingKey = 'wing-ash' | 'wing-page' | 'wing-night';
export function wings(stage: Stage, sheet: WingKey, x: number, y: number, size: number, o: { open: number; hold: number; shut?: number; delay?: number; alpha?: number; fade?: number }) {
  const { open, hold, shut = 0, delay = 0, alpha = 1, fade = 420 } = o, at = y - size * .72 * .2;
  if (shut) stage.spawn({ sheet, frame: 0, x, y: at, size: size * .94, size1: size, life: shut + 20, delay, alpha, fadeIn: Math.min(.5, 140 / shut), fadeOut: 1, ease: 'linear' });
  stage.spawn({ sheet, frame: 'life', x, y: at, size: shut ? size : size * .86, size1: size, life: open, delay: delay + shut, alpha, fadeIn: shut ? 0 : .12, fadeOut: 1, ease: 'out' });
  // 다 편 뒤: 숨 쉬듯 아주 조금 커졌다가 흩어진다
  stage.spawn({ sheet, frame: 11, x, y: at, size, size1: size * 1.05, life: hold + fade, delay: delay + shut + open - 12, alpha, fadeIn: 0, fadeOut: hold / (hold + fade), ease: 'linear' });
}
/** 날개 위의 한 점(왼쪽/오른쪽 무작위) */
export const onWing = (x: number, y: number, size: number) => { const f = rand(.3, 1), side = Math.random() < .5 ? -1 : 1; return { x: x + side * size * (.12 + f * .36), y: y - size * (.02 + f * .24) + rand(-.05, .08) * size }; };
/** 기사 문장이 크게 나타나 카드에 '꾹' 찍힘. kind 0 파괴 · 1 지식 · 2 어둠 */
export function crest(stage: Stage, kind: 0 | 1 | 2, x: number, y: number, V: number, at: number) {
  stage.spawn({ sheet: 'crest-knight', frame: kind, x, y, size: V * 3, size1: V * 1.18, rot: kind === 2 ? -.5 : 0, vrot: kind === 2 ? .5 / 170 : 0, life: 170, delay: at - 170, alpha: .9, fadeIn: .4, fadeOut: 1, ease: 'in' });
  stage.spawn({ sheet: 'crest-knight', frame: kind, x, y, size: V * 1.18, size1: V * 1.1, life: 1250, delay: at, alpha: 1, fadeIn: 0, fadeOut: .45, ease: 'out' });
}
/** 짧은 판(효과로 소환됨)이면 짧게 */
export const T = (ctx: SigCtx, full: number, short: number) => (ctx.short ? short : full);
/** 효과 부분이 시작되는 기준(소환이 끝나 자리 잡는 순간). 따로 트는 늦은 효과는 바로 시작 */
export const settled = (ctx: SigCtx, settle: (ctx: SigCtx) => number) => (ctx.late ? 0 : settle(ctx));
/** 효과 대상이 없을 때: 등장만 하고 정리 */
export const onlyEntrance = (ctx: SigCtx, settle: number) => { ctx.scene.closeVfx(settle + 1300); return settle + 80; };

// ═══════════════════════════════════════════ 2. 네브라, 어둠의 천사 — 깃털 회오리 강림
// 칸에 검보라 회오리가 일고 깃털이 맴돈다 → 네브라가 회오리 속에서 빙글 내려앉는다 → 깃털이 사방으로 '확' 흩어짐
// → 흩어진 깃털이 줄지어 고른 아군에게 빨려 들고, 닿는 순간 +2/+2 · '어둠의 기사'
/** 임명식 무대: 판을 어둡게 하고 임명받는 아군 자리만 밝힌다 */
export function knightStage(ctx: SigCtx, ally: Box, hit: number, tint: string) {
  if (!ctx.late) return;
  ctx.scene.spot = ally;
  dim(ctx.scene, 0, hit + 700, .62, tint);
}
const nebraSettle = (ctx: SigCtx) => T(ctx, 900, 420);
const NEBRA_SHEETS: SheetKey[] = ['wing-night', 'crest-knight', 'tornado-violet', 'aura-violet', 'ring-violet', 'feather-dark', 'smoke-violet', 'shock-violet', 'burst-violet', 'spark-gold', 'flash-white', 'plume-violet'];
const nebra: Signature = {
  settle: nebraSettle,
  pre: (ctx) => hoverAura(ctx, '10,4,18', .64, (u, h, W, box) => {
    wings(u, 'wing-night', h.x, h.y, W * 2.9, { shut: 260, open: 620, hold: 5000 });
    u.spawn({ sheet: 'aura-violet', x: h.x, y: h.y, size: W * 1.5, size1: W * 1.7, life: 6000, alpha: .9, fadeIn: .03, fadeOut: .97, frame: 'life', vrot: .0004, ease: 'linear' });
    return [u.emit(ctx.scene.low ? 200 : 110, () => u.spawn({
      sheet: 'feather-dark', frame: Math.floor(rand(0, 4)), x: h.x + rand(-.6, .6) * W, y: box.top + box.height * rand(.2, 1),
      size: W * rand(.16, .24), vx: rand(-.05, .05), vy: rand(.02, .06), vrot: rand(-.004, .004), rot: rand(0, 6.28), life: rand(900, 1300), alpha: 1, fadeIn: .15, fadeOut: .5, ease: 'linear',
    }))];
  }, 1),
  land: (ctx) => {
    const { scene, slot } = ctx;
    stopEmit(scene);
    const S = nebraSettle(ctx);
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H * .95;
    const stage = scene.vfx('land', around([slot], W * 2.4));
    // 회오리 + 맴도는 깃털
    stage.spawn({ sheet: 'tornado-violet', x: c.x, y: c.y - H * .1, size: W * 1.7, sy: 1.25, life: S + 160, alpha: .85, fadeIn: .12, fadeOut: .3, frame: 'life', ease: 'linear' });
    stage.spawn({ sheet: 'ring-violet', x: c.x, y: base, size: W * 1.2, size1: W * 2.2, sy: .3, life: S, alpha: .7, frame: 'life' });
    stage.spawn({ sheet: 'smoke-violet', x: c.x, y: base, size: W * 1.2, size1: W * 1.9, sy: .4, life: S + 400, alpha: .8, fadeIn: .1, fadeOut: .6, ease: 'linear' });
    const swirl = stage.emit(scene.low ? 70 : 38, () => {
      const a = rand(0, Math.PI * 2), r = W * rand(.35, .75), sp = rand(.25, .4);
      stage.spawn({
        sheet: 'feather-dark', frame: Math.floor(rand(0, 4)), x: c.x + Math.cos(a) * r, y: c.y + H * rand(-.3, .4) + Math.sin(a) * r * .25,
        size: W * rand(.15, .24), vx: -Math.sin(a) * sp, vy: Math.cos(a) * sp * .25 - rand(.05, .12), vrot: rand(-.012, .012), rot: rand(0, 6.28), life: rand(420, 620), alpha: 1, fadeIn: .15, fadeOut: .4, ease: 'linear',
      });
    }, S - 60);
    keepEmit(scene, swirl);
    // 네브라가 회오리 속에서 빙글 내려앉는다
    const k = (t: number) => Math.min(1, t / S);
    const card = summonCard(ctx, [
      { transform: `translateY(${-H * .7}px) scale(.45) rotate(-16deg)`, opacity: 0, offset: 0 },
      { transform: `translateY(${-H * .7}px) scale(.45) rotate(-16deg)`, opacity: 0, offset: k(T(ctx, 160, 40)), easing: 'cubic-bezier(.25,.6,.35,1)' },
      { transform: `translateY(${-H * .32}px) scale(.85) rotate(9deg)`, opacity: .95, offset: k(T(ctx, 160, 40) + (S - T(ctx, 160, 40)) * .55), easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: `translateY(${-H * .1}px) scale(1.05) rotate(-3deg)`, opacity: 1, offset: .88, easing: 'cubic-bezier(.7,0,1,.6)' },
      { transform: 'translateY(0px) scale(1) rotate(0deg)', opacity: 1, offset: 1 },
    ], S);
    scene.sound(SYN('dodge-whoosh.mp3'), 40, 0, 6, .7);
    scene.sound(SYN('dodge-whoosh.mp3'), 34, S * .5, 6, .9);
    // 회오리 속에서 접힌 날개가 카드를 감싸고 있다가, 내려앉는 순간 활짝 열린다
    wings(stage, 'wing-night', c.x, c.y, W * 4.3, { delay: S * .45, shut: S * .55, open: T(ctx, 420, 260), hold: T(ctx, 1000, 420), fade: 600 });
    scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 70, S, 8, .45);
    // 쾅 — 깃털이 사방으로
    scene.later(() => {
      // 날개에서 검은 깃털이 천천히 떨어진다
      keepEmit(scene, stage.emit(scene.low ? 160 : 80, () => { const p = onWing(c.x, c.y, W * 4.3); stage.spawn({ sheet: 'feather-dark', frame: Math.floor(rand(0, 4)), x: p.x, y: p.y, size: W * rand(.18, .28), vx: rand(-.03, .03), vy: rand(.04, .1), rot: rand(0, 6.28), vrot: rand(-.004, .004), life: rand(800, 1200), alpha: 1, fadeIn: .15, fadeOut: .5, ease: 'linear' }); }, T(ctx, 1100, 400)));
      stage.hitStop(40);
      stage.spawn({ sheet: 'burst-violet', x: c.x, y: c.y, size: W * 1.9, size1: W * 2.4, life: 480, alpha: .65, frame: 'life' });
      stage.spawn({ sheet: 'shock-violet', x: c.x, y: base, size: W * .8, size1: W * 3.4, sy: .34, life: 420, alpha: .45, fadeIn: .01, fadeOut: .3 });
      stage.spawn({ sheet: 'flash-white', x: c.x, y: c.y, size: W, size1: W * 1.6, life: 120, alpha: .35, fadeIn: .01, fadeOut: .2 });
      radial(stage, scene.low ? 10 : 20, (a) => {
        const sp = rand(.35, .75);
        return { sheet: 'feather-dark', frame: Math.floor(rand(0, 4)), x: c.x, y: c.y, size: W * rand(.18, .28), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .7 - .08, ay: .0005, drag: .004, vrot: rand(-.02, .02), rot: a, life: rand(700, 1000), alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' };
      });
      for (const side of [-1, 1]) stage.spawn({ sheet: 'plume-violet', x: c.x + side * W * .7, y: base - H * .3, size: W * .9, size1: W * 1.2, vy: -.02, life: 900, alpha: .7, fadeIn: .05, fadeOut: .5, frame: 'life', ease: 'linear' });
      ctx.shake(8, c.x, c.y, 0);
    }, S);
    scene.sound(SFX('impact-heavy.wav'), 70, S, 8);
    scene.sound(SFX('summon-bass-heavy.wav'), 62, S, 8);
    scene.sound(VENDOR('hs-mixes/legendary-slam.wav'), 48, S, 7);
    screenFlash(scene, S, '214,196,240', .08, 90);
    punchCard(scene, card, S + 10, 1);
  },
  post: (ctx) => {
    const { scene, slot } = ctx;
    const S = settled(ctx, nebraSettle);
    const ally = allyTarget(ctx);
    const v = ally ? ctx.rectOf(ally) : null;
    if (!v) return onlyEntrance(ctx, S);
    const A = center(slot), B = center(v), V = v.width;
    const stage = scene.vfx('link', around([slot, v], V * 2.2));
    const GO = S + T(ctx, 260, 60), FLY = T(ctx, 520, 300), HIT = GO + FLY;
    knightStage(ctx, v, HIT, '10,4,18');
    // 네브라의 날개가 다시 열리며 깃털을 보낸다
    wings(stage, 'wing-night', A.x, A.y, slot.width * 3.6, { delay: Math.max(0, GO - 240), open: 300, hold: FLY - 60, fade: 300 });
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    // 네브라 위로 깃털이 한 번 모였다가
    scene.later(() => stage.spawn({ sheet: 'aura-violet', x: A.x, y: A.y, size: slot.width * 1.5, size1: slot.width * .7, life: 200, alpha: 1, frame: 'life', ease: 'in' }), GO - 200);
    // 줄지어 휘어 날아가 아군에게 빨려 든다(깃털마다 살짝 다른 곡선)
    const n = scene.low ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const bend = (i % 2 ? 1 : -1) * rand(.2, .5) * len, life = FLY - i * 9;
      // 곡선 = 처음엔 옆으로 퍼졌다가(속도) 대상 쪽으로 꺾임(가속)
      const vx0 = nx * bend * 2 / life + dx / life * .2, vy0 = ny * bend * 2 / life + dy / life * .2;
      const axx = 2 * (dx - vx0 * life) / (life * life), ayy = 2 * (dy - vy0 * life) / (life * life);
      scene.later(() => stage.spawn({ sheet: 'feather-dark', frame: i % 4, x: A.x, y: A.y, size: V * rand(.18, .26), size1: V * .1, vx: vx0, vy: vy0, ax: axx, ay: ayy, vrot: rand(-.02, .02), rot: rand(0, 6.28), life, alpha: 1, fadeIn: .05, fadeOut: .25, ease: 'in' }), GO + i * 9);
    }
    scene.later(() => stage.spawn({ sheet: 'smoke-violet', x: A.x, y: A.y, size: V * .6, size1: V * 1.2, vx: dx / FLY * .9, vy: dy / FLY * .9, life: FLY + 200, alpha: .6, fadeIn: .1, fadeOut: .5, ease: 'linear' }), GO);
    scene.sound(SYN('dodge-whoosh.mp3'), 44, GO, 7, 1.1);
    // 쾅 — 아군에게 어둠의 힘이 깃든다(+2/+2, 어둠의 기사)
    scene.later(() => {
      stage.hitStop(40);
      // 그림자 날개가 아군을 감쌌다가 펼쳐진다 = '어둠의 기사'
      wings(stage, 'wing-night', B.x, B.y, V * 3.7, { shut: 170, open: 380, hold: 480, fade: 480 });
      crest(stage, 2, B.x, B.y, V, 170);
      stage.spawn({ sheet: 'tornado-violet', x: B.x, y: B.y, size: V * 1.4, sy: 1.1, life: 520, alpha: .7, fadeIn: .05, fadeOut: .5, frame: 'life' });
      stage.spawn({ sheet: 'burst-violet', x: B.x, y: B.y, size: V * 1.6, size1: V * 2, life: 460, alpha: .7, frame: 'life' });
      stage.spawn({ sheet: 'shock-violet', x: B.x, y: B.y, size: V * .6, size1: V * 2.4, life: 300, alpha: .4, fadeIn: .01, fadeOut: .2 });
      radial(stage, scene.low ? 4 : 8, (a) => ({ sheet: 'spark-gold', x: B.x, y: B.y, size: rand(8, 12), vx: Math.cos(a) * .45, vy: Math.sin(a) * .45 - .1, drag: .004, stretch: 1.6, life: rand(380, 520), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      ctx.shake(5, B.x, B.y, 0);
    }, HIT);
    punchCard(scene, cardNode(ally!), HIT, .8);
    rankStamp(scene, B.x, v.top - 8, '어둠의 기사', HIT + 100, 'violet');
    scene.sound(VENDOR('hs-mixes/board-knock.wav'), 54, HIT, 7);
    scene.sound(SYN('stat-up.mp3'), 48, HIT, 7);
    scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 66, HIT + 150, 7, .5);
    scene.closeVfx(HIT + 2000);
    return HIT;
  },
};

// ═══════════════════════════════════════════ 3. 카르자엘, 파괴의 천사 — 불타는 운석 낙하 (대표님 12-19: '천사보다 파괴적으로')
// 칸 바닥이 열로 달아올라 금이 가기 시작 → 카르자엘이 불덩이에 휩싸여 하늘에서 내리꽂힘 → 폭발·바닥이 사방으로 쩍 갈라지고 틈에서 불길
// → 갈라진 불길이 땅을 타고 고른 아군 발밑까지 달려가 '쾅' 분출하는 순간 +2/+2 · '파괴의 기사'
const karzaelSettle = (ctx: SigCtx) => T(ctx, 780, 400);
const KARZAEL_SHEETS: SheetKey[] = ['wing-ash', 'crest-knight', 'fire-ember', 'boom-ember', 'thunder-ember', 'rubble', 'glow-ember', 'blast-ember', 'airburst-ember', 'plume-ember', 'smoke-char', 'shards-obsidian', 'spark-ember'];
/** 바닥(납작한 평면) 위 한 방향으로 뻗는 불 균열 하나. a = 바닥 위 각도, from/to = 중심에서의 거리(카드 너비 배) */
export function groundCrack(stage: Stage, cx: number, cy: number, a: number, len: number, life: number, alpha: number, delay = 0, width = 1) {
  const dx = Math.cos(a), dy = Math.sin(a) * .36, k = Math.hypot(dx, dy);
  const L = len * k, w = Math.max(10, L * .16) * width;
  stage.spawn({ sheet: 'thunder-ember', x: cx + dx * len / 2, y: cy + dy * len / 2, size: w, sy: L / (w * 8), rot: Math.atan2(dy, dx) + Math.PI / 2, life, delay, alpha, fadeIn: .04, fadeOut: .55, ease: 'linear' });
}
const karzael: Signature = {
  settle: karzaelSettle,
  pre: (ctx) => hoverAura(ctx, '22,8,2', .66, (u, h, W, box) => { wings(u, 'wing-ash', h.x, h.y, W * 2.9, { open: 340, hold: 5000 }); return [
    u.emit(ctx.scene.low ? 150 : 80, () => u.spawn({ sheet: 'fire-ember', x: h.x + rand(-.5, .5) * W, y: box.top + box.height * rand(.75, 1), size: W * rand(.45, .6), vy: -rand(.04, .08), rot: -Math.PI / 2 + rand(-.3, .3), life: rand(500, 700), alpha: .85, frame: 'life' })),
    u.emit(ctx.scene.low ? 220 : 120, () => u.spawn({ sheet: 'smoke-char', x: h.x + rand(-.5, .5) * W, y: box.top + box.height * rand(.6, 1), size: W * rand(.5, .7), size1: W * rand(1, 1.3), vy: -rand(.05, .08), rot: rand(0, 6.28), life: rand(900, 1200), alpha: .45, fadeIn: .15, fadeOut: .5, ease: 'linear' })),
    u.emit(ctx.scene.low ? 200 : 100, () => u.spawn({ sheet: 'spark-ember', x: h.x + rand(-.6, .6) * W, y: box.top + box.height * rand(.5, 1), size: rand(8, 12), vy: -rand(.1, .2), vx: rand(-.04, .04), life: rand(500, 800), alpha: 1, fadeIn: .1, fadeOut: .5, stretch: 1.4 })),
  ]; }, 1),
  land: (ctx) => {
    const { scene, slot } = ctx;
    stopEmit(scene);
    const S = karzaelSettle(ctx), DROP = T(ctx, 300, 180);
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H * .95;
    const top = Math.max(0, slot.top - H * 3.4);
    const stage = scene.vfx('land', { left: slot.left - W * 2.5, top, width: W * 6, height: slot.top + H * 2 - top });
    // ① 바닥이 열로 달아오르고 잔금이 번쩍번쩍
    stage.spawn({ sheet: 'glow-ember', x: c.x, y: base, size: W * 1.2, size1: W * 2.4, sy: .34, life: S + 200, alpha: .8, fadeIn: .5, fadeOut: .85, ease: 'in' });
    for (let i = 0; i < (scene.low ? 3 : 6); i++) groundCrack(stage, c.x, base, rand(0, Math.PI * 2), W * rand(.4, .7), 260, .55, S * rand(.25, .85), .7);
    scene.sound(SYN('tension-drums.wav'), 30, 0, 6);
    // ② 불덩이에 휩싸여 하늘에서 내리꽂힘
    const k = (t: number) => Math.min(1, t / S);
    const card = summonCard(ctx, [
      { transform: `translateY(${-H * 3}px) scale(1.3) rotate(-4deg)`, opacity: 0, offset: 0 },
      { transform: `translateY(${-H * 3}px) scale(1.3) rotate(-4deg)`, opacity: 0, offset: k(S - DROP - 1) },
      { transform: `translateY(${-H * 2.7}px) scale(1.28) rotate(-4deg)`, opacity: 1, offset: k(S - DROP), easing: 'cubic-bezier(.55,0,1,.65)' },
      { transform: 'translateY(0px) scale(1) rotate(0deg)', opacity: 1, offset: 1 },
    ], S);
    scene.later(() => {
      const t0 = performance.now();
      const y = () => { const p = Math.min(1, (performance.now() - t0) / DROP); return c.y - H * 2.7 * (1 - Math.pow(p, 2.2)); };
      keepEmit(scene, stage.emit(scene.low ? 32 : 16, () => {
        const yy = y();
        stage.spawn({ sheet: 'fire-ember', x: c.x + rand(-.25, .25) * W, y: yy - H * .2, size: W * rand(.9, 1.2), rot: -Math.PI / 2 + rand(-.25, .25), life: 260, alpha: .9, frame: 'life' });
        stage.spawn({ sheet: 'smoke-char', x: c.x + rand(-.3, .3) * W, y: yy - H * .5, size: W * rand(.6, .8), size1: W * 1.3, vy: -.03, rot: rand(0, 6.28), life: 600, alpha: .55, fadeIn: .1, fadeOut: .5, ease: 'linear' });
      }, DROP));
    }, S - DROP);
    scene.sound(VENDOR('fx-sfx/fire-launch.mp3'), 54, S - DROP - 30, 7, .8);
    scene.sound(SYN('dodge-whoosh.mp3'), 46, S - DROP, 7, .65);
    // ④ 폭발 연기를 찢고 불타는 재의 날개가 활짝 — 깃 끝에서 불티가 쏟아진다
    const WING = S + T(ctx, 170, 110), WOPEN = T(ctx, 280, 200), WHOLD = T(ctx, 1050, 420);
    wings(stage, 'wing-ash', c.x, c.y, W * 4.5, { delay: WING, open: WOPEN, hold: WHOLD, fade: 520 });
    scene.sound(VENDOR('fx-sfx/fire-launch.mp3'), 72, WING, 8, .6);
    scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 70, WING, 7, .4);
    scene.later(() => {
      ctx.shake(8, c.x, c.y, 0);
      for (const side of [-1, 1]) for (let i = 0; i < (scene.low ? 4 : 9); i++) stage.spawn({ sheet: 'spark-ember', x: c.x + side * W * rand(.5, 1.8), y: c.y - H * rand(.1, .9), size: rand(12, 20), vx: side * rand(.25, .6), vy: -rand(.05, .3), ay: .0008, drag: .002, stretch: 2, life: rand(500, 800), alpha: 1, fadeIn: .01, fadeOut: .5 });
      keepEmit(scene, stage.emit(scene.low ? 80 : 34, () => { const p = onWing(c.x, c.y, W * 4.5); stage.spawn({ sheet: 'spark-ember', x: p.x, y: p.y, size: rand(10, 17), vx: rand(-.05, .05), vy: rand(.02, .16), stretch: 1.4, life: rand(500, 900), alpha: 1, fadeIn: .1, fadeOut: .5 }); }, WHOLD + 260));
      keepEmit(scene, stage.emit(scene.low ? 240 : 120, () => { const p = onWing(c.x, c.y, W * 4.5); stage.spawn({ sheet: 'fire-ember', x: p.x, y: p.y - W * .1, size: W * rand(.3, .5), vy: -.05, rot: -Math.PI / 2 + rand(-.3, .3), life: rand(380, 560), alpha: .8, frame: 'life', fadeIn: .15, fadeOut: .6 }); }, WHOLD));
    }, WING + WOPEN * .7);
    // ③ 쾅 — 폭발, 바닥이 사방으로 쩍 갈라지고 틈에서 불길, 파편·연기 기둥
    scene.later(() => {
      stage.hitStop(80);
      stage.spawn({ sheet: 'boom-ember', x: c.x, y: base - H * .1, size: W * 2.2, size1: W * 3.2, sy: .6, life: 620, alpha: .6, frame: 'life' });
      stage.spawn({ sheet: 'blast-ember', x: c.x, y: base - H * .2, size: W * 1.4, size1: W * 2.2, life: 700, delay: 30, alpha: .55, fadeIn: .01, fadeOut: .6, frame: 'life' });
      stage.spawn({ sheet: 'airburst-ember', x: c.x, y: c.y, size: W * 2, size1: W * 2.8, life: 380, alpha: .3, frame: 'life' });
      const cracks = scene.low ? 6 : 10;
      for (let i = 0; i < cracks; i++) {
        const a = (i / cracks) * Math.PI * 2 + rand(-.2, .2), len = W * rand(1, 1.7);
        groundCrack(stage, c.x, base, a, len, 1100, .95, rand(0, 50));
        // 갈라진 틈 끝에서 불길이 솟는다
        const ex = c.x + Math.cos(a) * len * .8, ey = base + Math.sin(a) * len * .8 * .36;
        stage.spawn({ sheet: 'fire-ember', x: ex, y: ey - W * .18, size: W * rand(.45, .65), rot: -Math.PI / 2 + rand(-.2, .2), life: rand(700, 950), delay: rand(60, 200), alpha: .9, frame: 'life', fadeIn: .1, fadeOut: .7 });
      }
      for (let i = 0; i < 2; i++) stage.spawn({ sheet: 'rubble', x: c.x + (i ? 1 : -1) * W * .3, y: base - H * .15, size: W * 1.4, size1: W * 1.8, life: 620, delay: i * 40, alpha: 1, frame: 'life' });
      for (const side of [-1, 1]) {
        stage.spawn({ sheet: 'plume-ember', x: c.x + side * W * .7, y: base - H * .4, size: W * 1, size1: W * 1.4, vx: side * .03, vy: -.03, life: 1100, alpha: .85, fadeIn: .05, fadeOut: .5, frame: 'life', ease: 'linear' });
        stage.spawn({ sheet: 'smoke-char', x: c.x + side * W * .35, y: base - H * .3, size: W * 1, size1: W * 1.9, vx: side * .04, vy: -.05, rot: rand(0, 6.28), life: 1400, delay: 80, alpha: .7, fadeIn: .1, fadeOut: .5, ease: 'linear' });
      }
      radial(stage, scene.low ? 6 : 12, (a) => {
        const sp = rand(.35, .75);
        return { sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: c.x, y: base - 10, size: W * rand(.14, .26), vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp - .35, ay: .0024, vrot: rand(-.02, .02), rot: rand(0, 6.28), life: rand(650, 900), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' };
      });
      radial(stage, scene.low ? 10 : 22, (a) => {
        const sp = rand(.45, 1);
        return { sheet: 'spark-ember', x: c.x, y: base - H * .2, size: rand(9, 14), vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp - .1, ay: .0012, drag: .003, stretch: 2, life: rand(450, 750), alpha: 1, fadeIn: .01, fadeOut: .5 };
      });
      ctx.shake(16, c.x, c.y, 0);
    }, S);
    scene.sound(SFX('impact-very-heavy.wav'), 84, S, 8);
    scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), 74, S, 8);
    scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 60, S + 20, 7);
    scene.sound(SFX('summon-bass-massive.wav'), 66, S, 8);
    screenFlash(scene, S, '255,150,70', .14, 110);
    punchCard(scene, card, S + 10, 1.4);
  },
  post: (ctx) => {
    const { scene, slot } = ctx;
    const S = settled(ctx, karzaelSettle);
    const ally = allyTarget(ctx);
    const v = ally ? ctx.rectOf(ally) : null;
    if (!v) return onlyEntrance(ctx, S);
    const A = { x: center(slot).x, y: slot.top + slot.height * .95 }, B = { x: center(v).x, y: v.top + v.height * .95 }, V = v.width;
    const stage = scene.vfx('link', around([slot, v], V * 2.3));
    const RUN = S + T(ctx, 380, 60), TRAVEL = T(ctx, 420, 260), HIT = RUN + TRAVEL;
    knightStage(ctx, v, HIT, '22,8,2');
    // 카르자엘이 날개를 다시 펼치고 땅을 내리치면
    wings(stage, 'wing-ash', A.x, center(slot).y, slot.width * 3.8, { delay: Math.max(0, RUN - 300), open: 240, hold: TRAVEL, fade: 320 });
    if (ctx.late) { punchCard(scene, cardNode(ctx.instanceId), RUN, 1.2); ctx.shake(6, A.x, A.y, RUN); }
    // 불 균열이 땅을 타고 아군 발밑까지 달려간다(조각마다 번쩍 + 불꽃)
    const n = scene.low ? 6 : 10, dx = B.x - A.x, dy = B.y - A.y;
    for (let i = 0; i < n; i++) {
      const p0 = i / n, p1 = (i + 1) / n;
      const x0 = A.x + dx * p0, y0 = A.y + dy * p0 + rand(-5, 5), x1 = A.x + dx * p1, y1 = A.y + dy * p1 + rand(-5, 5);
      const len = Math.hypot(x1 - x0, y1 - y0) * 1.25, w = Math.max(10, len * .35);
      scene.later(() => {
        stage.spawn({ sheet: 'thunder-ember', x: (x0 + x1) / 2, y: (y0 + y1) / 2, size: w, sy: len / (w * 8), rot: Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2, life: 900 - i * 30, alpha: .95, fadeIn: .03, fadeOut: .6, ease: 'linear' });
        stage.spawn({ sheet: 'fire-ember', x: x1, y: y1 - V * .14, size: V * rand(.6, .85), rot: -Math.PI / 2 + rand(-.2, .2), life: rand(420, 600), alpha: .95, frame: 'life' });
        stage.spawn({ sheet: 'spark-ember', x: x1, y: y1, size: 11, vx: rand(-.15, .15), vy: -rand(.2, .4), ay: .0012, stretch: 1.6, life: 380, alpha: 1, fadeIn: .01, fadeOut: .5 });
      }, RUN + TRAVEL * p0);
    }
    scene.sound(VENDOR('fx-sfx/fire-launch.mp3'), 46, RUN, 7, 1.1);
    // 쾅 — 아군 발밑에서 불길이 분출 = +2/+2, '파괴의 기사'
    scene.later(() => {
      stage.hitStop(50);
      // 불기둥 속에서 '파괴의 기사' 낙인이 찍히고, 아군에게도 재의 날개가 돋는다
      crest(stage, 0, B.x, center(v).y, V, 190);
      wings(stage, 'wing-ash', B.x, center(v).y, V * 3.6, { delay: 220, open: 260, hold: 500, fade: 480 });
      stage.spawn({ sheet: 'boom-ember', x: B.x, y: B.y - v.height * .1, size: V * 1.6, size1: V * 2.4, sy: .6, life: 520, alpha: .85, frame: 'life' });
      for (let i = 0; i < (scene.low ? 3 : 5); i++) stage.spawn({ sheet: 'fire-ember', x: B.x + rand(-.35, .35) * V, y: B.y - v.height * rand(.2, .55), size: V * rand(.7, 1), rot: -Math.PI / 2 + rand(-.2, .2), life: rand(560, 760), delay: i * 30, alpha: .95, frame: 'life' });
      for (let i = 0; i < (scene.low ? 4 : 7); i++) groundCrack(stage, B.x, B.y, rand(0, Math.PI * 2), V * rand(.6, 1.1), 800, .9, rand(0, 40), .8);
      stage.spawn({ sheet: 'rubble', x: B.x, y: B.y - v.height * .15, size: V * 1.2, size1: V * 1.6, life: 560, alpha: 1, frame: 'life' });
      radial(stage, scene.low ? 6 : 12, (a) => ({ sheet: 'spark-ember', x: B.x, y: B.y - v.height * .2, size: rand(9, 13), vx: Math.cos(a) * .55, vy: -Math.abs(Math.sin(a)) * .6 - .1, ay: .0012, drag: .003, stretch: 1.8, life: rand(400, 600), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      ctx.shake(10, B.x, B.y, 0);
    }, HIT);
    punchCard(scene, cardNode(ally!), HIT, 1.2);
    rankStamp(scene, center(v).x, v.top - 8, '파괴의 기사', HIT + 100, 'crimson');
    scene.sound(VENDOR('fx-sfx/fire-impact.mp3'), 64, HIT, 8);
    scene.sound(SFX('impact-heavy.wav'), 62, HIT, 8);
    scene.sound(SYN('stat-up.mp3'), 44, HIT + 60, 7);
    scene.sound(VENDOR('fx-sfx/fire-launch.mp3'), 58, HIT + 210, 7, .7);
    scene.closeVfx(HIT + 2100);
    return HIT;
  },
};

// ═══════════════════════════════════════════ 4. 블랙 마카롱(로마니 마피아) — 어둠 속에서 걸어 나옴
// 양옆에서 먹빛 연기가 몰려와 칸을 덮고, 그 속에서 금빛 불씨(시가) 하나가 켜짐 → 마카롱이 연기 속에서 천천히 걸어 나옴
// → 연기가 '훅' 걷히며 자리 잡음 → 같은 편 마피아 수만큼 카드 양옆에 그림자 부하가 하나씩 서고, 설 때마다 공격력 +1
const macaronSettle = (ctx: SigCtx) => T(ctx, 900, 420);
const MACARON_SHEETS: SheetKey[] = ['smoke-ink', 'smoke-char', 'shock-gold', 'spark-gold', 'star-gold', 'dust-ring', 'flash-white'];
const macaron: Signature = {
  settle: macaronSettle,
  pre: (ctx) => hoverAura(ctx, '4,3,2', .66, (u, h, W, box) => [
    u.emit(ctx.scene.low ? 240 : 140, () => u.spawn({
      sheet: 'smoke-ink', x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.75, 1), size: W * rand(.6, .8), size1: W * rand(1.2, 1.5),
      vy: -rand(.04, .07), vx: rand(-.02, .02), rot: rand(0, 6.28), life: rand(1000, 1200), alpha: .95, fadeIn: .15, fadeOut: .45, ease: 'linear',
    })),
  ]),
  land: (ctx) => {
    const { scene, slot } = ctx;
    stopEmit(scene);
    const S = macaronSettle(ctx);
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H * .95;
    const stage = scene.vfx('land', around([slot], W * 2));
    // 양옆에서 먹빛 연기가 몰려와 칸을 덮는다
    const n = scene.low ? 8 : 14;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, y = slot.top + H * rand(.1, 1), d = W * rand(1, 1.6);
      stage.spawn({ sheet: i % 3 ? 'smoke-ink' : 'smoke-char', x: c.x + side * d, y, size: W * rand(.8, 1.1), size1: W * rand(1.3, 1.7), vx: -side * d / (S * .55), drag: .002, rot: rand(0, 6.28), vrot: side * .0006, life: S + 380, delay: i * 14, alpha: i % 3 ? 1 : .55, fadeIn: .1, fadeOut: .35, ease: 'linear' });
    }
    // 연기 속에서 금빛 불씨 하나(시가)가 켜졌다 꺼진다
    scene.later(() => {
      stage.spawn({ sheet: 'twinkle-gold', x: c.x + W * .12, y: slot.top + H * .3, size: W * .18, size1: W * .36, life: 420, alpha: .9, fadeIn: .3, fadeOut: .5 });
      stage.spawn({ sheet: 'spark-gold', x: c.x + W * .12, y: slot.top + H * .3, size: 12, vy: -.05, life: 600, alpha: 1, fadeIn: .2, fadeOut: .5 });
    }, S * .35);
    scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 46, S * .3);
    // 마카롱이 연기 속에서 천천히 걸어 나온다(살짝 커지며 또렷해짐)
    const k = (t: number) => Math.min(1, t / S);
    const card = summonCard(ctx, [
      { transform: `translateY(${H * .06}px) scale(.9)`, opacity: 0, offset: 0 },
      { transform: `translateY(${H * .06}px) scale(.9)`, opacity: 0, offset: k(T(ctx, 260, 60)), easing: 'cubic-bezier(.3,0,.5,1)' },
      { transform: `translateY(${H * .02}px) scale(.97)`, opacity: .7, offset: .72, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 1 },
    ], S);
    scene.sound(VENDOR('hs-mixes/board-knock.wav'), 40, S * .55);
    // 연기가 '훅' 걷힌다
    scene.later(() => {
      stage.fadeAll(260);
      radial(stage, scene.low ? 6 : 10, (a) => ({ sheet: 'smoke-ink', x: c.x + Math.cos(a) * W * .3, y: c.y + Math.sin(a) * H * .3, size: W * .8, size1: W * 1.6, vx: Math.cos(a) * .5, vy: Math.sin(a) * .3, drag: .005, rot: rand(0, 6.28), life: 700, alpha: .8, fadeIn: .01, fadeOut: .6, ease: 'out' }));
      stage.spawn({ sheet: 'shock-gold', x: c.x, y: base, size: W * .8, size1: W * 3, sy: .34, life: 380, alpha: .45, fadeIn: .01, fadeOut: .3 });
      stage.spawn({ sheet: 'dust-ring', x: c.x, y: base, size: W * 1.4, size1: W * 2.6, sy: .4, life: 640, alpha: .7, frame: 'life', ease: 'out' });
      ctx.shake(7, c.x, c.y, 0);
    }, S);
    scene.sound(SFX('impact-heavy.wav'), 66, S, 8);
    scene.sound(SFX('summon-bass-heavy.wav'), 58, S, 8);
    scene.sound(SYN('dodge-whoosh.mp3'), 40, S - 40, 6, .8);
    punchCard(scene, card, S + 10, 1);
  },
  post: (ctx) => {
    const { scene, slot } = ctx;
    const S = settled(ctx, macaronSettle);
    const gain = (ctx.effects()?.events ?? []).filter((e) => e.type === 'STAT_CHANGED' && e.cardInstanceId === ctx.instanceId && e.stat === 'attack').reduce((sum, e) => sum + Math.max(0, e.delta ?? 0), 0);
    if (!gain) return onlyEntrance(ctx, S);
    const n = Math.min(6, gain), step = T(ctx, 200, 110), start = S + T(ctx, 140, 60);
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H;
    const stage = scene.vfx('link', around([slot], W * 1.6));
    // 그림자 부하: 카드 양옆으로 번갈아, 바깥으로 갈수록 뒤(위)쪽에 선다. 먹빛 연기 기둥 + 금빛 두 눈
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, rank = Math.floor(i / 2);
      const x = c.x + side * W * (.78 + rank * .42), top = slot.top - H * (.04 + rank * .08), hh = H * (.85 - rank * .08);
      scene.later(() => {
        // 잿빛 테두리 연기(어두운 판에서도 윤곽이 보이게) + 먹빛 몸통
        for (let j = 0; j < 3; j++) stage.spawn({ sheet: 'smoke-char', x: x + rand(-4, 4), y: top + hh * (.25 + j * .3), size: W * .72, size1: W * .86, vy: -.01, rot: rand(0, 6.28), life: 1300 + (n - i) * step, alpha: .5, fadeIn: .08, fadeOut: .3, ease: 'linear' });
        for (let j = 0; j < 3; j++) stage.spawn({ sheet: 'smoke-ink', x: x + rand(-3, 3), y: top + hh * (.25 + j * .3), size: W * .5, size1: W * .62, vy: -.01, rot: rand(0, 6.28), life: 1300 + (n - i) * step, alpha: 1, fadeIn: .08, fadeOut: .3, ease: 'linear' });
        for (const e of [-1, 1]) stage.spawn({ sheet: 'spark-gold', x: x + e * W * .07, y: top + hh * .18, size: 12, life: 1200 + (n - i) * step, delay: 90, alpha: 1, fadeIn: .05, fadeOut: .25 });
        stage.spawn({ sheet: 'dust-ring', x, y: base, size: W * .5, size1: W * 1, sy: .4, life: 420, alpha: .5, frame: 'life' });
        popNumber(scene, c.x, slot.top + H * .3, '+1', 60, 'gold');
      }, start + i * step);
      scene.sound(VENDOR('hs-mixes/board-knock.wav'), 36 + i * 4, start + i * step, 6, 1 - i * .03);
    }
    // 마지막 부하가 서면 그 기운이 마카롱에게 모인다 = 공격력 상승 확정
    const HIT = start + (n - 1) * step + T(ctx, 220, 120);
    scene.later(() => {
      stage.spawn({ sheet: 'shock-gold', x: c.x, y: c.y, size: W * .6, size1: W * 2.2, life: 300, alpha: .45, fadeIn: .01, fadeOut: .2 });
      radial(stage, scene.low ? 5 : 10, (a) => ({ sheet: 'spark-gold', x: c.x, y: c.y, size: rand(9, 12), vx: Math.cos(a) * .45, vy: Math.sin(a) * .45, drag: .004, stretch: 1.6, life: rand(340, 480), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      ctx.shake(5, c.x, c.y, 0);
    }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, .9);
    scene.sound(SYN('stat-up.mp3'), 48, HIT, 7);
    scene.closeVfx(HIT + 1300);
    return HIT;
  },
};

// ═══════════════════════════════════════════ 5. 루나 MK.사일런스 — 스캔선으로 조립됨
// 칸 위에서 강철빛 스캔선이 내려오며 루나가 위에서부터 한 줄씩 '찍혀' 나옴(불티가 튐) → 다 그려지면 음파 고리 '퉁'
// → 스캔선이 상대 줄을 훑다가 대상에서 잠기고, 루나→대상 신호선이 꽂히며 0.3초 소리가 끊기는 순간 침묵
const lunaSettle = (ctx: SigCtx) => T(ctx, 820, 400);
const LUNA_SHEETS: SheetKey[] = ['ring-steel', 'shock-steel', 'spark-steel', 'thunder-steel', 'smoke-steel', 'flash-white'];
const luna: Signature = {
  settle: lunaSettle,
  pre: (ctx) => hoverAura(ctx, '2,8,10', .62, (u, h, W, box) => [
    u.emit(ctx.scene.low ? 520 : 360, () => u.spawn({ sheet: 'ring-steel', x: h.x, y: h.y, size: W * 1.4, size1: W * 2, life: 700, alpha: .6, frame: 'life' })),
    u.emit(ctx.scene.low ? 220 : 120, () => u.spawn({ sheet: 'spark-steel', x: box.left + rand(0, 1) * box.width, y: box.top + rand(0, 1) * box.height, size: rand(7, 11), life: rand(240, 420), alpha: .9, fadeIn: .2, fadeOut: .5 })),
  ]),
  land: (ctx) => {
    const { scene, slot } = ctx;
    stopEmit(scene);
    const S = lunaSettle(ctx), START = T(ctx, 120, 30), SCAN = S - START;
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H * .95;
    const stage = scene.vfx('land', around([slot], W * 1.8));
    stage.spawn({ sheet: 'smoke-steel', x: c.x, y: base, size: W * 1.2, size1: W * 1.8, sy: .35, life: S + 300, alpha: .7, fadeIn: .15, fadeOut: .5, ease: 'linear' });
    // 위에서부터 한 줄씩 찍혀 나온다(아래쪽을 잘라 가렸다가 걷음)
    const k = (t: number) => Math.min(1, t / S);
    const card = summonCard(ctx, [
      { clipPath: `inset(0 0 ${H}px 0)`, transform: 'translateX(0)', offset: 0 },
      { clipPath: `inset(0 0 ${H}px 0)`, transform: 'translateX(0)', offset: k(START) },
      { clipPath: `inset(0 0 ${H * .55}px 0)`, transform: 'translateX(2px)', offset: k(START + SCAN * .4) },
      { clipPath: `inset(0 0 ${H * .5}px 0)`, transform: 'translateX(-2px)', offset: k(START + SCAN * .46) },
      { clipPath: 'inset(0 0 0px 0)', transform: 'translateX(0)', offset: 1 },
    ], S);
    // 스캔선(얇은 강철빛 줄 하나 — 위치만 움직임) + 줄을 따라 튀는 불티
    const line = scene.at('ko-sig-scanline', c.x, slot.top, W * 1.24, 3, '', 304);
    scene.play(line, [
      { transform: 'translateY(0)', opacity: 0, offset: 0 },
      { transform: 'translateY(0)', opacity: 1, offset: k(START) },
      { transform: `translateY(${H * .45}px)`, opacity: 1, offset: k(START + SCAN * .4) },
      { transform: `translateY(${H * .5}px)`, opacity: .6, offset: k(START + SCAN * .46) },
      { transform: `translateY(${H}px)`, opacity: 1, offset: .98 },
      { transform: `translateY(${H}px)`, opacity: 0, offset: 1 },
    ], S, 0, 'linear');
    scene.later(() => {
      const t0 = performance.now();
      keepEmit(scene, stage.emit(scene.low ? 60 : 30, () => {
        const p = Math.min(1, (performance.now() - t0) / SCAN);
        stage.spawn({ sheet: 'spark-steel', x: c.x + rand(-.6, .6) * W, y: slot.top + H * p, size: rand(7, 11), vx: rand(-.12, .12), vy: rand(-.08, .02), ay: .0006, life: rand(220, 360), alpha: 1, fadeIn: .05, fadeOut: .5, stretch: 1.4 });
      }, SCAN));
    }, START);
    scene.sound(SYN('aim-tension.wav'), 32, START);
    scene.sound(VENDOR('kenney/interface/click_001.wav'), 40, START + SCAN * .45);
    // 다 그려지면 음파 고리 '퉁'
    scene.later(() => {
      stage.spawn({ sheet: 'ring-steel', x: c.x, y: c.y, size: W * 1.6, size1: W * 3, life: 560, alpha: .9, frame: 'life' });
      stage.spawn({ sheet: 'ring-steel', x: c.x, y: c.y, size: W * 1.1, size1: W * 2.2, life: 460, delay: 90, alpha: .6, frame: 'life' });
      stage.spawn({ sheet: 'shock-steel', x: c.x, y: base, size: W * .8, size1: W * 3, sy: .34, life: 380, alpha: .45, fadeIn: .01, fadeOut: .3 });
      stage.spawn({ sheet: 'flash-white', x: c.x, y: c.y, size: W * .9, size1: W * 1.5, life: 110, alpha: .35, fadeIn: .01, fadeOut: .2 });
      for (const side of [-1, 1]) stage.spawn({ sheet: 'thunder-steel', x: c.x + side * W * .56, y: c.y, size: W * .3, sy: H / (W * .3 * 8) * 1.1, life: 120, alpha: .9, fadeIn: .01, fadeOut: .4 });
      ctx.shake(6, c.x, c.y, 0);
    }, S);
    scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 56, S - 20);
    scene.sound(SFX('impact-heavy.wav'), 60, S, 8);
    scene.sound(SFX('summon-bass-heavy.wav'), 54, S, 8);
    punchCard(scene, card, S + 10, .9);
  },
  post: (ctx) => {
    const { scene, slot } = ctx;
    const S = settled(ctx, lunaSettle);
    const silenced = ctx.effects()?.silenced.find((id) => id !== ctx.instanceId);
    const v = silenced ? ctx.rectOf(silenced) : null;
    if (!v) return onlyEntrance(ctx, S);
    const sweep = T(ctx, 460, 300), lock = T(ctx, 300, 200), start = S + T(ctx, 140, 60);
    const HIT = start + sweep + lock;
    const A = center(slot), B = center(v), V = v.width;
    const row = ctx.enemyCards();
    const top = Math.min(...row.map((r) => r.top), v.top) - 10, bottom = Math.max(...row.map((r) => r.top + r.height), v.top + v.height) + 10;
    const left = Math.min(...row.map((r) => r.left), v.left) - 16, right = Math.max(...row.map((r) => r.left + r.width), v.left + v.width) + 16;
    const stage = scene.vfx('link', around([slot, v, { left, top, width: right - left, height: bottom - top }], V * .6));
    // 가로 스캔선이 상대 줄을 훑고 지나가다 대상에서 멈춘다
    scene.later(() => {
      const line = scene.el('ko-sig-scan', { left: `${left}px`, top: `${top}px`, width: `${right - left}px` }, '<i></i>', 303);
      scene.play(line, [
        { transform: 'translateY(0)', opacity: 0 },
        { transform: `translateY(${(bottom - top) * .1}px)`, opacity: 1, offset: .1 },
        { transform: `translateY(${bottom - top}px)`, opacity: 1, offset: .55 },
        { transform: `translateY(${B.y - top}px)`, opacity: 1, offset: .85 },
        { transform: `translateY(${B.y - top}px)`, opacity: 0 },
      ], sweep + lock, 0, 'cubic-bezier(.45,0,.55,1)');
      scene.sound(SYN('aim-tension.wav'), 30, 0);
    }, start);
    // 네 모서리 조준 표시가 좁혀 들며 잠긴다 + 대상에 음파 고리
    scene.later(() => {
      const r = scene.at('ko-sig-reticle', B.x, B.y, V * 1.12, v.height * 1.08, '<b></b><b></b><b></b><b></b>', 304);
      scene.play(r, [{ transform: 'scale(1.6) rotate(8deg)', opacity: 0 }, { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: .55 }, { transform: 'scale(.96)', opacity: 1, offset: .75 }, { transform: 'scale(.96)', opacity: 1, offset: .92 }, { transform: 'scale(.9)', opacity: 0 }], lock + 900, 0, 'cubic-bezier(.2,.8,.2,1)');
      stage.spawn({ sheet: 'shock-steel', x: B.x, y: B.y, size: V * 2.4, size1: V * .9, life: lock, alpha: .5, fadeIn: .2, fadeOut: .2, ease: 'in' });
      scene.sound(VENDOR('kenney/interface/click_001.wav'), 50, lock * .55);
    }, start + sweep);
    // 루나 → 대상 신호선이 꽂히는 순간: 소리 0.3초 '뚝' + 침묵
    const dx = B.x - A.x, dy = B.y - A.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    scene.later(() => stage.spawn({ sheet: 'thunder-steel', x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, size: V * .35, sy: dist / (V * .35 * 8), rot: ang + Math.PI / 2, life: 160, alpha: 1, fadeIn: .01, fadeOut: .4 }), HIT - 40);
    scene.later(() => {
      audioManager.hushAll(300, 0);
      stage.hitStop(60);
      stage.spawn({ sheet: 'shock-steel', x: B.x, y: B.y, size: V * .6, size1: V * 2.4, life: 300, alpha: .5, fadeIn: .01, fadeOut: .2 });
      stage.spawn({ sheet: 'ring-steel', x: B.x, y: B.y, size: V * 1.4, size1: V * 2.6, life: 560, alpha: .9, frame: 'life' });
      stage.spawn({ sheet: 'smoke-steel', x: B.x, y: B.y, size: V * 1, size1: V * 1.6, life: 900, alpha: .6, fadeIn: .05, fadeOut: .5, ease: 'linear' });
      const band = scene.at('ko-sig-mute', B.x, B.y, V, v.height, '', 304);
      scene.play(band, [{ transform: 'scaleY(.05)', opacity: 0 }, { transform: 'scaleY(1)', opacity: .9, offset: .2 }, { transform: 'scaleY(1)', opacity: .7, offset: .6 }, { transform: 'scaleY(1)', opacity: 0 }], 900, 0, 'cubic-bezier(.2,.8,.2,1)');
      const flat = scene.at('ko-sig-flatline', B.x, B.y, V * 1.6, 4, '', 305);
      scene.play(flat, [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: .3 }, { transform: 'scaleX(1)', opacity: 0 }], 700, 0, 'cubic-bezier(.2,.8,.2,1)');
      ctx.shake(4, B.x, B.y, 0);
    }, HIT);
    scene.sound(SYN('silence-smear.mp3'), 54, HIT + 310, 8);
    scene.closeVfx(HIT + 1300);
    return HIT;
  },
};

// ═══════════════════════════════════════════ 6. 퍼플레인 — 보라 비
// 칸 위로 보랏빛 비가 쏟아지고 바닥에 물안개가 고임 → 퍼플레인이 빗속에서 서서히 응결되듯 나타남 → 물보라 '촥'
// → 비구름(안개)이 상대 줄로 흘러가 덮고 비가 내리는 순간, 상대 선수마다 공격력 -2
const purpleSettle = (ctx: SigCtx) => T(ctx, 860, 420);
const PURPLE_SHEETS: SheetKey[] = ['rain-violet', 'splash-violet', 'fog-violet', 'smoke-violet', 'ring-violet', 'shock-violet', 'flash-white'];
function rainOver(stage: Stage, box: Box, every: number, ms: number) {
  return stage.emit(every, () => {
    const x = box.left + rand(0, 1) * box.width, len = box.height * rand(.22, .32);
    const w = rand(10, 16);
    stage.spawn({ sheet: 'rain-violet', x: x + 10, y: box.top, size: w, sy: len / (w * 4), vx: -.12, vy: 1.3, rot: .09, life: box.height / 1.3, alpha: rand(.7, 1), fadeIn: .1, fadeOut: .2, ease: 'linear' });
  }, ms);
}
const purplerain: Signature = {
  settle: purpleSettle,
  pre: (ctx) => hoverAura(ctx, '12,4,18', .58, (u, h, W, box) => {
    u.spawn({ sheet: 'aura-violet', x: h.x, y: h.y, size: W * 1.4, size1: W * 1.6, life: 6000, alpha: .7, fadeIn: .03, fadeOut: .97, frame: 'life', vrot: .0003, ease: 'linear' });
    return [rainOver(u, { left: box.left - W * .3, top: box.top - box.height * .3, width: W * 1.6, height: box.height * 1.6 }, ctx.scene.low ? 90 : 45, 6000)];
  }),
  land: (ctx) => {
    const { scene, slot } = ctx;
    stopEmit(scene);
    const S = purpleSettle(ctx);
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H * .95;
    const box: Box = { left: slot.left - W * 1.4, top: Math.max(0, slot.top - H * 1.4), width: W * 3.8, height: slot.top + H * 1.6 - Math.max(0, slot.top - H * 1.4) };
    const stage = scene.vfx('land', box);
    // 칸 위로 쏟아지는 비 + 바닥 물안개 + 튀는 물보라
    keepEmit(scene,
      rainOver(stage, { left: slot.left - W * .25, top: box.top, width: W * 1.5, height: base - box.top }, scene.low ? 22 : 10, S - 60),
      stage.emit(scene.low ? 140 : 80, () => stage.spawn({ sheet: 'splash-violet', x: c.x + rand(-.6, .6) * W, y: base - rand(0, 8), size: W * rand(.25, .4), sy: .6, life: 360, alpha: .7, frame: 'life' }), S - 60),
    );
    for (let i = 0; i < (scene.low ? 4 : 7); i++) stage.spawn({ sheet: 'fog-violet', x: c.x + rand(-.7, .7) * W, y: base - rand(0, H * .15), size: W * rand(.7, 1), size1: W * rand(1.2, 1.5), sy: .45, vx: rand(-.02, .02), life: S + 700, delay: i * 40, alpha: .75, fadeIn: .2, fadeOut: .55, ease: 'linear' });
    scene.sound(VENDOR('hs-mixes/spell-cast.wav'), 36, 0, 6, .7);
    // 빗속에서 서서히 응결되듯 나타남(아래로 살짝 가라앉으며 또렷해짐)
    const k = (t: number) => Math.min(1, t / S);
    const card = summonCard(ctx, [
      { transform: `translateY(${-H * .12}px) scale(1.08)`, opacity: 0, offset: 0 },
      { transform: `translateY(${-H * .12}px) scale(1.08)`, opacity: 0, offset: k(T(ctx, 140, 30)), easing: 'cubic-bezier(.3,0,.5,1)' },
      { transform: `translateY(${-H * .05}px) scale(1.03)`, opacity: .55, offset: .6, easing: 'cubic-bezier(.5,0,.8,.6)' },
      { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 1 },
    ], S);
    // 물보라 '촥'
    scene.later(() => {
      stage.spawn({ sheet: 'splash-violet', x: c.x, y: base - H * .1, size: W * 1.8, size1: W * 2.2, sy: .8, life: 520, alpha: .9, frame: 'life' });
      stage.spawn({ sheet: 'ring-violet', x: c.x, y: base, size: W * 1, size1: W * 2.6, sy: .32, life: 520, alpha: .6, frame: 'life' });
      stage.spawn({ sheet: 'shock-violet', x: c.x, y: base, size: W * .8, size1: W * 3, sy: .34, life: 380, alpha: .4, fadeIn: .01, fadeOut: .3 });
      radial(stage, scene.low ? 6 : 12, (a) => ({ sheet: 'splash-violet', x: c.x + Math.cos(a) * W * .5, y: base + Math.sin(a) * H * .06, size: W * .3, life: 360, delay: rand(0, 60), alpha: .7, frame: 'life' }));
      ctx.shake(6, c.x, c.y, 0);
    }, S);
    scene.sound(SFX('impact-heavy.wav'), 62, S, 8);
    scene.sound(SFX('summon-bass-heavy.wav'), 54, S, 8);
    scene.sound(VENDOR('hs-mixes/spell-impact.wav'), 44, S, 7);
    punchCard(scene, card, S + 10, .9);
  },
  post: (ctx) => {
    const { scene, slot } = ctx;
    const S = settled(ctx, purpleSettle);
    const lowered = targets(ctx, (e) => (e.type === 'STAT_CHANGED' && sourceIsMe(ctx, e) && e.stat === 'attack' && (e.delta ?? 0) < 0 ? e.cardInstanceId : undefined));
    const boxes = lowered.map((id) => ctx.rectOf(id)).filter((b): b is Box => Boolean(b));
    if (!boxes.length) return onlyEntrance(ctx, S);
    const A = center(slot), W = slot.width;
    const roll = T(ctx, 560, 380), start = S + T(ctx, 120, 40), rain = T(ctx, 300, 200);
    const HIT = start + roll + rain;
    const row = around(boxes, W * .35);
    const stage = scene.vfx('link', around([slot, row], W * .6));
    // 퍼플레인에서 짙은 안개가 흘러나와 상대 줄 위를 낮게 덮는다
    scene.later(() => {
      const n = scene.low ? 8 : 16;
      for (let i = 0; i < n; i++) {
        const tx = row.left + row.width * (i / (n - 1)), ty = row.top + row.height * rand(.35, .75);
        stage.spawn({ sheet: i % 3 ? 'fog-violet' : 'smoke-violet', x: A.x + rand(-.2, .2) * W, y: A.y, size: W * .5, size1: W * rand(1.2, 1.6), vx: (tx - A.x) / roll, vy: (ty - A.y) / roll, drag: .0008, rot: rand(0, 6.28), life: roll + rain + 700, delay: i * 10, alpha: .8, fadeIn: .15, fadeOut: .4, ease: 'out' });
      }
      scene.sound(VENDOR('hs-mixes/spell-cast.wav'), 34, 0, 6, .8);
    }, start);
    // 덮인 줄 위로 비가 쏟아진다
    scene.later(() => keepEmit(scene, rainOver(stage, { left: row.left, top: row.top - row.height * .6, width: row.width, height: row.height * 1.4 }, scene.low ? 16 : 7, rain + 200)), start + roll);
    // 쾅 — 상대 선수마다 물보라 + 보랏빛 스밈 = 공격력 -2
    scene.later(() => {
      for (const b of boxes) {
        const t = center(b);
        stage.spawn({ sheet: 'splash-violet', x: t.x, y: b.top + b.height * .9, size: b.width * 1.1, size1: b.width * 1.4, sy: .5, life: 460, alpha: .7, frame: 'life' });
        stage.spawn({ sheet: 'shock-violet', x: t.x, y: b.top + b.height * .9, size: b.width * .5, size1: b.width * 1.6, sy: .35, life: 300, alpha: .3, fadeIn: .01, fadeOut: .2 });
        const veil = scene.at('ko-sig-veil', t.x, t.y, b.width, b.height, '', 302);
        scene.play(veil, [{ opacity: 0 }, { opacity: .85, offset: .3 }, { opacity: .5, offset: .7 }, { opacity: 0 }], 900, 0, 'cubic-bezier(.2,.8,.2,1)');
      }
      ctx.shake(5, center(row).x, center(row).y, 0);
    }, HIT);
    scene.sound(VENDOR('hs-mixes/spell-impact.wav'), 52, HIT, 7);
    scene.sound(SYN('stat-down.mp3'), 50, HIT, 7);
    scene.closeVfx(HIT + 1400);
    return HIT;
  },
};

// ═══════════════════════════════════════════ 7. 레인보우 라이더 — 드리프트 진입
// 옆에서 카드가 비스듬히 미끄러져 들어오며 타이어 자국·흙먼지·무지개 불티를 남기고 '끼익' 멈춤
// → 그 반동으로 덱에서 히어로 카드가 튀어나와 옆 칸에 착지(= 소환 효과)
const riderSettle = (ctx: SigCtx) => T(ctx, 640, 360);
const RIDER_SHEETS: SheetKey[] = ['smoke-char', 'dust-ring', 'spark-rainbow', 'shock-pale', 'speedlines', 'flash-white'];
const riderHeroHidden = new WeakMap<Scene, { id: string; shown: boolean }>();
const riderHero = (ctx: SigCtx) => targets(ctx, (e) => (e.type === 'ENTER_FIELD' && e.cardInstanceId !== ctx.instanceId ? e.cardInstanceId : undefined))[0];
const rider: Signature = {
  settle: riderSettle,
  pre: (ctx) => {
    const hero = riderHero(ctx);
    if (hero) {
      const state = { id: hero, shown: false };
      riderHeroHidden.set(ctx.scene, state);
      const started = performance.now();
      const hide = () => {
        const node = cardNode(hero);
        if (state.shown || ctx.scene.cleared || performance.now() - started > 6000) { if (node) node.style.opacity = ''; return; }
        if (node) node.style.opacity = '0';
        window.setTimeout(hide, 30);
      };
      hide();
    }
    hoverAura(ctx, '6,6,8', .55, (u, h, W, box) => [
      u.emit(ctx.scene.low ? 120 : 60, () => u.spawn({ sheet: 'spark-rainbow', frame: Math.floor(rand(0, 6)), x: h.x + rand(-.5, .5) * W, y: box.top + box.height * rand(.85, 1), size: rand(9, 13), vx: rand(-.08, .08), vy: rand(.05, .15), life: rand(400, 650), alpha: 1, fadeIn: .1, fadeOut: .5, stretch: 1.4 })),
    ]);
  },
  land: (ctx) => {
    const { scene, slot } = ctx;
    stopEmit(scene);
    const S = riderSettle(ctx);
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H * .95;
    const from = (ctx.mine ? 1 : -1) * W * 2.4; // 들어오는 쪽(가로 위치 차이)
    const dir = Math.sign(from);
    const stage = scene.vfx('land', { left: Math.min(slot.left, slot.left + from) - W, top: slot.top - H * .6, width: Math.abs(from) + W * 3, height: H * 2.2 });
    // 비스듬히 미끄러져 들어와 '끼익' — 살짝 지나쳤다가 돌아와 섬
    const card = summonCard(ctx, [
      { transform: `translateX(${from}px) rotate(${dir * 14}deg)`, opacity: 0, offset: 0 },
      { transform: `translateX(${from * .92}px) rotate(${dir * 14}deg)`, opacity: 1, offset: .08, easing: 'cubic-bezier(.15,.7,.3,1)' },
      { transform: `translateX(${-dir * W * .08}px) rotate(${-dir * 6}deg)`, opacity: 1, offset: .78, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: 'translateX(0px) rotate(0deg)', opacity: 1, offset: 1 },
    ], S);
    // 지나간 자리: 타이어 자국 두 줄(위치·크기만) + 흙먼지 + 무지개 불티
    for (let k = 0; k < 2; k++) {
      const len = Math.abs(from) * .95;
      const mark = scene.el('ko-sig-skid', { left: `${dir > 0 ? c.x : c.x - len}px`, top: `${slot.top + H * (.84 + k * .08)}px`, width: `${len}px`, height: `${Math.max(3, W * .05)}px`, transformOrigin: dir > 0 ? 'right center' : 'left center' }, '', 296);
      scene.play(mark, [{ transform: 'scaleX(0)', opacity: .9 }, { transform: 'scaleX(1)', opacity: .9, offset: .3 }, { transform: 'scaleX(1)', opacity: .9, offset: .75 }, { transform: 'scaleX(1)', opacity: 0 }], S + 900, 0, 'cubic-bezier(.15,.7,.3,1)');
    }
    const t0 = performance.now();
    const pos = (t: number) => { const p = Math.min(1, t / (S * .78)); return c.x + from * Math.pow(1 - p, 2.4); };
    keepEmit(scene,
      stage.emit(scene.low ? 60 : 30, () => {
        const x = pos(performance.now() - t0);
        stage.spawn({ sheet: 'smoke-char', x: x + dir * W * .35, y: base - rand(0, H * .12), size: W * rand(.4, .6), size1: W * rand(1, 1.3), vx: dir * rand(.02, .06), vy: -rand(.02, .05), rot: rand(0, 6.28), life: rand(600, 850), alpha: .55, fadeIn: .1, fadeOut: .5, ease: 'linear' });
        stage.spawn({ sheet: 'spark-rainbow', frame: Math.floor(rand(0, 6)), x: x + dir * W * .3, y: base - rand(0, 6), size: rand(10, 14), vx: dir * rand(.15, .4), vy: -rand(.15, .35), ay: .0012, stretch: 1.8, life: rand(320, 480), alpha: 1, fadeIn: .02, fadeOut: .5 });
      }, S * .85),
    );
    scene.sound(VENDOR('kenney/interface/scratch_001.wav'), 60, 0, 7, .7);
    scene.sound(SYN('dodge-whoosh.mp3'), 46, 0, 7, .8);
    // 멈추는 순간
    scene.later(() => {
      stage.spawn({ sheet: 'dust-ring', x: c.x, y: base, size: W * 1.4, size1: W * 2.8, sy: .4, life: 640, alpha: .8, frame: 'life', ease: 'out' });
      stage.spawn({ sheet: 'shock-pale', x: c.x, y: base, size: W * .8, size1: W * 3, sy: .34, life: 360, alpha: .35, fadeIn: .01, fadeOut: .3 });
      radial(stage, scene.low ? 6 : 12, (a, i) => ({ sheet: 'spark-rainbow', frame: i % 6, x: c.x, y: base - H * .1, size: rand(10, 14), vx: Math.cos(a) * .55, vy: -Math.abs(Math.sin(a)) * .55, ay: .0012, drag: .003, stretch: 1.8, life: rand(380, 560), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      ctx.shake(7, c.x, c.y, 0);
    }, S);
    scene.sound(SFX('impact-heavy.wav'), 64, S, 8);
    scene.sound(SFX('summon-bass-heavy.wav'), 54, S, 8);
    punchCard(scene, card, S + 10, 1);
  },
  post: (ctx) => {
    const { scene, slot } = ctx;
    const S = settled(ctx, riderSettle);
    const hero = riderHero(ctx);
    const hidden = riderHeroHidden.get(scene);
    const reveal = () => { if (hidden && !hidden.shown) { hidden.shown = true; const node = cardNode(hidden.id); if (node) node.style.opacity = ''; } };
    if (!hero) { reveal(); return onlyEntrance(ctx, S); }
    const POP = S + T(ctx, 120, 40), FLY = T(ctx, 460, 340), HIT = POP + FLY;
    window.setTimeout(reveal, HIT + 1500);
    const deck = ctx.deckBox(), hb = ctx.rectOf(hero);
    const stage = scene.vfx('link', around([slot, deck, hb], slot.width * .8));
    scene.later(() => {
      reveal();
      const node = cardNode(hero), r = node?.getBoundingClientRect();
      if (!deck || !node || !r?.width) return;
      const d = center(deck), hx = r.left + r.width / 2, hy = r.top + r.height / 2;
      try { node.animate([
        { transform: `translate(${d.x - hx}px, ${d.y - hy}px) scale(.35) rotate(${ctx.mine ? 14 : -14}deg)`, opacity: 0 },
        { transform: `translate(${(d.x - hx) * .45}px, ${(d.y - hy) * .45 - r.height * .5}px) scale(.95) rotate(-5deg)`, opacity: 1, offset: .55 },
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
      ], { duration: FLY, easing: 'cubic-bezier(.3,.7,.4,1)' }); } catch { /* 화면 표시 전용 */ }
      // 덱에서 튀어나올 때 무지개 불티 + 가는 길에 꼬리
      radial(stage, scene.low ? 6 : 12, (a, i) => ({ sheet: 'spark-rainbow', frame: i % 6, x: d.x, y: d.y, size: rand(10, 14), vx: Math.cos(a) * .5, vy: Math.sin(a) * .5 - .15, ay: .001, drag: .003, stretch: 1.8, life: rand(360, 520), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      stage.spawn({ sheet: 'flash-white', x: d.x, y: d.y, size: deck.width * .6, size1: deck.width * 1.6, life: 160, alpha: .5, fadeIn: .01, fadeOut: .3 });
      const n = scene.low ? 5 : 10;
      for (let i = 0; i < n; i++) {
        const p = i / n, mx = d.x + (hx - d.x) * p, my = d.y + (hy - d.y) * p - r.height * .5 * Math.sin(p * Math.PI);
        scene.later(() => stage.spawn({ sheet: 'spark-rainbow', frame: i % 6, x: mx, y: my, size: 12, vy: .05, life: 420, alpha: 1, fadeIn: .05, fadeOut: .6 }), FLY * p * .9);
      }
    }, POP);
    scene.sound(VENDOR('hs-mixes/card-draw.wav'), 54, POP, 7);
    // 히어로 착지 '쿵' = 소환 완료
    scene.later(() => {
      if (!hb) return;
      const h = center(hb);
      stage.spawn({ sheet: 'dust-ring', x: h.x, y: hb.top + hb.height * .95, size: hb.width * 1.2, size1: hb.width * 2.2, sy: .4, life: 520, alpha: .7, frame: 'life', ease: 'out' });
      stage.spawn({ sheet: 'shock-pale', x: h.x, y: hb.top + hb.height * .95, size: hb.width * .6, size1: hb.width * 2.4, sy: .34, life: 320, alpha: .35, fadeIn: .01, fadeOut: .3 });
      ctx.shake(5, h.x, h.y, 0);
    }, HIT);
    scene.sound(SFX('impact-normal.wav'), 56, HIT, 7);
    scene.closeVfx(HIT + 1200);
    return HIT;
  },
};

// ═══════════════════════════════════════════ 8. 플래티넘 구슬마스터 — 히어로 착지
// 하얀 바람이 칸으로 휘몰아침 → 플래티넘이 높이 뛰어올랐다가 한쪽 무릎 꿇듯 '쾅' 착지(흰 먼지·충격파·균열·양옆으로 망토 바람)
// → 남은 골드가 금화로 하나씩 날아와 박힐 때마다 공격력 +2
const platinumSettle = (ctx: SigCtx) => T(ctx, 760, 400);
const PLATINUM_SHEETS: SheetKey[] = ['coin-gold', 'shards-stone', 'ring-pale', 'dust-pale', 'shock-pale', 'shards-obsidian', 'spark-gold', 'star-gold', 'shock-gold', 'flash-white'];
const platinum: Signature = {
  settle: platinumSettle,
  pre: (ctx) => hoverAura(ctx, '8,8,8', .56, (u, h, W, box) => [
    u.emit(ctx.scene.low ? 260 : 150, () => u.spawn({ sheet: 'dust-pale', x: h.x + rand(-.5, .5) * W, y: box.top + box.height * rand(.8, 1), size: W * rand(.6, .8), size1: W * rand(1, 1.3), vy: -rand(.03, .06), life: rand(800, 1000), alpha: .45, fadeIn: .15, fadeOut: .5, frame: 'life', ease: 'linear' })),
    u.emit(ctx.scene.low ? 300 : 170, () => u.spawn({ sheet: 'spark-gold', x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.6, 1), size: rand(8, 11), vy: -rand(.08, .14), life: rand(600, 900), alpha: .9, fadeIn: .1, fadeOut: .5, stretch: 1.3 })),
  ]),
  land: (ctx) => {
    const { scene, slot } = ctx;
    stopEmit(scene);
    const S = platinumSettle(ctx), JUMP = T(ctx, 300, 160);
    const c = center(slot), W = slot.width, H = slot.height, base = slot.top + H * .95;
    const stage = scene.vfx('land', { left: slot.left - W * 2, top: Math.max(0, slot.top - H * 2.4), width: W * 5, height: slot.top + H * 1.9 - Math.max(0, slot.top - H * 2.4) });
    // 하얀 바람이 칸으로 휘몰아친다(땅으로 모여듦)
    keepEmit(scene, stage.emit(scene.low ? 110 : 60, () => {
      const side = Math.random() < .5 ? -1 : 1;
      stage.spawn({ sheet: 'dust-pale', x: c.x + side * W * rand(.9, 1.3), y: base - rand(0, H * .15), size: W * rand(.5, .7), size1: W * rand(.9, 1.2), vx: -side * rand(.12, .2), vy: -.01, life: 520, alpha: .5, fadeIn: .15, fadeOut: .5, frame: 'life', ease: 'linear' });
    }, S - JUMP));
    stage.spawn({ sheet: 'ring-pale', x: c.x, y: base, size: W * 2.2, size1: W * 1.2, sy: .3, life: S, alpha: .6, fadeIn: .2, fadeOut: .2, frame: 'life', ease: 'linear' });
    scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 56, 0);
    // 높은 곳에서 수직 낙하 → 찌그러지며 착지
    const k = (t: number) => Math.min(1, t / S);
    const card = summonCard(ctx, [
      { transform: `translateY(${-H * 2}px) scale(1.15)`, opacity: 0, offset: 0 },
      { transform: `translateY(${-H * 2}px) scale(1.15)`, opacity: 0, offset: k(S - JUMP - 1) },
      { transform: `translateY(${-H * 1.8}px) scale(1.14)`, opacity: 1, offset: k(S - JUMP), easing: 'cubic-bezier(.55,0,1,.6)' },
      { transform: `translateY(${H * .03}px) scale(1.06, .9)`, opacity: 1, offset: .97 },
      { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 1 },
    ], S + 60);
    scene.sound(SYN('dodge-whoosh.mp3'), 48, S - JUMP - 30, 7, .75);
    // 쾅 — 흰 먼지·충격파·균열 파편·양옆 망토 바람
    scene.later(() => {
      stage.hitStop(70);
      stage.spawn({ sheet: 'ring-pale', x: c.x, y: base, size: W * 1.2, size1: W * 3.2, sy: .34, life: 560, alpha: .6, frame: 'life' });
      stage.spawn({ sheet: 'shock-pale', x: c.x, y: base, size: W * .8, size1: W * 3.8, sy: .34, life: 420, alpha: .55, fadeIn: .01, fadeOut: .3 });
      stage.spawn({ sheet: 'flash-white', x: c.x, y: base - H * .2, size: W * 1.2, size1: W * 2, life: 130, alpha: .45, fadeIn: .01, fadeOut: .2 });
      for (const side of [-1, 1]) {
        stage.spawn({ sheet: 'dust-pale', x: c.x + side * W * .8, y: base - H * .25, size: W * 1, size1: W * 1.4, vx: side * .05, vy: -.01, life: 900, alpha: .75, fadeIn: .05, fadeOut: .5, frame: 'life', ease: 'linear' });
      }
      radial(stage, scene.low ? 4 : 8, (a) => {
        const sp = rand(.3, .6);
        return { sheet: 'shards-stone', frame: Math.floor(rand(0, 4)), x: c.x, y: base - 6, size: W * rand(.1, .18), vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp - .25, ay: .0022, vrot: rand(-.015, .015), rot: rand(0, 6.28), life: rand(520, 720), alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' };
      });
      ctx.shake(13, c.x, c.y, 0);
    }, S);
    scene.sound(SFX('impact-very-heavy.wav'), 80, S, 8);
    scene.sound(SFX('summon-bass-massive.wav'), 68, S, 8);
    scene.sound(VENDOR('hs-mixes/legendary-slam.wav'), 48, S, 7);
    screenFlash(scene, S, '250,246,236', .12, 90);
    punchCard(scene, card, S + 70, 1.2);
  },
  post: (ctx) => {
    const { scene, slot } = ctx;
    const S = settled(ctx, platinumSettle);
    // 남은 골드를 쓴 만큼(골드 1 = 공격력 +2). 골드 사건에 출처가 안 붙어 오기도 해서 공격력 상승으로 센다.
    const gained = (ctx.effects()?.events ?? []).filter((e) => e.type === 'STAT_CHANGED' && e.cardInstanceId === ctx.instanceId && e.stat === 'attack' && sourceIsMe(ctx, e)).reduce((sum, e) => sum + Math.max(0, e.delta ?? 0), 0);
    const spent = Math.round(gained / 2);
    const gold = ctx.goldBox();
    if (!spent || !gold) return onlyEntrance(ctx, S);
    const n = Math.min(10, spent), step = T(ctx, Math.max(80, 520 / n), 70), fly = T(ctx, 320, 240), start = S + T(ctx, 160, 60);
    const c = center(slot), g = center(gold), W = slot.width;
    const stage = scene.vfx('link', around([slot, gold], W * .7));
    // 금화가 하나씩 휘어 날아와 박힐 때마다 +2
    for (let i = 0; i < n; i++) {
      scene.later(() => {
        const dx = c.x - g.x, dy = c.y - g.y, h = -Math.max(50, Math.abs(dy) * .35) + rand(-16, 16);
        // 위로 튀었다 떨어지는 포물선: 중간 지점이 곧은 길보다 h만큼 위
        const ay = -8 * h / (fly * fly), vy0 = (dy - .5 * ay * fly * fly) / fly;
        stage.spawn({ sheet: 'coin-gold', frame: 'life', x: g.x, y: g.y, size: W * .42, size1: W * .3, vx: dx / fly, vy: vy0, ay,  life: fly, alpha: 1, fadeIn: .05, fadeOut: 0, ease: 'linear' });
        stage.spawn({ sheet: 'spark-gold', x: g.x, y: g.y, size: 14, vx: dx / fly, vy: vy0, ay, stretch: 1.6, life: fly, alpha: 1, fadeIn: .05, fadeOut: 0 });
        scene.later(() => {
          stage.spawn({ sheet: 'shock-gold', x: c.x, y: c.y, size: W * .4, size1: W * 1.5, life: 240, alpha: .45, fadeIn: .01, fadeOut: .2 });
          radial(stage, scene.low ? 3 : 6, (a) => ({ sheet: 'spark-gold', x: c.x, y: c.y, size: rand(8, 11), vx: Math.cos(a) * .35, vy: Math.sin(a) * .35 - .1, drag: .004, stretch: 1.5, life: 320, alpha: 1, fadeIn: .01, fadeOut: .5 }));
          popNumber(scene, c.x + rand(-8, 8), slot.top + slot.height * .2, '+2', 0, 'gold');
        }, fly);
      }, start + i * step);
      scene.sound(SYN('coin-tick.mp3'), 42, start + i * step + fly, 6, 1 + i * .04);
    }
    const HIT = start + (n - 1) * step + fly + 40;
    scene.later(() => {
      stage.spawn({ sheet: 'shock-gold', x: c.x, y: c.y, size: W * .6, size1: W * 2.4, life: 320, alpha: .45, fadeIn: .01, fadeOut: .2 });
      ctx.shake(5, c.x, c.y, 0);
    }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1);
    scene.sound(SYN('stat-up.mp3'), 48, HIT, 7);
    scene.closeVfx(HIT + 1300);
    return HIT;
  },
};

export const LEGENDS: Record<string, Signature> = {
  '네브라, 어둠의 천사': nebra,
  '카르자엘, 파괴의 천사': karzael,
  '블랙 마카롱(로마니 마피아)': macaron,
  '루나 MK.사일런스': luna,
  '퍼플레인': purplerain,
  '레인보우 라이더': rider,
  '플래티넘 구슬마스터': platinum,
};
export const LEGEND_SHEETS: Record<string, readonly SheetKey[]> = {
  '네브라, 어둠의 천사': NEBRA_SHEETS,
  '카르자엘, 파괴의 천사': KARZAEL_SHEETS,
  '블랙 마카롱(로마니 마피아)': MACARON_SHEETS,
  '루나 MK.사일런스': LUNA_SHEETS,
  '퍼플레인': PURPLE_SHEETS,
  '레인보우 라이더': RIDER_SHEETS,
  '플래티넘 구슬마스터': PLATINUM_SHEETS,
};

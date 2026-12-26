import { spawnImpactBurst } from '../impact-burst';
import type { SigCtx } from './cards';
import { cardNode, groundCrack, radial, T } from './legends';
import { hitAt, fly, readEffects, roarRings, trail, type Pal } from './legends2';
import { around, center, popNumber, punchCard, rand, rankStamp, screenFlash, SFX, SYN, VENDOR, type Box } from './kit';
import type { SheetKey } from './vfx';
import { styleSheets, type StyleName } from './styles';

/**
 * 챔피언 등급 피니셔 12장의 '사용하는 순간' 고유 연출 (2026-12-19, docs/fx/signature-fx-plan.md 29~40)
 * 피니셔 카드가 화면 가운데서 타오르며 터지는 순간(게임의 기존 FINISHER 연출) 거기서 시작해,
 * 대상에게 닿는 '쾅' = 실제 효과(숫자·파괴·회복은 그때 보인다). 소환되는 카드는 그 카드의 고유 등장 연출이 이어서 맡는다.
 * ctx.slot = 터지는 피니셔 카드 자리.
 */
export type Finisher = { sheets: SheetKey[]; run: (ctx: SigCtx) => number };
/** 피니셔마다 '쾅' 모양(styles.ts) — 같은 빛 덩어리를 색만 바꿔 쓰지 않는다 */
const FIN_STYLE: Record<string, StyleName> = { '대폭주': 'blood', '파괴의 강림': 'wings', '뇌진탕 펀치': 'punch', '라 토마티나': 'tomato', '라스트 서퍼': 'wave', '세븐 스타 래리어트': 'star', '어셈블!!!': 'lucha', '엘리트 호출': 'gear', '궁극의 언데드': 'souls', '마지막 희망': 'holy', '보디가드 호출': 'shades', '흉내내기': 'joker', '전설의 드래곤': 'dragon', '프로젝트 P': 'lab' };
/** 피니셔 이름 → '쾅'에 쓰는 그림(미리 받기) */
export const finisherBooms = (name: string): SheetKey[] => styleSheets(FIN_STYLE[name] ?? 'star');
type P = { x: number; y: number };

const ids = (s: Set<string>) => [...s];
const PAL: Record<string, Pal> = {
  crimson: { glow: 'glow-crimson', spark: 'spark-crimson', smoke: 'smoke-blood', shock: 'shock-blood' },
  ember: { glow: 'glow-ember', spark: 'spark-ember', smoke: 'smoke-char', shock: 'shock-gold' },
  gold: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold' },
  green: { glow: 'glow-green', spark: 'spark-green', smoke: 'smoke-green', shock: 'shock-pale' },
  steel: { glow: 'glow-cyan', spark: 'spark-steel', smoke: 'smoke-steel', shock: 'shock-steel' },
  neon: { glow: 'glow-neon', spark: 'spark-neon', smoke: 'smoke-violet', shock: 'shock-violet' },
  pale: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale' },
};
/** 사건에 적힌 칸 번호로 판 칸 상자(새로 소환된 카드는 아직 화면에 없을 수 있어서) */
function slotBox(ctx: SigCtx, index: number | undefined): Box | null {
  if (index === undefined) return null;
  const row = document.querySelectorAll(ctx.mine ? '.ko-player-board-row .ko-board-slot' : '.ko-opponent-board-row .ko-board-slot');
  const r = row[index]?.getBoundingClientRect();
  return r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}
function entered(ctx: SigCtx): Box[] {
  const ev = ctx.effects()?.events ?? [];
  return ev.filter((e) => e.type === 'ENTER_FIELD' && e.cardInstanceId).map((e) => ctx.rectOf(e.cardInstanceId!) ?? slotBox(ctx, e.boardSlot ?? undefined)).filter((b): b is Box => Boolean(b));
}
const unit = (ctx: SigCtx) => Math.min(110, Math.max(70, ctx.slot.width * .55));
const boxesOf = (ctx: SigCtx, list: string[]) => list.map((id) => ctx.rectOf(id)).filter((b): b is Box => Boolean(b));

export const FINISHERS: Record<string, Finisher> = {
  // 5차(2026-12-20) 전설의 드래곤 — 판 위를 검붉은 용의 숨결이 한 번 쓸고 지나간 뒤, 소환 자리에서 뼈 용이 내려앉음(본모습 자체 연출로 이어짐)
  '전설의 드래곤': {
    sheets: ['fire-crimson', 'bone-ivory', 'speedlines', 'thunder-blood'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), spots = entered(ctx);
      const rows = [...document.querySelectorAll('.ko-opponent-board-row .ko-board-slot, .ko-player-board-row .ko-board-slot')].map((n) => n.getBoundingClientRect()).filter((r) => r.width);
      const area = rows.length ? rows.map((r) => ({ left: r.left, top: r.top, width: r.width, height: r.height })) : [slot];
      const stage = scene.vfx('fin', around([slot, ...area, ...spots], U));
      const L = Math.min(...area.map((b) => b.left)), R = Math.max(...area.map((b) => b.left + b.width));
      const Y = area.reduce((a, b) => a + b.top + b.height / 2, 0) / area.length;
      stage.spawn({ sheet: 'speedlines', x: (L + R) / 2, y: Y, size: (R - L) * 1.4, size1: (R - L) * 1.1, life: 700, alpha: .5, fadeIn: .1, fadeOut: .4, ease: 'in' });
      // 숨결: 왼쪽 위에서 오른쪽으로 쓸고 지나감
      for (let i = 0; i < (scene.low ? 10 : 22); i++) scene.later(() => { const x = L + (R - L) * (i / 21); stage.spawn({ sheet: 'fire-crimson', x, y: Y + rand(-.6, .6) * U, size: U * rand(1.6, 2.2), rot: Math.PI / 2 + rand(-.3, .3), vy: .05, life: 420, alpha: 1, frame: 'life', fadeIn: .02, fadeOut: .4 }); }, 120 + i * 22);
      scene.later(() => { for (let i = 0; i < (scene.low ? 4 : 7); i++) { const a = rand(0, 6.28), Lb = U * rand(1.6, 2.4); stage.spawn({ sheet: 'thunder-blood', x: (L + R) / 2 + Math.cos(a) * Lb, y: Y + Math.sin(a) * Lb * .5, size: U * .4, sy: Lb / (U * .4 * 8), rot: a + Math.PI / 2, life: 160, delay: i * 40, alpha: 1, fadeIn: .01, fadeOut: .4 }); } }, 300);
      scene.sound(VENDOR('fx-sfx/fire-impact.mp3'), 70, 120, 7, .6);
      scene.sound(SYN('crowd-roar.mp3'), 44, 100, 6, .7);
      screenFlash(scene, 600, '255,180,160', .14, 120);
      ctx.shake(12, (L + R) / 2, Y, 300);
      const HIT = T(ctx, 640, 420);
      spots.forEach((b) => scene.later(() => hitAt(stage, scene, 'dragon', center(b), b.width, 1.2, true), HIT));
      scene.closeVfx(HIT + 1400);
      return HIT;
    },
  },
  // 5차 프로젝트 P(피니셔) — 경보가 울리고 판 위 모든 선수에게 수조 유리가 깨지듯 '기절·침묵', 그리고 폭주 소환
  '프로젝트 P': {
    sheets: ['glass-shard', 'ring-blood', 'flare-crimson', 'plume-blood'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), fx = readEffects(ctx), spots = entered(ctx);
      const targets = boxesOf(ctx, [...ids(fx.debuff), ...ids(fx.granted)]);
      const O = center(slot);
      const stage = scene.vfx('fin', around([slot, ...targets, ...spots], U));
      for (let i = 0; i < 3; i++) scene.later(() => { screenFlash(scene, 0, '255,60,50', .12, 120); stage.spawn({ sheet: 'ring-blood', x: O.x, y: O.y, size: U, size1: U * 6, life: 500, alpha: .7, frame: 'life' }); }, i * 220);
      scene.sound(SYN('boss-siren.mp3'), 56, 0, 7);
      const HIT = T(ctx, 700, 460);
      targets.forEach((b, i) => scene.later(() => hitAt(stage, scene, 'lab', center(b), b.width, .8, i > 0), HIT + i * 35));
      spots.forEach((b) => scene.later(() => hitAt(stage, scene, 'mutant', center(b), b.width, 1.1, true), HIT + 200));
      scene.sound(SFX('champion-glass-shatter.wav'), 70, HIT, 8);
      ctx.shake(12, O.x, O.y, HIT);
      scene.closeVfx(HIT + 1300);
      return HIT;
    },
  },
  // 29. 대폭주 — 검붉은 소용돌이가 대상을 삼키며 파괴
  '대폭주': {
    sheets: ['aura-blood', 'smoke-blood', 'glow-crimson', 'spark-crimson', 'blast-blood', 'shock-blood'],
    run: (ctx) => {
      const { scene, slot } = ctx, O = center(slot), U = unit(ctx), fx = readEffects(ctx);
      const victims = boxesOf(ctx, [...ids(fx.gone), ...ids(fx.damage)]).slice(0, 1);
      const stage = scene.vfx('fin', around([slot, ...victims], U * 1.5));
      const HIT = T(ctx, 720, 480);
      for (const v of victims) {
        const B = center(v);
        stage.spawn({ sheet: 'aura-blood', x: B.x, y: B.y, size: v.width * 2.6, size1: v.width * .9, life: HIT, alpha: .9, frame: 'life', vrot: -.004, ease: 'in' });
        for (let i = 0; i < (scene.low ? 6 : 12); i++) {
          const a = (i / 12) * Math.PI * 2, r = v.width * 1.4;
          scene.later(() => fly(stage, { x: B.x + Math.cos(a) * r, y: B.y + Math.sin(a) * r * .7 }, B, HIT * .6, { sheet: 'smoke-blood', size: v.width * .7, size1: v.width * .3, rot: rand(0, 6.28), vrot: .01, alpha: .9 }, 0), i * 25);
        }
        for (let i = 0; i < 6; i++) scene.later(() => fly(stage, O, B, 360, { sheet: 'spike-blood', vrot: .02, size: U * .5, size1: U * .3, alpha: .9 }, -40 + i * 16), i * 40);
        scene.later(() => {
          stage.hitStop(70);
          stage.spawn({ sheet: 'blast-blood', x: B.x, y: B.y, size: v.width * 1.6, size1: v.width * 2.4, life: 640, alpha: .85, frame: 'life' });
          hitAt(stage, scene, 'blood', B, v.width, 1.4, true);
          stage.spawn({ sheet: 'shock-blood', x: B.x, y: B.y, size: v.width * .6, size1: v.width * 2.8, life: 360, alpha: .5, fadeIn: .01, fadeOut: .2 });
          radial(stage, scene.low ? 8 : 16, (a) => ({ sheet: 'spark-crimson', x: B.x, y: B.y, size: rand(9, 13), vx: Math.cos(a) * .6, vy: Math.sin(a) * .6, drag: .004, stretch: 1.8, life: rand(400, 600), alpha: 1, fadeIn: .01, fadeOut: .5 }));
          ctx.shake(12, B.x, B.y, 0);
        }, HIT);
      }
      scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 60, 0, 7);
      scene.sound(SFX('impact-very-heavy.wav'), 80, HIT, 8);
      screenFlash(scene, HIT, '255,190,180', .12, 100);
      scene.closeVfx(HIT + 1300);
      return HIT;
    },
  },

  // 30. 파괴의 강림 — 필드 전체가 갈라지며 선수들이 빠져듦(전부 파괴)
  '파괴의 강림': {
    sheets: ['thunder-blood', 'smoke-blood', 'glow-crimson', 'spark-crimson', 'shock-blood', 'rubble', 'aura-blood'],
    run: (ctx) => {
      const { scene, slot } = ctx, fx = readEffects(ctx);
      const victims = boxesOf(ctx, ids(fx.gone));
      const all = victims.length ? victims : [slot];
      const stage = scene.vfx('fin', around([slot, ...all], 60));
      const HIT = T(ctx, 900, 560);
      all.forEach((v, i) => {
        const B = { x: center(v).x, y: v.top + v.height * .95 };
        for (let k = 0; k < (scene.low ? 3 : 6); k++) {
          const a = rand(0, Math.PI * 2), len = v.width * rand(.7, 1.3), dx = Math.cos(a), dy = Math.sin(a) * .36, kk = Math.hypot(dx, dy), L = len * kk, w = Math.max(10, L * .16);
          stage.spawn({ sheet: 'thunder-blood', x: B.x + dx * len / 2, y: B.y + dy * len / 2, size: w, sy: L / (w * 8), rot: Math.atan2(dy, dx) + Math.PI / 2, life: HIT + 500 - i * 60, delay: i * 60 + k * 40, alpha: .95, fadeIn: .1, fadeOut: .8, ease: 'linear' });
        }
        stage.spawn({ sheet: 'glow-crimson', x: B.x, y: B.y, size: v.width, size1: v.width * 2, sy: .35, life: HIT + 400, delay: i * 60, alpha: .7, fadeIn: .3, fadeOut: .7, ease: 'in' });
        for (let k = 0; k < (scene.low ? 2 : 4); k++) stage.spawn({ sheet: 'smoke-blood', x: B.x + rand(-.4, .4) * v.width, y: B.y - v.height * .2, size: v.width * .7, size1: v.width * 1.3, vy: -.04, rot: rand(0, 6.28), life: HIT + 700, delay: i * 60 + 200, alpha: .8, fadeIn: .2, fadeOut: .6, ease: 'linear' });
        // 선수가 갈라진 틈으로 빠져든다(카드가 아래로 가라앉으며 잘려 사라짐)
        const el = [...document.querySelectorAll<HTMLElement>('[data-card-instance-id]')].find((n) => { const r = n.getBoundingClientRect(); return Math.abs(r.left - v.left) < 2 && Math.abs(r.top - v.top) < 2; });
        if (el && victims.length) scene.play(el, [
          { transform: 'translateY(0) rotate(0deg)', clipPath: `inset(0 0 0px 0)`, offset: 0 },
          { transform: 'translateY(0) rotate(0deg)', clipPath: `inset(0 0 0px 0)`, offset: .45 },
          { transform: `translateY(${v.height * .15}px) rotate(${rand(-4, 4)}deg)`, clipPath: `inset(0 0 ${v.height * .15}px 0)`, offset: .7 },
          { transform: `translateY(${v.height}px) rotate(${rand(-8, 8)}deg)`, clipPath: `inset(0 0 ${v.height}px 0)`, offset: 1 },
        ], HIT, 0, 'cubic-bezier(.5,0,.9,.6)');
      });
      scene.later(() => {
        stage.hitStop(80);
        for (const v of all) { stage.spawn({ sheet: 'rubble', x: center(v).x, y: v.top + v.height * .85, size: v.width * 1.3, size1: v.width * 1.7, life: 600, alpha: 1, frame: 'life' }); hitAt(stage, scene, 'wings', { x: center(v).x, y: v.top + v.height * .7 }, v.width, 1.1, true); }
        ctx.shake(16, center(slot).x, center(slot).y, 0);
      }, HIT);
      scene.sound(SYN('tension-drums.wav'), 40, 0, 7);
      scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), 74, HIT, 8);
      scene.sound(SFX('impact-very-heavy.wav'), 80, HIT, 8);
      screenFlash(scene, HIT, '255,180,170', .14, 120);
      scene.closeVfx(HIT + 1500);
      return HIT;
    },
  },

  // 31. 뇌진탕 펀치 — 주먹이 화면 앞으로 돌진해 대상을 치는 순간 화면에 금(5 데미지)
  '뇌진탕 펀치': {
    sheets: ['glow-ember', 'spark-ember', 'boom-ember', 'shock-gold', 'smoke-char', 'airburst-ember'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), fx = readEffects(ctx);
      const v = boxesOf(ctx, [...ids(fx.damage), ...ids(fx.gone)])[0];
      if (!v) return 120;
      const B = center(v), O = { x: B.x, y: window.innerHeight + 40 };
      const stage = scene.vfx('fin', around([slot, v, { left: B.x - 10, top: window.innerHeight - 20, width: 20, height: 20 }], U));
      const HIT = T(ctx, 420, 300);
      // 아래(화면 앞)에서 크게 다가오는 주먹 기운: 커졌다가 대상에서 작아지며 꽂힘
      fly(stage, O, B, HIT, { sheet: 'flare-pale', vrot: .02, size: U * 1.6, size1: U * .6, alpha: .55 }, 0);
      fly(stage, O, B, HIT, { sheet: 'airburst-ember', size: U * 2.4, size1: U, alpha: .5, frame: 'life' }, 0);
      trail(scene, stage, O, B, HIT, 'spark-ember', scene.low ? 5 : 10, 0, 0, 12);
      scene.sound(SYN('dodge-whoosh.mp3'), 60, 0, 7, .6);
      scene.later(() => {
        stage.hitStop(90);
        stage.spawn({ sheet: 'boom-ember', x: B.x, y: B.y, size: v.width * 1.6, size1: v.width * 2.6, life: 560, alpha: .75, frame: 'life' });
        stage.spawn({ sheet: 'shock-gold', x: B.x, y: B.y, size: v.width * .6, size1: v.width * 3.2, life: 380, alpha: .55, fadeIn: .01, fadeOut: .2 });
        spawnImpactBurst({ x: B.x, y: B.y, dx: 0, dy: -1, damage: 12, finisher: true, crackAt: B });
        hitAt(stage, scene, 'punch', B, v.width, 1.5, true);
        ctx.shake(16, B.x, B.y, 0);
      }, HIT);
      punchCard(scene, cardNode(ids(fx.damage)[0] ?? ''), HIT, 1.6);
      scene.sound(VENDOR('kenney/impact/impact_punch_heavy_000.ogg'), 84, HIT, 8);
      scene.sound(SFX('champion-glass-shatter.wav'), 60, HIT + 20, 8);
      screenFlash(scene, HIT, '255,236,210', .16, 90);
      scene.closeVfx(HIT + 1200);
      return HIT;
    },
  },

  // 32. 라 토마티나 — 대상을 붙잡아 번쩍 들어 거꾸로 내리꽂기(3 데미지), 아군에게 회피
  '라 토마티나': {
    sheets: ['dust-ring', 'boom-ember', 'shock-gold', 'spark-gold', 'ring-pale', 'glow-mint', 'smoke-char'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), fx = readEffects(ctx);
      const vid = [...ids(fx.damage), ...ids(fx.gone)][0];
      const v = vid ? ctx.rectOf(vid) : null;
      const allies = boxesOf(ctx, ids(fx.buff).length ? ids(fx.buff) : ids(fx.granted));
      const stage = scene.vfx('fin', around([slot, ...(v ? [v] : []), ...allies], U));
      const HIT = T(ctx, 700, 480);
      if (v) {
        const node = cardNode(vid!), B = center(v);
        if (node) scene.play(node, [
          { transform: 'translateY(0) rotate(0deg)', offset: 0 },
          { transform: `translateY(${-v.height * .9}px) rotate(-14deg) scale(1.08)`, offset: .45, easing: 'cubic-bezier(.2,.8,.3,1)' },
          { transform: `translateY(${-v.height * 1.05}px) rotate(170deg) scale(1.1)`, offset: .72, easing: 'cubic-bezier(.6,0,1,.6)' },
          { transform: 'translateY(0) rotate(180deg) scale(1)', offset: .96 },
          { transform: 'translateY(0) rotate(180deg) scale(1)', offset: 1 },
        ], HIT, 0, 'linear');
        scene.sound(SYN('dodge-whoosh.mp3'), 54, HIT * .35, 7, .8);
        scene.later(() => {
          stage.hitStop(80);
          stage.spawn({ sheet: 'boom-ember', x: B.x, y: v.top + v.height * .8, size: v.width * 1.4, size1: v.width * 2.2, sy: .7, life: 520, alpha: .6, frame: 'life' });
          stage.spawn({ sheet: 'dust-ring', x: B.x, y: v.top + v.height * .95, size: v.width * 1.3, size1: v.width * 2.6, sy: .4, life: 640, alpha: .8, frame: 'life', ease: 'out' });
          hitAt(stage, scene, 'tomato', { x: B.x, y: v.top + v.height * .8 }, v.width, 1.4, true);
          stage.spawn({ sheet: 'shock-gold', x: B.x, y: v.top + v.height * .95, size: v.width * .8, size1: v.width * 3, sy: .34, life: 380, alpha: .5, fadeIn: .01, fadeOut: .3 });
          ctx.shake(14, B.x, B.y, 0);
        }, HIT);
        // 내리꽂은 뒤 카드는 원래 모습으로 돌아온다
        scene.later(() => { try { node?.animate([{ transform: 'rotate(180deg)' }, { transform: 'rotate(360deg)' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }); } catch { /* 화면 표시 전용 */ } }, HIT + 260);
      }
      scene.later(() => { for (const a of allies) { const A = center(a); stage.spawn({ sheet: 'ring-pale', x: A.x, y: A.y, size: a.width * 1.1, size1: a.width * 1.7, life: 460, alpha: .35, frame: 'life' }); stage.spawn({ sheet: 'glow-mint', x: A.x, y: A.y, size: a.width, size1: a.width * 1.4, life: 360, alpha: .35, fadeIn: .05, fadeOut: .4 }); } }, HIT + 60);
      scene.sound(VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 84, HIT, 8);
      scene.sound(SFX('impact-very-heavy.wav'), 70, HIT, 8);
      scene.closeVfx(HIT + 1300);
      return HIT;
    },
  },

  // 33. 라스트 서퍼 — 대상 위 촛불이 하나씩 꺼지고 대상이 사라지며, 마지막 불씨가 내 챔피언에게(회복)
  '라스트 서퍼': {
    sheets: ['fire-ember', 'smoke-char', 'glow-ember', 'spark-ember', 'smoke-violet', 'glow-gold'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), fx = readEffects(ctx);
      const v = boxesOf(ctx, [...ids(fx.gone), ...ids(fx.damage), ...ids(fx.debuff)])[0];
      const champ = ctx.championBox();
      const stage = scene.vfx('fin', around([slot, ...(v ? [v] : []), champ], U));
      const n = 5, step = T(ctx, 130, 80), HIT = T(ctx, 260, 160) + n * step;
      if (v) {
        const B = center(v);
        for (let i = 0; i < n; i++) {
          const a = Math.PI + (i / (n - 1)) * Math.PI, x = B.x + Math.cos(a) * v.width * .7, y = v.top - v.height * .1 + Math.sin(a) * v.width * .35;
          stage.spawn({ sheet: 'fire-ember', x, y, size: U * .45, rot: -Math.PI / 2, life: T(ctx, 260, 160) + i * step, alpha: 1, fadeIn: .05, fadeOut: .95, frame: 'life' });
          stage.spawn({ sheet: 'glow-ember', x, y: y + 6, size: U * .5, life: T(ctx, 260, 160) + i * step, alpha: .5, fadeIn: .05, fadeOut: .9 });
          scene.later(() => stage.spawn({ sheet: 'smoke-char', x, y: y - 8, size: U * .25, size1: U * .7, vy: -.05, rot: rand(0, 6.28), life: 700, alpha: .6, fadeIn: .05, fadeOut: .5, ease: 'linear' }), T(ctx, 260, 160) + i * step);
          scene.sound(SYN('silence-smear.mp3'), 24, T(ctx, 260, 160) + i * step, 5, 1.4);
        }
        scene.later(() => {
          stage.spawn({ sheet: 'smoke-violet', x: B.x, y: B.y, size: v.width, size1: v.width * 1.8, rot: rand(0, 6.28), life: 900, alpha: .85, fadeIn: .05, fadeOut: .5, ease: 'out' });
          hitAt(stage, scene, 'wave', B, v.width, 1.1, true);
          ctx.shake(6, B.x, B.y, 0);
          if (champ) {
            const C = center(champ);
            fly(stage, { x: B.x, y: v.top }, C, 520, { sheet: 'glow-ember', size: U * .35, size1: U * .25, alpha: 1 }, -80);
            fly(stage, { x: B.x, y: v.top }, C, 520, { sheet: 'spark-ember', size: 14, stretch: 1.6, alpha: 1 }, -80);
            scene.later(() => stage.spawn({ sheet: 'glow-gold', x: C.x, y: C.y, size: champ.width * .8, size1: champ.width * 1.4, life: 420, alpha: .5, fadeIn: .02, fadeOut: .4 }), 520);
          }
        }, HIT);
      }
      scene.sound(VENDOR('hs-mixes/card-destroy.wav'), 56, HIT, 7);
      scene.closeVfx(HIT + 1400);
      return HIT;
    },
  },

  // 34. 세븐 스타 래리어트 — 로프 반동처럼 옆에서 돌진해 대상에게 '쾅'(3 데미지), 손패 전부 +1/+1
  '세븐 스타 래리어트': {
    sheets: ['pillar-gold', 'star-gold', 'radial-gold', 'shock-gold', 'spark-gold', 'boom-ember', 'glow-gold'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), fx = readEffects(ctx);
      const v = boxesOf(ctx, [...ids(fx.damage), ...ids(fx.gone)])[0];
      const hand = ctx.handBox();
      const stage = scene.vfx('fin', around([slot, ...(v ? [v] : []), hand], U));
      const HIT = T(ctx, 460, 320);
      if (v) {
        const B = center(v), dir = B.x > window.innerWidth / 2 ? -1 : 1, A = { x: dir < 0 ? window.innerWidth + 60 : -60, y: B.y };
        // 로프에 한 번 튕겼다가(살짝 뒤로) 돌진하는 금빛 줄기
        for (let i = 0; i < 5; i++) scene.later(() => { const p = i / 5, x = A.x + (B.x - A.x) * p; stage.spawn({ sheet: 'pillar-gold', x, y: B.y + rand(-6, 6), size: 18, sy: v.width * 1.4 / (18 * 4), rot: Math.PI / 2, life: 200, alpha: .8, fadeIn: .05, fadeOut: .5 }); }, HIT * .4 + i * (HIT * .6 / 5));
        scene.sound(SYN('dodge-whoosh.mp3'), 58, HIT * .4, 7, .7);
        scene.later(() => {
          stage.hitStop(80);
          stage.spawn({ sheet: 'flare-gold', x: B.x, y: B.y, size: v.width, size1: v.width * 2.6, life: 380, alpha: .8, fadeIn: .01, fadeOut: .4 });
          stage.spawn({ sheet: 'boom-ember', x: B.x, y: B.y, size: v.width * 1.3, size1: v.width * 2, life: 480, alpha: .55, frame: 'life' });
          hitAt(stage, scene, 'star', B, v.width, 1.4, true);
          radial(stage, scene.low ? 7 : 7, (a) => ({ sheet: 'star-gold', x: B.x, y: B.y, size: v.width * .2, vx: Math.cos(a) * .5, vy: Math.sin(a) * .5, drag: .004, vrot: .02, life: 600, alpha: 1, fadeIn: .01, fadeOut: .5 }));
          ctx.shake(14, B.x, B.y, 0);
        }, HIT);
        punchCard(scene, cardNode(ids(fx.damage)[0] ?? ''), HIT, 1.5);
      }
      if (hand) { const Hc = center(hand); for (let i = 0; i < 5; i++) scene.later(() => fly(stage, { x: Hc.x, y: Hc.y - 140 }, { x: hand.left + hand.width * (i + .5) / 5, y: Hc.y }, 300, { sheet: 'star-gold', size: U * .25, vrot: .02, alpha: 1 }, -30), HIT - 300 + i * 20); }
      scene.sound(VENDOR('kenney/impact/impact_punch_heavy_000.ogg'), 82, HIT, 8);
      scene.sound(SFX('impact-very-heavy.wav'), 70, HIT, 8);
      scene.closeVfx(HIT + 1200);
      return HIT;
    },
  },

  // 35. 어셈블!!! — '모여라!!!' 외침이 터지고 빈 칸마다 차례로 선수가 뛰어듦
  '어셈블!!!': {
    sheets: ['ring-pale', 'radial-gold', 'glow-gold', 'spark-gold', 'dust-ring'],
    run: (ctx) => {
      const { scene, slot } = ctx, O = center(slot), U = unit(ctx), spots = entered(ctx);
      const stage = scene.vfx('fin', around([slot, ...spots], U));
      rankStamp(scene, O.x, O.y - 40, '모여라!!!', 0, 'crimson');
      roarRings(scene, stage, O, U * 1.4, 0, 3);
      scene.sound(SYN('crowd-roar.mp3'), 50, 0, 7);
      const HIT = T(ctx, 520, 360);
      spots.forEach((b, i) => { const B = center(b); scene.later(() => { fly(stage, O, B, 300, { sheet: 'star-gold', vrot: .02, size: U * .4, size1: U * .25, alpha: 1 }, -60); trail(scene, stage, O, B, 300, 'spark-gold', 5, -60, 0, 10); }, HIT - 300 + i * 40); scene.later(() => { stage.spawn({ sheet: 'dust-ring', x: B.x, y: b.top + b.height * .95, size: b.width, size1: b.width * 2, sy: .4, life: 500, alpha: .7, frame: 'life' }); hitAt(stage, scene, 'lucha', B, b.width, .9, true); }, HIT + i * 40); });
      scene.closeVfx(HIT + 1200);
      return HIT;
    },
  },

  // 36. 엘리트 호출 — 헬기 그림자가 판 위를 스쳐 지나가고, 칸마다 줄을 타고 엘리트 용병이 내려옴
  '엘리트 호출': {
    sheets: ['smoke-ink', 'thunder-steel', 'dust-ring', 'spark-steel', 'smoke-char'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), spots = entered(ctx);
      const row = spots.length ? around(spots, 0) : slot;
      const stage = scene.vfx('fin', { left: 0, top: Math.max(0, row.top - row.height), width: window.innerWidth, height: row.height * 2.6 });
      const PASS = T(ctx, 620, 400), HIT = PASS + T(ctx, 160, 80);
      const y = row.top + row.height * .3;
      for (let i = 0; i < 4; i++) stage.spawn({ sheet: 'smoke-ink', x: -U * 2 - i * U * .5, y: y + rand(-10, 10), size: U * 2.6, sx: 2.2, sy: .55, vx: (window.innerWidth + U * 5) / PASS, life: PASS, delay: i * 30, alpha: .55, fadeIn: .1, fadeOut: .2, ease: 'linear' });
      scene.sound(SYN('tension-drums.wav'), 40, 0, 6, 1.4);
      scene.sound(SYN('dodge-whoosh.mp3'), 50, PASS * .3, 7, .5);
      spots.forEach((b, i) => {
        const B = center(b), t = PASS * .35 + i * (PASS * .5 / Math.max(1, spots.length));
        scene.later(() => stage.spawn({ sheet: 'thunder-steel', x: B.x, y: b.top - b.height * .2, size: 10, sy: b.height * 1.4 / (10 * 8), life: HIT - t + 200, alpha: .7, fadeIn: .2, fadeOut: .8, ease: 'linear' }), t);
        scene.later(() => { stage.spawn({ sheet: 'dust-ring', x: B.x, y: b.top + b.height * .95, size: b.width, size1: b.width * 2, sy: .4, life: 520, alpha: .7, frame: 'life' }); hitAt(stage, scene, 'gear', B, b.width, .9, true); }, HIT + i * 30);
      });
      scene.later(() => ctx.shake(6, center(row).x, center(row).y, 0), HIT);
      scene.closeVfx(HIT + 1200);
      return HIT;
    },
  },

  // 37. 궁극의 언데드 — 무덤 자리(소환 칸)에 초록 마법진과 영혼이 모이고 땅이 흔들림(이어서 오메가 좀비가 기어 나옴)
  '궁극의 언데드': {
    sheets: ['circle-green', 'glow-green', 'smoke-green', 'rubble', 'spark-green'],
    run: (ctx) => {
      const { scene, slot } = ctx, O = center(slot), U = unit(ctx), spot = entered(ctx)[0];
      const stage = scene.vfx('fin', around([slot, spot], U * 1.4));
      const HIT = T(ctx, 620, 420);
      if (spot) {
        const B = { x: center(spot).x, y: spot.top + spot.height * .95 };
        stage.spawn({ sheet: 'circle-green', x: B.x, y: B.y, size: spot.width * .5, size1: spot.width * 2, flat: .34, vrot: .003, life: HIT + 600, alpha: .9, fadeIn: .25, fadeOut: .75, ease: 'out' });
        for (let i = 0; i < 6; i++) scene.later(() => fly(stage, O, { x: B.x, y: B.y - spot.height * .2 }, 420, { sheet: 'skull-green', size: U * .35, size1: U * .25, alpha: .95 }, -60 + i * 20), i * 40);
        scene.later(() => { stage.spawn({ sheet: 'rubble', x: B.x, y: B.y - spot.height * .1, size: spot.width * 1.3, size1: spot.width * 1.7, life: 560, alpha: 1, frame: 'life' }); hitAt(stage, scene, 'souls', { x: B.x, y: B.y - spot.height * .4 }, spot.width, 1.3, true); ctx.shake(12, B.x, B.y, 0); }, HIT);
      }
      scene.sound(SYN('crowd-murmur.wav'), 30, 0, 6, .6);
      scene.sound(SFX('impact-heavy.wav'), 66, HIT, 8);
      scene.closeVfx(HIT + 1200);
      return HIT;
    },
  },

  // 38. 마지막 희망 — 필드에 흩어진 무기 조각들이 한 칸으로 날아와 모임(이어서 하늘을 떨구는 자(각성) 각성)
  '마지막 희망': {
    sheets: ['shards-obsidian', 'spark-gold', 'glow-gold', 'radial-gold', 'shock-gold'],
    run: (ctx) => {
      const { scene, slot } = ctx, U = unit(ctx), spot = entered(ctx)[0] ?? slot;
      const B = center(spot), stage = scene.vfx('fin', { left: 0, top: Math.max(0, B.y - window.innerHeight * .4), width: window.innerWidth, height: window.innerHeight * .8 });
      const HIT = T(ctx, 700, 460), n = scene.low ? 8 : 16;
      for (let i = 0; i < n; i++) {
        const P0 = { x: rand(0, 1) * window.innerWidth, y: B.y + rand(-.35, .35) * window.innerHeight };
        const ms = HIT * rand(.55, .8);
        scene.later(() => { fly(stage, P0, B, ms, { sheet: 'shards-obsidian', frame: i % 4, size: U * rand(.25, .4), vrot: .02, rot: rand(0, 6.28), alpha: 1 }, rand(-60, 20)); fly(stage, P0, B, ms, { sheet: 'spark-gold', size: 12, stretch: 1.5, alpha: 1 }, rand(-60, 20)); }, HIT - ms);
      }
      scene.later(() => { stage.spawn({ sheet: 'flare-gold', x: B.x, y: B.y, size: spot.width, size1: spot.width * 2.4, life: 420, alpha: .8, fadeIn: .01, fadeOut: .4 }); hitAt(stage, scene, 'holy', B, spot.width, 1.4, true); stage.spawn({ sheet: 'shock-gold', x: B.x, y: B.y, size: spot.width * .6, size1: spot.width * 2.6, life: 340, alpha: .5, fadeIn: .01, fadeOut: .2 }); ctx.shake(10, B.x, B.y, 0); }, HIT);
      scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 50, HIT * .6, 6);
      scene.sound(SFX('impact-very-heavy.wav'), 70, HIT, 8);
      scene.closeVfx(HIT + 1200);
      return HIT;
    },
  },

  // 39. 보디가드 호출 — 전화벨 두 번, 금화 하나가 골드 칸으로 쏙(매 턴 +1 골드), 보디가드 도착
  '보디가드 호출': {
    sheets: ['coin-gold', 'star-gold', 'glow-gold', 'spark-gold', 'ring-pale', 'dust-ring'],
    run: (ctx) => {
      const { scene, slot } = ctx, O = center(slot), U = unit(ctx), spot = entered(ctx)[0], gold = ctx.goldBox();
      const stage = scene.vfx('fin', around([slot, spot, gold], U));
      const HIT = T(ctx, 560, 380);
      for (const t of [0, 220]) { scene.later(() => stage.spawn({ sheet: 'ring-pale', x: O.x, y: O.y, size: U, size1: U * 2.2, life: 360, alpha: .35, frame: 'life' }), t); scene.sound(VENDOR('kenney/interface/bong_001.wav'), 50, t, 6, 1.3); }
      if (gold) scene.later(() => fly(stage, O, center(gold), 360, { sheet: 'coin-gold', frame: 'life', size: U * .34, size1: U * .24, alpha: 1 }, -80), HIT - 360);
      if (spot) scene.later(() => { stage.spawn({ sheet: 'dust-ring', x: center(spot).x, y: spot.top + spot.height * .95, size: spot.width, size1: spot.width * 2, sy: .4, life: 500, alpha: .7, frame: 'life' }); hitAt(stage, scene, 'shades', center(spot), spot.width, 1, true); }, HIT);
      scene.sound(SYN('coin-tick.mp3'), 50, HIT, 7);
      if (gold) popNumber(scene, center(gold).x, gold.top - 6, '+1', HIT, 'gold');
      scene.closeVfx(HIT + 1000);
      return HIT;
    },
  },

  // 40. 흉내내기 — 물음표 빛 카드 세 장이 빠르게 섞이다 멈추며 손패로
  '흉내내기': {
    sheets: ['glow-neon', 'glow-gold', 'spark-rainbow', 'radial-gold'],
    run: (ctx) => {
      const { scene, slot } = ctx, O = center(slot), U = unit(ctx), hand = ctx.handBox();
      const stage = scene.vfx('fin', around([slot, hand], U * 1.6));
      const SHUF = T(ctx, 600, 360), HIT = SHUF + T(ctx, 340, 240);
      for (let k = 0; k < 3; k++) {
        // 세 장이 서로 자리를 바꾸듯 원을 그리며 섞임(빛 덩어리 세 개)
        for (let s = 0; s < 6; s++) {
          const a0 = (k / 3) * Math.PI * 2 + s * 1.1, a1 = a0 + 1.1;
          scene.later(() => fly(stage, { x: O.x + Math.cos(a0) * U, y: O.y + Math.sin(a0) * U * .4 }, { x: O.x + Math.cos(a1) * U, y: O.y + Math.sin(a1) * U * .4 }, SHUF / 6, { sheet: k === 1 ? 'glow-gold' : 'glow-neon', size: U * .5, alpha: .9, fadeOut: 1 }, 0), s * SHUF / 6);
        }
      }
      scene.sound(VENDOR('hs-mixes/card-draw.wav'), 40, 0, 6, 1.4);
      scene.sound(VENDOR('hs-mixes/card-draw.wav'), 40, SHUF * .5, 6, 1.5);
      scene.later(() => { stage.spawn({ sheet: 'flare-gold', x: O.x, y: O.y, size: U, size1: U * 2.6, life: 360, alpha: .7, fadeIn: .01, fadeOut: .4 }); hitAt(stage, scene, 'joker', O, U, 1.2, true); radial(stage, 10, (a, i) => ({ sheet: 'spark-rainbow', frame: i % 6, x: O.x, y: O.y, size: 13, vx: Math.cos(a) * .4, vy: Math.sin(a) * .4, drag: .004, stretch: 1.5, life: 420, alpha: 1, fadeIn: .01, fadeOut: .5 })); if (hand) fly(stage, O, center(hand), HIT - SHUF, { sheet: 'card-gold', vrot: .02, size: U * .5, size1: U * .3, alpha: 1 }, -60); }, SHUF);
      scene.closeVfx(HIT + 1000);
      return HIT;
    },
  },
};

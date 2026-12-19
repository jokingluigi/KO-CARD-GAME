import type { SigCtx, Signature } from './cards';
import { cardNode, hoverAura, keepEmit, onlyEntrance, radial, settled, sourceIsMe, stopEmit, summonCard, T, groundCrack } from './legends';
import { around, center, popNumber, punchCard, rand, Scene, screenFlash, SFX, SYN, VENDOR, type Box } from './kit';
import type { SheetKey, Spec, Stage } from './vfx';

/**
 * 레전더리 9~28 · 챔피언 등급 선수 41~47 고유 연출 (3차, 2026-12-19, docs/fx/signature-fx-plan.md)
 * 벨모르트·1차 8장과 같은 틀: 떠 있을 때 기운 → 카드가 '그 카드다운 방식'으로 필드에 소환됨 → 자리 잡는 '쾅'
 * → 등장 효과가 있으면 그 여운에서 대상으로 이어지고, 닿는 순간 = 실제 효과(숫자는 그때 바뀜, gate.ts).
 * 카드마다: 소환 동작(motion) + 색(pal) + 상징 연출(motif) + 효과 연결(link)을 고른다.
 */

type P = { x: number; y: number };
type Geo = { c: P; W: number; H: number; base: number; slot: Box };
export type Pal = { glow: SheetKey; spark: SheetKey; smoke: SheetKey; shock: SheetKey; burst?: SheetKey; aura?: SheetKey; air?: SheetKey; boom?: SheetKey; flash?: string; stamp?: 'violet' | 'crimson' };
/** 빛 색(glow-○○)으로 그 색의 폭발 고리·연기 폭발·바람 터짐·기운을 채운다(화려함 보강, 12-19) */
const FAMILY: Record<string, { burst: SheetKey; air: SheetKey; boom: SheetKey; aura: SheetKey; flash: string }> = {
  'glow-gold': { burst: 'burst-gold', air: 'airburst-gold', boom: 'boom-gold', aura: 'aura-chaos-gold', flash: '255,226,170' },
  'glow-green': { burst: 'burst-green', air: 'airburst-green', boom: 'boom-green', aura: 'aura-green', flash: '200,250,170' },
  'glow-neon': { burst: 'burst-neon', air: 'airburst-neon', boom: 'boom-neon', aura: 'aura-neon', flash: '255,180,236' },
  'glow-cyan': { burst: 'burst-steel', air: 'airburst-steel', boom: 'boom-steel', aura: 'aura-steel', flash: '200,240,250' },
  'glow-pale': { burst: 'burst-pale', air: 'airburst-pale', boom: 'boom-pale', aura: 'aura-pale', flash: '246,242,232' },
  'glow-mint': { burst: 'burst-mint', air: 'airburst-mint', boom: 'boom-mint', aura: 'aura-mint', flash: '210,255,236' },
  'glow-ember': { burst: 'burst-ember', air: 'airburst-ember', boom: 'boom-ember', aura: 'aura-ember', flash: '255,190,120' },
  'glow-crimson': { burst: 'burst-blood', air: 'airburst-blood', boom: 'blast-blood', aura: 'aura-blood', flash: '255,190,180' },
};
function full(pal: Pal): Required<Omit<Pal, 'stamp'>> & Pal {
  const f = FAMILY[pal.glow] ?? FAMILY['glow-gold'];
  return { ...pal, burst: pal.burst ?? f.burst, air: pal.air ?? f.air, boom: pal.boom ?? f.boom, aura: pal.aura ?? f.aura, flash: pal.flash ?? f.flash };
}

export const geoOf = (slot: Box): Geo => ({ c: center(slot), W: slot.width, H: slot.height, base: slot.top + slot.height * .95, slot });

// ─────────────────────────────────────────── 카드 자체의 소환 동작(위치·크기·투명도·잘라 보이기만)
type Motion = (g: Geo, S: number, ctx: SigCtx) => Keyframe[];
const at = (t: number, S: number) => Math.max(0, Math.min(1, t / S));
const MOTION: Record<string, Motion> = {
  /** 바닥에서 솟아오름(아래는 잘려 안 보임) */
  rise: ({ H }, S) => [
    { transform: `translateY(${H}px)`, clipPath: `inset(0 0 ${H}px 0)`, offset: 0 },
    { transform: `translateY(${H}px)`, clipPath: `inset(0 0 ${H}px 0)`, offset: at(S * .2, S), easing: 'cubic-bezier(.25,.7,.35,1)' },
    { transform: `translateY(${-H * .06}px)`, clipPath: 'inset(0 0 0px 0)', offset: .88, easing: 'cubic-bezier(.7,0,1,.6)' },
    { transform: 'translateY(0px)', clipPath: 'inset(0 0 0px 0)', offset: 1 },
  ],
  /** 덜컥거리며 기어 올라옴(좀비) */
  emerge: ({ H }, S) => [
    { transform: `translate(0px, ${H}px)`, clipPath: `inset(0 0 ${H}px 0)`, offset: 0 },
    { transform: `translate(0px, ${H}px)`, clipPath: `inset(0 0 ${H}px 0)`, offset: .15 },
    { transform: `translate(-4px, ${H * .62}px) rotate(-3deg)`, clipPath: `inset(0 0 ${H * .62}px 0)`, offset: .34 },
    { transform: `translate(3px, ${H * .55}px) rotate(2deg)`, clipPath: `inset(0 0 ${H * .55}px 0)`, offset: .48 },
    { transform: `translate(-3px, ${H * .2}px) rotate(-2deg)`, clipPath: `inset(0 0 ${H * .2}px 0)`, offset: .7 },
    { transform: `translate(2px, ${-H * .05}px) rotate(1deg)`, clipPath: 'inset(0 0 0px 0)', offset: .9 },
    { transform: 'translate(0px, 0px) rotate(0deg)', clipPath: 'inset(0 0 0px 0)', offset: 1 },
  ],
  /** 하늘에서 수직 낙하 */
  drop: ({ H }, S, ctx) => {
    const D = T(ctx, 280, 170);
    return [
      { transform: `translateY(${-H * 2.4}px) scale(1.15)`, opacity: 0, offset: 0 },
      { transform: `translateY(${-H * 2.4}px) scale(1.15)`, opacity: 0, offset: at(S - D - 1, S) },
      { transform: `translateY(${-H * 2.2}px) scale(1.14)`, opacity: 1, offset: at(S - D, S), easing: 'cubic-bezier(.55,0,1,.65)' },
      { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 1 },
    ];
  },
  /** 화면 앞(카메라 쪽)에서 크게 다가와 바닥을 내려찍음 */
  stomp: (_g, S, ctx) => {
    const D = T(ctx, 240, 150);
    return [
      { transform: 'scale(1.75)', opacity: 0, offset: 0 },
      { transform: 'scale(1.75)', opacity: 0, offset: at(S - D - 1, S) },
      { transform: 'scale(1.7)', opacity: .9, offset: at(S - D, S), easing: 'cubic-bezier(.6,0,1,.7)' },
      { transform: 'scale(.94, 1.05)', opacity: 1, offset: .96 },
      { transform: 'scale(1)', opacity: 1, offset: 1 },
    ];
  },
  /** 옆에서 포물선으로 덮쳐 듦(맹수) */
  pounce: ({ W, H }, S, ctx) => {
    const dir = ctx.mine ? 1 : -1, D = T(ctx, 380, 220);
    return [
      { transform: `translate(${dir * W * 2}px, ${H * .2}px) rotate(${dir * 18}deg) scale(.9)`, opacity: 0, offset: 0 },
      { transform: `translate(${dir * W * 2}px, ${H * .2}px) rotate(${dir * 18}deg) scale(.9)`, opacity: 0, offset: at(S - D - 1, S) },
      { transform: `translate(${dir * W * 1.6}px, ${H * .1}px) rotate(${dir * 16}deg) scale(.95)`, opacity: 1, offset: at(S - D, S), easing: 'cubic-bezier(.3,.4,.6,1)' },
      { transform: `translate(${dir * W * .6}px, ${-H * .45}px) rotate(${-dir * 6}deg) scale(1.08)`, opacity: 1, offset: at(S - D * .45, S), easing: 'cubic-bezier(.5,0,1,.6)' },
      { transform: 'translate(0px, 0px) rotate(0deg) scale(1)', opacity: 1, offset: 1 },
    ];
  },
  /** 카드 뒤집기(앞면이 돌아 나옴) */
  flip: (_g, S) => [
    { transform: 'perspective(700px) rotateY(-180deg) scale(.7)', opacity: 0, offset: 0 },
    { transform: 'perspective(700px) rotateY(-180deg) scale(.7)', opacity: 0, offset: .12 },
    { transform: 'perspective(700px) rotateY(-90deg) scale(.95)', opacity: 1, offset: .5, easing: 'cubic-bezier(.2,.7,.3,1)' },
    { transform: 'perspective(700px) rotateY(12deg) scale(1.06)', opacity: 1, offset: .85 },
    { transform: 'perspective(700px) rotateY(0deg) scale(1)', opacity: 1, offset: 1 },
  ],
  /** 두근두근 맥동하다 터짐 */
  pulse: (_g, S) => [
    { transform: 'scale(.6)', opacity: 0, offset: 0 },
    { transform: 'scale(.92)', opacity: 1, offset: .14, easing: 'cubic-bezier(.2,.8,.3,1)' },
    { transform: 'scale(1.04)', opacity: 1, offset: .3 },
    { transform: 'scale(.94)', opacity: 1, offset: .42 },
    { transform: 'scale(1.09)', opacity: 1, offset: .58 },
    { transform: 'scale(.92)', opacity: 1, offset: .74 },
    { transform: 'scale(1.16)', opacity: 1, offset: .92, easing: 'cubic-bezier(.7,0,1,.6)' },
    { transform: 'scale(1)', opacity: 1, offset: 1 },
  ],
  /** 한 점에서 '톡' 튀어나옴(통통 튀며 자리 잡음) */
  pop: (_g, S) => [
    { transform: 'scale(0) rotate(-8deg)', opacity: 0, offset: 0 },
    { transform: 'scale(0) rotate(-8deg)', opacity: 0, offset: .3 },
    { transform: 'scale(1.18, .86) rotate(3deg)', opacity: 1, offset: .58, easing: 'cubic-bezier(.2,.8,.3,1)' },
    { transform: 'scale(.92, 1.1) rotate(-1deg)', opacity: 1, offset: .76 },
    { transform: 'scale(1.06, .95)', opacity: 1, offset: .9 },
    { transform: 'scale(1)', opacity: 1, offset: 1 },
  ],
  /** 위에서 천천히 내려앉음(우아하게, 끝에 살짝 무릎 굽힘) */
  float: ({ H }, S) => [
    { transform: `translateY(${-H * .6}px) scale(.96)`, opacity: 0, offset: 0 },
    { transform: `translateY(${-H * .6}px) scale(.96)`, opacity: 0, offset: .1, easing: 'cubic-bezier(.3,.5,.4,1)' },
    { transform: `translateY(${-H * .18}px) scale(.99)`, opacity: .9, offset: .62, easing: 'cubic-bezier(.4,0,.6,1)' },
    { transform: `translateY(${H * .035}px) scale(1.02, .97)`, opacity: 1, offset: .9 },
    { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 1 },
  ],
  /** 연기·빛 속에서 서서히 또렷해짐 */
  fade: ({ H }, S) => [
    { transform: `translateY(${H * .05}px) scale(.92)`, opacity: 0, offset: 0 },
    { transform: `translateY(${H * .05}px) scale(.92)`, opacity: 0, offset: .25, easing: 'cubic-bezier(.3,0,.5,1)' },
    { transform: `translateY(${H * .02}px) scale(.97)`, opacity: .7, offset: .72 },
    { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 1 },
  ],
  /** 가운데에서 좌우로 베어 열림(검) */
  slash: (_g, S) => [
    { clipPath: 'inset(0 50% 0 50%)', transform: 'scale(1.04)', offset: 0 },
    { clipPath: 'inset(0 50% 0 50%)', transform: 'scale(1.04)', offset: .45 },
    { clipPath: 'inset(0 3% 0 3%)', transform: 'scale(1.02)', offset: .8, easing: 'cubic-bezier(.2,.8,.3,1)' },
    { clipPath: 'inset(0 0% 0 0%)', transform: 'scale(1)', offset: 1 },
  ],
  /** 살짝만(자주 나오는 카드) */
  quick: ({ H }, S) => [
    { transform: `translateY(${-H * .25}px)`, opacity: 0, offset: 0 },
    { transform: `translateY(${H * .03}px)`, opacity: 1, offset: .8, easing: 'cubic-bezier(.5,0,.9,.6)' },
    { transform: 'translateY(0px)', opacity: 1, offset: 1 },
  ],
};

// ─────────────────────────────────────────── 공통 도구
/** 포물선으로 A → B. h = 곧은 길보다 위로 휘는 높이(px, 음수 = 위) */
export function fly(stage: Stage, A: P, B: P, ms: number, spec: Partial<Spec> & { sheet: SheetKey; size: number }, h = -40, delay = 0) {
  const dx = B.x - A.x, dy = B.y - A.y, ay = -8 * h / (ms * ms), vy = (dy - .5 * ay * ms * ms) / ms;
  stage.spawn({ x: A.x, y: A.y, vx: dx / ms, vy, ay, life: ms, delay, alpha: 1, fadeIn: .05, fadeOut: 1, ease: 'linear', ...spec });
}
/** 포물선을 따라 꼬리 불티 */
export function trail(scene: Scene, stage: Stage, A: P, B: P, ms: number, sheet: SheetKey, n: number, h = -40, start = 0, size = 10) {
  for (let i = 1; i < n; i++) {
    const p = i / n, x = A.x + (B.x - A.x) * p, y = A.y + (B.y - A.y) * p + h * 4 * p * (1 - p);
    scene.later(() => stage.spawn({ sheet, x, y, size, vy: .03, life: 380, alpha: .9, fadeIn: .05, fadeOut: .5 }), start + ms * p);
  }
}
/** 자리 잡는 '쾅'(공통). power: 1 가벼움 · 2 보통 · 3 무거움 — 겹겹이: 바닥 빛 웅덩이 + 폭발 고리 + 연기 폭발 + 바람 터짐 + 충격파 + 불티·파편 + 연기 기둥 */
function settleImpact(ctx: SigCtx, stage: Stage, g: Geo, pal0: Pal, S: number, power: 1 | 2 | 3, card: Element | null) {
  const { scene } = ctx, { c, W, H, base } = g, pal = full(pal0), k = power;
  scene.later(() => {
    stage.hitStop(power === 3 ? 90 : power === 2 ? 60 : 30);
    stage.spawn({ sheet: pal.glow, x: c.x, y: base, size: W * 1.4, size1: W * (2.6 + k * .4), sy: .32, life: 620, alpha: .7, fadeIn: .01, fadeOut: .4 });
    stage.spawn({ sheet: pal.boom, x: c.x, y: base - H * .08, size: W * 1.4, size1: W * (2.4 + k * .55), sy: .62, life: 640, alpha: .78, frame: 'life' });
    stage.spawn({ sheet: pal.burst, x: c.x, y: c.y, size: W * 1.6, size1: W * (2.3 + k * .35), life: 560, alpha: .8, frame: 'life' });
    stage.spawn({ sheet: pal.air, x: c.x, y: c.y, size: W * 2, size1: W * (2.8 + k * .4), life: 440, alpha: .6, frame: 'life' });
    stage.spawn({ sheet: pal.shock, x: c.x, y: base, size: W * .8, size1: W * (3.2 + k * .6), sy: .34, life: 460, alpha: .6, fadeIn: .01, fadeOut: .3 });
    stage.spawn({ sheet: pal.shock, x: c.x, y: c.y, size: W * .5, size1: W * (2 + k * .4), life: 320, alpha: .45, fadeIn: .01, fadeOut: .2 });
    stage.spawn({ sheet: 'dust-ring', x: c.x, y: base, size: W * 1.3, size1: W * (2.2 + k * .5), sy: .4, life: 700, alpha: .7, frame: 'life', ease: 'out' });
    radial(stage, (scene.low ? 8 : 14) + k * 6, (a) => {
      const sp = rand(.45, .8 + k * .18);
      return { sheet: pal.spark, x: c.x, y: base - H * .2, size: rand(10, 16), vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp - .08, ay: .0012, drag: .003, stretch: 2, life: rand(450, 760), alpha: 1, fadeIn: .01, fadeOut: .5 };
    });
    if (power >= 2) {
      radial(stage, (scene.low ? 3 : 5) + k * 2, (a) => ({ sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: c.x, y: base - 8, size: W * rand(.12, .22), vx: Math.cos(a) * rand(.3, .6), vy: -Math.abs(Math.sin(a)) * .5 - .3, ay: .0024, vrot: rand(-.02, .02), rot: rand(0, 6.28), life: rand(620, 850), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' }));
      for (const side of [-1, 1]) stage.spawn({ sheet: pal.smoke, x: c.x + side * W * .65, y: base - H * .3, size: W * .9, size1: W * 1.7, vx: side * .05, vy: -.04, rot: rand(0, 6.28), life: 1100, alpha: .7, fadeIn: .05, fadeOut: .5, ease: 'linear' });
    }
    // 자리 잡은 뒤 잠깐 남는 기운
    stage.spawn({ sheet: pal.aura, x: c.x, y: c.y, size: W * 1.5, size1: W * 1.9, life: 900, delay: 80, alpha: .55, frame: 'life', fadeIn: .1, fadeOut: .6 });
    ctx.shake(power === 3 ? 15 : power === 2 ? 10 : 6, c.x, c.y, 0);
  }, S);
  if (power === 3) { scene.sound(SFX('impact-very-heavy.wav'), 84, S, 8); scene.sound(SFX('summon-bass-massive.wav'), 70, S, 8); scene.sound(SFX('legendary-slam.wav'), 52, S, 7); }
  else if (power === 2) { scene.sound(SFX('impact-heavy.wav'), 74, S, 8); scene.sound(SFX('summon-bass-heavy.wav'), 62, S, 8); scene.sound(SFX('legendary-slam.wav'), 40, S, 7); }
  else { scene.sound(SFX('impact-heavy.wav'), 60, S, 7); scene.sound(SFX('summon-bass-heavy.wav'), 46, S, 7); }
  screenFlash(scene, S, pal.flash, .1 + k * .04, 100);
  punchCard(scene, card, S + 10, power === 3 ? 1.5 : power === 2 ? 1.2 : .9);
}

/** 한 점에서 그 색으로 크게 터짐(폭발 고리 + 연기 폭발 + 충격파 + 불티). 맞춤 연결·피니셔가 '쾅'에 쓴다 */
export function burstAt(stage: Stage, pal0: Pal, P: { x: number; y: number }, V: number, scale = 1, low = false) {
  const pal = full(pal0), k = scale;
  stage.spawn({ sheet: pal.boom, x: P.x, y: P.y, size: V * 1.3 * k, size1: V * 2.4 * k, life: 560, alpha: .6, frame: 'life' });
  stage.spawn({ sheet: pal.burst, x: P.x, y: P.y, size: V * 1.5 * k, size1: V * 2.1 * k, life: 520, alpha: .8, frame: 'life' });
  stage.spawn({ sheet: pal.air, x: P.x, y: P.y, size: V * 1.6 * k, size1: V * 2.5 * k, life: 400, alpha: .55, frame: 'life' });
  stage.spawn({ sheet: pal.shock, x: P.x, y: P.y, size: V * .5 * k, size1: V * 2.8 * k, life: 360, alpha: .6, fadeIn: .01, fadeOut: .25 });
  radial(stage, low ? 8 : 14, (a) => ({ sheet: pal.spark, x: P.x, y: P.y, size: rand(10, 15), vx: Math.cos(a) * rand(.45, .8) * k, vy: Math.sin(a) * rand(.45, .8) * k - .1, ay: .0008, drag: .003, stretch: 1.9, life: rand(420, 620), alpha: 1, fadeIn: .01, fadeOut: .5 }));
}

/** 이 카드가 일으킨 효과를 종류별로 */
export function readEffects(ctx: SigCtx) {
  const ev = ctx.effects()?.events ?? [];
  const me = ctx.instanceId;
  const buff = new Set<string>(), debuff = new Set<string>(), damage = new Set<string>(), gone = new Set<string>(), entered = new Set<string>(), granted = new Set<string>();
  let selfAttack = 0, selfHealth = 0, toHand = 0, gold = 0, champHeal = 0, champHit = 0;
  for (const e of ev) {
    const mine = sourceIsMe(ctx, e);
    if (e.type === 'STAT_CHANGED' && !e.cardInstanceId && e.target?.type === 'PLAYER' && mine && (e.delta ?? 0) > 0 && e.stat !== 'maxHealth') champHeal += e.delta ?? 0;
    else if (e.type === 'DAMAGE_DEALT' && mine && (e.target?.type === 'PLAYER' || e.target?.type === 'CHAMPION')) champHit += e.amount ?? 1;
    else if (e.type === 'STAT_CHANGED' && e.cardInstanceId) {
      if (e.cardInstanceId === me) { if (e.stat === 'attack') selfAttack += e.delta ?? 0; else if (e.stat === 'health' || e.stat === 'currentHealth') selfHealth += e.delta ?? 0; }
      else if (mine && e.stat !== 'cost') ((e.delta ?? 0) >= 0 ? buff : debuff).add(e.cardInstanceId);
    } else if (e.type === 'DAMAGE_DEALT' && mine && e.target?.type === 'CARD') damage.add(e.target.cardInstanceId);
    else if ((e.type === 'CARD_DESTROYED' || e.type === 'CARD_RETIRED') && mine && e.cardInstanceId) gone.add(e.cardInstanceId);
    else if (e.type === 'ENTER_FIELD' && e.cardInstanceId && e.cardInstanceId !== me) entered.add(e.cardInstanceId);
    else if (e.type === 'CARD_TEXT_GRANTED' && mine && e.cardInstanceId && e.cardInstanceId !== me) granted.add(e.cardInstanceId);
    else if ((e.type === 'CARD_ADDED_TO_HAND' || e.type === 'CARD_DRAWN' || e.type === 'CARD_GENERATED') && (mine || e.source?.type === 'CARD')) toHand++;
    else if (e.type === 'GOLD_CHANGED' && mine && (e.delta ?? e.amount ?? 0) > 0) gold += e.delta ?? e.amount ?? 0;
  }
  for (const id of entered) { buff.delete(id); granted.delete(id); }
  return { buff, debuff, damage, gone, entered, granted, selfAttack, selfHealth, toHand, gold, champHeal, champHit };
}

export type LinkOpt = {
  /** 날아가는 것(기본: pal.glow) */
  proj?: SheetKey; projSize?: number; arc?: number;
  /** 대상에 닿을 때 추가 연출 */
  onHit?: (stage: Stage, b: Box, kind: 'buff' | 'debuff' | 'damage' | 'gone' | 'enter') => void;
  /** 대상에 닿은 뒤 그 힘이 자기에게 돌아오는 줄기(흡수형) */
  returnFlow?: SheetKey;
  /** 손패·골드로 가는 것 */
  handProj?: SheetKey;
  stamp?: string;
  /** 판에 없는 강화 대상이 있는 곳(기본: 손패) */
  offBoard?: 'hand' | 'deck';
};
/**
 * 등장 효과 연결(공통): 자리 잡은 뒤 → 대상마다 날아가 닿는 순간 = 효과. 자기 강화만 있으면 자기 몸에서 터짐.
 * 돌려주는 값 = '쾅' 시각(착지 기준 ms).
 */
export function linkPost(ctx: SigCtx, S: number, pal0: Pal, opt: LinkOpt = {}): number {
  const { scene, slot } = ctx, pal = full(pal0);
  const fx = readEffects(ctx);
  const A = center(slot), W = slot.width;
  const kinds: Array<[string, 'buff' | 'debuff' | 'damage' | 'gone' | 'enter']> = [
    ...[...fx.buff].map((id) => [id, 'buff'] as [string, 'buff']), ...[...fx.granted].filter((id) => !fx.buff.has(id)).map((id) => [id, 'buff'] as [string, 'buff']),
    ...[...fx.debuff].map((id) => [id, 'debuff'] as [string, 'debuff']), ...[...fx.damage].filter((id) => !fx.debuff.has(id)).map((id) => [id, 'damage'] as [string, 'damage']),
    ...[...fx.gone].map((id) => [id, 'gone'] as [string, 'gone']), ...[...fx.entered].map((id) => [id, 'enter'] as [string, 'enter']),
  ];
  const seen = new Set<string>();
  // 손패에 있는 카드(판에 없음)는 손패 가운데 한 곳으로 모아 카드 한 장 크기로 다룬다
  const handAt = opt.offBoard === 'deck' ? ctx.deckBox() : ctx.handBox();
  const handSpot: Box | null = handAt ? { left: handAt.left + handAt.width / 2 - W / 2, top: handAt.top + handAt.height * .15, width: W, height: slot.height } : null;
  let handUsed = false;
  const hits = kinds.filter(([id]) => (seen.has(id) ? false : (seen.add(id), true))).map(([id, kind]) => {
    const onBoard = ctx.rectOf(id);
    if (onBoard) return { id, kind, box: onBoard };
    if (kind !== 'buff' || handUsed || !handSpot) return { id, kind, box: null };
    handUsed = true;
    return { id, kind, box: handSpot };
  }).filter((h): h is { id: string; kind: typeof h.kind; box: Box } => Boolean(h.box)).slice(0, 8);
  const champ = fx.champHeal > 0 ? ctx.championBox() : null, foeChamp = fx.champHit > 0 ? ctx.enemyChampionBox() : null;
  if (champ) hits.push({ id: '', kind: 'buff', box: { left: center(champ).x - W / 2, top: center(champ).y - slot.height / 2, width: W, height: slot.height } });
  if (foeChamp) hits.push({ id: '', kind: 'damage', box: { left: center(foeChamp).x - W / 2, top: center(foeChamp).y - slot.height / 2, width: W, height: slot.height } });
  const hand = fx.toHand > 0 ? ctx.handBox() : null;
  const gold = fx.gold > 0 ? ctx.goldBox() : null;
  const selfUp = fx.selfAttack > 0 || fx.selfHealth > 0;
  if (!hits.length && !hand && !gold && !selfUp) return onlyEntrance(ctx, S);
  const stage = scene.vfx('link', around([slot, ...hits.map((h) => h.box), hand, gold], W * 1.3));
  const GO = S + T(ctx, 200, 80), FLY = T(ctx, 420, 300);
  let HIT = GO + (hits.length || hand || gold ? FLY : 160);
  // 자기 몸에서 한 번 모였다가 출발
  // 자기 몸으로 기운이 확 빨려 들었다가 → 출발 순간 바람이 터짐
  scene.later(() => {
    stage.spawn({ sheet: pal.aura, x: A.x, y: A.y, size: W * 2.2, size1: W * .8, life: 220, alpha: .9, frame: 'life', fadeIn: .2, fadeOut: .5, ease: 'in' });
    radial(stage, scene.low ? 6 : 12, (a) => ({ sheet: pal.spark, x: A.x + Math.cos(a) * W * 1.1, y: A.y + Math.sin(a) * W * .9, size: rand(9, 13), vx: -Math.cos(a) * .45, vy: -Math.sin(a) * .38, stretch: 1.6, life: 220, alpha: 1, fadeIn: .1, fadeOut: .5 }));
  }, GO - 220);
  scene.later(() => { stage.spawn({ sheet: pal.air, x: A.x, y: A.y, size: W * 1.4, size1: W * 2.2, life: 360, alpha: .6, frame: 'life' }); stage.spawn({ sheet: pal.shock, x: A.x, y: A.y, size: W * .5, size1: W * 1.8, life: 260, alpha: .45, fadeIn: .01, fadeOut: .3 }); }, GO);
  const proj = opt.proj ?? pal.glow;
  hits.forEach((h, i) => {
    const B = center(h.box), arc = opt.arc ?? -Math.max(30, Math.abs(B.x - A.x) * .25), d = i * 26;
    scene.later(() => {
      const sz = W * Math.max(.5, (opt.projSize ?? .4) * 1.6);
      fly(stage, A, B, FLY - d, { sheet: proj, size: sz, size1: sz * .85, alpha: .95 }, arc);
      fly(stage, A, B, FLY - d, { sheet: pal.burst, size: sz * 1.3, size1: sz, alpha: .75, frame: 'life', vrot: .02 }, arc);
      fly(stage, A, B, FLY - d, { sheet: pal.spark, size: 18, stretch: 2, alpha: 1 }, arc);
      trail(scene, stage, A, B, FLY - d, pal.spark, scene.low ? 6 : 12, arc, 0, 12);
      trail(scene, stage, A, B, FLY - d, pal.glow, scene.low ? 3 : 6, arc, 0, W * .22);
    }, GO + d);
  });
  if (hand || gold) {
    const B = center((hand ?? gold)!), n = Math.min(5, Math.max(1, fx.toHand || fx.gold));
    for (let i = 0; i < n; i++) scene.later(() => fly(stage, A, B, FLY, { sheet: opt.handProj ?? pal.glow, size: W * .45, size1: W * .3, alpha: 1 }, -60 - i * 12), GO + i * 50);
    HIT = Math.max(HIT, GO + (n - 1) * 50 + FLY);
  }
  if (hits.length || hand || gold) scene.sound(VENDOR('fx-sfx/magic-launch.mp3'), 44, GO, 7);
  // 쾅
  scene.later(() => {
    stage.hitStop(60);
    for (const h of hits) {
      const B = center(h.box), V = h.box.width;
      stage.spawn({ sheet: pal.boom, x: B.x, y: B.y, size: V * 1.3, size1: V * 2.4, life: 560, alpha: .7, frame: 'life' });
      stage.spawn({ sheet: pal.burst, x: B.x, y: B.y, size: V * 1.5, size1: V * 2.1, life: 520, alpha: .8, frame: 'life' });
      stage.spawn({ sheet: pal.air, x: B.x, y: B.y, size: V * 1.6, size1: V * 2.5, life: 400, alpha: .55, frame: 'life' });
      stage.spawn({ sheet: pal.shock, x: B.x, y: B.y, size: V * .5, size1: V * 2.8, life: 360, alpha: .6, fadeIn: .01, fadeOut: .25 });
      stage.spawn({ sheet: pal.glow, x: B.x, y: B.y, size: V * .9, size1: V * 1.5, life: 380, alpha: .55, fadeIn: .01, fadeOut: .4 });
      stage.spawn({ sheet: pal.aura, x: B.x, y: B.y, size: V * 1.4, size1: V * 1.8, life: 800, delay: 60, alpha: .5, frame: 'life', fadeIn: .1, fadeOut: .6 });
      radial(stage, scene.low ? 8 : 14, (a) => ({ sheet: pal.spark, x: B.x, y: B.y, size: rand(10, 15), vx: Math.cos(a) * rand(.45, .8), vy: Math.sin(a) * rand(.45, .8) - .1, ay: .0008, drag: .003, stretch: 1.9, life: rand(420, 620), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      opt.onHit?.(stage, h.box, h.kind);
      if (h.id) punchCard(scene, cardNode(h.id), 0, .8);
    }
    if (!hits.length && selfUp) {
      stage.spawn({ sheet: pal.aura, x: A.x, y: A.y, size: W * 1.4, size1: W * 2.3, life: 640, alpha: .85, frame: 'life', fadeIn: .01, fadeOut: .5 });
      stage.spawn({ sheet: pal.boom, x: A.x, y: A.y, size: W * 1.3, size1: W * 2.4, life: 560, alpha: .85, frame: 'life' });
      stage.spawn({ sheet: pal.burst, x: A.x, y: A.y, size: W * 1.5, size1: W * 2.1, life: 520, alpha: .75, frame: 'life' });
      stage.spawn({ sheet: pal.shock, x: A.x, y: A.y, size: W * .6, size1: W * 3, life: 360, alpha: .6, fadeIn: .01, fadeOut: .2 });
      radial(stage, scene.low ? 10 : 18, (a) => ({ sheet: pal.spark, x: A.x, y: A.y, size: rand(10, 15), vx: Math.cos(a) * rand(.5, .85), vy: Math.sin(a) * rand(.5, .85), drag: .003, stretch: 1.9, life: rand(420, 620), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      punchCard(scene, cardNode(ctx.instanceId), 0, 1);
    }
    ctx.shake(hits.length ? 9 : 7, A.x, A.y, 0);
  }, HIT);
  // 흡수형: 대상에서 힘이 빠져나와 나에게 돌아옴(같은 '쾅'에 숫자가 바뀌고, 줄기는 그 여운)
  if (opt.returnFlow && selfUp) {
    for (const h of hits) {
      const B = center(h.box);
      for (let i = 0; i < (scene.low ? 3 : 6); i++) scene.later(() => fly(stage, B, A, 320, { sheet: opt.returnFlow!, size: W * rand(.3, .45), size1: W * .2, alpha: .95 }, rand(-50, 10)), HIT + 60 + i * 30);
    }
    scene.later(() => { stage.spawn({ sheet: pal.glow, x: A.x, y: A.y, size: W * 1, size1: W * 1.6, life: 360, alpha: .8, fadeIn: .01, fadeOut: .4 }); punchCard(scene, cardNode(ctx.instanceId), 0, .7); }, HIT + 400);
  }
  if (opt.stamp) for (const h of hits) popNumber(scene, center(h.box).x, h.box.top - 4, opt.stamp, HIT + 40, h.kind === 'debuff' || h.kind === 'damage' ? 'down' : 'gold');
  scene.sound(SFX('impact-heavy.wav'), 64, HIT, 8);
  scene.sound(hits.some((h) => h.kind === 'debuff' || h.kind === 'damage' || h.kind === 'gone') ? VENDOR('fx-sfx/fire-impact.mp3') : SYN('stat-up.mp3'), 54, HIT, 7);
  screenFlash(scene, HIT, pal.flash, .1, 90);
  scene.closeVfx(HIT + (opt.returnFlow ? 1700 : 1300));
  return HIT;
}

// ─────────────────────────────────────────── 카드 만들기 틀
type Legend = {
  sheets: SheetKey[];
  pal: Pal;
  tint: string; depth?: number;
  /** 떠 있을 때 카드 뒤 */
  hover: (u: Stage, h: P, W: number, box: Box, scene: Scene) => Array<() => void>;
  motion: keyof typeof MOTION;
  settle: [number, number];
  power: 1 | 2 | 3;
  /** 착지 ~ '쾅' 사이 상징 연출(카드가 나타나는 동안) */
  motif: (ctx: SigCtx, stage: Stage, g: Geo, S: number) => void;
  /** '쾅' 순간에 더할 것 */
  boom?: (ctx: SigCtx, stage: Stage, g: Geo) => void;
  link?: (ctx: SigCtx, S: number, pal: Pal) => number;
  stageMargin?: number;
  /** 등장이 아닌 때 효과(턴 종료·콤보 등): true = 공통 연결, 함수 = 직접 */
  trigger?: true | LinkOpt | ((ctx: SigCtx, pal: Pal) => number);
};
function make(L: Legend): Signature {
  const settle = (ctx: SigCtx) => T(ctx, L.settle[0], L.settle[1]);
  return {
    pre: (ctx) => hoverAura(ctx, L.tint, L.depth ?? .64, (u, h, W, box) => {
      const p = full(L.pal);
      u.spawn({ sheet: p.aura, x: h.x, y: h.y, size: W * 1.7, size1: W * 1.9, life: 6000, alpha: .85, fadeIn: .03, fadeOut: .97, frame: 'life', vrot: .0004, ease: 'linear' });
      u.spawn({ sheet: p.glow, x: h.x, y: h.y, size: W * 1.6, size1: W * 1.8, life: 6000, alpha: .35, fadeIn: .05, fadeOut: .97, ease: 'linear' });
      return [...L.hover(u, h, W, box, ctx.scene), u.emit(ctx.scene.low ? 140 : 70, () => { const a = rand(0, Math.PI * 2), r = W * rand(.7, 1); u.spawn({ sheet: p.spark, x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r * 1.2, size: rand(9, 13), vx: -Math.cos(a) * .1, vy: -Math.sin(a) * .1 - .05, stretch: 1.5, life: rand(500, 800), alpha: 1, fadeIn: .1, fadeOut: .5 }); })];
    }),
    land: (ctx) => {
      const { scene, slot } = ctx;
      stopEmit(scene);
      const S = settle(ctx), g = geoOf(slot);
      const top = L.motion === 'drop' ? Math.max(0, slot.top - g.H * 2.6) : slot.top - g.H * (L.stageMargin ?? 1.2);
      const m = g.W * 2;
      const stage = scene.vfx('land', { left: slot.left - m, top, width: g.W + m * 2, height: slot.top + g.H * 1.8 - top });
      const card = summonCard(ctx, MOTION[L.motion](g, S, ctx), S);
      L.motif(ctx, stage, g, S);
      settleImpact(ctx, stage, g, L.pal, S, L.power, card);
      if (L.boom) scene.later(() => L.boom!(ctx, stage, g), S);
    },
    post: (ctx) => {
      const S = settled(ctx, settle);
      return L.link ? L.link(ctx, S, L.pal) : linkPost(ctx, S, L.pal);
    },
    ...(L.trigger ? { trigger: (ctx: SigCtx) => (typeof L.trigger === 'function' ? L.trigger(ctx, L.pal) : linkPost(ctx, 0, L.pal, L.trigger === true ? {} : L.trigger)) } : {}),
  };
}

// 자주 쓰는 떠 있을 때 기운
const hoverSparks = (sheet: SheetKey, every = 110) => (u: Stage, h: P, W: number, box: Box, scene: Scene) => [
  u.emit(scene.low ? every * 2 : every, () => u.spawn({ sheet, x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.5, 1), size: rand(8, 12), vy: -rand(.08, .16), vx: rand(-.03, .03), life: rand(600, 900), alpha: .9, fadeIn: .1, fadeOut: .5, stretch: 1.3 })),
];
const hoverSmoke = (smoke: SheetKey, spark: SheetKey) => (u: Stage, h: P, W: number, box: Box, scene: Scene) => [
  u.emit(scene.low ? 240 : 140, () => u.spawn({ sheet: smoke, x: h.x + rand(-.5, .5) * W, y: box.top + box.height * rand(.7, 1), size: W * rand(.5, .7), size1: W * rand(1, 1.3), vy: -rand(.04, .07), rot: rand(0, 6.28), life: rand(900, 1200), alpha: .6, fadeIn: .15, fadeOut: .5, ease: 'linear' })),
  ...hoverSparks(spark, 140)(u, h, W, box, scene),
];
/** 달(부드러운 빛 원반)이 칸 뒤로 떠오름 */
function moonRise(stage: Stage, g: Geo, S: number, bright = .7) {
  const y = g.slot.top - g.H * .3, vy = -g.H * .2 / (S + 700);
  stage.spawn({ sheet: 'glow-pale', x: g.c.x, y, size: g.W * 2.2, size1: g.W * 2.6, vy, life: S + 900, alpha: bright * .35, fadeIn: .3, fadeOut: .7, ease: 'linear' });
  stage.spawn({ sheet: 'moon-pale', x: g.c.x, y, size: g.W * 1.05, size1: g.W * 1.15, vy, life: S + 900, alpha: bright, fadeIn: .3, fadeOut: .7, ease: 'linear' });
}
/** 발톱 세 줄(clockHand 그림을 비스듬히 세 번) */
export function claws(scene: Scene, stage: Stage, b: Box, sheet: SheetKey, at0: number, dir = 1) {
  const c = center(b), L = Math.hypot(b.width, b.height) * .95;
  for (let i = 0; i < 3; i++) {
    scene.later(() => stage.spawn({ sheet, x: c.x + (i - 1) * b.width * .22, y: c.y + (i - 1) * b.height * .04, size: L, sy: 1.3, rot: dir * -.95, life: 300, alpha: 1, fadeIn: .02, fadeOut: .5 }), at0 + i * 45);
  }
  scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 58, at0, 6);
  scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 52, at0 + 90, 6, 1.1);
}
/** 고리 울림(포효·함성) */
export function roarRings(scene: Scene, stage: Stage, p: P, W: number, at0: number, n = 3, sheet: SheetKey = 'ring-pale') {
  for (let i = 0; i < n; i++) scene.later(() => stage.spawn({ sheet, x: p.x, y: p.y, size: W * (1.2 + i * .3), size1: W * (2.6 + i * .5), life: 560, alpha: .26 - i * .06, frame: 'life' }), at0 + i * 110);
  scene.sound(SFX('summon-bass-champion.wav'), 60, at0, 7);
}
/** 마법진(바닥에 납작하게 돌며 나타남) */
export function circle(stage: Stage, g: Geo, sheet: SheetKey, S: number, size = 1.9) {
  stage.spawn({ sheet, x: g.c.x, y: g.base, size: g.W * .4, size1: g.W * size, flat: .34, vrot: .0025, life: S + 500, alpha: .9, fadeIn: .25, fadeOut: .75, ease: 'out' });
}

// ═══════════════════════════════════════════ 카드별
const L: Record<string, Legend> = {};

// 9. 하녀 판도라 — 보름달 아래 우아한 등장(핀폴 변신 예고: 달이 반쯤 비침)
L['하녀 판도라'] = {
  sheets: ['glow-pale', 'moon-pale', 'smoke-violet', 'feather-pale', 'ring-pale', 'shock-pale', 'spark-gold', 'dust-ring'],
  pal: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-violet', shock: 'shock-pale' },
  tint: '8,6,14', hover: hoverSmoke('smoke-violet', 'spark-gold'), motion: 'float', settle: [860, 420], power: 1,
  motif: (ctx, stage, g, S) => {
    moonRise(stage, g, S, .55);
    for (let i = 0; i < (ctx.scene.low ? 3 : 6); i++) stage.spawn({ sheet: 'smoke-violet', x: g.c.x + (i % 2 ? 1 : -1) * g.W * rand(.9, 1.3), y: g.slot.top + g.H * rand(-.1, .4), size: g.W * rand(.8, 1), size1: g.W * 1.3, vx: (i % 2 ? -1 : 1) * .05, rot: rand(0, 6.28), life: S + 600, alpha: .55, fadeIn: .2, fadeOut: .5, ease: 'linear' });
    keepEmit(ctx.scene, stage.emit(ctx.scene.low ? 140 : 70, () => stage.spawn({ sheet: 'feather-pale', frame: Math.floor(rand(0, 4)), x: g.c.x + rand(-.8, .8) * g.W, y: g.slot.top - g.H * rand(.1, .4), size: g.W * rand(.12, .18), vx: rand(-.04, .04), vy: rand(.05, .1), vrot: rand(-.004, .004), rot: rand(0, 6.28), life: 1100, alpha: .9, fadeIn: .15, fadeOut: .5, ease: 'linear' }), S));
    ctx.scene.sound(SYN('dodge-whoosh.mp3'), 30, 0, 6, .7);
  },
  boom: (_ctx, stage, g) => stage.spawn({ sheet: 'ring-pale', x: g.c.x, y: g.base, size: g.W * 1.2, size1: g.W * 2.4, sy: .34, life: 520, alpha: .5, frame: 'life' }),
};

// 10. 늑대인간 판도라 — 보름달 + 낮게 웅크렸다 도약, 발톱 자국과 하울링
L['늑대인간 판도라'] = {
  sheets: ['glow-pale', 'moon-pale', 'claw-ember', 'ring-pale', 'shock-pale', 'smoke-char', 'spark-gold', 'dust-ring', 'shards-obsidian'],
  pal: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', flash: '230,226,210' },
  tint: '6,6,10', depth: .66, hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'stomp', settle: [820, 420], power: 3,
  motif: (ctx, stage, g, S) => {
    moonRise(stage, g, S, .62);
    claws(ctx.scene, stage, { left: g.slot.left - g.W * .2, top: g.slot.top, width: g.W * 1.4, height: g.H }, 'claw-ember', S - 120, ctx.mine ? 1 : -1);
  },
  boom: (ctx, stage, g) => {
    roarRings(ctx.scene, stage, { x: g.c.x, y: g.slot.top + g.H * .3 }, g.W, 80, 3);
    radial(stage, ctx.scene.low ? 3 : 6, (a) => ({ sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: g.c.x, y: g.base - 6, size: g.W * rand(.1, .16), vx: Math.cos(a) * .4, vy: -Math.abs(Math.sin(a)) * .4 - .25, ay: .0022, vrot: .015, life: 640, alpha: 1, fadeIn: .01, fadeOut: .7, ease: 'linear' }));
  },
};

// 11. 떼껄룩 — 옆에서 덮쳐 들며 발톱 → 고른 상대를 세 줄로 할퀴어 공격력 1·기절, 빠진 힘이 체력으로 돌아옴
L['떼껄룩'] = {
  sheets: ['claw-ember', 'glow-ember', 'spark-ember', 'shock-gold', 'smoke-char', 'dust-ring', 'star-gold', 'boom-ember'],
  pal: { glow: 'glow-ember', spark: 'spark-ember', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,190,120' },
  tint: '16,8,2', hover: hoverSmoke('smoke-char', 'spark-ember'), motion: 'pounce', settle: [700, 380], power: 2,
  motif: (ctx, stage, g, S) => {
    const dir = ctx.mine ? 1 : -1;
    keepEmit(ctx.scene, stage.emit(ctx.scene.low ? 60 : 30, () => stage.spawn({ sheet: 'smoke-char', x: g.c.x + dir * g.W * rand(.4, 1.6), y: g.base - rand(0, g.H * .4), size: g.W * rand(.4, .6), size1: g.W, vx: dir * .03, rot: rand(0, 6.28), life: 600, alpha: .4, fadeIn: .1, fadeOut: .5, ease: 'linear' }), S));
    claws(ctx.scene, stage, g.slot, 'claw-ember', S - 40, -dir);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, {
    proj: 'glow-ember', projSize: .4,
    onHit: (stage, b) => {
      claws(ctx.scene, stage, b, 'claw-ember', -150);
      for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'star-gold', x: center(b).x + Math.cos(i * 2.1) * b.width * .3, y: b.top + b.height * .1, size: b.width * .18, vx: -Math.sin(i * 2.1) * .12, vy: Math.cos(i * 2.1) * .04, vrot: .02, life: 900, alpha: 1, fadeIn: .1, fadeOut: .6 });
    },
    returnFlow: 'glow-ember',
  }),
};

// 12. 떼껄룩(에스페란사) — 네온 발톱
L['떼껄룩(에스페란사)'] = {
  sheets: ['claw-neon', 'glow-neon', 'glow-cyan', 'spark-neon', 'shock-steel', 'smoke-violet', 'dust-ring'],
  pal: { glow: 'glow-neon', spark: 'spark-neon', smoke: 'smoke-violet', shock: 'shock-steel', flash: '255,170,230' },
  tint: '12,2,14', hover: (u, h, W, box, scene) => [
    u.emit(scene.low ? 200 : 110, () => u.spawn({ sheet: Math.random() < .5 ? 'glow-neon' : 'glow-cyan', x: h.x + rand(-.6, .6) * W, y: box.top + box.height * rand(.2, 1), size: W * rand(.12, .2), vy: -rand(.04, .1), life: rand(500, 800), alpha: .9, fadeIn: .2, fadeOut: .5 })),
  ], motion: 'pounce', settle: [700, 380], power: 2,
  motif: (ctx, stage, g, S) => {
    const dir = ctx.mine ? 1 : -1;
    keepEmit(ctx.scene, stage.emit(ctx.scene.low ? 50 : 25, () => stage.spawn({ sheet: Math.random() < .5 ? 'glow-neon' : 'glow-cyan', x: g.c.x + dir * g.W * rand(.3, 1.6), y: g.slot.top + g.H * rand(.1, .9), size: g.W * rand(.1, .18), vx: dir * .05, life: 400, alpha: .9, fadeIn: .1, fadeOut: .5 }), S));
    claws(ctx.scene, stage, g.slot, 'claw-neon', S - 40, -dir);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { proj: 'glow-cyan', projSize: .4, onHit: (stage, b) => claws(ctx.scene, stage, b, 'claw-neon', -150), returnFlow: 'glow-neon' }),
};

// 13. RM우디르 — 화면 앞에서 덮쳐 내려찍기 + 포효 → 두 번째 포효에 공격력·체력 두 배
L['RM우디르'] = {
  sheets: ['ring-pale', 'shock-pale', 'aura-gold', 'radial-gold', 'rubble', 'smoke-char', 'spark-gold', 'dust-ring', 'glow-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', aura: 'aura-gold', flash: '255,236,200' },
  tint: '10,8,4', depth: .64, hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'stomp', settle: [760, 400], power: 3,
  motif: (ctx, stage, g, S) => { stage.spawn({ sheet: 'glow-gold', x: g.c.x, y: g.base, size: g.W, size1: g.W * 2.2, sy: .34, life: S + 200, alpha: .5, fadeIn: .5, fadeOut: .8, ease: 'in' }); ctx.scene.sound(SYN('tension-drums.wav'), 30, 0, 6); },
  boom: (ctx, stage, g) => {
    stage.spawn({ sheet: 'rubble', x: g.c.x, y: g.base - g.H * .15, size: g.W * 1.4, size1: g.W * 1.8, life: 600, alpha: 1, frame: 'life' });
    for (let i = 0; i < (ctx.scene.low ? 4 : 7); i++) groundCrack(stage, g.c.x, g.base, rand(0, Math.PI * 2), g.W * rand(.8, 1.3), 700, .5, 0, .7);
    roarRings(ctx.scene, stage, { x: g.c.x, y: g.slot.top + g.H * .3 }, g.W, 60, 2);
  },
  link: (ctx, S, pal) => {
    const fx = readEffects(ctx);
    if (fx.selfAttack <= 0 && fx.selfHealth <= 0) return onlyEntrance(ctx, S);
    const { scene, slot } = ctx, A = center(slot), W = slot.width;
    const stage = scene.vfx('link', around([slot], W * 1.4));
    const HIT = S + T(ctx, 380, 160);
    // 숨을 크게 들이쉬듯 기운이 모였다가 → 포효 '쾅' = 두 배
    scene.later(() => stage.spawn({ sheet: 'aura-gold', x: A.x, y: A.y, size: W * 1.9, size1: W * .8, life: HIT - S - 40, alpha: .6, frame: 'life', ease: 'in' }), S + 40);
    scene.later(() => {
      stage.hitStop(60);
      stage.spawn({ sheet: 'radial-gold', x: A.x, y: A.y, size: W * 1.2, size1: W * 2.6, life: 380, alpha: .7, fadeIn: .01, fadeOut: .4 });
      burstAt(stage, pal, A, W, 1.2, scene.low);
      stage.spawn({ sheet: 'aura-gold', x: A.x, y: A.y, size: W * 1.3, size1: W * 2.1, life: 520, alpha: .5, frame: 'life' });
      roarRings(scene, stage, A, W, 0, 3);
      ctx.shake(9, A.x, A.y, 0);
    }, HIT);
    popNumber(scene, A.x, slot.top - 4, '×2', HIT + 30, 'gold');
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1.3);
    scene.sound(SFX('impact-very-heavy.wav'), 70, HIT, 8);
    scene.sound(SYN('stat-up.mp3'), 50, HIT + 60, 7);
    scene.closeVfx(HIT + 1300);
    return HIT;
  },
};

// 14. 디 오리진 — 사방에서 기계 부품이 날아와 조립되며 등장 → 묘지에서 부품이 날아와 붙을 때마다 공격력 +1
L['디 오리진'] = {
  sheets: ['shards-obsidian', 'spark-steel', 'ring-steel', 'shock-steel', 'glow-cyan', 'smoke-steel', 'dust-ring', 'thunder-steel'],
  pal: { glow: 'glow-cyan', spark: 'spark-steel', smoke: 'smoke-steel', shock: 'shock-steel', flash: '200,236,244' },
  tint: '2,8,10', hover: hoverSparks('spark-steel', 90), motion: 'fade', settle: [820, 400], power: 2,
  motif: (ctx, stage, g, S) => {
    const n = ctx.scene.low ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), r = g.W * rand(1.2, 1.8), P0 = { x: g.c.x + Math.cos(a) * r, y: g.c.y + Math.sin(a) * r * .7 };
      const ms = S * rand(.5, .8), d = rand(0, S - ms - 40);
      ctx.scene.later(() => { fly(stage, P0, { x: g.c.x + rand(-.3, .3) * g.W, y: g.c.y + rand(-.35, .35) * g.H }, ms, { sheet: 'shards-obsidian', frame: i % 4, size: g.W * rand(.14, .22), vrot: rand(-.02, .02), rot: rand(0, 6.28), alpha: 1, fadeOut: .9 }, rand(-30, 30)); }, d);
      ctx.scene.later(() => stage.spawn({ sheet: 'spark-steel', x: g.c.x + rand(-.4, .4) * g.W, y: g.c.y + rand(-.4, .4) * g.H, size: 12, vx: rand(-.2, .2), vy: rand(-.2, .1), ay: .001, stretch: 1.5, life: 300, alpha: 1, fadeIn: .01, fadeOut: .5 }), d + ms);
    }
    for (const side of [-1, 1]) ctx.scene.later(() => stage.spawn({ sheet: 'thunder-steel', x: g.c.x + side * g.W * .56, y: g.c.y, size: g.W * .3, sy: g.H / (g.W * .3 * 8) * 1.1, life: 140, alpha: .9, fadeIn: .01, fadeOut: .4 }), S - 60);
    ctx.scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 46, S * .4, 6);
    ctx.scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 46, S - 120, 6);
  },
  boom: (ctx, stage, g) => stage.spawn({ sheet: 'ring-steel', x: g.c.x, y: g.c.y, size: g.W * 1.4, size1: g.W * 2.6, life: 520, alpha: .8, frame: 'life' }),
  link: (ctx, S, pal) => {
    const fx = readEffects(ctx), grave = ctx.graveBox();
    if (fx.selfAttack <= 0 || !grave) return linkPost(ctx, S, pal);
    const { scene, slot } = ctx, A = center(slot), W = slot.width, G = center(grave);
    const n = Math.min(6, fx.selfAttack), step = T(ctx, 170, 100), FLY = T(ctx, 380, 280), start = S + T(ctx, 140, 60);
    const stage = scene.vfx('link', around([slot, grave], W * .8));
    for (let i = 0; i < n; i++) {
      scene.later(() => {
        fly(stage, G, A, FLY, { sheet: 'shards-obsidian', frame: i % 4, size: W * .24, vrot: .02, alpha: 1 }, -60);
        fly(stage, G, A, FLY, { sheet: 'spark-steel', size: 14, stretch: 1.6, alpha: 1 }, -60);
        scene.later(() => { burstAt(stage, pal, A, W, .6, true); popNumber(scene, A.x + rand(-8, 8), slot.top + slot.height * .2, '+1', 0, 'gold'); }, FLY);
      }, start + i * step);
      scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 40, start + i * step + FLY, 6, 1 + i * .05);
    }
    const HIT = start + (n - 1) * step + FLY + 30;
    scene.later(() => { stage.spawn({ sheet: 'ring-steel', x: A.x, y: A.y, size: W * 1.2, size1: W * 2.2, life: 480, alpha: .8, frame: 'life' }); burstAt(stage, pal, A, W, 1.2, scene.low); ctx.shake(9, A.x, A.y, 0); }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1);
    scene.sound(SYN('stat-up.mp3'), 48, HIT, 7);
    scene.closeVfx(HIT + 1200);
    return HIT;
  },
};

// 15. 로지양 — 카드가 빙그르 뒤집혀 등장 → 손패가 회오리로 덱에 빨려 들고 새 카드가 쏟아짐
L['로지양'] = {
  sheets: ['radial-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'aura-gold', 'dust-ring', 'star-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', aura: 'aura-gold', flash: '255,236,190' },
  tint: '10,8,2', hover: hoverSparks('spark-gold', 90), motion: 'flip', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => {
    stage.spawn({ sheet: 'aura-gold', x: g.c.x, y: g.c.y, size: g.W * 1.2, size1: g.W * 2, life: S + 300, alpha: .7, frame: 'life', vrot: .003, fadeIn: .2, fadeOut: .6 });
    for (let i = 0; i < (ctx.scene.low ? 6 : 12); i++) {
      const a = (i / 12) * Math.PI * 2, r = g.W * 1.1;
      stage.spawn({ sheet: 'star-gold', x: g.c.x + Math.cos(a) * r, y: g.c.y + Math.sin(a) * r * .5, size: g.W * .2, vx: -Math.sin(a) * .25 - Math.cos(a) * .12, vy: (Math.cos(a) * .25 - Math.sin(a) * .12) * .5, vrot: .02, life: S * .8, delay: i * 18, alpha: 1, fadeIn: .1, fadeOut: .4, ease: 'linear' });
    }
    ctx.scene.sound(SYN('dodge-whoosh.mp3'), 40, S * .3, 6, 1.2);
  },
  link: (ctx, S, pal) => {
    const fx = readEffects(ctx), hand = ctx.handBox(), deck = ctx.deckBox();
    if (!hand || !deck || (!fx.toHand && !fx.buff.size)) return linkPost(ctx, S, pal);
    const { scene, slot } = ctx, W = slot.width, Hc = center(hand), D = center(deck);
    const stage = scene.vfx('link', around([slot, hand, deck], W));
    const OUT = S + T(ctx, 140, 60), FLY = T(ctx, 360, 260), n = scene.low ? 4 : 7;
    // 손패 → 덱 회오리
    for (let i = 0; i < n; i++) scene.later(() => {
      const P0 = { x: hand.left + hand.width * (i + .5) / n, y: Hc.y };
      fly(stage, P0, D, FLY, { sheet: 'glow-gold', size: W * .4, size1: W * .2, vrot: .03, alpha: 1 }, -80 - i * 10);
      fly(stage, P0, D, FLY, { sheet: 'spark-gold', size: 13, stretch: 1.5, alpha: 1 }, -80 - i * 10);
    }, OUT + i * 30);
    scene.later(() => stage.spawn({ sheet: 'aura-gold', x: D.x, y: D.y, size: deck.width * 1.6, size1: deck.width * 2.4, life: 420, alpha: .55, frame: 'life' }), OUT + FLY);
    // 덱 → 손패(새 카드가 쏟아짐) = 효과
    const IN = OUT + FLY + T(ctx, 120, 60);
    for (let i = 0; i < n; i++) scene.later(() => {
      const P1 = { x: hand.left + hand.width * (i + .5) / n, y: Hc.y };
      fly(stage, D, P1, FLY, { sheet: 'star-gold', size: W * .26, vrot: .03, alpha: 1 }, -90);
    }, IN + i * 30);
    const HIT = IN + FLY + (n - 1) * 30;
    scene.later(() => { stage.spawn({ sheet: 'radial-gold', x: Hc.x, y: Hc.y, size: hand.width * .4, size1: hand.width * .8, life: 360, alpha: .6, fadeIn: .01, fadeOut: .4 }); burstAt(stage, pal, Hc, W, 1, scene.low); }, HIT);
    scene.sound(SFX('card-draw.wav'), 54, OUT, 7);
    scene.sound(SFX('card-draw.wav'), 54, IN, 7, 1.1);
    scene.closeVfx(HIT + 1000);
    return HIT;
  },
};

// 16. 리온 — 세로로 내리긋는 금빛 검선이 칸을 가르고, 그 틈이 좌우로 열리며 리온이 드러남
L['리온'] = {
  sheets: ['pillar-gold', 'radial-gold', 'spark-gold', 'shock-gold', 'glow-gold', 'dust-ring', 'aura-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', aura: 'aura-gold', flash: '255,240,210' },
  tint: '10,8,2', hover: hoverSparks('spark-gold', 100), motion: 'slash', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => {
    const cut = S * .42;
    ctx.scene.later(() => {
      stage.spawn({ sheet: 'pillar-gold', x: g.c.x, y: g.c.y - g.H * .9, size: g.W * .45, sy: g.H * 2.4 / (g.W * .45 * 4), vy: g.H * .9 / 160, life: 220, alpha: 1, fadeIn: .05, fadeOut: .4 });
      radial(stage, ctx.scene.low ? 6 : 12, (a) => ({ sheet: 'spark-gold', x: g.c.x, y: g.c.y + rand(-.4, .4) * g.H, size: rand(9, 13), vx: Math.cos(a) * .5, vy: Math.sin(a) * .3, drag: .004, stretch: 1.8, life: 380, alpha: 1, fadeIn: .01, fadeOut: .5 }));
    }, cut);
    ctx.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 62, cut, 7, .8);
    ctx.scene.later(() => stage.spawn({ sheet: 'radial-gold', x: g.c.x, y: g.slot.top + g.H * .2, size: g.W * .5, size1: g.W * 1.6, life: 360, alpha: .8, fadeIn: .05, fadeOut: .5 }), S - 60);
  },
};

// 17. 도적왕 브리간다 — 금화가 '촤르르' 터져 오르며 튀어나옴 → (수배 수만큼) 금화가 골드 칸으로
L['도적왕 브리간다'] = {
  sheets: ['star-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'foam-gold', 'dust-ring', 'smoke-char'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,230,170' },
  tint: '10,7,2', hover: hoverSparks('spark-gold', 80), motion: 'pop', settle: [700, 380], power: 2,
  motif: (ctx, stage, g, S) => {
    const t = S * .3;
    ctx.scene.later(() => {
      stage.spawn({ sheet: 'foam-gold', frame: 0, x: g.c.x, y: g.base - g.H * .2, size: g.W * 1.6, life: 420, alpha: .8, fadeIn: .02, fadeOut: .6 });
      for (let i = 0; i < (ctx.scene.low ? 10 : 22); i++) {
        const a = -Math.PI / 2 + rand(-1, 1), sp = rand(.35, .8);
        stage.spawn({ sheet: 'star-gold', x: g.c.x, y: g.base - g.H * .3, size: g.W * rand(.14, .22), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: .0022, vrot: rand(-.03, .03), life: rand(800, 1100), alpha: 1, fadeIn: .02, fadeOut: .8, ease: 'linear' });
      }
    }, t);
    ctx.scene.sound(VENDOR('kenney/rpg/handle_coins.ogg'), 64, t, 7);
    ctx.scene.sound(SYN('coin-tick.mp3'), 44, t + 200, 6);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { handProj: 'star-gold' }),
};

// 18. 무지개 구슬마스터 — 바닥 금빛 마법진 위로 솟아오름 → 종류마다 다른 색 구슬이 날아와 박힐 때마다 +2/+2
L['무지개 구슬마스터'] = {
  sheets: ['circle-gold', 'spark-rainbow', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring', 'glow-neon', 'glow-cyan', 'glow-green', 'glow-ember', 'glow-mint', 'glow-pale'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,240,210' },
  tint: '8,6,8', hover: (u, h, W, box, scene) => [u.emit(scene.low ? 120 : 60, () => u.spawn({ sheet: 'spark-rainbow', frame: Math.floor(rand(0, 6)), x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.4, 1), size: rand(10, 14), vy: -rand(.06, .12), life: rand(600, 900), alpha: 1, fadeIn: .1, fadeOut: .5 }))],
  motion: 'rise', settle: [880, 420], power: 2,
  motif: (ctx, stage, g, S) => {
    circle(stage, g, 'circle-gold', S);
    const cols: SheetKey[] = ['glow-ember', 'glow-gold', 'glow-green', 'glow-cyan', 'glow-neon', 'glow-mint'];
    cols.forEach((sheet, i) => {
      const a = (i / 6) * Math.PI * 2;
      stage.spawn({ sheet, x: g.c.x + Math.cos(a) * g.W * .8, y: g.base - g.H * .15 + Math.sin(a) * g.W * .25, size: g.W * .3, vx: -Math.sin(a) * .18, vy: Math.cos(a) * .06 - .05, life: S, alpha: 1, fadeIn: .2, fadeOut: .7, ease: 'linear' });
    });
  },
  link: (ctx, S, pal) => {
    const fx = readEffects(ctx);
    if (fx.selfAttack <= 0) return onlyEntrance(ctx, S);
    const { scene, slot } = ctx, A = center(slot), W = slot.width;
    const n = Math.min(6, Math.round(fx.selfAttack / 2)), step = T(ctx, 200, 110), FLY = T(ctx, 340, 240), start = S + T(ctx, 140, 60);
    const stage = scene.vfx('link', around([slot], W * 1.8));
    const cols: SheetKey[] = ['glow-ember', 'glow-gold', 'glow-green', 'glow-cyan', 'glow-neon', 'glow-mint'];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * .6, P0 = { x: A.x + Math.cos(a) * W * 1.5, y: A.y + Math.sin(a) * W * 1.2 };
      scene.later(() => {
        fly(stage, P0, A, FLY, { sheet: cols[i % 6], size: W * .65, size1: W * .45, alpha: 1 }, -20);
        trail(scene, stage, P0, A, FLY, 'spark-rainbow' as SheetKey, 8, -20, 0, 13);
        fly(stage, P0, A, FLY, { sheet: 'spark-rainbow', frame: i % 6, size: 16, stretch: 1.6, alpha: 1 }, -20);
        scene.later(() => { stage.spawn({ sheet: cols[i % 6], x: A.x, y: A.y, size: W * .8, size1: W * 1.2, life: 300, alpha: .45, fadeIn: .01, fadeOut: .4 }); burstAt(stage, { ...pal, glow: cols[i % 6] }, A, W, .6, true); popNumber(scene, A.x + rand(-8, 8), slot.top + slot.height * .2, '+2', 0, 'gold'); }, FLY);
      }, start + i * step);
      scene.sound(SYN('coin-tick.mp3'), 44, start + i * step + FLY, 6, 1 + i * .06);
    }
    const HIT = start + (n - 1) * step + FLY + 30;
    scene.later(() => { stage.spawn({ sheet: 'circle-gold', x: A.x, y: A.y, size: W * 1.2, size1: W * 2, life: 600, alpha: .8, fadeIn: .01, fadeOut: .5, vrot: .004 }); burstAt(stage, pal, A, W, 1.3, scene.low); ctx.shake(10, A.x, A.y, 0); }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1);
    scene.sound(SYN('stat-up.mp3'), 50, HIT, 7);
    scene.closeVfx(HIT + 1300);
    return HIT;
  },
};

// 19. 소버린 — '탕!' 총구 섬광과 화약 연기, 연기 속에서 걸어 나옴
L['소버린'] = {
  sheets: ['flash-white', 'radial-gold', 'smoke-char', 'spark-gold', 'shock-pale', 'dust-ring', 'glow-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', flash: '255,240,210' },
  tint: '8,6,4', hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'fade', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => {
    const shot = 60;
    ctx.scene.later(() => {
      const mx = g.c.x + (ctx.mine ? 1 : -1) * g.W * .3, my = g.slot.top + g.H * .35;
      stage.spawn({ sheet: 'flash-white', x: mx, y: my, size: g.W * .6, size1: g.W * 1.2, life: 90, alpha: .9, fadeIn: .01, fadeOut: .2 });
      stage.spawn({ sheet: 'radial-gold', x: mx, y: my, size: g.W * .4, size1: g.W * 1.3, life: 140, alpha: 1, fadeIn: .01, fadeOut: .3 });
      for (let i = 0; i < (ctx.scene.low ? 5 : 9); i++) stage.spawn({ sheet: 'smoke-char', x: g.c.x + rand(-.5, .5) * g.W, y: g.c.y + rand(-.3, .4) * g.H, size: g.W * rand(.7, 1), size1: g.W * rand(1.3, 1.7), vx: rand(-.03, .03), vy: -rand(.01, .04), rot: rand(0, 6.28), life: S + 400, delay: i * 15, alpha: .75, fadeIn: .05, fadeOut: .5, ease: 'linear' });
    }, shot);
    ctx.scene.sound(SFX('combat-hit-6-9.wav'), 70, shot, 8);
    ctx.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 40, shot, 6, 1.4);
  },
};

// 20. 위마리 — 금빛 술 거품이 '촥' 튀며 건배하듯 통통 튀어나옴
L['위마리'] = {
  sheets: ['foam-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring', 'glow-mint'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,236,190' },
  tint: '8,6,2', hover: (u, h, W, box, scene) => [u.emit(scene.low ? 160 : 80, () => u.spawn({ sheet: 'glow-gold', x: h.x + rand(-.5, .5) * W, y: box.top + box.height * rand(.6, 1), size: W * rand(.06, .12), vy: -rand(.06, .12), vx: rand(-.02, .02), life: rand(700, 1000), alpha: .9, fadeIn: .2, fadeOut: .5 }))],
  motion: 'pop', settle: [700, 380], power: 1,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => {
      for (let i = 0; i < 4; i++) stage.spawn({ sheet: 'foam-gold', frame: i, x: g.c.x + (i - 1.5) * g.W * .3, y: g.base - g.H * rand(.2, .4), size: g.W * rand(.9, 1.2), rot: rand(-.4, .4), life: 520, delay: i * 30, alpha: .8, fadeIn: .02, fadeOut: .6 });
      for (let i = 0; i < (ctx.scene.low ? 8 : 16); i++) stage.spawn({ sheet: 'glow-gold', x: g.c.x + rand(-.5, .5) * g.W, y: g.base - g.H * .2, size: g.W * rand(.06, .12), vy: -rand(.1, .25), vx: rand(-.08, .08), ay: .0002, life: rand(700, 1000), alpha: 1, fadeIn: .05, fadeOut: .6 });
    }, S * .35);
    ctx.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 44, S * .35, 6);
  },
};

// 21. 조킹루이지 — 트럼프처럼 빙그르 뒤집혀 등장 → 양옆으로 카드 두 장을 던지면 그 칸에 '디 어쏘리티'가 튀어나옴
L['조킹루이지'] = {
  sheets: ['circle-violet', 'glow-neon', 'spark-rainbow', 'burst-violet', 'shock-violet', 'dust-ring', 'spark-gold'],
  pal: { glow: 'glow-neon', spark: 'spark-gold', smoke: 'smoke-violet', shock: 'shock-violet', burst: 'burst-violet', flash: '230,200,255' },
  tint: '10,4,14', hover: (u, h, W, box, scene) => [u.emit(scene.low ? 140 : 70, () => u.spawn({ sheet: 'spark-rainbow', frame: Math.floor(rand(0, 6)), x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.4, 1), size: rand(10, 14), vy: -rand(.06, .12), life: rand(600, 900), alpha: 1, fadeIn: .1, fadeOut: .5 }))],
  motion: 'flip', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => { circle(stage, g, 'circle-violet', S, 1.7); ctx.scene.sound(SYN('dodge-whoosh.mp3'), 40, S * .3, 6, 1.3); },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { proj: 'glow-neon', projSize: .22, arc: -70 }),
};

// 22. 조킹루이지(로마니 마피아) — 먹빛 연기 속에서 지팡이로 바닥을 '탁', 무적의 막이 한 번 번쩍
L['조킹루이지(로마니 마피아)'] = {
  sheets: ['smoke-ink', 'smoke-char', 'ring-pale', 'shock-gold', 'spark-gold', 'dust-ring', 'glow-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-ink', shock: 'shock-gold', flash: '255,236,200' },
  tint: '4,3,2', depth: .66, hover: hoverSmoke('smoke-ink', 'spark-gold'), motion: 'fade', settle: [760, 400], power: 1,
  motif: (ctx, stage, g, S) => {
    for (let i = 0; i < (ctx.scene.low ? 6 : 10); i++) {
      const side = i % 2 ? 1 : -1, d = g.W * rand(.9, 1.4);
      stage.spawn({ sheet: i % 3 ? 'smoke-ink' : 'smoke-char', x: g.c.x + side * d, y: g.slot.top + g.H * rand(.1, 1), size: g.W * rand(.8, 1), size1: g.W * 1.5, vx: -side * d / (S * .6), drag: .002, rot: rand(0, 6.28), life: S + 300, delay: i * 14, alpha: i % 3 ? 1 : .55, fadeIn: .1, fadeOut: .35, ease: 'linear' });
    }
    ctx.scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 66, S - 10, 7);
  },
  boom: (_ctx, stage, g) => {
    stage.fadeAll(260);
    stage.spawn({ sheet: 'ring-pale', x: g.c.x, y: g.c.y, size: g.W * 1.3, size1: g.W * 1.9, life: 460, alpha: .3, frame: 'life' });
    stage.spawn({ sheet: 'glow-gold', x: g.c.x, y: g.c.y, size: g.W * 1.2, size1: g.W * 1.6, life: 300, alpha: .22, fadeIn: .05, fadeOut: .4 });
  },
};

// 23. 퀘스쳔 — 칸 위로 폭죽이 '팡팡' 터지며 톡 튀어나옴 → 비용 1 이하 아군마다 불꽃이 날아가 +1/+1·기습
L['퀘스쳔'] = {
  sheets: ['burst-violet', 'spark-rainbow', 'glow-neon', 'shock-violet', 'dust-ring', 'spark-gold', 'glow-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-violet', shock: 'shock-violet', burst: 'burst-violet', flash: '240,220,255' },
  tint: '8,4,12', hover: (u, h, W, box, scene) => [u.emit(scene.low ? 140 : 70, () => u.spawn({ sheet: 'spark-rainbow', frame: Math.floor(rand(0, 6)), x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.4, 1), size: rand(10, 14), vy: -rand(.06, .12), life: rand(600, 900), alpha: 1, fadeIn: .1, fadeOut: .5 }))],
  motion: 'pop', settle: [720, 380], power: 2,
  motif: (ctx, stage, g, S) => {
    for (let k = 0; k < 3; k++) {
      const x = g.c.x + (k - 1) * g.W * .8, y = g.slot.top - g.H * rand(.1, .4), t = S * (.15 + k * .2);
      ctx.scene.later(() => {
        stage.spawn({ sheet: 'burst-violet', x, y, size: g.W * .8, size1: g.W * 1.2, life: 420, alpha: .7, frame: 'life' });
        radial(stage, ctx.scene.low ? 8 : 14, (a, i) => ({ sheet: 'spark-rainbow', frame: (i + k) % 6, x, y, size: rand(10, 14), vx: Math.cos(a) * rand(.25, .4), vy: Math.sin(a) * rand(.25, .4), ay: .0006, drag: .003, stretch: 1.4, life: rand(500, 750), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      }, t);
      ctx.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 30, t, 5, 1.6);
    }
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { proj: 'glow-neon', projSize: .22, stamp: '+1/+1' }),
};

// 24. 피 스타 세븐 — 행진하듯 내려서며 뒤로 별빛 → 아군마다 별 계급장이 날아가 공격력 +2
L['피 스타 세븐'] = {
  sheets: ['star-gold', 'radial-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,236,190' },
  tint: '8,6,2', hover: hoverSparks('spark-gold', 90), motion: 'drop', settle: [640, 360], power: 2,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => {
      stage.spawn({ sheet: 'radial-gold', x: g.c.x, y: g.c.y, size: g.W * .8, size1: g.W * 2.2, life: 520, alpha: .6, fadeIn: .05, fadeOut: .5 });
      stage.spawn({ sheet: 'star-gold', x: g.c.x, y: g.slot.top + g.H * .25, size: g.W * .6, size1: g.W * 1.1, vrot: .01, life: 520, alpha: 1, fadeIn: .05, fadeOut: .5 });
    }, S);
    ctx.scene.sound(SYN('crowd-stomp-clap.mp3'), 34, S, 6);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { proj: 'star-gold', projSize: .32, stamp: '+2' }),
};

// 25. 헬퍼 — 민트빛 반짝임 속에서 통통 튀어 등장 → 반짝이는 카드 한 장이 손패로(‘냥냥 펀치’)
L['헬퍼'] = {
  sheets: ['glow-mint', 'spark-mint', 'shock-pale', 'dust-ring', 'star-gold'],
  pal: { glow: 'glow-mint', spark: 'spark-mint', smoke: 'smoke-char', shock: 'shock-pale', flash: '210,255,236' },
  tint: '2,8,6', hover: hoverSparks('spark-mint', 90), motion: 'pop', settle: [660, 360], power: 1,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => radial(stage, ctx.scene.low ? 8 : 14, (a) => ({ sheet: 'glow-mint', x: g.c.x, y: g.c.y, size: g.W * rand(.08, .14), vx: Math.cos(a) * .3, vy: Math.sin(a) * .3, drag: .004, life: 600, alpha: 1, fadeIn: .05, fadeOut: .5 })), S * .45);
    ctx.scene.sound(VENDOR('kenney/interface/bong_001.wav'), 40, S * .45, 6);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { handProj: 'glow-mint' }),
};

// 26. 하늘을 떨구는 자 — 화면 앞에서 덮쳐 바닥을 망치로 내려찍듯 '쾅'(땅이 갈라지고 돌 파편)
L['하늘을 떨구는 자'] = {
  sheets: ['rubble', 'thunder-steel', 'shock-pale', 'smoke-char', 'spark-gold', 'dust-ring', 'shards-obsidian', 'ring-pale'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', flash: '240,236,226' },
  tint: '6,6,6', depth: .64, hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'stomp', settle: [780, 400], power: 3,
  motif: (ctx, _stage, _g, _S) => { ctx.scene.sound(SYN('tension-drums.wav'), 30, 0, 6); },
  boom: (ctx, stage, g) => {
    for (let i = 0; i < 2; i++) stage.spawn({ sheet: 'rubble', x: g.c.x + (i ? 1 : -1) * g.W * .3, y: g.base - g.H * .15, size: g.W * 1.4, size1: g.W * 1.9, life: 640, delay: i * 40, alpha: 1, frame: 'life' });
    for (let i = 0; i < (ctx.scene.low ? 5 : 9); i++) {
      const a = rand(0, Math.PI * 2), len = g.W * rand(.9, 1.5), dx = Math.cos(a), dy = Math.sin(a) * .36, k = Math.hypot(dx, dy), Lk = len * k, w = Math.max(10, Lk * .16);
      stage.spawn({ sheet: 'thunder-steel', x: g.c.x + dx * len / 2, y: g.base + dy * len / 2, size: w, sy: Lk / (w * 8), rot: Math.atan2(dy, dx) + Math.PI / 2, life: 800, alpha: .8, fadeIn: .02, fadeOut: .5, ease: 'linear' });
    }
    radial(stage, ctx.scene.low ? 5 : 10, (a) => ({ sheet: 'shards-obsidian', frame: Math.floor(rand(0, 4)), x: g.c.x, y: g.base - 8, size: g.W * rand(.12, .22), vx: Math.cos(a) * rand(.3, .6), vy: -Math.abs(Math.sin(a)) * .5 - .3, ay: .0024, vrot: rand(-.02, .02), life: rand(600, 820), alpha: 1, fadeIn: .01, fadeOut: .75, ease: 'linear' }));
    ctx.scene.sound(VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 70, 0, 8);
  },
};

// 27. 나토마토(에스페란사) — 하늘에 별 폭죽이 터지고, 루차도르처럼 높이 뛰어올라 덮쳐 내려앉음
L['나토마토(에스페란사)'] = {
  sheets: ['star-gold', 'spark-rainbow', 'radial-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,236,190' },
  tint: '6,6,10', hover: (u, h, W, box, scene) => [u.emit(scene.low ? 140 : 70, () => u.spawn({ sheet: 'star-gold', x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.3, 1), size: W * rand(.08, .14), vy: -rand(.05, .1), vrot: .01, life: rand(600, 900), alpha: 1, fadeIn: .1, fadeOut: .5 }))],
  motion: 'pounce', settle: [760, 400], power: 3,
  motif: (ctx, stage, g, S) => {
    for (let k = 0; k < 3; k++) {
      const x = g.c.x + (k - 1) * g.W * .9, y = g.slot.top - g.H * rand(.2, .5), t = S * (.1 + k * .18);
      ctx.scene.later(() => {
        stage.spawn({ sheet: 'radial-gold', x, y, size: g.W * .3, size1: g.W * 1.2, life: 380, alpha: .7, fadeIn: .02, fadeOut: .5 });
        radial(stage, ctx.scene.low ? 6 : 10, (a) => ({ sheet: 'star-gold', x, y, size: g.W * rand(.1, .16), vx: Math.cos(a) * .3, vy: Math.sin(a) * .3, ay: .0006, drag: .003, vrot: .02, life: rand(550, 800), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      }, t);
      ctx.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 30, t, 5, 1.5);
    }
  },
};

// 28. 플래티넘 구슬마스터(좀비) — 연둣빛 독안개 웅덩이에서 덜컥거리며 기어 올라옴, 찢긴 망토 조각이 흩날림
// → 망토 조각(혼)이 언데드 아군에게 날아가 +2/+2, 그 힘이 돌아와 공격력 증가
L['플래티넘 구슬마스터(좀비)'] = {
  sheets: ['smoke-green', 'glow-green', 'spark-green', 'circle-green', 'feather-pale', 'shock-pale', 'dust-ring', 'rubble'],
  pal: { glow: 'glow-green', spark: 'spark-green', smoke: 'smoke-green', shock: 'shock-pale', flash: '210,250,190' },
  tint: '4,10,4', depth: .64, hover: hoverSmoke('smoke-green', 'spark-green'), motion: 'emerge', settle: [900, 420], power: 2,
  motif: (ctx, stage, g, S) => {
    stage.spawn({ sheet: 'glow-green', x: g.c.x, y: g.base, size: g.W * .8, size1: g.W * 2.2, sy: .3, life: S + 500, alpha: .7, fadeIn: .15, fadeOut: .7, ease: 'out' });
    for (let i = 0; i < (ctx.scene.low ? 4 : 7); i++) stage.spawn({ sheet: 'smoke-green', x: g.c.x + rand(-.7, .7) * g.W, y: g.base - rand(0, g.H * .2), size: g.W * rand(.6, .9), size1: g.W * rand(1.1, 1.5), vy: -rand(.02, .05), rot: rand(0, 6.28), life: S + 600, delay: i * 40, alpha: .8, fadeIn: .15, fadeOut: .6, ease: 'linear' });
    keepEmit(ctx.scene, stage.emit(ctx.scene.low ? 130 : 70, () => stage.spawn({ sheet: 'feather-pale', frame: Math.floor(rand(0, 4)), x: g.c.x + rand(-.6, .6) * g.W, y: g.slot.top + g.H * rand(.2, .9), size: g.W * rand(.14, .2), vx: rand(-.1, .1), vy: -rand(.05, .12), vrot: rand(-.01, .01), rot: rand(0, 6.28), life: 900, alpha: .85, fadeIn: .1, fadeOut: .5, ease: 'linear' }), S));
    ctx.scene.later(() => stage.spawn({ sheet: 'rubble', x: g.c.x, y: g.base - g.H * .1, size: g.W * 1.2, size1: g.W * 1.5, life: 560, alpha: .9, frame: 'life' }), S * .18);
    ctx.scene.sound(SYN('crowd-murmur.wav'), 24, 0, 6, .7);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { proj: 'glow-green', projSize: .45, returnFlow: 'glow-green' }),
};

// 41. 판도라(폭주) — 검붉은 기운이 두근두근 맥동하다 '쾅' 터지며 자리 잡음
L['판도라(폭주)'] = {
  sheets: ['aura-blood', 'glow-crimson', 'spark-crimson', 'blast-blood', 'shock-blood', 'smoke-blood', 'dust-ring'],
  pal: { glow: 'glow-crimson', spark: 'spark-crimson', smoke: 'smoke-blood', shock: 'shock-blood', aura: 'aura-blood', flash: '255,200,190', stamp: 'crimson' },
  tint: '20,2,4', depth: .68, hover: hoverSmoke('smoke-blood', 'spark-crimson'), motion: 'pulse', settle: [900, 420], power: 3,
  motif: (ctx, stage, g, S) => {
    for (const t of [.14, .42, .74]) {
      ctx.scene.later(() => stage.spawn({ sheet: 'aura-blood', x: g.c.x, y: g.c.y, size: g.W * 1.2, size1: g.W * 2, life: 300, alpha: .9, frame: 'life', fadeIn: .05, fadeOut: .5 }), S * t);
      ctx.scene.sound(SFX('heartbeat.wav'), 60, S * t, 7);
    }
  },
  boom: (ctx, stage, g) => {
    stage.spawn({ sheet: 'blast-blood', x: g.c.x, y: g.c.y, size: g.W * 1.6, size1: g.W * 2.4, life: 640, alpha: .8, frame: 'life' });
    radial(stage, ctx.scene.low ? 6 : 12, (a) => ({ sheet: 'smoke-blood', x: g.c.x, y: g.c.y, size: g.W * .5, size1: g.W * 1.1, vx: Math.cos(a) * .35, vy: Math.sin(a) * .25, drag: .004, rot: rand(0, 6.28), life: 800, alpha: .8, fadeIn: .02, fadeOut: .5, ease: 'out' }));
  },
};

// 42. 마왕 벨모르트(강림) — 검은 날개가 양쪽으로 크게 펼쳐지며 천천히 강림, 날개짓에 깃털이 흩날림
L['마왕 벨모르트(강림)'] = {
  sheets: ['feather-dark', 'smoke-blood', 'aura-blood', 'glow-crimson', 'spark-crimson', 'shock-blood', 'dust-ring', 'ring-blood'],
  pal: { glow: 'glow-crimson', spark: 'spark-crimson', smoke: 'smoke-blood', shock: 'shock-blood', aura: 'aura-blood', flash: '255,200,190' },
  tint: '18,2,4', depth: .7, hover: hoverSmoke('smoke-blood', 'spark-crimson'), motion: 'float', settle: [1000, 460], power: 3, stageMargin: 1.6,
  motif: (ctx, stage, g, S) => {
    // 날개: 카드 양옆으로 부채꼴을 따라 깃털이 차례로 펼쳐짐
    const n = ctx.scene.low ? 9 : 16;
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
      const p = i / (n - 1), a = -Math.PI / 2 + side * (.25 + p * 1.5), r = g.W * (.55 + p * .9);
      const x = g.c.x + side * g.W * .3 + Math.cos(a) * r * .9, y = g.c.y - g.H * .1 + Math.sin(a) * r * .75;
      stage.spawn({ sheet: 'feather-dark', frame: i % 4, x, y, size: g.W * (.36 - p * .12), rot: a + Math.PI / 2, life: S + 200, delay: S * .15 + i * 22, alpha: 1, fadeIn: .15, fadeOut: .85, ease: 'linear' });
    }
    stage.spawn({ sheet: 'aura-blood', x: g.c.x, y: g.c.y, size: g.W * 1.4, size1: g.W * 2.2, life: S + 300, alpha: .7, frame: 'life', fadeIn: .2, fadeOut: .7 });
    ctx.scene.sound(SYN('dodge-whoosh.mp3'), 46, S * .2, 7, .6);
    ctx.scene.sound(SYN('dodge-whoosh.mp3'), 46, S * .6, 7, .55);
  },
  boom: (ctx, stage, g) => {
    // 날개짓 한 번: 깃털이 바깥으로 흩어짐
    radial(stage, ctx.scene.low ? 10 : 20, (a) => ({ sheet: 'feather-dark', frame: Math.floor(rand(0, 4)), x: g.c.x, y: g.c.y, size: g.W * rand(.18, .28), vx: Math.cos(a) * rand(.35, .7), vy: Math.sin(a) * .4 - .05, ay: .0004, drag: .004, vrot: rand(-.02, .02), rot: a, life: rand(800, 1100), alpha: 1, fadeIn: .01, fadeOut: .6, ease: 'linear' }));
    stage.spawn({ sheet: 'ring-blood', x: g.c.x, y: g.base, size: g.W * 1.4, size1: g.W * 3, sy: .34, life: 600, alpha: .7, frame: 'life' });
  },
};

// 43. 오메가 좀비 — 연둣빛 영혼들이 소용돌이치며 모이고, 무덤 흙을 뚫고 기어 나옴
L['오메가 좀비'] = {
  sheets: ['glow-green', 'spark-green', 'smoke-green', 'circle-green', 'rubble', 'shock-pale', 'dust-ring', 'shards-obsidian'],
  pal: { glow: 'glow-green', spark: 'spark-green', smoke: 'smoke-green', shock: 'shock-pale', flash: '210,250,190' },
  tint: '4,10,4', depth: .66, hover: hoverSmoke('smoke-green', 'spark-green'), motion: 'emerge', settle: [920, 440], power: 3,
  motif: (ctx, stage, g, S) => {
    circle(stage, g, 'circle-green', S, 2);
    const n = ctx.scene.low ? 6 : 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = g.W * 1.5, P0 = { x: g.c.x + Math.cos(a) * r, y: g.c.y + Math.sin(a) * r * .6 };
      ctx.scene.later(() => fly(stage, P0, { x: g.c.x, y: g.base - g.H * .2 }, S * .55, { sheet: 'glow-green', size: g.W * .3, size1: g.W * .14, alpha: .95 }, -40), i * (S * .3 / n));
    }
    for (let i = 0; i < 2; i++) ctx.scene.later(() => stage.spawn({ sheet: 'rubble', x: g.c.x + (i ? 1 : -1) * g.W * .25, y: g.base - g.H * .1, size: g.W * 1.2, size1: g.W * 1.5, life: 560, alpha: .9, frame: 'life' }), S * (.2 + i * .3));
    ctx.scene.sound(SYN('crowd-murmur.wav'), 26, 0, 6, .6);
  },
};

// 44. 리온(각성) — 크게 함성: 금빛 충격파 → 묘지가 울리고 쓰러진 아군의 빛이 모여 공격력 증가
L['리온(각성)'] = {
  sheets: ['aura-gold', 'radial-gold', 'ring-pale', 'shock-gold', 'spark-gold', 'glow-gold', 'dust-ring', 'pillar-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', aura: 'aura-gold', flash: '255,240,210' },
  tint: '10,8,2', depth: .64, hover: hoverSparks('spark-gold', 80), motion: 'slash', settle: [800, 420], power: 3,
  motif: (ctx, stage, g, S) => {
    stage.spawn({ sheet: 'pillar-gold', x: g.c.x, y: g.slot.top - g.H * .6, size: g.W * .8, sy: g.H * 2.6 / (g.W * .8 * 4), life: S, alpha: .45, fadeIn: .4, fadeOut: .2, ease: 'linear' });
    ctx.scene.later(() => stage.spawn({ sheet: 'pillar-gold', x: g.c.x, y: g.c.y, size: g.W * .4, sy: g.H * 1.2 / (g.W * .4 * 4), life: 200, alpha: 1, fadeIn: .05, fadeOut: .4 }), S * .45);
    ctx.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 60, S * .45, 7, .8);
  },
  boom: (ctx, stage, g) => { roarRings(ctx.scene, stage, g.c, g.W, 40, 3, 'ring-pale'); stage.spawn({ sheet: 'radial-gold', x: g.c.x, y: g.c.y, size: g.W, size1: g.W * 2.6, life: 420, alpha: .7, fadeIn: .02, fadeOut: .4 }); ctx.scene.sound(SYN('crowd-roar.mp3'), 40, 0, 6); },
  link: (ctx, S, pal) => {
    const fx = readEffects(ctx), grave = ctx.graveBox();
    if (fx.selfAttack <= 0 || !grave) return linkPost(ctx, S, pal);
    const { scene, slot } = ctx, A = center(slot), W = slot.width, G = center(grave);
    const stage = scene.vfx('link', around([slot, grave], W * .8));
    const GO = S + T(ctx, 160, 60), FLY = T(ctx, 420, 300), n = scene.low ? 4 : 8;
    scene.later(() => stage.spawn({ sheet: 'aura-gold', x: G.x, y: G.y, size: grave.width * 1.4, size1: grave.width * 2.2, life: 420, alpha: .55, frame: 'life' }), GO - 120);
    for (let i = 0; i < n; i++) scene.later(() => fly(stage, G, A, FLY, { sheet: 'glow-gold', size: W * .3, size1: W * .16, alpha: 1 }, -50 - i * 8), GO + i * 25);
    const HIT = GO + FLY + (n - 1) * 25;
    scene.later(() => { stage.spawn({ sheet: 'aura-gold', x: A.x, y: A.y, size: W * 1.2, size1: W * 2, life: 520, alpha: .55, frame: 'life' }); burstAt(stage, pal, A, W, 1.2, scene.low); ctx.shake(10, A.x, A.y, 0); }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1.1);
    scene.sound(SYN('stat-up.mp3'), 50, HIT, 7);
    scene.closeVfx(HIT + 1200);
    return HIT;
  },
};

// 45. 위마리(각성) — 금빛 빛줄기 비가 내리는 가운데 천천히 내려앉음
L['위마리(각성)'] = {
  sheets: ['pillar-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring', 'foam-gold', 'aura-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', aura: 'aura-gold', flash: '255,240,210' },
  tint: '8,6,2', hover: hoverSparks('spark-gold', 80), motion: 'float', settle: [920, 440], power: 2,
  motif: (ctx, stage, g, S) => {
    keepEmit(ctx.scene, stage.emit(ctx.scene.low ? 60 : 30, () => {
      const x = g.c.x + rand(-1.3, 1.3) * g.W, w = rand(10, 16), len = g.H * rand(.3, .5);
      stage.spawn({ sheet: 'pillar-gold', x, y: g.slot.top - g.H * .9, size: w, sy: len / (w * 4), vy: .9, life: g.H * 1.9 / .9, alpha: rand(.5, .9), fadeIn: .1, fadeOut: .3, ease: 'linear' });
    }, S));
    stage.spawn({ sheet: 'aura-gold', x: g.c.x, y: g.c.y, size: g.W * 1.3, size1: g.W * 2, life: S + 300, alpha: .6, frame: 'life', fadeIn: .2, fadeOut: .7 });
  },
};

// 46. 하늘을 떨구는 자(각성) — 26번보다 더 크게: 내려찍는 순간 포효 충격파
L['하늘을 떨구는 자(각성)'] = {
  ...L['하늘을 떨구는 자'],
  sheets: [...L['하늘을 떨구는 자'].sheets, 'aura-gold', 'radial-gold'],
  settle: [820, 420],
  boom: (ctx, stage, g) => { L['하늘을 떨구는 자'].boom!(ctx, stage, g); roarRings(ctx.scene, stage, { x: g.c.x, y: g.slot.top + g.H * .3 }, g.W, 70, 3); stage.spawn({ sheet: 'aura-gold', x: g.c.x, y: g.c.y, size: g.W * 1.3, size1: g.W * 2.2, life: 600, alpha: .7, frame: 'life' }); },
};

// 47. 여울의 보디가드 — 자주 나오므로 짧게: 툭 내려서며 선글라스 '반짝'
L['여울의 보디가드'] = {
  sheets: ['star-gold', 'glow-pale', 'spark-gold', 'shock-pale', 'dust-ring'],
  pal: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale' },
  tint: '4,4,4', depth: .4, hover: () => [], motion: 'quick', settle: [300, 220], power: 1,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => stage.spawn({ sheet: 'star-gold', x: g.c.x + g.W * .12, y: g.slot.top + g.H * .22, size: g.W * .12, size1: g.W * .34, vrot: .02, life: 320, alpha: 1, fadeIn: .2, fadeOut: .5 }), S + 60);
    ctx.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 34, S + 60, 5, 1.4);
  },
};

// ─────────────────────────────────────────── 등장이 아닌 때의 효과(턴 종료·콤보·변신·퇴장 등)
// 하녀 판도라 핀폴 변신: 칸 위로 보름달이 차오르며 커지고, 달빛이 '번쩍' 하는 순간 늑대인간으로
L['하녀 판도라'].trigger = (ctx) => {
  const { scene, slot } = ctx, g = geoOf(slot);
  const stage = scene.vfx('link', around([slot], g.W * 1.4));
  const HIT = T(ctx, 620, 420);
  stage.spawn({ sheet: 'glow-pale', x: g.c.x, y: g.slot.top - g.H * .1, size: g.W * .8, size1: g.W * 2.4, life: HIT + 300, alpha: .35, fadeIn: .3, fadeOut: .7, ease: 'in' });
  stage.spawn({ sheet: 'moon-pale', x: g.c.x, y: g.slot.top - g.H * .1, size: g.W * .3, size1: g.W * 1.3, life: HIT + 300, alpha: .8, fadeIn: .2, fadeOut: .75, ease: 'in' });
  scene.sound(SFX('heartbeat.wav'), 56, 60, 7);
  scene.sound(SFX('heartbeat.wav'), 60, HIT * .55, 7);
  scene.later(() => {
    stage.hitStop(60);
    claws(scene, stage, g.slot, 'claw-ember', 0, ctx.mine ? 1 : -1);
    roarRings(scene, stage, { x: g.c.x, y: g.slot.top + g.H * .3 }, g.W, 40, 2);
    radial(stage, scene.low ? 6 : 12, (a) => ({ sheet: 'smoke-char', x: g.c.x, y: g.c.y, size: g.W * .5, size1: g.W * 1, vx: Math.cos(a) * .3, vy: Math.sin(a) * .2, drag: .004, rot: rand(0, 6.28), life: 700, alpha: .6, fadeIn: .02, fadeOut: .5, ease: 'out' }));
    ctx.shake(9, g.c.x, g.c.y, 0);
  }, HIT);
  scene.sound(SFX('impact-heavy.wav'), 66, HIT, 8);
  screenFlash(scene, HIT, '236,232,214', .12, 100);
  scene.closeVfx(HIT + 1200);
  return HIT;
};
L['늑대인간 판도라'].trigger = { proj: 'glow-pale', projSize: .3, returnFlow: 'glow-pale' };
L['리온'].trigger = { proj: 'glow-gold', projSize: .3, offBoard: 'deck' };
L['도적왕 브리간다'].trigger = { handProj: 'star-gold' };
L['소버린'].trigger = true;
L['위마리'].trigger = { proj: 'glow-gold', projSize: .3 };
L['조킹루이지'].trigger = { proj: 'glow-neon', projSize: .22 };
L['조킹루이지(로마니 마피아)'].trigger = { proj: 'glow-gold', projSize: .25 };
L['헬퍼'].trigger = { handProj: 'glow-mint' };
L['하늘을 떨구는 자'].trigger = { proj: 'glow-gold', projSize: .3 };
L['나토마토(에스페란사)'].trigger = { proj: 'star-gold', projSize: .3, stamp: '+1/+1' };
L['판도라(폭주)'].trigger = { proj: 'glow-crimson', projSize: .3, returnFlow: 'glow-crimson' };
L['마왕 벨모르트(강림)'].trigger = { proj: 'glow-crimson', projSize: .3 };
L['오메가 좀비'].trigger = { proj: 'glow-green', projSize: .3, returnFlow: 'glow-green' };
L['위마리(각성)'].trigger = { proj: 'glow-gold', projSize: .28 };
L['하늘을 떨구는 자(각성)'].trigger = { proj: 'glow-gold', projSize: .3 };
L['리온(각성)'].trigger = { proj: 'glow-gold', projSize: .3 };

export const LEGENDS2: Record<string, Signature> = Object.fromEntries(Object.entries(L).map(([name, legend]) => [name, make(legend)]));
export const LEGEND2_SHEETS: Record<string, readonly SheetKey[]> = Object.fromEntries(Object.entries(L).map(([name, legend]) => { const p = full(legend.pal); return [name, [...new Set([...legend.sheets, p.glow, p.spark, p.smoke, p.shock, p.burst, p.aura, p.air, p.boom, 'dust-ring', 'smoke-char', 'shards-obsidian'] as SheetKey[])]]; }));

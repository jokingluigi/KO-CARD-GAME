import type { SigCtx, Signature } from './cards';
import { allyTarget, cardNode, crest, knightStage, wings, hoverAura, keepEmit, onlyEntrance, radial, settled, sourceIsMe, stopEmit, summonCard, T, groundCrack } from './legends';
import { around, center, dim, popNumber, punchCard, rand, rankStamp, Scene, screenFlash, SFX, SYN, VENDOR, type Box } from './kit';
import type { SheetKey, Spec, Stage } from './vfx';
import { STYLES, styleSheets, type StyleName } from './styles';

/**
 * 레전더리 9~28 · 챔피언 등급 선수 41~47 고유 연출 (3차, 2026-12-19, docs/fx/signature-fx-plan.md)
 * 벨모르트·1차 8장과 같은 틀: 떠 있을 때 기운 → 카드가 '그 카드다운 방식'으로 필드에 소환됨 → 자리 잡는 '쾅'
 * → 등장 효과가 있으면 그 여운에서 대상으로 이어지고, 닿는 순간 = 실제 효과(숫자는 그때 바뀜, gate.ts).
 * 카드마다: 소환 동작(motion) + 색(pal) + 상징 연출(motif) + 효과 연결(link)을 고른다.
 */

type P = { x: number; y: number };
type Geo = { c: P; W: number; H: number; base: number; slot: Box };
export type Pal = { glow: SheetKey; spark: SheetKey; smoke: SheetKey; shock: SheetKey; burst?: SheetKey; aura?: SheetKey; air?: SheetKey; boom?: SheetKey; flash?: string; stamp?: 'violet' | 'crimson'; style?: StyleName };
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
  /** 어둠 속에서 형체만 어렴풋이 보이다가, 마지막에 확 덮쳐 옴(공포의 추적자) */
  stalk: ({ H }, S) => [
    { transform: `translateY(${H * .04}px) scale(.9)`, opacity: 0, offset: 0 },
    { transform: `translateY(${H * .04}px) scale(.9)`, opacity: 0, offset: .3 },
    { transform: `translateY(${H * .03}px) scale(.92)`, opacity: .16, offset: .52 },
    { transform: `translateY(${H * .02}px) scale(.93)`, opacity: .06, offset: .6 },
    { transform: `translateY(${H * .02}px) scale(.94)`, opacity: .3, offset: .8, easing: 'cubic-bezier(.7,0,1,.5)' },
    { transform: `translateY(${-H * .04}px) scale(1.16)`, opacity: 1, offset: .9, easing: 'cubic-bezier(.2,.8,.3,1)' },
    { transform: 'translateY(0px) scale(1)', opacity: 1, offset: 1 },
  ],
  /** 살금살금: 옆에서 까치발로 세 걸음, 멈칫(쉿), 그리고 폴짝 자리에 앉음 */
  sneak: ({ W, H }, _S, ctx) => {
    const d = ctx.mine ? 1 : -1, step = (x: number, y: number, r: number, o: number, off: number): Keyframe => ({ transform: `translate(${d * W * x}px, ${H * y}px) rotate(${d * r}deg) scale(.94)`, opacity: o, offset: off, easing: 'cubic-bezier(.35,0,.4,1)' });
    return [
      step(1.75, 0, 7, 0, 0), step(1.6, -.1, 9, .75, .08), step(1.3, 0, 4, .9, .2), step(1.02, -.1, -5, 1, .3), step(.75, 0, 2, 1, .42), step(.5, -.09, 7, 1, .52), step(.28, 0, 3, 1, .63),
      step(.26, .01, -2, 1, .76),
      { transform: `translate(${d * W * .1}px, ${-H * .24}px) rotate(${-d * 5}deg) scale(1.1)`, opacity: 1, offset: .89, easing: 'cubic-bezier(.6,0,1,.6)' },
      { transform: 'translate(0px, 0px) rotate(0deg) scale(1)', opacity: 1, offset: 1 },
    ];
  },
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
/** 바닥 먼지는 정말 무겁게 떨어지는 카드에만 */
const HEAVY: ReadonlySet<StyleName> = new Set<StyleName>(['roar', 'bolt', 'lucha', 'wolf', 'runestone', 'gear']);
/** 자리 잡는 '쾅'(공통 부분은 무게감만: 멈칫·흔들림·소리·바닥 먼지). 보이는 폭발은 카드마다 다른 모양(styles.ts) */
function settleImpact(ctx: SigCtx, stage: Stage, g: Geo, style: StyleName, S: number, power: 1 | 2 | 3, card: Element | null) {
  const { scene } = ctx, { c, W, base } = g, st = STYLES[style];
  scene.later(() => {
    stage.hitStop(power === 3 ? 90 : power === 2 ? 60 : 30);
    if (HEAVY.has(style)) stage.spawn({ sheet: 'dust-ring', x: c.x, y: base, size: W * 1.2, size1: W * (2 + power * .4), sy: .4, life: 700, alpha: .6, frame: 'life', ease: 'out' });
    st.hit(stage, scene, c, W, 1 + power * .14);
    ctx.shake(power === 3 ? 15 : power === 2 ? 10 : 6, c.x, c.y, 0);
  }, S);
  if (power === 3) { scene.sound(SFX('impact-very-heavy.wav'), 84, S, 8); scene.sound(SFX('summon-bass-massive.wav'), 70, S, 8); }
  else if (power === 2) { scene.sound(SFX('impact-heavy.wav'), 74, S, 8); scene.sound(SFX('summon-bass-heavy.wav'), 58, S, 8); }
  else { scene.sound(SFX('impact-heavy.wav'), 60, S, 7); scene.sound(SFX('summon-bass-heavy.wav'), 44, S, 7); }
  screenFlash(scene, S, st.flash, .08 + power * .04, 100);
  punchCard(scene, card, S + 10, power === 3 ? 1.5 : power === 2 ? 1.2 : .9);
}

/** 한 점에서 그 카드 모양으로 터짐(맞춤 연결·피니셔의 '쾅') */
export function hitAt(stage: Stage, scene: Scene, style: StyleName, P: { x: number; y: number }, V: number, k = 1, quiet = false) {
  STYLES[style].hit(stage, scene, P, V, k, quiet);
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
    // 소멸은 엔진이 SYSTEM 이름으로 남긴다: 이 카드가 낸 효과 묶음 안의 소멸이면 이 카드 몫으로 본다
    else if (e.type === 'CARD_VANISHED' && e.cardInstanceId && e.cardInstanceId !== me) gone.add(e.cardInstanceId);
    else if (e.type === 'ENTER_FIELD' && e.cardInstanceId && e.cardInstanceId !== me) entered.add(e.cardInstanceId);
    else if (e.type === 'CARD_TEXT_GRANTED' && mine && e.cardInstanceId && e.cardInstanceId !== me) granted.add(e.cardInstanceId);
    else if ((e.type === 'CARD_ADDED_TO_HAND' || e.type === 'CARD_DRAWN' || e.type === 'CARD_GENERATED') && (mine || e.source?.type === 'CARD')) toHand++;
    else if (e.type === 'GOLD_CHANGED' && mine && (e.delta ?? e.amount ?? 0) > 0) gold += e.delta ?? e.amount ?? 0;
  }
  for (const id of entered) { buff.delete(id); granted.delete(id); }
  // 기절·침묵·키워드(수배 등)는 사건이 따로 없어 화면 비교로 넘겨받은 목록에서 대상을 찾는다(2026-12-20)
  for (const id of ctx.effects()?.silenced ?? []) if (id !== me && !damage.has(id) && !gone.has(id) && !buff.has(id)) debuff.add(id);
  return { buff, debuff, damage, gone, entered, granted, selfAttack, selfHealth, toHand, gold, champHeal, champHit };
}

export type LinkOpt = {
  /** 카드 모양(날아가는 것·닿는 '쾅') — make()가 카드의 style을 넣어 준다 */
  style?: StyleName;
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
  const { scene, slot } = ctx;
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
  const st = STYLES[opt.style ?? pal0.style ?? 'star'], pr = st.proj;
  // 출발: 자기 몸에서 그 카드 모양이 작게 한 번 터지며 떠남
  scene.later(() => st.hit(stage, scene, A, W, .45, true), GO);
  const flyOne = (P0: P, B: P, ms: number, arc: number, size: number) => {
    const ang = Math.atan2(B.y - P0.y, B.x - P0.x);
    fly(stage, P0, B, ms, { sheet: pr.sheet, size, alpha: pr.alpha ?? 1, rot: pr.spin ? 0 : ang, vrot: pr.spin ?? 0, ...(pr.frame !== undefined ? { frame: pr.frame } : {}) }, arc);
    trail(scene, stage, P0, B, ms, pr.trail, scene.low ? 6 : 12, arc, 0, pr.trailSize ? W * pr.trailSize : 13);
  };
  hits.forEach((h, i) => {
    const B = center(h.box), arc = pr.arc ?? opt.arc ?? -Math.max(30, Math.abs(B.x - A.x) * .25), d = i * 26;
    scene.later(() => flyOne(A, B, FLY - d, arc, W * (opt.projSize ? Math.max(pr.size, opt.projSize * 1.4) : pr.size) * 1.25), GO + d);
  });
  if (hand || gold) {
    const B = center((hand ?? gold)!), n = Math.min(5, Math.max(1, fx.toHand || fx.gold));
    for (let i = 0; i < n; i++) scene.later(() => (opt.handProj ? fly(stage, A, B, FLY, { sheet: opt.handProj, size: W * .4, alpha: 1, vrot: .02, frame: opt.handProj === 'coin-gold' ? 'life' : undefined }, -60 - i * 12) : flyOne(A, B, FLY, -60 - i * 12, W * pr.size * 1.1)), GO + i * 50);
    HIT = Math.max(HIT, GO + (n - 1) * 50 + FLY);
  }
  if (hits.length || hand || gold) scene.sound(VENDOR('fx-sfx/magic-launch.mp3'), 44, GO, 7);
  // 쾅
  scene.later(() => {
    stage.hitStop(60);
    for (const h of hits) {
      const B = center(h.box), V = h.box.width;
      st.hit(stage, scene, B, V, .9, true);
      opt.onHit?.(stage, h.box, h.kind);
      if (h.id) punchCard(scene, cardNode(h.id), 0, .8);
    }
    if (!hits.length && selfUp) {
      st.hit(stage, scene, A, W, 1.1, true);
      punchCard(scene, cardNode(ctx.instanceId), 0, 1);
    }
    if (hand || gold) { const Bh = center((hand ?? gold)!); st.hit(stage, scene, Bh, W, .7, true); }
    ctx.shake(hits.length ? 9 : 7, A.x, A.y, 0);
  }, HIT);
  // 흡수형: 대상에서 힘이 빠져나와 나에게 돌아옴(같은 '쾅'에 숫자가 바뀌고, 줄기는 그 여운)
  if (opt.returnFlow && selfUp) {
    for (const h of hits) {
      const B = center(h.box);
      for (let i = 0; i < (scene.low ? 3 : 6); i++) scene.later(() => fly(stage, B, A, 320, { sheet: opt.returnFlow!, size: W * rand(.3, .45), size1: W * .2, alpha: .95 }, rand(-50, 10)), HIT + 60 + i * 30);
    }
    scene.later(() => { st.hit(stage, scene, A, W, .6, true); punchCard(scene, cardNode(ctx.instanceId), 0, .7); }, HIT + 400);
  }
  if (opt.stamp) for (const h of hits) popNumber(scene, center(h.box).x, h.box.top - 4, opt.stamp, HIT + 40, h.kind === 'debuff' || h.kind === 'damage' ? 'down' : 'gold');
  scene.sound(SFX('impact-heavy.wav'), 64, HIT, 8);
  scene.sound(hits.some((h) => h.kind === 'debuff' || h.kind === 'damage' || h.kind === 'gone') ? VENDOR('fx-sfx/fire-impact.mp3') : SYN('stat-up.mp3'), 54, HIT, 7);
  screenFlash(scene, HIT, st.flash, .1, 90);
  scene.closeVfx(HIT + (opt.returnFlow ? 1700 : 1300));
  return HIT;
}

// ─────────────────────────────────────────── 카드 만들기 틀
type Legend = {
  sheets: SheetKey[];
  pal: Pal;
  /** 카드 모양(styles.ts): 자리 잡는 '쾅'·날아가는 것·닿는 '쾅'·떠 있을 때 상징 */
  style: StyleName;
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
  /** 떠 있을 때 캔버스 여유(카드 너비 배, 기본 .5) */
  hoverMargin?: number;
  /** 등장이 아닌 때 효과(턴 종료·콤보 등): true = 공통 연결, 함수 = 직접 */
  trigger?: true | LinkOpt | ((ctx: SigCtx, pal: Pal) => number);
  /** 카드를 내는 순간 한 번 */
  start?: (ctx: SigCtx) => void;
  /** 떠 있는 동안(착지 전)을 직접 그린다: 공통 '카드 뒤 기운' 대신 */
  pre?: (ctx: SigCtx) => void;
  /** 착지 전까지 날아오는 카드를 숨긴다(어둠 속에서 갑자기 나타나는 카드) */
  hideUntilLand?: boolean;
};
/** 날아오는 카드(설명 글씨 포함)를 착지 순간까지 안 보이게. 투명도만 건드리고, 착지하면 원래 움직임으로 돌아간다 */
function hideFlyingCard(ctx: SigCtx) {
  // 카드가 아직 화면에 안 붙었을 수 있어 몇 프레임 동안 찾아본다
  const until = performance.now() + ctx.landing;
  const tryHide = (left: number) => {
    const nodes = [...document.querySelectorAll<HTMLElement>(`[data-play-instance="${CSS.escape(ctx.instanceId)}"]`)];
    const remain = until - performance.now();
    if (nodes.length) { for (const node of nodes) try { node.animate([{ opacity: 0 }, { opacity: 0 }], { duration: Math.max(60, remain + 40), fill: 'none' }); } catch { /* 연출 전용 */ } return; }
    if (left > 0 && remain > 0) requestAnimationFrame(() => tryHide(left - 1));
  };
  tryHide(20);
}
function make(L: Legend): Signature {
  const settle = (ctx: SigCtx) => T(ctx, L.settle[0], L.settle[1]);
  const pal: Pal = { ...L.pal, style: L.style };
  const st = STYLES[L.style];
  return {
    settle,
    ...(L.start ? { start: L.start } : {}),
    preShort: Boolean(L.hideUntilLand),
    pre: (ctx) => {
      if (L.hideUntilLand) hideFlyingCard(ctx);
      if (L.pre) { L.pre(ctx); return; }
      hoverAura(ctx, L.tint, L.depth ?? .64, (u, h, W, box) => {
      const sg = st.sigil;
      // 카드 뒤에서 그 카드 상징이 천천히 돌며 떠 있음(색만 바꾼 빛 덩어리 대신)
      if (sg) u.spawn({ sheet: sg.sheet, x: h.x, y: h.y + (sg.dy ?? 0) * box.height, size: W * Math.min(1.8, sg.size), size1: W * Math.min(1.85, sg.size * 1.05), life: 6000, alpha: sg.alpha, fadeIn: .04, fadeOut: .97, vrot: sg.vrot ?? 0, ...(sg.frame !== undefined ? { frame: sg.frame } : {}), ...(sg.flat ? { flat: sg.flat } : {}), ease: 'linear' });
      return L.hover(u, h, W, box, ctx.scene);
      }, L.hoverMargin);
    },
    land: (ctx) => {
      const { scene, slot } = ctx;
      stopEmit(scene);
      const S = settle(ctx), g = geoOf(slot);
      const top = L.motion === 'drop' ? Math.max(0, slot.top - g.H * 2.6) : slot.top - g.H * (L.stageMargin ?? 1.2);
      const m = g.W * 2.2;
      const stage = scene.vfx('land', { left: slot.left - m, top, width: g.W + m * 2, height: slot.top + g.H * 1.8 - top });
      const card = summonCard(ctx, MOTION[L.motion](g, S, ctx), S);
      L.motif(ctx, stage, g, S);
      settleImpact(ctx, stage, g, L.style, S, L.power, card);
      if (L.boom) scene.later(() => L.boom!(ctx, stage, g), S);
    },
    post: (ctx) => {
      const S = settled(ctx, settle);
      return L.link ? L.link(ctx, S, pal) : linkPost(ctx, S, pal);
    },
    ...(L.trigger ? { trigger: (ctx: SigCtx) => (typeof L.trigger === 'function' ? L.trigger(ctx, pal) : linkPost(ctx, 0, pal, L.trigger === true ? {} : L.trigger)) } : {}),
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
/** 내 손패 그림을 ms 동안 투명하게(글·버튼은 그대로) 뒀다가 부드럽게 보인다 */
function veilHand(scene: Scene, ms: number) {
  const hand = document.querySelector<HTMLElement>('.ko-hand-cards');
  if (hand) scene.play(hand, [{ opacity: 0 }, { opacity: 0, offset: ms / (ms + 160) }, { opacity: 1 }], ms + 160, 0, 'linear', true);
}
/** 눈 내리는 밤(산타) */
const snowHover = (u: Stage, h: P, W: number, box: Box, scene: Scene) => [
  u.emit(scene.low ? 110 : 45, () => u.spawn({ dot: Math.random() < .2 ? 3 : 2, pal: 'ice', x: h.x + rand(-1.7, 1.7) * W, y: box.top - box.height * .25, size: rand(4, 15), vx: rand(-.05, .03), vy: rand(.12, .26), vrot: rand(-.004, .004), life: rand(1300, 1900), alpha: rand(.5, 1), fadeIn: .1, fadeOut: .75 })),
];
/** 책에서 솟아 나선으로 도는 빛 글자 하나 */
function glyphRise(stage: Stage, x: number, base: number, W: number, H: number) {
  const side = Math.random() < .5 ? -1 : 1, life = rand(700, 1100);
  stage.spawn({ sheet: 'glyph-pale', frame: Math.floor(rand(0, 8)), x: x + side * W * rand(.1, 1), y: base - H * .02, size: W * rand(.3, .46), size1: W * .2, vx: -side * W * rand(.2, .9) / life, vy: -H * rand(1, 1.7) / life, ax: side * W * .0000012, life, alpha: 1, fadeIn: .12, fadeOut: .5, ease: 'linear' });
}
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
  style: 'moon',
  sheets: ['glow-pale', 'moon-pale', 'smoke-violet', 'feather-pale', 'ring-pale', 'shock-pale', 'spark-gold', 'dust-ring'],
  pal: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-violet', shock: 'shock-pale' },
  tint: '8,6,14', hover: hoverSmoke('smoke-violet', 'spark-gold'), motion: 'float', settle: [860, 420], power: 1,
  motif: (ctx, stage, g, S) => {
    moonRise(stage, g, S, .55);
    for (let i = 0; i < (ctx.scene.low ? 3 : 6); i++) stage.spawn({ sheet: 'smoke-violet', x: g.c.x + (i % 2 ? 1 : -1) * g.W * rand(.9, 1.3), y: g.slot.top + g.H * rand(-.1, .4), size: g.W * rand(.8, 1), size1: g.W * 1.3, vx: (i % 2 ? -1 : 1) * .05, rot: rand(0, 6.28), life: S + 600, alpha: .55, fadeIn: .2, fadeOut: .5, ease: 'linear' });
    keepEmit(ctx.scene, stage.emit(ctx.scene.low ? 140 : 70, () => stage.spawn({ sheet: 'feather-pale', frame: Math.floor(rand(0, 4)), x: g.c.x + rand(-.8, .8) * g.W, y: g.slot.top - g.H * rand(.1, .4), size: g.W * rand(.12, .18), vx: rand(-.04, .04), vy: rand(.05, .1), vrot: rand(-.004, .004), rot: rand(0, 6.28), life: 1100, alpha: .9, fadeIn: .15, fadeOut: .5, ease: 'linear' }), S));
    ctx.scene.sound(SYN('dodge-whoosh.mp3'), 30, 0, 6, .7);
  },
};

// 10. 늑대인간 판도라 — 보름달 + 낮게 웅크렸다 도약, 발톱 자국과 하울링
L['늑대인간 판도라'] = {
  style: 'wolf',
  sheets: ['glow-pale', 'moon-pale', 'claw-ember', 'ring-pale', 'shock-pale', 'smoke-char', 'spark-gold', 'dust-ring', 'shards-obsidian'],
  pal: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', flash: '230,226,210' },
  tint: '6,6,10', depth: .66, hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'stomp', settle: [820, 420], power: 3,
  motif: (ctx, stage, g, S) => {
    moonRise(stage, g, S, .62);
    claws(ctx.scene, stage, { left: g.slot.left - g.W * .2, top: g.slot.top, width: g.W * 1.4, height: g.H }, 'claw-ember', S - 120, ctx.mine ? 1 : -1);
  },
};

// 11. 떼껄룩 — 옆에서 덮쳐 들며 발톱 → 고른 상대를 세 줄로 할퀴어 공격력 1·기절, 빠진 힘이 체력으로 돌아옴
L['떼껄룩'] = {
  style: 'claw',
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
  style: 'clawNeon',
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
  style: 'roar',
  sheets: ['ring-pale', 'shock-pale', 'aura-gold', 'radial-gold', 'rubble', 'smoke-char', 'spark-gold', 'dust-ring', 'glow-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', aura: 'aura-gold', flash: '255,236,200' },
  tint: '10,8,4', depth: .64, hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'stomp', settle: [760, 400], power: 3,
  motif: (ctx, stage, g, S) => { stage.spawn({ sheet: 'glow-gold', x: g.c.x, y: g.base, size: g.W, size1: g.W * 2.2, sy: .34, life: S + 200, alpha: .5, fadeIn: .5, fadeOut: .8, ease: 'in' }); ctx.scene.sound(SYN('tension-drums.wav'), 30, 0, 6); },
  link: (ctx, S, pal) => {
    const fx = readEffects(ctx);
    if (fx.selfAttack <= 0 && fx.selfHealth <= 0) return onlyEntrance(ctx, S);
    const { scene, slot } = ctx, A = center(slot), W = slot.width;
    const stage = scene.vfx('link', around([slot], W * 1.4));
    const HIT = S + T(ctx, 380, 160);
    // 숨을 크게 들이쉬듯 기운이 모였다가 → 포효 '쾅' = 두 배
    scene.later(() => stage.spawn({ sheet: 'speedlines', x: A.x, y: A.y, size: W * 3, size1: W * 1, life: HIT - S - 40, alpha: .5, fadeIn: .2, fadeOut: .3, ease: 'in' }), S + 40);
    scene.later(() => {
      stage.hitStop(60);
      hitAt(stage, scene, pal.style ?? 'star', A, W, 1.2, true);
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
  style: 'gear',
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
        scene.later(() => { hitAt(stage, scene, pal.style ?? 'star', A, W, .6, true); popNumber(scene, A.x + rand(-8, 8), slot.top + slot.height * .2, '+1', 0, 'gold'); }, FLY);
      }, start + i * step);
      scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 40, start + i * step + FLY, 6, 1 + i * .05);
    }
    const HIT = start + (n - 1) * step + FLY + 30;
    scene.later(() => { stage.spawn({ sheet: 'ring-steel', x: A.x, y: A.y, size: W * 1.2, size1: W * 2.2, life: 480, alpha: .8, frame: 'life' }); hitAt(stage, scene, pal.style ?? 'star', A, W, 1.2, true); ctx.shake(9, A.x, A.y, 0); }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1);
    scene.sound(SYN('stat-up.mp3'), 48, HIT, 7);
    scene.closeVfx(HIT + 1200);
    return HIT;
  },
};

// 15. 로지양 — 카드가 빙그르 뒤집혀 등장 → 손패가 회오리로 덱에 빨려 들고 새 카드가 쏟아짐
L['로지양'] = {
  style: 'cards',
  sheets: ['card-gold', 'radial-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'aura-gold', 'dust-ring', 'star-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', aura: 'aura-gold', flash: '255,236,190' },
  tint: '10,8,2', hover: hoverSparks('spark-gold', 90), motion: 'flip', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => {
    stage.spawn({ sheet: 'swirl-gold', x: g.c.x, y: g.c.y, size: g.W * 1.2, size1: g.W * 2, life: S + 300, alpha: .7, vrot: .006, fadeIn: .2, fadeOut: .6 });
    for (let i = 0; i < (ctx.scene.low ? 6 : 12); i++) {
      const a = (i / 12) * Math.PI * 2, r = g.W * 1.1;
      stage.spawn({ sheet: 'card-gold', frame: i % 5, rot: a, x: g.c.x + Math.cos(a) * r, y: g.c.y + Math.sin(a) * r * .5, size: g.W * .26, vx: -Math.sin(a) * .25 - Math.cos(a) * .12, vy: (Math.cos(a) * .25 - Math.sin(a) * .12) * .5, vrot: .02, life: S * .8, delay: i * 18, alpha: 1, fadeIn: .1, fadeOut: .4, ease: 'linear' });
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
      fly(stage, P0, D, FLY, { sheet: 'card-gold', frame: 0, size: W * .4, size1: W * .28, vrot: .03, alpha: 1 }, -80 - i * 10);
      fly(stage, P0, D, FLY, { sheet: 'spark-gold', size: 13, stretch: 1.5, alpha: 1 }, -80 - i * 10);
    }, OUT + i * 30);
    scene.later(() => stage.spawn({ sheet: 'swirl-gold', x: D.x, y: D.y, size: deck.width * 1.4, size1: deck.width * .6, vrot: .03, life: 420, alpha: .8, fadeIn: .05, fadeOut: .5, ease: 'in' }), OUT + FLY);
    // 덱 → 손패(새 카드가 쏟아짐) = 효과
    const IN = OUT + FLY + T(ctx, 120, 60);
    for (let i = 0; i < n; i++) scene.later(() => {
      const P1 = { x: hand.left + hand.width * (i + .5) / n, y: Hc.y };
      fly(stage, D, P1, FLY, { sheet: 'star-gold', size: W * .26, vrot: .03, alpha: 1 }, -90);
    }, IN + i * 30);
    const HIT = IN + FLY + (n - 1) * 30;
    scene.later(() => { hitAt(stage, scene, pal.style ?? 'star', Hc, W, 1, true); }, HIT);
    scene.sound(VENDOR('hs-mixes/card-draw.wav'), 54, OUT, 7);
    scene.sound(VENDOR('hs-mixes/card-draw.wav'), 54, IN, 7, 1.1);
    scene.closeVfx(HIT + 1000);
    return HIT;
  },
};

// 16. 리온 — 세로로 내리긋는 금빛 검선이 칸을 가르고, 그 틈이 좌우로 열리며 리온이 드러남
L['리온'] = {
  style: 'sword',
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
    ctx.scene.later(() => stage.spawn({ sheet: 'flare-gold', x: g.c.x, y: g.slot.top + g.H * .2, size: g.W * .5, size1: g.W * 1.8, life: 260, alpha: .9, fadeIn: .05, fadeOut: .5 }), S - 60);
  },
};

// 17. 도적왕 브리간다 — 금화가 '촤르르' 터져 오르며 튀어나옴 → (수배 수만큼) 금화가 골드 칸으로
L['도적왕 브리간다'] = {
  style: 'coins',
  sheets: ['coin-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'foam-gold', 'dust-ring', 'smoke-char'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,230,170' },
  tint: '10,7,2', hover: hoverSparks('spark-gold', 80), motion: 'pop', settle: [700, 380], power: 2,
  motif: (ctx, stage, g, S) => {
    const t = S * .3;
    ctx.scene.later(() => {
      for (let i = 0; i < (ctx.scene.low ? 9 : 18); i++) {
        const a = -Math.PI / 2 + rand(-1, 1), sp = rand(.35, .8);
        stage.spawn({ sheet: 'coin-gold', frame: 'life', x: g.c.x, y: g.base - g.H * .1, size: g.W * rand(.15, .24), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: .0022, vrot: rand(-.03, .03), life: rand(800, 1100), alpha: 1, fadeIn: .02, fadeOut: .8, ease: 'linear' });
      }
    }, t);
    ctx.scene.sound(VENDOR('kenney/rpg/handle_coins.ogg'), 64, t, 7);
    ctx.scene.sound(SYN('coin-tick.mp3'), 44, t + 200, 6);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { handProj: 'coin-gold' }),
};

// 18. 무지개 구슬마스터 — 바닥 금빛 마법진 위로 솟아오름 → 종류마다 다른 색 구슬이 날아와 박힐 때마다 +2/+2
L['무지개 구슬마스터'] = {
  style: 'orbs',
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
        scene.later(() => { stage.spawn({ sheet: cols[i % 6], x: A.x, y: A.y, size: W * .8, size1: W * 1.2, life: 300, alpha: .45, fadeIn: .01, fadeOut: .4 }); hitAt(stage, scene, 'orbs', A, W, .4, true); popNumber(scene, A.x + rand(-8, 8), slot.top + slot.height * .2, '+2', 0, 'gold'); }, FLY);
      }, start + i * step);
      scene.sound(SYN('coin-tick.mp3'), 44, start + i * step + FLY, 6, 1 + i * .06);
    }
    const HIT = start + (n - 1) * step + FLY + 30;
    scene.later(() => { stage.spawn({ sheet: 'circle-gold', x: A.x, y: A.y, size: W * 1.2, size1: W * 2, life: 600, alpha: .8, fadeIn: .01, fadeOut: .5, vrot: .004 }); hitAt(stage, scene, pal.style ?? 'star', A, W, 1.3, true); ctx.shake(10, A.x, A.y, 0); }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1);
    scene.sound(SYN('stat-up.mp3'), 50, HIT, 7);
    scene.closeVfx(HIT + 1300);
    return HIT;
  },
};

// 19. 소버린 — '탕!' 총구 섬광과 화약 연기, 연기 속에서 걸어 나옴
L['소버린'] = {
  style: 'gun',
  sheets: ['flash-white', 'radial-gold', 'smoke-char', 'spark-gold', 'shock-pale', 'dust-ring', 'glow-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', flash: '255,240,210' },
  tint: '8,6,4', hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'fade', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => {
    const shot = 60;
    ctx.scene.later(() => {
      const mx = g.c.x + (ctx.mine ? 1 : -1) * g.W * .3, my = g.slot.top + g.H * .35;
      stage.spawn({ sheet: 'flash-white', x: mx, y: my, size: g.W * .6, size1: g.W * 1.2, life: 90, alpha: .9, fadeIn: .01, fadeOut: .2 });
      stage.spawn({ sheet: 'flare-gold', x: mx, y: my, size: g.W * .4, size1: g.W * 1.6, life: 160, alpha: 1, fadeIn: .01, fadeOut: .3 });
      for (let i = 0; i < (ctx.scene.low ? 5 : 9); i++) stage.spawn({ sheet: 'smoke-char', x: g.c.x + rand(-.5, .5) * g.W, y: g.c.y + rand(-.3, .4) * g.H, size: g.W * rand(.7, 1), size1: g.W * rand(1.3, 1.7), vx: rand(-.03, .03), vy: -rand(.01, .04), rot: rand(0, 6.28), life: S + 400, delay: i * 15, alpha: .75, fadeIn: .05, fadeOut: .5, ease: 'linear' });
    }, shot);
    ctx.scene.sound(SFX('combat-hit-6-9.wav'), 70, shot, 8);
    ctx.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 40, shot, 6, 1.4);
  },
};

// 20. 위마리 — 금빛 술 거품이 '촥' 튀며 건배하듯 통통 튀어나옴
L['위마리'] = {
  style: 'foam',
  sheets: ['foam-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring', 'glow-mint'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,236,190' },
  tint: '8,6,2', hover: (u, h, W, box, scene) => [u.emit(scene.low ? 160 : 80, () => u.spawn({ sheet: 'bubble-gold', x: h.x + rand(-.5, .5) * W, y: box.top + box.height * rand(.6, 1), size: W * rand(.06, .12), vy: -rand(.06, .12), vx: rand(-.02, .02), life: rand(700, 1000), alpha: .9, fadeIn: .2, fadeOut: .5 }))],
  motion: 'pop', settle: [700, 380], power: 1,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => {
      for (let i = 0; i < 4; i++) stage.spawn({ sheet: 'foam-gold', frame: i, x: g.c.x + (i - 1.5) * g.W * .3, y: g.base - g.H * rand(.2, .4), size: g.W * rand(.9, 1.2), rot: rand(-.4, .4), life: 520, delay: i * 30, alpha: .8, fadeIn: .02, fadeOut: .6 });
      for (let i = 0; i < (ctx.scene.low ? 8 : 16); i++) stage.spawn({ sheet: 'bubble-gold', x: g.c.x + rand(-.5, .5) * g.W, y: g.base - g.H * .2, size: g.W * rand(.06, .12), vy: -rand(.1, .25), vx: rand(-.08, .08), ay: .0002, life: rand(700, 1000), alpha: 1, fadeIn: .05, fadeOut: .6 });
    }, S * .35);
    ctx.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 44, S * .35, 6);
  },
};

// 21. 조킹루이지 — 트럼프처럼 빙그르 뒤집혀 등장 → 양옆으로 카드 두 장을 던지면 그 칸에 '디 어쏘리티'가 튀어나옴
L['조킹루이지'] = {
  style: 'joker',
  sheets: ['circle-violet', 'glow-neon', 'spark-rainbow', 'burst-violet', 'shock-violet', 'dust-ring', 'spark-gold'],
  pal: { glow: 'glow-neon', spark: 'spark-gold', smoke: 'smoke-violet', shock: 'shock-violet', burst: 'burst-violet', flash: '230,200,255' },
  tint: '10,4,14', hover: (u, h, W, box, scene) => [u.emit(scene.low ? 140 : 70, () => u.spawn({ sheet: 'spark-rainbow', frame: Math.floor(rand(0, 6)), x: h.x + rand(-.55, .55) * W, y: box.top + box.height * rand(.4, 1), size: rand(10, 14), vy: -rand(.06, .12), life: rand(600, 900), alpha: 1, fadeIn: .1, fadeOut: .5 }))],
  motion: 'flip', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => { circle(stage, g, 'circle-violet', S, 1.7); ctx.scene.sound(SYN('dodge-whoosh.mp3'), 40, S * .3, 6, 1.3); },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { proj: 'glow-neon', projSize: .22, arc: -70 }),
};

// 22. 조킹루이지(로마니 마피아) — 먹빛 연기 속에서 지팡이로 바닥을 '탁', 무적의 막이 한 번 번쩍
L['조킹루이지(로마니 마피아)'] = {
  style: 'ink',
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
};

// 23. 퀘스쳔 — 칸 위로 폭죽이 '팡팡' 터지며 톡 튀어나옴 → 비용 1 이하 아군마다 불꽃이 날아가 +1/+1·기습
L['퀘스쳔'] = {
  style: 'firework',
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
  style: 'star',
  sheets: ['star-gold', 'radial-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,236,190' },
  tint: '8,6,2', hover: hoverSparks('spark-gold', 90), motion: 'drop', settle: [640, 360], power: 2,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => {
      stage.spawn({ sheet: 'halo-rays-gold', x: g.c.x, y: g.c.y, size: g.W * .8, size1: g.W * 2.2, vrot: .003, life: 520, alpha: .7, fadeIn: .05, fadeOut: .5 });
      stage.spawn({ sheet: 'twinkle-gold', x: g.c.x, y: g.slot.top + g.H * .25, size: g.W * .6, size1: g.W * 1.1, vrot: .01, life: 520, alpha: 1, fadeIn: .05, fadeOut: .5 });
    }, S);
    ctx.scene.sound(SYN('crowd-stomp-clap.mp3'), 34, S, 6);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { proj: 'star-gold', projSize: .32, stamp: '+2' }),
};

// 25. 헬퍼 — 민트빛 반짝임 속에서 통통 튀어 등장 → 반짝이는 카드 한 장이 손패로(‘냥냥 펀치’)
L['헬퍼'] = {
  style: 'paw',
  sheets: ['glow-mint', 'spark-mint', 'shock-pale', 'dust-ring', 'star-gold'],
  pal: { glow: 'glow-mint', spark: 'spark-mint', smoke: 'smoke-char', shock: 'shock-pale', flash: '210,255,236' },
  tint: '2,8,6', hover: hoverSparks('spark-mint', 90), motion: 'pop', settle: [660, 360], power: 1,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => radial(stage, ctx.scene.low ? 8 : 14, (a) => ({ sheet: 'bubble-mint', x: g.c.x, y: g.c.y, size: g.W * rand(.08, .14), vx: Math.cos(a) * .3, vy: Math.sin(a) * .3, drag: .004, life: 600, alpha: 1, fadeIn: .05, fadeOut: .5 })), S * .45);
    ctx.scene.sound(VENDOR('kenney/interface/bong_001.wav'), 40, S * .45, 6);
  },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { handProj: 'glow-mint' }),
};

// 26. 하늘을 떨구는 자 — 화면 앞에서 덮쳐 바닥을 망치로 내려찍듯 '쾅'(땅이 갈라지고 돌 파편)
L['하늘을 떨구는 자'] = {
  style: 'bolt',
  sheets: ['rubble', 'thunder-steel', 'shock-pale', 'smoke-char', 'spark-gold', 'dust-ring', 'shards-obsidian', 'ring-pale'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale', flash: '240,236,226' },
  tint: '6,6,6', depth: .64, hover: hoverSmoke('smoke-char', 'spark-gold'), motion: 'stomp', settle: [780, 400], power: 3,
  motif: (ctx, _stage, _g, _S) => { ctx.scene.sound(SYN('tension-drums.wav'), 30, 0, 6); },
};

// 27. 나토마토(에스페란사) — 하늘에 별 폭죽이 터지고, 루차도르처럼 높이 뛰어올라 덮쳐 내려앉음
L['나토마토(에스페란사)'] = {
  style: 'lucha',
  sheets: ['star-gold', 'spark-rainbow', 'radial-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', flash: '255,236,190' },
  tint: '6,6,10', hover: () => [],
  motion: 'pounce', settle: [760, 400], power: 3,
  motif: (ctx, stage, g, S) => {
    for (let k = 0; k < 3; k++) {
      const x = g.c.x + (k - 1) * g.W * .9, y = g.slot.top - g.H * rand(.2, .5), t = S * (.1 + k * .18);
      ctx.scene.later(() => {
        radial(stage, ctx.scene.low ? 6 : 10, (a) => ({ sheet: 'spark-gold', stretch: 2, x, y, size: g.W * rand(.14, .2), vx: Math.cos(a) * .3, vy: Math.sin(a) * .3, ay: .0006, drag: .003, vrot: .02, life: rand(550, 800), alpha: 1, fadeIn: .01, fadeOut: .5 }));
      }, t);
      ctx.scene.sound(VENDOR('kenney/scifi/explosion_crunch_000.ogg'), 30, t, 5, 1.5);
    }
  },
};

// 28. 플래티넘 구슬마스터(좀비) — 연둣빛 독안개 웅덩이에서 덜컥거리며 기어 올라옴, 찢긴 망토 조각이 흩날림
// → 망토 조각(혼)이 언데드 아군에게 날아가 +2/+2, 그 힘이 돌아와 공격력 증가
L['플래티넘 구슬마스터(좀비)'] = {
  style: 'toxic',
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
  style: 'blood',
  sheets: ['aura-blood', 'glow-crimson', 'spark-crimson', 'blast-blood', 'shock-blood', 'smoke-blood', 'dust-ring'],
  pal: { glow: 'glow-crimson', spark: 'spark-crimson', smoke: 'smoke-blood', shock: 'shock-blood', aura: 'aura-blood', flash: '255,200,190', stamp: 'crimson' },
  tint: '20,2,4', depth: .68, hover: hoverSmoke('smoke-blood', 'spark-crimson'), motion: 'pulse', settle: [900, 420], power: 3,
  motif: (ctx, stage, g, S) => {
    for (const t of [.14, .42, .74]) {
      ctx.scene.later(() => stage.spawn({ sheet: 'aura-blood', x: g.c.x, y: g.c.y, size: g.W * 1.2, size1: g.W * 2, life: 300, alpha: .9, frame: 'life', fadeIn: .05, fadeOut: .5 }), S * t);
      ctx.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 60, S * t, 7);
    }
  },
};

// 42. 마왕 벨모르트(강림) — 검은 날개가 양쪽으로 크게 펼쳐지며 천천히 강림, 날개짓에 깃털이 흩날림
L['마왕 벨모르트(강림)'] = {
  style: 'wings',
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
};

// 43. 오메가 좀비 — 연둣빛 영혼들이 소용돌이치며 모이고, 무덤 흙을 뚫고 기어 나옴
L['오메가 좀비'] = {
  style: 'souls',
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
  style: 'holy',
  sheets: ['aura-gold', 'radial-gold', 'ring-pale', 'shock-gold', 'spark-gold', 'glow-gold', 'dust-ring', 'pillar-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', aura: 'aura-gold', flash: '255,240,210' },
  tint: '10,8,2', depth: .64, hover: hoverSparks('spark-gold', 80), motion: 'slash', settle: [800, 420], power: 3,
  motif: (ctx, stage, g, S) => {
    stage.spawn({ sheet: 'pillar-gold', x: g.c.x, y: g.slot.top - g.H * .6, size: g.W * .8, sy: g.H * 2.6 / (g.W * .8 * 4), life: S, alpha: .45, fadeIn: .4, fadeOut: .2, ease: 'linear' });
    ctx.scene.later(() => stage.spawn({ sheet: 'pillar-gold', x: g.c.x, y: g.c.y, size: g.W * .4, sy: g.H * 1.2 / (g.W * .4 * 4), life: 200, alpha: 1, fadeIn: .05, fadeOut: .4 }), S * .45);
    ctx.scene.sound(VENDOR('kenney/rpg/knife_slice.ogg'), 60, S * .45, 7, .8);
  },
  link: (ctx, S, pal) => {
    const fx = readEffects(ctx), grave = ctx.graveBox();
    if (fx.selfAttack <= 0 || !grave) return linkPost(ctx, S, pal);
    const { scene, slot } = ctx, A = center(slot), W = slot.width, G = center(grave);
    const stage = scene.vfx('link', around([slot, grave], W * .8));
    const GO = S + T(ctx, 160, 60), FLY = T(ctx, 420, 300), n = scene.low ? 4 : 8;
    scene.later(() => stage.spawn({ sheet: 'halo-rays-gold', x: G.x, y: G.y, size: grave.width * .8, size1: grave.width * 2, vrot: .004, life: 420, alpha: .8, fadeIn: .05, fadeOut: .5 }), GO - 120);
    for (let i = 0; i < n; i++) scene.later(() => fly(stage, G, A, FLY, { sheet: 'twinkle-gold', size: W * .5, size1: W * .3, vrot: .02, alpha: 1 }, -50 - i * 8), GO + i * 25);
    const HIT = GO + FLY + (n - 1) * 25;
    scene.later(() => { hitAt(stage, scene, pal.style ?? 'star', A, W, 1.2, true); ctx.shake(10, A.x, A.y, 0); }, HIT);
    punchCard(scene, cardNode(ctx.instanceId), HIT, 1.1);
    scene.sound(SYN('stat-up.mp3'), 50, HIT, 7);
    scene.closeVfx(HIT + 1200);
    return HIT;
  },
};

// 45. 위마리(각성) — 금빛 빛줄기 비가 내리는 가운데 천천히 내려앉음
L['위마리(각성)'] = {
  style: 'rain',
  sheets: ['pillar-gold', 'glow-gold', 'spark-gold', 'shock-gold', 'dust-ring', 'foam-gold', 'aura-gold'],
  pal: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold', aura: 'aura-gold', flash: '255,240,210' },
  tint: '8,6,2', hover: hoverSparks('spark-gold', 80), motion: 'float', settle: [920, 440], power: 2,
  motif: (ctx, stage, g, S) => {
    keepEmit(ctx.scene, stage.emit(ctx.scene.low ? 60 : 30, () => {
      const x = g.c.x + rand(-1.3, 1.3) * g.W, w = rand(10, 16), len = g.H * rand(.3, .5);
      stage.spawn({ sheet: 'pillar-gold', x, y: g.slot.top - g.H * .9, size: w, sy: len / (w * 4), vy: .9, life: g.H * 1.9 / .9, alpha: rand(.5, .9), fadeIn: .1, fadeOut: .3, ease: 'linear' });
    }, S));
    stage.spawn({ sheet: 'halo-rays-gold', x: g.c.x, y: g.slot.top, size: g.W * 1.2, size1: g.W * 1.8, vrot: .001, life: S + 300, alpha: .55, fadeIn: .2, fadeOut: .7 });
  },
};

// 46. 하늘을 떨구는 자(각성) — 26번보다 더 크게: 내려찍는 순간 포효 충격파
L['하늘을 떨구는 자(각성)'] = {
  ...L['하늘을 떨구는 자'],
  sheets: [...L['하늘을 떨구는 자'].sheets, ...styleSheets('roar')],
  settle: [820, 420],
  // 각성: 번개에 더해 포효가 땅을 한 번 더 갈라 놓음
  boom: (ctx, stage, g) => { ctx.scene.later(() => hitAt(stage, ctx.scene, 'roar', g.c, g.W, 1.25), 140); },
};

// 47. 여울의 보디가드 — 자주 나오므로 짧게: 툭 내려서며 선글라스 '반짝'
L['여울의 보디가드'] = {
  style: 'shades',
  sheets: ['twinkle-gold', 'glow-pale', 'spark-gold', 'shock-pale', 'dust-ring'],
  pal: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale' },
  tint: '4,4,4', depth: .4, hover: () => [], motion: 'quick', settle: [300, 220], power: 1,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => stage.spawn({ sheet: 'twinkle-gold', x: g.c.x + g.W * .12, y: g.slot.top + g.H * .22, size: g.W * .12, size1: g.W * .34, vrot: .02, life: 320, alpha: 1, fadeIn: .2, fadeOut: .5 }), S + 60);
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
  scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 56, 60, 7);
  scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 60, HIT * .55, 7);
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
// ─────────────────────────────────────────── 5차(2026-12-20): 새 레전더리·챔피언 20장(공개·미공개·비활성)
const PALS = {
  crimson: { glow: 'glow-crimson', spark: 'spark-crimson', smoke: 'smoke-blood', shock: 'shock-blood' },
  steel: { glow: 'glow-cyan', spark: 'spark-steel', smoke: 'smoke-steel', shock: 'shock-steel' },
  pale: { glow: 'glow-pale', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-pale' },
  gold: { glow: 'glow-gold', spark: 'spark-gold', smoke: 'smoke-char', shock: 'shock-gold' },
  violet: { glow: 'glow-neon', spark: 'spark-neon', smoke: 'smoke-violet', shock: 'shock-violet' },
  green: { glow: 'glow-green', spark: 'spark-green', smoke: 'smoke-green', shock: 'shock-pale' },
} satisfies Record<string, Pal>;
/** 카드가 나타나는 동안 위에서 내려오는 상징 하나(조준경·책·포스터 등) */
const descend = (sheet: SheetKey, size: number, opt: Partial<Spec> = {}) => (ctx: SigCtx, stage: Stage, g: Geo, S: number) => {
  stage.spawn({ sheet, x: g.c.x, y: g.c.y - g.H * .9, size: g.W * size * 1.6, size1: g.W * size, vy: g.H * .9 / Math.max(200, S * .8), life: Math.max(200, S * .8), alpha: .95, fadeIn: .15, fadeOut: .15, ease: 'out', ...opt });
};

// 헌터 에델바이스 — 붉은 조준경이 내려와 조여 들고, 뼈 도끼 X자 → 수배 대상에게 뼈 도끼가 날아가 박힘
L['헌터 에델바이스'] = {
  style: 'hunt', sheets: ['reticle-crimson', 'bone-ivory', 'swing-pale'], pal: PALS.crimson,
  tint: '12,3,4', hover: hoverSparks('spark-crimson', 110), motion: 'pounce', settle: [720, 380], power: 2,
  motif: descend('reticle-crimson', 1.2, { vrot: -.004 }),
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { stamp: 'WANTED' }),
};
// 헌터 에델바이스(본모습) — 하늘에서 검붉은 숨결이 쏟아지며 뼈 용이 내려앉음
L['헌터 에델바이스(본모습)'] = {
  style: 'dragon', sheets: ['fire-crimson', 'spikes-crimson'], pal: PALS.crimson,
  tint: '14,2,3', depth: .72, hover: hoverSmoke('smoke-blood', 'spark-crimson'), motion: 'drop', settle: [900, 520], power: 3, stageMargin: 1.6,
  motif: (ctx, stage, g, S) => {
    ctx.scene.later(() => stage.spawn({ sheet: 'speedlines', x: g.c.x, y: g.c.y, size: g.W * 3.2, size1: g.W * 2.2, life: S * .6, alpha: .45, fadeIn: .2, fadeOut: .3, ease: 'in' }), S * .3);
    ctx.scene.sound(VENDOR('fx-sfx/magic-launch.mp3'), 50, S * .3, 6, .5);
  },
  trigger: true,
};
// 가람 바르케인 — 바람처럼 옆에서 쓸고 들어와 가로 베기 → 바람 칼날이 상대 모두에게
L['가람 바르케인'] = {
  style: 'gale', sheets: ['streak-pale', 'swing-steel'], pal: PALS.steel,
  tint: '4,8,10', hover: hoverSparks('spark-steel', 90), motion: 'slash', settle: [640, 340], power: 2,
  motif: (ctx, stage, g, S) => {
    for (let i = 0; i < (ctx.scene.low ? 5 : 10); i++) ctx.scene.later(() => stage.spawn({ sheet: 'streak-pale', x: g.c.x - g.W * 1.6, y: g.c.y + rand(-.6, .6) * g.H, size: g.W * rand(.8, 1.4), vx: g.W * 3.4 / 240, life: 240, alpha: .85, fadeIn: .1, fadeOut: .4, ease: 'linear' }), i * 30);
    ctx.scene.sound(SYN('dodge-whoosh.mp3'), 58, 0, 6, 1.2);
  },
};
// 리브, 지식의 천사 — 펼쳐진 책장이 소용돌이치며 내려옴 → 아군 한 명에게 책장이 날아가 '지식의 기사' 임명
L['리브, 지식의 천사'] = {
  style: 'tome', sheets: ['wing-page', 'tome-open', 'glyph-pale', 'crest-knight', 'page-pale', 'rune-pale', 'feather-pale'], pal: PALS.pale,
  tint: '6,6,12', motion: 'float', settle: [980, 460], power: 2, stageMargin: 1.6, hoverMargin: 1,
  // 떠 있을 때: 책장으로 된 날개가 카드 뒤에서 한 장씩 펴진다
  hover: (u, h, W) => { wings(u, 'wing-page', h.x, h.y, W * 2.9, { open: 680, hold: 5000 }); return []; },
  motif: (ctx, stage, g, S) => {
    const { scene } = ctx, low = scene.low;
    // 칸 바닥에 거대한 책이 '촤르륵' 펼쳐지고
    stage.spawn({ sheet: 'tome-open', x: g.c.x, y: g.base - g.H * .08, size: g.W * .5, size1: g.W * 2.3, sy: .62, life: S + 1500, alpha: 1, fadeIn: .05, fadeOut: .78, ease: 'out' });
    stage.spawn({ sheet: 'glow-pale', x: g.c.x, y: g.base, size: g.W * 1.2, size1: g.W * 2.6, sy: .4, life: S + 500, alpha: .4, fadeIn: .3, fadeOut: .5 });
    // 책에서 빛나는 글자가 나선으로 솟아 카드를 써 내려간다
    keepEmit(scene, stage.emit(low ? 60 : 26, () => glyphRise(stage, g.c.x, g.base, g.W, g.H), S + 260));
    for (let i = 0; i < 4; i++) scene.sound(VENDOR('hs-mixes/card-draw.wav'), 40 + i * 6, i * 110, 6, .6 + i * .1);
    scene.sound(VENDOR('hs-mixes/legendary-riser.wav'), 34, Math.max(0, S - 700), 6, 1.2);
    wings(stage, 'wing-page', g.c.x, g.c.y, g.W * 4.3, { delay: S - 60, open: T(ctx, 420, 260), hold: T(ctx, 1000, 420), fade: 560 });
    scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 60, S - 60, 7, .7);
  },
  // 임명: 책에서 글자 행렬이 흘러나와 아군을 휘감고 → 문장이 새겨지며 책장 날개가 돋는다
  link: (ctx, S, pal) => {
    const { scene, slot } = ctx, ally = allyTarget(ctx), v = ally ? ctx.rectOf(ally) : null;
    if (!v) return linkPost(ctx, S, pal);
    const A = center(slot), B = center(v), V = v.width, base = slot.top + slot.height * .95;
    const stage = scene.vfx('link', around([slot, v], V * 2.2)), low = scene.low;
    const GO = S + T(ctx, 420, 80), FLY = T(ctx, 560, 320), HIT = GO + FLY;
    knightStage(ctx, v, HIT, '6,6,14');
    stage.spawn({ sheet: 'tome-open', x: A.x, y: base - slot.height * .08, size: slot.width * .8, size1: slot.width * 2, sy: .62, life: HIT + 300, alpha: 1, fadeIn: .08, fadeOut: .75, ease: 'out' });
    wings(stage, 'wing-page', A.x, A.y, slot.width * 3.6, { delay: Math.max(0, GO - 320), open: 320, hold: FLY - 120, fade: 320 });
    scene.sound(VENDOR('hs-mixes/card-draw.wav'), 60, S, 7, .7); scene.sound(VENDOR('hs-mixes/card-draw.wav'), 54, S + 130, 7, .85);
    // 두 줄의 글자 행렬(위·아래로 휘어 감김)
    const n = low ? 12 : 26;
    for (let i = 0; i < n; i++) { const up = i % 2 ? 1 : -1, d = GO - 160 + i * (FLY - 260) / n; scene.later(() => fly(stage, { x: A.x + rand(-.3, .3) * V, y: base - V * .1 }, B, 400, { sheet: 'glyph-pale', frame: i % 8, size: V * .46, size1: V * .3, alpha: 1 }, up * V * rand(.5, .9) - V * .5), Math.max(0, d)); }
    scene.sound(VENDOR('fx-sfx/magic-launch.mp3'), 44, GO, 7, 1.2);
    // 아군 둘레를 도는 글자 고리
    const ring = low ? 8 : 14, R = V * .82;
    for (let i = 0; i < ring; i++) scene.later(() => {
      const a0 = i / ring * Math.PI * 2, t0 = performance.now(); let k = 0;
      // 작은 조각을 이어 붙여 원을 돈다
      const hop = () => { const a = a0 + (performance.now() - t0) * .0042; stage.spawn({ sheet: 'glyph-pale', frame: i % 8, x: B.x + Math.cos(a) * R, y: B.y + Math.sin(a) * R * .95, size: V * .34, vx: -Math.sin(a) * R * .0042, vy: Math.cos(a) * R * .0042, life: 130, alpha: .95, fadeIn: .25, fadeOut: .7, ease: 'linear' }); if (++k < 8) scene.later(hop, 85); };
      hop();
    }, HIT - 330);
    scene.later(() => {
      stage.hitStop(50);
      crest(stage, 1, B.x, B.y, V, 170);
      wings(stage, 'wing-page', B.x, B.y, V * 3.6, { delay: 200, open: 340, hold: 480, fade: 480 });
      stage.spawn({ sheet: 'flare-pale', x: B.x, y: B.y, size: V * .8, size1: V * 2.6, life: 280, delay: 160, alpha: .9, fadeIn: .02, fadeOut: .4, ease: 'out' });
      for (let i = 0; i < (low ? 5 : 10); i++) { const a = i / 10 * 6.28; stage.spawn({ sheet: 'page-pale', frame: i % 4, x: B.x, y: B.y, size: V * rand(.2, .3), vx: Math.cos(a) * .36, vy: Math.sin(a) * .28 - .12, ay: .0004, drag: .003, rot: a, vrot: rand(-.02, .02), life: rand(800, 1100), delay: 170, alpha: 1, fadeIn: .02, fadeOut: .55 }); }
      ctx.shake(7, B.x, B.y, 160);
    }, HIT);
    punchCard(scene, cardNode(ally!), HIT + 165, 1);
    rankStamp(scene, B.x, v.top - 8, '지식의 기사', HIT + 260, 'violet');
    scene.sound(VENDOR('hs-mixes/board-knock.wav'), 60, HIT + 160, 8); scene.sound(SYN('stat-up.mp3'), 50, HIT + 170, 7); scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 56, HIT + 200, 7, .7);
    scene.closeVfx(HIT + 2100);
    return HIT + 160;
  },
};
// 스타킬러 — 상대 필드에 사슬을 끌며 내려꽂힘(수배된 카드들은 별 표식과 함께 처형)
L['스타킬러'] = {
  // 2026-12-20 대표님 요청: '공포의 추적자'가 다가오는 느낌.
  // 불이 꺼지듯 깜빡이며 판이 어두워짐 → 심장 소리·무거운 발소리가 다가옴 → 어둠 속에 붉은 두 눈이 뜨고 깜빡임 → 눈이 가늘어지며 사라졌다가
  // 카드가 확 덮쳐 나타나며 검붉은 발톱 자국·사슬. 그다음 수배된 카드 처형(공통 연결: 조준 → 사슬).
  style: 'starkiller', sheets: ['chain-steel', 'star-gold', 'reticle-crimson', 'eyes-crimson', 'claw-crimson', 'glow-crimson', 'smoke-blood', 'smoke-char', 'spark-crimson'], pal: PALS.crimson,
  tint: '10,0,2', depth: .82, hover: hoverSmoke('smoke-char', 'spark-crimson'), motion: 'stalk', settle: [1900, 1800], power: 3, stageMargin: 1.8,
  // 2026-12-21 대표님: 연출 전에 큰 카드(그림이 아직 안 와서 검게)가 먼저 뜨는 게 별로 → 착지 전까지 카드를 숨기고, 그 시간부터 이미 불이 꺼지기 시작
  hideUntilLand: true,
  pre: (ctx) => {
    const { scene } = ctx, total = ctx.landing + 1900 + 900;
    starkillerDark(scene, 0, total, ctx.landing + 1900 + 150);
    scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 80, 120, 7, .7);
    screenFlash(scene, Math.max(0, ctx.landing - 260), '0,0,0', .8, 140);
  },
  motif: (ctx, stage, g, S) => {
    const { scene } = ctx, low = scene.low, { c, W, H } = g;
    const dir = ctx.mine ? -1 : 1;
    // 판 전체가 피처럼 검붉은 어둠에 잠김(판 위 전체 — 판 카드까지 어둠 속으로). 떠 있는 동안 이미 깔았으면 그대로 이어 간다
    if (!darkScenes.has(scene)) starkillerDark(scene, 0, S + 900, S + 150);
    // 고장 난 전등처럼 두세 번 '툭툭' 꺼짐(화면 맨 위 검은 막 — 투명도만)
    for (const [t, peak, ms] of [[60, .85, 150], [250, .7, 90], [330, .9, 220], [S * .62, .95, 160]] as const) screenFlash(scene, t, '0,0,0', peak, ms);
    // 바닥을 기는 검붉은 안개
    for (let i = 0; i < (low ? 4 : 8); i++) {
      const x0 = c.x + dir * W * rand(1.6, 2.4), y0 = g.base - H * rand(0, .25);
      scene.later(() => stage.spawn({ sheet: i % 2 ? 'smoke-blood' : 'smoke-char', x: x0, y: y0, size: W * .8, size1: W * 1.6, vx: -dir * W * 1.6 / S, vy: -.01, rot: rand(0, 6.28), vrot: rand(-.0006, .0006), life: S * .9, alpha: .55, fadeIn: .25, fadeOut: .45, ease: 'linear' }), i * S * .07);
    }
    // 심장 소리(점점 빨라짐) + 낮게 깔리는 울림
    scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), 72, 0, 7, .42);
    scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 88, 80, 8, .8);
    scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 92, S * .42, 8, .95);
    scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 96, S * .7, 8, 1.15);
    // 다가오는 무거운 발소리 셋(점점 크게, 화면이 미세하게 울림) — 발자국 먼지가 칸 쪽으로 다가옴
    for (let i = 0; i < 3; i++) {
      const t = S * (.16 + i * .19), px = c.x + dir * W * (1.5 - i * .55);
      scene.sound(VENDOR('kenney/impact/impact_wood_heavy_000.ogg'), 70 + i * 10, t, 7, .5);
      scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 18 + i * 6, t + 40, 5, .45);
      ctx.shake(2 + i * 2, c.x, c.y, t);
      scene.later(() => stage.spawn({ sheet: 'dust-ring', x: px, y: g.base, size: W * .35, size1: W * (.8 + i * .2), sy: .35, life: 600, alpha: .35 + i * .1, frame: 'life', ease: 'out' }), t);
    }
    // 어둠 속 화면 한가운데에 붉은 두 눈: 뜨고 → 한 번 깜빡 → 노려봄 → 가늘어지며 사라짐 → 그 자리로 덮침
    const vw = window.innerWidth, vh = window.innerHeight, ew = Math.min(vw * .78, W * 3.2), ex = vw / 2, ey = vh * .4;
    const eyeStage = scene.vfx('horror-eyes', { left: ex - ew * .7, top: ey - ew * .45, width: ew * 1.4, height: ew * .9 });
    const eye = (t: number, life: number, a: number, sy: number, grow = 1.04) => scene.later(() => {
      eyeStage.spawn({ sheet: 'glow-crimson', x: ex - ew * .23, y: ey, size: ew * .7, size1: ew * .78, sy: .55, life, alpha: a * .6, fadeIn: .25, fadeOut: .3 });
      eyeStage.spawn({ sheet: 'glow-crimson', x: ex + ew * .23, y: ey, size: ew * .7, size1: ew * .78, sy: .55, life, alpha: a * .6, fadeIn: .25, fadeOut: .3 });
      eyeStage.spawn({ sheet: 'eyes-crimson', x: ex, y: ey, size: ew, size1: ew * grow, sy, life, alpha: a, fadeIn: .14, fadeOut: .25 });
    }, t);
    eye(S * .34, S * .16, .9, 1);
    eye(S * .52, S * .22, 1, 1, 1.08);
    eye(S * .74, S * .08, 1, .5, 1.1);
    // 마지막: 눈이 화면 쪽으로 확 달려듦(커지며 사라짐) → 곧바로 덮침
    scene.later(() => eyeStage.spawn({ sheet: 'eyes-crimson', x: ex, y: ey, size: ew * 1.05, size1: ew * 1.7, sy: .7, life: 150, alpha: 1, fadeIn: .05, fadeOut: .6, ease: 'in' }), S * .84);
    scene.sound(VENDOR('ko-synth/aim-tension.wav'), 70, S * .34, 7, .7);
    scene.sound(VENDOR('ko-synth/silence-smear.mp3'), 44, S * .74, 6, .6);
    // 덮치는 순간: 사슬이 사방으로 튀고 '촤악' 소리
    for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * .5, L = H * 1.4; scene.later(() => stage.spawn({ sheet: 'chain-steel', x: c.x + Math.cos(a) * L / 2, y: c.y + Math.sin(a) * L / 2, size: L * .3, size1: L, rot: a, life: 240, alpha: 1, fadeIn: .02, fadeOut: .4, ease: 'out' }), S * .86 + i * 40); }
    scene.sound(VENDOR('kenney/impact/impact_metal_medium_000.ogg'), 52, S * .86, 6, .8);
  },
  boom: (ctx, stage, g) => {
    // 착지 순간: 검붉은 발톱 자국 세 줄 + 핏빛 번쩍임 + 낮은 굉음
    const { scene } = ctx;
    claws(scene, stage, g.slot, 'claw-crimson', 0, ctx.mine ? 1 : -1);
    screenFlash(scene, 0, '120,0,10', .35, 160);
    scene.sound(VENDOR('kenney/scifi/low_frequency_explosion_000.ogg'), 60, 0, 8, .7);
    stage.spawn({ sheet: 'eyes-crimson', x: g.c.x, y: g.c.y - g.H * .14, size: g.W * .95, size1: g.W * 1.4, sy: .4, life: 360, alpha: .9, fadeIn: .02, fadeOut: .7, ease: 'out' });
  },
};
/** 스타킬러 어둠 막(판 위 전체, 투명도만 움직임). 같은 판에 두 번 깔지 않는다 */
const darkScenes = new WeakSet<Scene>();
function starkillerDark(scene: Scene, at: number, total: number, holdUntil: number) {
  darkScenes.add(scene);
  const dark = scene.el('ko-sig-dim', { background: 'radial-gradient(ellipse 80% 55% at 50% 42%, rgba(10,0,2,.86), rgba(3,0,1,.98))', opacity: '0' }, '', 297);
  scene.play(dark, [{ opacity: 0 }, { opacity: 1, offset: Math.min(.5, 300 / total) }, { opacity: 1, offset: Math.min(.98, holdUntil / total) }, { opacity: 0 }], total, at);
}
// 엄청난 현상수배서 — 바람에 날려 온 WANTED 종이가 판에 '탁' 박힘 → 퇴장 때 종이가 상대 모두에게 붙음
L['엄청난 현상수배서'] = {
  style: 'poster', sheets: ['poster-wanted', 'page-pale', 'streak-pale'], pal: PALS.gold,
  tint: '10,8,4', hover: hoverSparks('spark-gold', 150), motion: 'float', settle: [760, 360], power: 1,
  motif: (ctx, stage, g, S) => {
    stage.spawn({ sheet: 'poster-wanted', x: g.c.x - g.W * 1.4, y: g.c.y - g.H * .5, size: g.W * .9, size1: g.W * 1.1, vx: g.W * 1.4 / S, vy: g.H * .5 / S, rot: -.6, vrot: .6 / S, life: S, alpha: 1, fadeIn: .1, fadeOut: .1, ease: 'out' });
    ctx.scene.sound(SYN('dodge-whoosh.mp3'), 40, 0, 6, .7);
  },
  trigger: true,
};
// 프로젝트 P(폭주) — 바닥에서 검붉은 가시 원이 솟으며 튀어나옴 → 모든 선수 침묵
L['프로젝트 P(폭주)'] = {
  style: 'mutant', sheets: ['spikes-crimson', 'bone-ivory'], pal: PALS.crimson,
  tint: '14,2,3', depth: .72, hover: hoverSmoke('smoke-blood', 'spark-crimson'), motion: 'emerge', settle: [860, 480], power: 3,
  motif: (ctx, stage, g, S) => {
    for (let i = 0; i < (ctx.scene.low ? 5 : 9); i++) ctx.scene.later(() => stage.spawn({ sheet: 'spikes-crimson', x: g.c.x + rand(-.6, .6) * g.W, y: g.base, size: g.W * .5, size1: g.W * .7, life: 380, alpha: .9, fadeIn: .1, fadeOut: .5, ease: 'out' }), S * .2 + i * 40);
    ctx.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 56, 0, 6, .9);
  },
  trigger: true,
};
// 룬스달라이트 군주 루나 — 금빛 결정 기둥 사이로 솟아오름(카운트다운이 끝나면 기계들이 빨려 들어 합체)
L['룬스달라이트 군주 루나'] = {
  style: 'runestone', sheets: ['crystal-gold', 'spikes-gold', 'bolt-gold'], pal: PALS.gold,
  tint: '12,9,2', depth: .72, hover: hoverSparks('spark-gold', 90), motion: 'rise', settle: [900, 500], power: 3,
  motif: (ctx, stage, g, S) => {
    for (let i = 0; i < 5; i++) ctx.scene.later(() => stage.spawn({ sheet: 'crystal-gold', x: g.c.x + (i - 2) * g.W * .34, y: g.base - g.H * (.16 - Math.abs(i - 2) * .06), size: g.W * .12, size1: g.W * [.26, .4, .54, .36, .22][i], rot: (i - 2) * .22, life: S * .7, alpha: 1, fadeIn: .1, fadeOut: .4, ease: 'out' }), i * 50);
    ctx.scene.sound(VENDOR('kenney/interface/glass_001.wav'), 44, 0, 6, .6);
  },
  trigger: { returnFlow: 'glow-gold' },
};
// 다이아몬드 군주 루나 — 얼음빛 결정이 덮였다 깨지며 등장
L['다이아몬드 군주 루나'] = {
  style: 'diamond', sheets: ['crystal-ice', 'spikes-ice', 'glass-shard'], pal: PALS.steel,
  tint: '4,8,12', hover: hoverSparks('spark-steel', 110), motion: 'stomp', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => { stage.spawn({ sheet: 'spikes-ice', x: g.c.x, y: g.base - g.H * .2, size: g.W * .6, size1: g.W * 1.3, life: S, alpha: .9, fadeIn: .2, fadeOut: .2, ease: 'out' }); },
  trigger: true,
};
// 관찰자 리베라 — 금빛 눈이 뜨이며 평행세계 고리에서 걸어 나옴 → 우리 챔피언 자리로
L['관찰자 리베라'] = {
  style: 'observer', sheets: ['eye-gold', 'ring-steel', 'gear-steel'], pal: PALS.gold,
  tint: '10,8,4', hover: hoverSparks('twinkle-gold', 130), motion: 'fade', settle: [820, 400], power: 2,
  motif: (ctx, stage, g, S) => {
    for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'ring-steel', x: g.c.x, y: g.c.y, size: g.W * (2.2 - i * .4), size1: g.W * (1 - i * .2), life: S, delay: i * 80, alpha: .7, frame: 'life', fadeIn: .1, fadeOut: .3, ease: 'in' });
    ctx.scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 44, 0, 6, .8);
  },
};
// 스타라 — 분홍 조명 두 줄기가 내려와 비추면 무대에 '짠' 등장
L['스타라'] = {
  style: 'idol', sheets: ['spot-pink', 'heart-pink', 'confetti'], pal: PALS.violet,
  tint: '12,4,9', hover: hoverSparks('twinkle-gold', 120), motion: 'pop', settle: [700, 360], power: 2,
  motif: (ctx, stage, g, S) => {
    for (const sd of [-1, 1]) stage.spawn({ sheet: 'spot-pink', x: g.c.x + sd * g.W * .9, y: g.c.y - g.H * .4, size: g.H * 1.8, rot: sd * -.5, life: S + 300, alpha: .8, fadeIn: .3, fadeOut: .4 });
    ctx.scene.sound(SYN('crowd-cheer.mp3'), 34, S * .5, 6);
  },
  trigger: true,
};
// 아르겐튬 발테리우스 — 은빛 결정이 둘러선 가운데 붉은 망토를 휘날리며 내려섬 → 손패에 결정 카드
L['아르겐튬 발테리우스'] = {
  style: 'argent', sheets: ['crystal-silver', 'swing-crimson'], pal: PALS.steel,
  tint: '8,8,10', hover: hoverSparks('spark-steel', 120), motion: 'stomp', settle: [820, 420], power: 3,
  motif: (ctx, stage, g, S) => { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; stage.spawn({ sheet: 'crystal-silver', x: g.c.x + Math.cos(a) * g.W * .9, y: g.c.y + Math.sin(a) * g.H * .4, size: g.W * .3, vx: -Math.cos(a) * .05, vy: -Math.sin(a) * .03, life: S, delay: i * 30, alpha: 1, fadeIn: .1, fadeOut: .2 }); } },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { handProj: 'crystal-silver' }),
  trigger: { handProj: 'crystal-silver' },
};
// 지휘관 예거 — 군기가 먼저 꽂히고 그 옆으로 '척' 등장 → 손패에 병사 카드
L['지휘관 예거'] = {
  style: 'command', sheets: ['flag-crimson', 'dust-pale'], pal: PALS.gold,
  tint: '10,4,4', hover: hoverSparks('spark-gold', 120), motion: 'stomp', settle: [700, 380], power: 2,
  motif: (ctx, stage, g, S) => { for (let i = 0; i < 3; i++) ctx.scene.sound(SFX('impact-heavy.wav'), 30, S * .2 + i * 120, 5, 1.5); },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { handProj: 'flag-crimson' }),
  trigger: { handProj: 'flag-crimson' },
};
// ??? ?? ??? — 보랏빛 공허에서 떠오름 → 모든 것이 빨려 사라짐
L['??? ?? ???'] = {
  style: 'void', sheets: ['swirl-violet', 'crystal-violet', 'smoke-ink'], pal: PALS.violet,
  tint: '6,2,10', depth: .78, hover: hoverSmoke('smoke-violet', 'spark-neon'), motion: 'fade', settle: [980, 520], power: 3,
  motif: (ctx, stage, g, S) => {
    stage.spawn({ sheet: 'swirl-violet', x: g.c.x, y: g.c.y, size: g.W * .6, size1: g.W * 2.6, vrot: -.01, life: S, alpha: .9, fadeIn: .2, fadeOut: .2 });
    ctx.scene.sound(VENDOR('kenney/scifi/force_field_000.ogg'), 50, 0, 6, .4);
  },
};
// 디 어쏘리티 조킹루이지 — 초록 룬 고리 위에 등장 → 상대 카드의 글자를 베껴 옴
L['디 어쏘리티 조킹루이지'] = {
  style: 'authority', sheets: ['glyph-green', 'rune-green'], pal: PALS.green,
  tint: '4,8,4', hover: hoverSparks('twinkle-gold', 130), motion: 'flip', settle: [760, 400], power: 2,
  motif: (ctx, stage, g, S) => { stage.spawn({ sheet: 'rune-green', x: g.c.x, y: g.base, size: g.W * .6, size1: g.W * 2, flat: .34, vrot: .006, life: S + 200, alpha: 1, fadeIn: .2, fadeOut: .4 }); },
  link: (ctx, S, pal) => linkPost(ctx, S, pal, { returnFlow: 'glyph-green' }),
};
// 최후의 조킹루이지(로마니 마피아) — 검붉은 초승달이 휘몰아치며 등장(퇴장 때 상대 모두를 베고 되살아남)
L['최후의 조킹루이지(로마니 마피아)'] = {
  style: 'rage', sheets: ['swing-crimson', 'fire-crimson'], pal: PALS.crimson,
  tint: '14,2,3', depth: .72, hover: hoverSmoke('smoke-blood', 'spark-crimson'), motion: 'slash', settle: [760, 420], power: 3,
  motif: (ctx, stage, g, S) => { for (let i = 0; i < 2; i++) ctx.scene.later(() => stage.spawn({ sheet: 'swing-crimson', x: g.c.x, y: g.c.y, size: g.W * 2.4, rot: i * Math.PI, life: 260, alpha: .9, frame: 'life' }), S * .3 + i * 90); },
  trigger: true,
};
// 프로젝트 P — 금빛 십자 사이로 큰 낫을 끌며 나타남 → 실험체 침묵·강화(퇴장 때 탈피)
L['프로젝트 P'] = {
  style: 'scythe', sheets: ['swing-crimson', 'swing-gold', 'spikes-gold'], pal: PALS.crimson,
  tint: '12,4,3', depth: .7, hover: hoverSparks('spark-crimson', 100), motion: 'emerge', settle: [800, 440], power: 3,
  motif: (ctx, stage, g, S) => { for (let i = 0; i < 3; i++) stage.spawn({ sheet: 'twinkle-gold', x: g.c.x + (i - 1) * g.W * .6, y: g.c.y - g.H * .55, size: g.W * .3, size1: g.W * .6, life: S, delay: i * 60, alpha: 1, fadeIn: .2, fadeOut: .3 }); },
  trigger: true,
};
// 프로젝트 P(탈피) — 껍질을 깨고 튀어나옴(턴 종료에 실험체를 흡수)
L['프로젝트 P(탈피)'] = {
  style: 'molt', sheets: ['bone-ivory', 'claw-ember'], pal: PALS.crimson,
  tint: '12,2,3', hover: hoverSmoke('smoke-blood', 'spark-crimson'), motion: 'pounce', settle: [700, 380], power: 2,
  motif: (ctx, stage, g, S) => { ctx.scene.sound(VENDOR('hs-mixes/heartbeat.wav'), 50, S * .3, 6, 1.4); },
  trigger: { returnFlow: 'glow-crimson' },
};

// 산타 로지양 — 눈 내리는 밤, 살금살금 숨어들어 '쉿' → 양쪽 손패가 눈보라에 휩쓸려 덱으로 돌아가고, 선물 상자가 다섯 개씩 양쪽 손에 떨어진다
L['산타 로지양'] = {
  style: 'gift', sheets: ['gift-box', 'twinkle-pale', 'twinkle-gold', 'dust-pale', 'aura-steel', 'flare-gold', 'ring-steel', 'card-gold'], pal: { ...PALS.gold, flash: '226,240,255' },
  tint: '3,8,20', depth: .74, hover: snowHover, motion: 'sneak', settle: [1040, 520], power: 2,
  motif: (ctx, stage, g, S) => {
    const { scene } = ctx;
    // 살금살금: 발을 딛을 때마다 눈이 작게 폴싹
    for (let i = 0; i < 3; i++) scene.later(() => {
      const x = g.c.x + (ctx.mine ? 1 : -1) * g.W * (1.5 - i * .5);
      for (let j = 0; j < (scene.low ? 4 : 9); j++) stage.spawn({ dot: 2, pal: 'ice', x: x + rand(-.2, .2) * g.W, y: g.base, size: rand(6, 13), vx: rand(-.12, .12), vy: -rand(.06, .22), ay: .0007, life: rand(420, 640), alpha: .95, fadeIn: .02, fadeOut: .5 });
      stage.spawn({ sheet: 'dust-pale', x, y: g.base, size: g.W * .7, size1: g.W * 1.1, sy: .5, life: 420, alpha: .45, frame: 'life' });
      scene.sound(VENDOR('kenney/interface/glass_001.wav'), 16 + i * 5, 0, 5, 1.9 - i * .15);
    }, S * (.12 + i * .23));
    for (let i = 0; i < 4; i++) scene.sound(SYN('sleigh-bell.wav'), 34 + i * 6, S * (.1 + i * .22), 6, 1);
  },
  // 게임은 손패를 곧바로 바꿔 그린다 → 선물이 떨어질 때까지 내 손패 그림만 잠깐 가려 둔다(넘기면 바로 보임)
  start: (ctx) => veilHand(ctx.scene, ctx.landing + 520),
  link: (ctx, S) => {
    const { scene, slot } = ctx, W = slot.width;
    const sides = [[ctx.handBox(), ctx.deckBox()], [ctx.enemyHandBox(), ctx.enemyDeckBox()]].filter((p): p is [Box, Box | null] => Boolean(p[0]));
    if (!sides.length) return onlyEntrance(ctx, S);
    const vw = window.innerWidth;
    // 화면 밖(접힌 손패)까지 늘어난 상자는 보이는 만큼만
    const clip = (b: Box): Box => { const l = Math.max(8, b.left), r = Math.min(vw - 8, b.left + b.width), t = Math.max(0, b.top), m = Math.min(window.innerHeight, b.top + b.height); return { left: l, top: t, width: Math.max(W, r - l), height: Math.max(24, m - t) }; };
    const stage = scene.vfx('link', { left: 0, top: 0, width: vw, height: window.innerHeight });
    const GO = S + T(ctx, 260, 80), SWEEP = T(ctx, 560, 320), n = scene.low ? 4 : 6;
    // ① 눈보라가 카드에서 양쪽 손패로 뻗고, 손패가 눈에 휩쓸려 덱으로
    scene.later(() => { hitAt(stage, scene, 'gift', center(slot), W, .8, true); }, GO);
    for (const [hand0, deck] of sides) {
      const hand = clip(hand0), H = center(hand), D = deck ? center(clip(deck)) : { x: vw - 20, y: H.y };
      scene.later(() => {
        // 눈보라 줄기: 카드에서 손패로
        for (let i = 0; i < (scene.low ? 12 : 30); i++) { const A = center(slot), life = rand(200, 300); stage.spawn({ dot: i % 6 ? 2 : 3, pal: 'ice', x: A.x + rand(-.3, .3) * W, y: A.y, size: i % 6 ? rand(5, 12) : rand(14, 22), vx: (H.x + rand(-.4, .4) * hand.width - A.x) / life, vy: (H.y - A.y) / life, life, delay: rand(0, 120), alpha: .95, fadeIn: .1, fadeOut: .8 }); }
        stage.spawn({ sheet: 'aura-steel', x: H.x, y: H.y, size: hand.width * .8, size1: hand.width * 1.1, flat: .5, vrot: .004, frame: 'life', life: SWEEP + 320, delay: 180, alpha: .7, fadeIn: .15, fadeOut: .5 });
        for (let i = 0; i < (scene.low ? 16 : 46); i++) { const x = hand.left + rand(0, 1) * hand.width, y = H.y + rand(-.6, .6) * hand.height, life = rand(420, 620); stage.spawn({ dot: i % 6 ? 2 : 3, pal: 'ice', x, y, size: i % 6 ? rand(5, 11) : rand(14, 24), vx: (D.x - x) / life, vy: (D.y - y) / life + rand(-.12, .02), vrot: .005, life, delay: 180 + rand(0, 300), alpha: .95, fadeIn: .1, fadeOut: .7 }); }
        for (let i = 0; i < n; i++) scene.later(() => fly(stage, { x: hand.left + hand.width * (i + .5) / n, y: H.y }, D, SWEEP - 160, { sheet: 'card-gold', frame: 0, size: W * .42, size1: W * .24, vrot: .02, alpha: 1, fadeOut: .85 }, (D.y < H.y ? 1 : -1) * 40), 170 + i * 34);
        stage.spawn({ gl: 'light', pal: 'ice', x: D.x, y: D.y, size: W * 2.4, life: 520, delay: SWEEP - 60, alpha: .8, fadeIn: .3, fadeOut: .4 });
      }, GO);
    }
    scene.sound(SYN('dodge-whoosh.mp3'), 52, GO, 7, .7);
    scene.sound(VENDOR('hs-mixes/card-draw.wav'), 48, GO + 220, 6, .9);
    veilHand(scene, GO + SWEEP + T(ctx, 60, 20) + T(ctx, 340, 240) + T(ctx, 85, 40) * 4);
    // ② 선물 상자가 하늘에서 한 개씩 톡톡 떨어져 양쪽 손에 담김. 마지막이 닿는 순간 = 손패가 바뀜
    const DROP = GO + SWEEP + T(ctx, 60, 20), FALL = T(ctx, 340, 240), GAP = T(ctx, 85, 40), HIT = DROP + FALL + GAP * 4;
    for (const [hand0] of sides) {
      const hand = clip(hand0), span = Math.min(hand.width * .86, W * 4.6), y = center(hand).y, big = Math.min(W * .78, span / 4.2);
      for (let i = 0; i < 5; i++) {
        const x = center(hand).x + (i - 2) * span / 5, x0 = x + rand(-.3, .3) * W, t = DROP + i * GAP, from = y - W * 2.6, tilt = rand(-.5, .5);
        scene.later(() => {
          stage.spawn({ sheet: 'gift-box', x: x0, y: from, vx: (x - x0) / FALL, vy: .1, ay: 2 * (y - from - .1 * FALL) / (FALL * FALL), size: big * .8, size1: big, rot: tilt, vrot: -tilt / FALL, life: FALL, alpha: 1, fadeIn: .12, fadeOut: 1, ease: 'linear' });
          trail(scene, stage, { x: x0, y: from }, { x, y }, FALL, 'twinkle-gold', scene.low ? 3 : 6, 0, 0, 12);
        }, t);
        scene.later(() => {
          // 닿으면 납작해졌다가 '톡' 튀고, 금빛 반짝임을 흩뿌리며 카드가 됨
          stage.spawn({ sheet: 'gift-box', x, y, size: big * 1.15, size1: big, sy: 1, vy: -.09, ay: .00055, life: Math.max(300, HIT - t - FALL + 260), alpha: 1, fadeIn: .001, fadeOut: .72 });
          stage.spawn({ sheet: 'flare-gold', x, y, size: big * .5, size1: big * 1.8, life: 240, fadeIn: .01, fadeOut: .45 });
          stage.spawn({ sheet: 'ring-steel', x, y: y + big * .4, size: big * 1.2, size1: big * 2, sy: .4, frame: 'life', life: 420, alpha: .6 });
          for (let j = 0; j < (scene.low ? 5 : 11); j++) { const a = rand(0, 6.283); stage.spawn({ dot: j % 3 ? 0 : 1, pal: j % 2 ? 'gold' : 'crimson', x, y, size: rand(9, 16), vx: Math.cos(a) * rand(.1, .36), vy: Math.sin(a) * rand(.1, .3) - .16, ay: .0011, stretch: 2, life: rand(420, 720), alpha: 1, fadeIn: .01, fadeOut: .5 }); }
          if (Math.abs(i - 2) === 2 || i === 2) ctx.shake(3, x, y, 0);
        }, t + FALL);
      }
    }
    for (let i = 0; i < 5; i++) { scene.sound(VENDOR('kenney/impact/impact_punch_heavy_001.ogg'), 26, DROP + i * GAP + FALL, 6, 1.7 + i * .08); scene.sound(SYN('sleigh-bell.wav'), 34, DROP + i * GAP + FALL, 6, 1 + i * .09); }
    scene.later(() => { ctx.shake(8, center(slot).x, center(slot).y, 0); punchCard(scene, cardNode(ctx.instanceId), 0, .8); for (const [h] of sides) { const b = clip(h), c = center(b); stage.spawn({ gl: 'light', pal: 'gold', x: c.x, y: c.y, size: b.width * 1.3, flat: .5, life: 700, alpha: .8, fadeIn: .02, fadeOut: .2 }); } }, HIT);
    scene.sound(VENDOR('fx-sfx/magic-launch.mp3'), 40, HIT, 7, 1.2);
    scene.closeVfx(HIT + 1300);
    return HIT;
  },
};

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
export const LEGEND2_SHEETS: Record<string, readonly SheetKey[]> = Object.fromEntries(Object.entries(L).map(([name, legend]) => { return [name, [...new Set([...legend.sheets, ...styleSheets(legend.style), legend.pal.glow, legend.pal.spark, legend.pal.smoke, legend.pal.shock, 'dust-ring', 'shards-obsidian'] as SheetKey[])]]; }));

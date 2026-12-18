import { audioManager } from '../../audio/audio-manager';
import type { StashedEffects } from './gate';
import { center, dim, popNumber, rand, rankStamp, Scene, SFX, SYN, VENDOR, type Box } from './kit';

/**
 * 레전더리 고유 연출 1차 8장 (2026-12-18, docs/fx/signature-fx-plan.md).
 * 원칙(대표님): 연출의 '쾅' 순간 = 카드 효과가 실제로 터지는 순간.
 * 각 함수는 '착지 후 몇 ms 뒤에 효과가 터지는지'를 돌려준다. 그때까지 게임 자체의 파괴·숫자 연출은 기다린다.
 */

export type SigCtx = {
  scene: Scene;
  instanceId: string;
  /** 칸에 내려앉은 카드 상자 */
  slot: Box;
  /** 착지 직전 떠 있는 카드 상자(폰에서는 크게 가운데) */
  hover: Box;
  /** 지금부터 착지까지 ms */
  landing: number;
  /** 지금부터 공중에 멈춰 뜨기 시작할 때까지 ms */
  hangStart: number;
  /** 화면 아래쪽(내) 카드인지 */
  mine: boolean;
  /** 효과로 소환된 카드 → 짧은 판 */
  short: boolean;
  effects: () => StashedEffects | null;
  rectOf: (instanceId: string) => Box | null;
  /** 이 카드 주인의 상대 필드에 있는 카드들 */
  enemyCards: () => Box[];
  goldBox: () => Box | null;
  deckBox: () => Box | null;
  shake: (amplitude: number, x: number, y: number, at: number) => void;
};
export type SigEntrance = (ctx: SigCtx) => number;
export type SigPre = (ctx: SigCtx) => void;
export type Signature = { pre?: SigPre; land?: SigPre; post: SigEntrance };

const D = 'cubic-bezier(.2,.8,.2,1)';
const SLAM = 'cubic-bezier(.7,0,.95,.65)';

/** 이 카드가 일으킨 사건 중 조건에 맞는 대상 카드 id들 */
function targets(ctx: SigCtx, pick: (e: NonNullable<ReturnType<SigCtx['effects']>>['events'][number]) => string | undefined) {
  const list = ctx.effects()?.events ?? [];
  return [...new Set(list.map(pick).filter((id): id is string => Boolean(id) && id !== ctx.instanceId))];
}
const sourceIsMe = (ctx: SigCtx, e: { source?: { type: string; cardInstanceId?: string } }) => e.source?.type === 'CARD' && e.source.cardInstanceId === ctx.instanceId;

/** 착지의 '쿵' — 카드마다 색과 무게만 다르게 */
function landThud(ctx: SigCtx, weight: number, dust: string) {
  const { scene } = ctx;
  const c = center(ctx.slot);
  scene.sound(SFX(weight >= 3 ? 'impact-very-heavy.wav' : 'impact-heavy.wav'), weight >= 3 ? 74 : 62, ctx.landing, 7);
  scene.sound(SFX(weight >= 3 ? 'summon-bass-massive.wav' : 'summon-bass-heavy.wav'), weight >= 3 ? 70 : 56, ctx.landing, 7);
  const n = ctx.scene.low ? 5 : 9;
  scene.particles(Array.from({ length: n }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return { tex: i % 3 ? 'smoke' as const : 'smoke2' as const, color: dust, blend: 'source-over' as const, x: c.x + side * rand(.2, .5) * ctx.slot.width, y: c.y + ctx.slot.height * .42, life: rand(620, 900), size0: ctx.slot.width * .35, size1: ctx.slot.width * rand(.8, 1.2), alpha0: .55, vx: side * rand(.08, .2), vy: rand(-.05, -.01), drag: .003, peak: .15 };
  }), ctx.landing);
}

// ─────────────────────────────────────────── 1. 마왕 벨모르트: 왕좌 강림 + 왕관 도장
const crownSvg = `<svg viewBox="0 0 120 90" width="100%" height="100%"><path d="M8 78 L14 26 L38 50 L60 10 L82 50 L106 26 L112 78 Z" fill="#0c0710" stroke="#c9a24a" stroke-width="5" stroke-linejoin="round"/><rect x="8" y="72" width="104" height="12" rx="2" fill="#0c0710" stroke="#c9a24a" stroke-width="5"/><circle cx="60" cy="56" r="7" fill="#6c2fa0" stroke="#c9a24a" stroke-width="3"/><circle cx="14" cy="24" r="5" fill="#c9a24a"/><circle cx="60" cy="8" r="5" fill="#c9a24a"/><circle cx="106" cy="24" r="5" fill="#c9a24a"/></svg>`;
function crackSvg(seed: number) {
  // 갈라진 바닥: 짧고 들쭉날쭉한 금 몇 갈래 + 잔금 (밝은 선 없이 어두운 틈만)
  let main = '', twig = '';
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed + Math.sin(i * 2.3 + seed) * .35;
    let x = 100, y = 100; main += `M${x} ${y}`;
    const steps = 3 + (i % 2);
    for (let k = 1; k <= steps; k++) {
      const j = Math.sin(seed * 3 + i * 7 + k * 11) * .55;
      x += Math.cos(a + j) * (16 - k * 2.2); y += Math.sin(a + j) * (11 - k * 1.6);
      main += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      if (k === 2) { const b = a + (i % 2 ? .9 : -.9); twig += `M${x.toFixed(1)} ${y.toFixed(1)} L${(x + Math.cos(b) * 9).toFixed(1)} ${(y + Math.sin(b) * 6).toFixed(1)}`; }
    }
  }
  return `<svg viewBox="0 0 200 200" width="100%" height="100%"><path d="${main}" fill="none" stroke="#0d0709" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="${twig}" fill="none" stroke="#0d0709" stroke-width="2.2" stroke-linecap="round" opacity=".7"/><path d="${main}" fill="none" stroke="#5a3a6e" stroke-width="1" stroke-linecap="round" opacity=".55" transform="translate(.8 -1)"/></svg>`;
}
const belmortPre: SigPre = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot), h = center(hover);
  const victim = targets(ctx, (e) => (e.type === 'CARD_DESTROYED' && sourceIsMe(ctx, e) ? e.cardInstanceId : undefined))[0];
  if (!ctx.short) {
    const pre = Math.max(300, ctx.landing - ctx.hangStart + 200);
    dim(scene, Math.max(0, ctx.landing - pre), pre + 900, .62, '8,3,14');
    // 보라-검은 연기가 떠 있는 카드 아래에서 피어오른다
    const puffs = scene.low ? 6 : 12;
    scene.particles(Array.from({ length: puffs }, (_, i) => ({ tex: i % 2 ? 'smoke' as const : 'smoke2' as const, color: i % 3 ? '#241032' : '#3d1d55', blend: 'source-over' as const, x: h.x + rand(-.6, .6) * hover.width, y: h.y + hover.height * .45, life: rand(900, 1300), delay: rand(0, pre * .6), size0: hover.width * .3, size1: hover.width * rand(.9, 1.3), alpha0: .7, vy: rand(-.12, -.05), vx: rand(-.04, .04), peak: .25 })), Math.max(0, ctx.landing - pre));
    scene.sound(SFX('legendary-riser.wav'), 50, Math.max(0, ctx.landing - 980), 7);
  }
};
const belmortPost: SigEntrance = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot), h = center(hover);
  const victim = targets(ctx, (e) => (e.type === 'CARD_DESTROYED' && sourceIsMe(ctx, e) ? e.cardInstanceId : undefined))[0];
  if (!victim) return 260;
  // 왕관이 고른 카드 위로 떠올랐다가 '쾅' 내려찍힌다 → 그 순간 카드 파괴
  const drop = ctx.short ? 260 : 420, hit = ctx.short ? 520 : 820;
  scene.later(() => {
    const v = ctx.rectOf(victim);
    if (!v) return;
    const t = center(v), w = v.width * 1.25, hh = w * .75;
    const crown = scene.at('ko-sig-crown', t.x, t.y + v.height * .05, w, hh, crownSvg, 305);
    const travel = hit - drop;
    scene.play(crown, [
      { transform: `translate(0, ${-v.height * .3}px) scale(.5)`, opacity: 0 },
      { transform: `translate(0, ${-v.height * .42}px) scale(1.1) rotate(-6deg)`, opacity: 1, offset: .38 },
      { transform: `translate(0, ${-v.height * .5}px) scale(1.16) rotate(4deg)`, opacity: 1, offset: .7 },
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1, offset: .86 },
      { transform: 'translate(0, 2px) scale(1.06, .92)', opacity: 1, offset: .9 },
      { transform: 'translate(0, 0) scale(1)', opacity: 0 },
    ], travel / .86 + 220, 0, 'linear');
    scene.sound(SYN('dodge-whoosh.mp3'), 34, travel * .55);
    // 쾅
    scene.later(() => {
      const ring = scene.at('ko-sig-ring ko-sig-ring--violet', t.x, t.y, v.width * 1.4, v.width * 1.4, '', 304);
      scene.play(ring, [{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.6)', opacity: 0 }], 520, 0, D);
      scene.particles([
        { tex: 'burst', color: '#8a4cc8', x: t.x, y: t.y, life: 460, size0: v.width * .6, size1: v.width * 2, alpha0: .9 },
        { tex: 'glow', color: '#e9d7ff', x: t.x, y: t.y, life: 220, size0: v.width * .5, size1: v.width * 1.5, alpha0: .8 },
        ...Array.from({ length: scene.low ? 6 : 12 }, () => { const a = rand(0, Math.PI * 2), s = rand(.3, .8); return { tex: 'spark' as const, color: '#d4b0ff', x: t.x, y: t.y, life: rand(400, 700), size0: 12, size1: 3, vx: Math.cos(a) * s, vy: Math.sin(a) * s - .1, gy: .001, drag: .003 }; }),
      ]);
      ctx.shake(11, t.x, t.y, 0);
    }, travel);
  }, drop);
  scene.sound(SFX('impact-finisher.wav'), 72, ctx.landing + hit, 8);
  scene.sound(SFX('summon-bass-massive.wav'), 64, ctx.landing + hit, 8);
  return hit;
};

// ─────────────────────────────────────────── 2·3. 천사: 깃털 폭풍 / 가시 고리
const feather = (fill: string, edge: string) => `<svg viewBox="0 0 20 60" width="100%" height="100%"><path d="M10 0 C18 14 18 38 10 60 C2 38 2 14 10 0 Z" fill="${fill}" stroke="${edge}" stroke-width="1.4"/><path d="M10 6 L10 58" stroke="${edge}" stroke-width="1"/></svg>`;
function allyTarget(ctx: SigCtx) {
  return targets(ctx, (e) => (e.type === 'STAT_CHANGED' && sourceIsMe(ctx, e) && (e.delta ?? 0) > 0 ? e.cardInstanceId : undefined))[0]
    ?? targets(ctx, (e) => (e.type === 'CARD_TEXT_GRANTED' && sourceIsMe(ctx, e) ? e.cardInstanceId ?? (e.target?.type === 'CARD' ? e.target.cardInstanceId : undefined) : undefined))[0];
}
const nebraPre: SigPre = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot), h = center(hover);
  const count = scene.low ? 8 : 16;
  const fw = Math.max(9, slot.width * .13);
  if (!ctx.short) {
    const pre = Math.max(300, ctx.landing - ctx.hangStart + 120);
    dim(scene, Math.max(0, ctx.landing - pre), pre + 700, .45, '10,4,18');
    scene.sound(SYN('dodge-whoosh.mp3'), 30, Math.max(0, ctx.landing - pre));
    // 떠 있는 카드 둘레를 깃털이 휘감아 돈다
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * 360, r = hover.width * rand(.62, .82);
      const f = scene.at('ko-sig-feather', h.x, h.y, fw, fw * 3, feather(i % 3 ? '#1b0d26' : '#3b1d57', '#8d63c4'), 299);
      scene.play(f, [
        { transform: `rotate(${a0}deg) translateY(${-r * 1.4}px) rotate(80deg) scale(.6)`, opacity: 0 },
        { transform: `rotate(${a0 + 200}deg) translateY(${-r}px) rotate(80deg) scale(1)`, opacity: 1, offset: .5 },
        { transform: `rotate(${a0 + 360}deg) translateY(${-r * .9}px) rotate(80deg) scale(1)`, opacity: 1, offset: .9 },
        { transform: `rotate(${a0 + 420}deg) translateY(${-r * 2.2}px) rotate(80deg) scale(.8)`, opacity: 0 },
      ], pre + 160, Math.max(0, ctx.landing - pre) + i * 12, 'linear');
    }
  }
};
const nebraPost: SigEntrance = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot), h = center(hover);
  const count = scene.low ? 8 : 16;
  const fw = Math.max(9, slot.width * .13);
  const ally = allyTarget(ctx);
  if (!ally) return 240;
  const fly = ctx.short ? 380 : 560, start = 120;
  scene.later(() => {
    const v = ctx.rectOf(ally);
    if (!v) return;
    const t = center(v);
    // 깃털이 줄지어 날아가 고른 아군에게 빨려 든다
    for (let i = 0; i < count; i++) {
      const bend = (i % 2 ? 1 : -1) * rand(.3, .9) * slot.width;
      const f = scene.at('ko-sig-feather', c.x, c.y, fw, fw * 3, feather(i % 3 ? '#1b0d26' : '#3b1d57', '#8d63c4'), 303);
      const ang = Math.atan2(t.y - c.y, t.x - c.x) * 180 / Math.PI + 90;
      scene.play(f, [
        { transform: `translate(0,0) rotate(${ang + rand(-60, 60)}deg) scale(.7)`, opacity: 0 },
        { transform: `translate(${(t.x - c.x) * .45 + bend}px, ${(t.y - c.y) * .45 - slot.height * .25}px) rotate(${ang}deg) scale(1)`, opacity: 1, offset: .45 },
        { transform: `translate(${t.x - c.x}px, ${t.y - c.y}px) rotate(${ang + 30}deg) scale(.3)`, opacity: .2 },
      ], fly - i * 8, i * 14, 'cubic-bezier(.4,0,.6,1)');
    }
    scene.sound(SYN('dodge-whoosh.mp3'), 40, 0, 7, 1.1);
    scene.later(() => {
      const ring = scene.at('ko-sig-ring ko-sig-ring--violet', t.x, t.y, v.width * 1.3, v.width * 1.3, '', 304);
      scene.play(ring, [{ transform: 'scale(1.6)', opacity: 0 }, { transform: 'scale(.9)', opacity: 1, offset: .5 }, { transform: 'scale(.7)', opacity: 0 }], 460, 0, D);
      scene.particles([{ tex: 'swirl', color: '#7b4cb8', x: t.x, y: t.y, life: 560, size0: v.width * 1.6, size1: v.width * .4, alpha0: .9, vrot: .012, peak: .2 }, { tex: 'glow', color: '#dcc6ff', x: t.x, y: t.y, life: 260, size0: v.width * .4, size1: v.width * 1.2, alpha0: .7 }]);
      ctx.shake(4, t.x, t.y, 0);
    }, fly);
    rankStamp(scene, t.x, v.top - 8, '어둠의 기사', fly + 120, 'violet');
  }, start);
  scene.sound(SFX('board-knock.wav'), 52, ctx.landing + start + fly, 7);
  scene.sound(SYN('stat-up.mp3'), 46, ctx.landing + start + fly, 7);
  return start + fly;
};

const halo = `<svg viewBox="0 0 120 120" width="100%" height="100%"><g fill="#120a08" stroke="#c9a24a" stroke-width="3" stroke-linejoin="round">${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 60 60)" d="M54 22 L60 2 L66 22 Z"/>`).join('')}</g><circle cx="60" cy="60" r="38" fill="none" stroke="#120a08" stroke-width="12"/><circle cx="60" cy="60" r="38" fill="none" stroke="#c9a24a" stroke-width="3"/><circle cx="60" cy="60" r="31" fill="none" stroke="#e0782c" stroke-width="1.6" opacity=".85"/></svg>`;
const karzaelPre: SigPre = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot), h = center(hover);
  const size = slot.width * 1.05;
  let ringNode: HTMLElement | null = null;
  if (!ctx.short) {
    const pre = Math.max(300, ctx.landing - ctx.hangStart + 120);
    dim(scene, Math.max(0, ctx.landing - pre), pre + 700, .45, '14,6,4');
    // 가시 고리가 떠 있는 카드 머리 위에서 천천히 돈다
    scene.later(() => {
      ringNode = scene.at('ko-sig-halo', h.x, hover.top - size * .1, hover.width * 1.05, hover.width * 1.05 * .45, `<div class="ko-sig-halo__spin">${halo}</div>`, 301);
      scene.play(ringNode, [{ transform: 'translateY(-14px) scale(.7)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], 360, 0, D, false);
    }, Math.max(0, ctx.landing - pre));
    scene.sound(SFX('spell-cast.wav'), 34, Math.max(0, ctx.landing - pre));
    scene.later(() => { if (ringNode) scene.play(ringNode, [{ opacity: 1 }, { opacity: 0 }], 140, 0); }, ctx.landing - 60);
  }
};
const karzaelPost: SigEntrance = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot), h = center(hover);
  const size = slot.width * 1.05;
  let ringNode: HTMLElement | null = null;
  const ally = allyTarget(ctx);
  if (!ally) return 240;
  const fly = ctx.short ? 360 : 520, hang = ctx.short ? 120 : 220, start = 100;
  scene.later(() => {
    const v = ctx.rectOf(ally);
    if (!v) return;
    const t = center(v), s = v.width * 1.45;
    const node = scene.at('ko-sig-halo', t.x, t.y, s, s * .6, `<div class="ko-sig-halo__spin ko-sig-halo__spin--fast">${halo}</div>`, 304);
    const total = fly + hang + 160;
    scene.play(node, [
      { transform: `translate(${c.x - t.x}px, ${c.y - t.y - slot.height * .55}px) scale(.8)`, opacity: 0 },
      { transform: `translate(0, ${-v.height * .78}px) scale(1.1)`, opacity: 1, offset: fly / total },
      { transform: `translate(0, ${-v.height * .84}px) scale(1.1)`, opacity: 1, offset: (fly + hang * .8) / total },
      { transform: `translate(0, ${-v.height * .5}px) scale(1)`, opacity: 1, offset: (fly + hang) / total },
      { transform: `translate(0, ${-v.height * .5}px) scale(1.25)`, opacity: 0 },
    ], total, 0, 'cubic-bezier(.4,0,.5,1)');
    scene.sound(SFX('spell-cast.wav'), 30, 0);
    scene.later(() => {
      scene.particles([
        { tex: 'burst', color: '#e0782c', x: t.x, y: v.top + v.height * .05, life: 420, size0: v.width * .4, size1: v.width * 1.5, alpha0: .9 },
        ...Array.from({ length: scene.low ? 5 : 10 }, () => { const a = rand(Math.PI * 1.05, Math.PI * 1.95), s2 = rand(.3, .7); return { tex: 'spark' as const, color: '#ffb35c', x: t.x, y: v.top + v.height * .05, life: rand(380, 620), size0: 11, size1: 3, vx: Math.cos(a) * s2, vy: Math.sin(a) * s2, gy: .0012, drag: .002 }; }),
      ]);
      ctx.shake(5, t.x, t.y, 0);
    }, fly + hang);
    rankStamp(scene, t.x, v.top - 8, '파괴의 기사', fly + hang + 80, 'crimson');
  }, start);
  scene.sound(SFX('board-knock.wav'), 60, ctx.landing + start + fly + hang, 7);
  scene.sound(SFX('summon-bass-heavy.wav'), 52, ctx.landing + start + fly + hang, 7);
  scene.sound(SYN('stat-up.mp3'), 40, ctx.landing + start + fly + hang + 60, 7);
  return start + fly + hang;
};

// ─────────────────────────────────────────── 4. 블랙 마카롱: 부하들의 그림자
const goon = `<svg viewBox="0 0 60 100" width="100%" height="100%"><path d="M14 20 Q30 12 46 20 L44 24 L16 24 Z" fill="#050406" stroke="#b8933f" stroke-width="1.6"/><path d="M8 26 L52 26 L50 22 L10 22 Z" fill="#050406" stroke="#b8933f" stroke-width="1.4"/><ellipse cx="30" cy="35" rx="10" ry="11" fill="#050406" stroke="#b8933f" stroke-width="1.4"/><path d="M6 100 L10 58 Q14 46 30 46 Q46 46 50 58 L54 100 Z" fill="#050406" stroke="#b8933f" stroke-width="2"/><path d="M22 47 L30 60 L38 47" fill="none" stroke="#e8e0cc" stroke-width="2"/><path d="M30 48 L26 64 L30 72 L34 64 Z" fill="#b8933f"/></svg>`;
const macaronPre: SigPre = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  if (!ctx.short) {
    const pre = Math.max(300, ctx.landing - ctx.hangStart);
    dim(scene, Math.max(0, ctx.landing - pre), pre + 1400, .5);
    scene.sound(SFX('legendary-riser.wav'), 40, Math.max(0, ctx.landing - 980));
  }
};
const macaronPost: SigEntrance = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  const gain = (ctx.effects()?.events ?? []).filter((e) => e.type === 'STAT_CHANGED' && e.cardInstanceId === ctx.instanceId && e.stat === 'attack').reduce((sum, e) => sum + Math.max(0, e.delta ?? 0), 0);
  if (!gain) return 240;
  const n = Math.min(6, gain), step = ctx.short ? 110 : 170, start = 180;
  // 부하들이 카드 뒤에서 하나씩 솟아 선다(카드 윗변에서 상반신만 보인다). 한 명 = 공격력 +1
  const gw = slot.width * .6, gh = gw * 1.66;
  const spread = slot.width * .72;
  const row = scene.el('ko-sig-goonrow', { left: `${c.x - spread - gw}px`, top: `${slot.top - gh * .8}px`, width: `${(spread + gw) * 2}px`, height: `${gh * .8 + slot.height * .1}px` }, '', 296);
  scene.later(() => row.remove(), start + n * step + 1600);
  const order = Array.from({ length: n }, (_, i) => i);
  for (const i of order) {
    const k = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1 ~ 1
    const x = spread + gw + k * spread - gw / 2;
    const lift = Math.abs(k) * gh * .1;
    scene.later(() => {
      const g = document.createElement('div');
      g.className = 'ko-sig-goon';
      Object.assign(g.style, { left: `${x}px`, top: `${lift}px`, width: `${gw}px`, height: `${gh}px` });
      g.innerHTML = goon;
      row.appendChild(g);
      scene.play(g, [
        { transform: `translateY(${gh * .7}px)`, opacity: 0 },
        { transform: 'translateY(-4px)', opacity: 1, offset: .14 },
        { transform: 'translateY(0)', opacity: 1, offset: .2 },
        { transform: 'translateY(0)', opacity: 1, offset: .84 },
        { transform: `translateY(${gh * .5}px)`, opacity: 0 },
      ], (n - i) * step + 1100, 0, D);
      popNumber(scene, c.x, slot.top + slot.height * .3, '+1', 60, 'gold');
    }, start + i * step);
    scene.sound(SFX('board-knock.wav'), 34 + i * 3, ctx.landing + start + i * step, 6, 1 - i * .02);
  }
  const hit = start + n * step + 60;
  scene.sound(SYN('stat-up.mp3'), 46, ctx.landing + hit, 7);
  return hit;
};

// ─────────────────────────────────────────── 5. 루나 MK.사일런스: 조준선 + 소리 뚝
const lunaPre: SigPre = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  if (!ctx.short) {
    const pre = Math.max(300, ctx.landing - ctx.hangStart);
    dim(scene, Math.max(0, ctx.landing - pre), pre + 1300, .5, '2,8,10');
    scene.sound(SFX('legendary-riser.wav'), 40, Math.max(0, ctx.landing - 980));
  }
};
const lunaPost: SigEntrance = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  const silenced = ctx.effects()?.silenced.find((id) => id !== ctx.instanceId);
  if (!silenced) return 240;
  const sweep = ctx.short ? 300 : 460, lock = ctx.short ? 220 : 320, start = 120;
  scene.later(() => {
    const v = ctx.rectOf(silenced);
    if (!v) return;
    const t = center(v);
    const row = ctx.enemyCards();
    const top = Math.min(...row.map((r) => r.top), v.top) - 10, bottom = Math.max(...row.map((r) => r.top + r.height), v.top + v.height) + 10;
    const left = Math.min(...row.map((r) => r.left), v.left) - 16, right = Math.max(...row.map((r) => r.left + r.width), v.left + v.width) + 16;
    // 가로 조준선이 상대 줄을 훑고 지나가다 대상에서 멈춘다
    const line = scene.el('ko-sig-scan', { left: `${left}px`, top: `${top}px`, width: `${right - left}px` }, '<i></i>', 303);
    scene.play(line, [
      { transform: 'translateY(0)', opacity: 0 },
      { transform: `translateY(${(bottom - top) * .1}px)`, opacity: 1, offset: .1 },
      { transform: `translateY(${bottom - top}px)`, opacity: 1, offset: .55 },
      { transform: `translateY(${t.y - top}px)`, opacity: 1, offset: .85 },
      { transform: `translateY(${t.y - top}px)`, opacity: 0 },
    ], sweep + lock, 0, 'cubic-bezier(.45,0,.55,1)');
    scene.sound(SYN('aim-tension.wav'), 30, 0);
    // 네 모서리 조준 표시가 좁혀 들며 잠긴다
    scene.later(() => {
      const r = scene.at('ko-sig-reticle', t.x, t.y, v.width * 1.12, v.height * 1.08, '<b></b><b></b><b></b><b></b>', 304);
      scene.play(r, [{ transform: 'scale(1.6) rotate(8deg)', opacity: 0 }, { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: .55 }, { transform: 'scale(.96)', opacity: 1, offset: .75 }, { transform: 'scale(.96)', opacity: 1, offset: .92 }, { transform: 'scale(.9)', opacity: 0 }], lock + 900, 0, D);
      scene.sound(VENDOR('kenney/interface/click_001.wav'), 50, lock * .55);
    }, sweep);
    // 잠기는 순간: 소리가 0.3초 '뚝' 끊기고, 카드 위로 잿빛 줄무늬가 번진다
    scene.later(() => {
      audioManager.hushAll(300, 0);
      const band = scene.at('ko-sig-mute', t.x, t.y, v.width, v.height, '', 304);
      scene.play(band, [{ transform: 'scaleY(.05)', opacity: 0 }, { transform: 'scaleY(1)', opacity: .9, offset: .2 }, { transform: 'scaleY(1)', opacity: .7, offset: .6 }, { transform: 'scaleY(1)', opacity: 0 }], 900, 0, D);
      const flat = scene.at('ko-sig-flatline', t.x, t.y, v.width * 1.6, 4, '', 305);
      scene.play(flat, [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: .3 }, { transform: 'scaleX(1)', opacity: 0 }], 700, 0, D);
    }, sweep + lock);
  }, start);
  scene.sound(SYN('silence-smear.mp3'), 54, ctx.landing + start + sweep + lock + 310, 8);
  return start + sweep + lock;
};

// ─────────────────────────────────────────── 6. 퍼플레인: 보라 안개
const purplerainPre: SigPre = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  if (!ctx.short) {
    const pre = Math.max(300, ctx.landing - ctx.hangStart);
    dim(scene, Math.max(0, ctx.landing - pre), pre + 1200, .42, '12,4,18');
    scene.sound(SFX('legendary-riser.wav'), 40, Math.max(0, ctx.landing - 980));
  }
};
const purplerainPost: SigEntrance = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  const lowered = targets(ctx, (e) => (e.type === 'STAT_CHANGED' && sourceIsMe(ctx, e) && e.stat === 'attack' && (e.delta ?? 0) < 0 ? e.cardInstanceId : undefined));
  if (!lowered.length) return 240;
  const roll = ctx.short ? 420 : 640, start = 100;
  scene.later(() => {
    const boxes = lowered.map((id) => ctx.rectOf(id)).filter((b): b is Box => Boolean(b));
    if (!boxes.length) return;
    const left = Math.min(...boxes.map((b) => b.left)) - slot.width * .3, right = Math.max(...boxes.map((b) => b.left + b.width)) + slot.width * .3;
    const midY = boxes.reduce((s, b) => s + b.top + b.height / 2, 0) / boxes.length;
    // 낸 카드에서 안개가 흘러나와 상대 줄을 덮는다
    const n = scene.low ? 10 : 22;
    scene.particles(Array.from({ length: n }, (_, i) => {
      const tx = left + (right - left) * (i / (n - 1)), ty = midY + rand(-.35, .35) * slot.height;
      const life = roll + rand(500, 800);
      return { tex: i % 2 ? 'smoke' as const : 'smoke2' as const, color: i % 3 ? '#4a2470' : '#6b3a99', blend: 'source-over' as const, x: c.x + rand(-.2, .2) * slot.width, y: c.y, life, size0: slot.width * .4, size1: slot.width * rand(1.1, 1.6), alpha0: .62, vx: (tx - c.x) / roll, vy: (ty - c.y) / roll, drag: .0006, peak: .2, delay: i * 10 };
    }));
    scene.sound(SFX('spell-cast.wav'), 34, 0, 6, .8);
    // 안개가 닿은 카드마다 보랏빛이 스미고 공격력이 꺾인다
    boxes.forEach((b, i) => {
      const t = center(b);
      scene.later(() => {
        const veil = scene.at('ko-sig-veil', t.x, t.y, b.width, b.height, '', 302);
        scene.play(veil, [{ opacity: 0 }, { opacity: .85, offset: .3 }, { opacity: .5, offset: .7 }, { opacity: 0 }], 900, 0, D);
        scene.particles([{ tex: 'swirl', color: '#8b5bc4', x: t.x, y: t.y, life: 520, size0: b.width * 1.3, size1: b.width * .3, alpha0: .7, vrot: -.01, peak: .2 }]);
      }, roll - 40 + i * 30);
    });
  }, start);
  scene.sound(SYN('stat-down.mp3'), 50, ctx.landing + start + roll, 7);
  return start + roll;
};

// ─────────────────────────────────────────── 7. 레인보우 라이더: 스키드 + 덱에서 히어로 튀어나옴
const RAINBOW = ['#e0544a', '#e8913a', '#e9c84a', '#5fb46a', '#4a8fd6', '#7d5bc4'];
/** 라이더가 덱에서 불러낸 히어로: '쾅' 전까지 칸에서 숨겨 둔다(덱에서 튀어나와 날아오게) */
const riderHeroHidden = new WeakMap<Scene, { id: string; shown: boolean }>();
const riderHero = (ctx: SigCtx) => targets(ctx, (e) => (e.type === 'ENTER_FIELD' && e.cardInstanceId !== ctx.instanceId ? e.cardInstanceId : undefined))[0];
const heroNode = (id: string) => document.querySelector<HTMLElement>(`[data-card-instance-id="${CSS.escape(id)}"]`);
const riderPre: SigPre = (ctx) => {
  const hero = riderHero(ctx);
  if (hero) {
    const state = { id: hero, shown: false };
    riderHeroHidden.set(ctx.scene, state);
    const started = performance.now();
    const hide = () => {
      const node = heroNode(hero);
      if (state.shown || ctx.scene.cleared || performance.now() - started > 6000) { if (node) node.style.opacity = ''; return; }
      if (node) node.style.opacity = '0';
      window.setTimeout(hide, 30);
    };
    hide();
  }
  ctx.scene.sound(VENDOR('kenney/interface/scratch_001.wav'), 60, ctx.landing - 120, 7, .7);
  ctx.scene.sound(SYN('dodge-whoosh.mp3'), 44, ctx.landing - 200, 7, .8);
};
const riderPost: SigEntrance = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  const dir = ctx.mine ? -1 : 1;
  // 덱에서 히어로가 튀어나오는 순간 = 소환 효과
  const hero = riderHero(ctx);
  if (!hero) return 240;
  const at = ctx.short ? 240 : 420;
  const hidden = riderHeroHidden.get(scene);
  // 넘기기·정리 때도 숨긴 카드는 반드시 다시 보이게
  const reveal = () => { if (hidden && !hidden.shown) { hidden.shown = true; const node = heroNode(hidden.id); if (node) node.style.opacity = ''; } };
  window.setTimeout(reveal, at + 1500);
  scene.later(() => {
    const deck = ctx.deckBox();
    reveal();
    if (!deck) return;
    const d = center(deck);
    const node = hidden ? heroNode(hidden.id) : null;
    const r = node?.getBoundingClientRect();
    if (node && r?.width) {
      try { node.animate([
        { transform: `translate(${d.x - (r.left + r.width / 2)}px, ${d.y - (r.top + r.height / 2)}px) scale(.35) rotate(${ctx.mine ? 12 : -12}deg)`, opacity: 0 },
        { transform: `translate(${(d.x - (r.left + r.width / 2)) * .4}px, ${(d.y - (r.top + r.height / 2)) * .4 - 30}px) scale(.9) rotate(-4deg)`, opacity: 1, offset: .55 },
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
      ], { duration: 420, easing: 'cubic-bezier(.3,.7,.4,1)' }); } catch { /* 화면 표시 전용 */ }
    }
    scene.particles([
      { tex: 'flare', color: '#fff3d6', x: d.x, y: d.y, life: 380, size0: deck.width * .4, size1: deck.width * 1.6, alpha0: .9, vrot: .006 },
      ...RAINBOW.map((color, i) => { const a = -Math.PI / 2 + (i - 2.5) * .35; return { tex: 'streak' as const, color, x: d.x, y: d.y, life: 520, size0: 26, size1: 10, alpha0: .9, vx: Math.cos(a) * .45, vy: Math.sin(a) * .45, drag: .004, rot: a + Math.PI / 2 }; }),
    ]);
    ctx.shake(3, d.x, d.y, 0);
  }, at);
  scene.sound(SFX('card-draw.wav'), 54, ctx.landing + at, 7);
  scene.sound(SFX('impact-normal.wav'), 50, ctx.landing + at + 400, 7);
  return at + 420;
};

// ─────────────────────────────────────────── 8. 플래티넘 구슬마스터: 흰 망토 + 히어로 착지 + 골드 소모
const cape = `<svg viewBox="0 0 100 120" width="100%" height="100%"><path d="M30 4 Q50 0 70 4 L96 112 Q74 104 50 116 Q26 104 4 112 Z" fill="#eeeae2" stroke="#b8933f" stroke-width="2"/><path d="M50 8 L50 112" stroke="#d2ccc0" stroke-width="2"/><path d="M38 10 L20 108 M62 10 L80 108" stroke="#d8d2c6" stroke-width="1.4"/></svg>`;
const platinumPre: SigPre = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot);
  if (!ctx.short) {
    const pre = Math.max(300, ctx.landing - ctx.hangStart + 100);
    dim(scene, Math.max(0, ctx.landing - pre), pre + 900, .45);
    const h = center(hover);
    // 떠 있는 카드 뒤로 흰 망토가 펄럭인다 (착지하면서 카드 뒤로 내려앉는다)
    const cw = hover.width * 1.8, ch = hover.height * 1.12;
    const cp = scene.under('ko-sig-cape', { left: `${h.x - cw / 2}px`, top: `${h.y + hover.height * .05 - ch / 2}px`, width: `${cw}px`, height: `${ch}px`, transformOrigin: '50% 0%' }, cape);
    scene.play(cp, [
      { transform: 'scaleY(.2) skewX(0deg)', opacity: 0 },
      { transform: 'scaleY(1) skewX(-8deg)', opacity: 1, offset: .25 },
      { transform: 'scaleY(.96) skewX(7deg)', opacity: 1, offset: .5 },
      { transform: 'scaleY(1) skewX(-5deg)', opacity: 1, offset: .75 },
      { transform: `translate(${c.x - h.x}px, ${c.y - h.y}px) scale(${slot.width / hover.width}) skewX(0deg)`, opacity: 0 },
    ], pre, Math.max(0, ctx.landing - pre), 'linear');
    scene.sound(VENDOR('kenney/rpg/cloth_1.ogg'), 60, Math.max(0, ctx.landing - pre));
    scene.sound(SFX('legendary-riser.wav'), 40, Math.max(0, ctx.landing - 980));
  }
};
const platinumPost: SigEntrance = (ctx) => {
  const { scene, slot, hover } = ctx;
  const c = center(slot);
  // 남은 골드를 쓴 만큼(골드 1 = 공격력 +2). 골드 사건에 출처가 안 붙어 오기도 해서 공격력 상승으로 센다.
  const gained = (ctx.effects()?.events ?? []).filter((e) => e.type === 'STAT_CHANGED' && e.cardInstanceId === ctx.instanceId && e.stat === 'attack' && sourceIsMe(ctx, e)).reduce((sum, e) => sum + Math.max(0, e.delta ?? 0), 0);
  const spent = Math.round(gained / 2);
  if (!spent) return 240;
  const n = Math.min(10, spent), step = ctx.short ? 70 : Math.max(70, 520 / n), fly = 300, start = 200;
  scene.later(() => {
    const gold = ctx.goldBox();
    if (!gold) return;
    const g = center(gold);
    // 금화가 하나씩 카드로 빨려 들고, 닿을 때마다 공격력 +2
    for (let i = 0; i < n; i++) {
      scene.later(() => {
        const coin = scene.at('ko-sig-coin', g.x, g.y, 18, 18, '', 305);
        const mx = (g.x + c.x) / 2 + rand(-30, 30), my = Math.min(g.y, c.y) - 40;
        scene.play(coin, [
          { transform: 'translate(0,0) scale(.6)', opacity: 0 },
          { transform: `translate(${mx - g.x}px, ${my - g.y}px) scale(1.1)`, opacity: 1, offset: .45 },
          { transform: `translate(${c.x - g.x}px, ${c.y - g.y}px) scale(.5)`, opacity: 1 },
        ], fly, 0, 'cubic-bezier(.4,0,.6,1)');
        popNumber(scene, c.x + rand(-8, 8), slot.top + slot.height * .2, '+2', fly, 'gold');
        scene.particles([{ tex: 'glow', color: '#f0c376', x: c.x, y: c.y, life: 200, size0: 20, size1: slot.width * .7, alpha0: .6 }], fly);
      }, i * step);
      scene.sound(SYN('coin-tick.mp3'), 40, ctx.landing + start + i * step + fly, 6, 1 + i * .04);
    }
  }, start);
  const hit = start + (n - 1) * step + fly + 40;
  scene.sound(SYN('stat-up.mp3'), 46, ctx.landing + hit, 7);
  return hit;
};

// 착지 순간(효과 결과를 기다리지 않고 바로)
const nebraLand: SigPre = (ctx) => landThud(ctx, 2, '#25142f');
const karzaelLand: SigPre = (ctx) => landThud(ctx, 2, '#2b1a12');
const macaronLand: SigPre = (ctx) => landThud(ctx, 2, '#1a1612');
const lunaLand: SigPre = (ctx) => landThud(ctx, 2, '#141a1c');
const purplerainLand: SigPre = (ctx) => landThud(ctx, 2, '#2a1636');
const belmortLand: SigPre = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  landThud(ctx, 3, '#2a1838');
  // 바닥 금
  scene.later(() => {
    const cr = scene.at('ko-sig-crack', c.x, c.y + slot.height * .25, slot.width * 2.6, slot.width * 2.6, crackSvg(Math.random() * 6), 296);
    scene.play(cr, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .12 }, { transform: 'scale(1.02)', opacity: 1, offset: .75 }, { transform: 'scale(1.02)', opacity: 0 }], 1500, 0, D);
  }, ctx.landing);
};
const riderLand: SigPre = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  const dir = ctx.mine ? -1 : 1;
  // 미끄러져 들어온 바퀴 자국: 카드 뒤로 두 줄 + 가는 무지개 줄
  scene.later(() => {
    const len = slot.width * (ctx.short ? 1.6 : 2.4);
    for (let k = 0; k < 2; k++) {
      const mark = scene.el('ko-sig-skid', { left: `${dir < 0 ? c.x : c.x - len}px`, top: `${slot.top + slot.height * (.78 + k * .1)}px`, width: `${len}px`, height: `${Math.max(3, slot.width * .05)}px`, transformOrigin: dir < 0 ? 'left center' : 'right center' }, '', 296);
      scene.play(mark, [{ transform: 'scaleX(0)', opacity: .9 }, { transform: 'scaleX(1)', opacity: .9, offset: .2 }, { transform: 'scaleX(1)', opacity: .9, offset: .75 }, { transform: 'scaleX(1)', opacity: 0 }], 1500, 0, 'cubic-bezier(.1,.7,.2,1)');
    }
    const stripe = scene.el('ko-sig-rainbow', { left: `${dir < 0 ? c.x : c.x - len}px`, top: `${slot.top + slot.height * .62}px`, width: `${len}px`, height: `${Math.max(4, slot.width * .06)}px`, transformOrigin: dir < 0 ? 'left center' : 'right center', background: `linear-gradient(${dir < 0 ? 90 : 270}deg, ${RAINBOW.join(',')}, transparent)` }, '', 296);
    scene.play(stripe, [{ transform: 'scaleX(0)', opacity: .8 }, { transform: 'scaleX(1)', opacity: .7, offset: .25 }, { transform: 'scaleX(1)', opacity: 0 }], 1100, 0, 'cubic-bezier(.1,.7,.2,1)');
  }, ctx.landing - 40);
  scene.particles(Array.from({ length: scene.low ? 6 : 12 }, (_, i) => ({ tex: i % 2 ? 'smoke' as const : 'smoke2' as const, color: '#6e6a66', blend: 'source-over' as const, x: c.x - dir * rand(0, slot.width * .9), y: slot.top + slot.height * rand(.7, .95), life: rand(700, 1000), size0: slot.width * .3, size1: slot.width * rand(.8, 1.3), alpha0: .5, vx: -dir * rand(.03, .1), vy: rand(-.07, -.02), peak: .15, delay: i * 18 })), ctx.landing);
  scene.sound(SFX('impact-heavy.wav'), 58, ctx.landing, 7);
  ctx.shake(5, c.x, c.y, ctx.landing);
};
const platinumLand: SigPre = (ctx) => {
  const { scene, slot } = ctx;
  const c = center(slot);
  // 히어로 착지: 한쪽 무릎·주먹으로 찍은 듯한 둥근 충격파
  landThud(ctx, 3, '#3a3630');
  scene.later(() => {
    const ring = scene.at('ko-sig-ring ko-sig-ring--pale', c.x, slot.top + slot.height * .9, slot.width * 2.4, slot.width * .7, '', 296);
    scene.play(ring, [{ transform: 'scale(.2)', opacity: .9 }, { transform: 'scale(1)', opacity: 0 }], 520, 0, D);
  }, ctx.landing);
};

/** 카드 이름 → 고유 연출 */
export const SIGNATURES: Record<string, Signature> = {
  '마왕 벨모르트': { pre: belmortPre, land: belmortLand, post: belmortPost },
  '네브라, 어둠의 천사': { pre: nebraPre, land: nebraLand, post: nebraPost },
  '카르자엘, 파괴의 천사': { pre: karzaelPre, land: karzaelLand, post: karzaelPost },
  '블랙 마카롱(로마니 마피아)': { pre: macaronPre, land: macaronLand, post: macaronPost },
  '루나 MK.사일런스': { pre: lunaPre, land: lunaLand, post: lunaPost },
  '퍼플레인': { pre: purplerainPre, land: purplerainLand, post: purplerainPost },
  '레인보우 라이더': { pre: riderPre, land: riderLand, post: riderPost },
  '플래티넘 구슬마스터': { pre: platinumPre, land: platinumLand, post: platinumPost },
};

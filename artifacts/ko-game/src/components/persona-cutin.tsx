/**
 * 고유 능력 컷인 / 피니셔 스플래시 (시안).
 * KO 카드게임 색(먹색·금·크림)으로 빠르고 강한 연출: 사선 빛줄기 컷인(능력), 피니셔 카드가 화면 가운데로 내리꽂히고 기운이 차올라 화면째 깨지며 퇴장(피니셔).
 * (2026-12-19 대표님: 피니셔 때 챔피언 초상화 대신 피니셔 카드를 주문 카드처럼 보여 주고 더 화려하게) 고유 능력에는 글자를 넣지 않고, 피니셔에만 카드 이름을 찍는다.
 * 화면을 누르면 바로 끝난다.
 */
import { finisherTheme } from "./finisher-theme";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./persona-cutin.css";
import { haptic, stopHaptics } from "@/lib/haptics";
import { playAbilityCutinSfx, playFinisherSplashSfx } from "@/audio/cutin-sfx";

export type CutinArt = { src: string; positionX?: number; positionY?: number };

const decoded = new Set<string>();
/** 연출 전에 그림을 미리 받아 둔다 (게임 시작 때 불러 두면 연출이 바로 뜬다). */
export function preloadCutinArt(...srcs: (string | undefined)[]) {
  return Promise.all(srcs.filter((s): s is string => Boolean(s)).map(src => {
    if (decoded.has(src)) return Promise.resolve();
    const img = new Image();
    img.src = src;
    return img.decode().then(() => { decoded.add(src); }, () => { decoded.add(src); });
  }));
}

/** 그림이 준비되면(최대 maxWait) 시작하고, 시작한 뒤 duration 이 지나면 끝낸다. */
function useLifetime(duration: number, onDone: () => void, srcs: (string | undefined)[], maxWait = 450) {
  const done = useRef(onDone);
  done.current = onDone;
  const key = srcs.join("|");
  const [ready, setReady] = useState(() => srcs.every(s => !s || decoded.has(s)));
  useEffect(() => {
    if (ready) return;
    let alive = true;
    const go = () => { if (alive) setReady(true); };
    const t = window.setTimeout(go, maxWait);
    void preloadCutinArt(...srcs).then(go);
    return () => { alive = false; window.clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => done.current(), duration);
    return () => window.clearTimeout(t);
  }, [duration, ready]);
  return ready;
}

/** 글자마다 크기·기울기·바탕을 섞어 도장처럼 찍는다. */
function StampText({ text, delay = 0, step = 38, className = "" }: { text: string; delay?: number; step?: number; className?: string }) {
  const letters = useMemo(() => Array.from(text).map((ch, i) => {
    const seed = (ch.charCodeAt(0) * 37 + i * 101) % 97;
    return { ch, rot: (seed % 13) - 6, big: seed % 3 === 0, inv: seed % 4 === 1 };
  }), [text]);
  return (
    <span className={`kpc-stamp ${className}`}>
      {letters.map((l, i) => l.ch === " "
        ? <span key={i} className="kpc-stamp__gap" />
        : <span key={i} className={`kpc-stamp__ch${l.big ? " is-big" : ""}${l.inv ? " is-inv" : ""}`}
            style={{ "--r": `${l.rot}deg`, animationDelay: `${delay + i * step}ms` } as CSSProperties}>{l.ch}</span>)}
    </span>
  );
}

export const ABILITY_CUTIN_MS = 1100;
export const FINISHER_SPLASH_MS = 2600;
/** 화면이 금 가는 순간과, 조각이 터져 나가는 순간 (ms). */
export const FINISHER_CRACK_MS = 1700;
export const FINISHER_BURST_MS = 1820;

type Pt = [number, number];
type Shard = { clip: string; dx: number; dy: number; rot: number; delay: number };
type Crack = { d: string; w: number; delay: number };
/**
 * 맞은 자리(P)에서 뻗어 나가는 들쭉날쭉한 금. 조각 테두리도 같은 금을 따라가서
 * 금이 간 모양 그대로 깨져 나간다.
 */
function makeShards(aspect: number, px = 46, py = 50): { shards: Shard[]; cracks: Crack[] } {
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const AY = Math.max(0.4, Math.min(2.2, aspect)); // 화면 가로/세로 비율 보정: 금이 둥글게 퍼지도록
  const rays = 9;
  const angles = Array.from({ length: rays }, (_, i) => (i + 0.15 + rnd() * 0.7) / rays * Math.PI * 2);
  const rings = [7 + rnd() * 3, 22 + rnd() * 6, 140];
  const at = (a: number, r: number): Pt => [px + Math.cos(a) * r, py + Math.sin(a) * r * AY];
  // 꼭짓점(고리 r, 선 i): 각도·거리를 흔들어 자연스럽게
  const node = rings.map((r, ri) => angles.map(a => ri === rings.length - 1 ? at(a, r) : at(a + (rnd() - 0.5) * 0.25, r * (0.8 + rnd() * 0.4))));
  /** a→b 를 잘게 나눠 옆으로 흔든 들쭉날쭉한 선 */
  const jag = (a: Pt, b: Pt, amount: number, steps: number): Pt[] => {
    const out: Pt[] = [a];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    for (let k = 1; k < steps; k++) {
      const t = k / steps + (rnd() - 0.5) * 0.4 / steps;
      const off = (rnd() - 0.5) * amount * len * 0.12;
      out.push([a[0] + dx * t + nx * off, a[1] + dy * t + ny * off]);
    }
    out.push(b);
    return out;
  };
  const P: Pt = [px, py];
  // 선(ray) i 의 구간 r: 고리 r-1(또는 P) → 고리 r
  const raySeg = angles.map((_, i) => rings.map((_, r) => jag(r === 0 ? P : node[r - 1][i], node[r][i], r === 0 ? 1.4 : 1, r === 0 ? 3 : r === 1 ? 6 : 9)));
  // 고리 r 의 호: 선 i → 선 i+1
  const arcSeg = rings.map((_, r) => angles.map((_, i) => r === rings.length - 1 ? [node[r][i], node[r][(i + 1) % rays]] as Pt[] : jag(node[r][i], node[r][(i + 1) % rays], 1.2, r === 0 ? 3 : 5)));
  const shards: Shard[] = [];
  for (let i = 0; i < rays; i++) {
    const j = (i + 1) % rays;
    const mid = (angles[i] + (j === 0 ? angles[0] + Math.PI * 2 : angles[j])) / 2;
    for (let r = 0; r < rings.length; r++) {
      const poly: Pt[] = [...raySeg[i][r], ...arcSeg[r][i].slice(1), ...[...raySeg[j][r]].reverse().slice(1)];
      if (r > 0) poly.push(...[...arcSeg[r - 1][i]].reverse().slice(1, -1));
      const dist = (r + 1) * 14 + rnd() * 16;
      shards.push({
        clip: `polygon(${poly.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",")})`,
        dx: Math.cos(mid) * dist, dy: Math.sin(mid) * dist + 8 + rnd() * 14,
        rot: (rnd() - 0.5) * (r === 0 ? 140 : 80), delay: r * 22 + rnd() * 35,
      });
    }
  }
  const path = (pts: Pt[]) => "M" + pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L");
  const cracks: Crack[] = [];
  for (let i = 0; i < rays; i++) {
    // 가운데는 굵고 바깥으로 갈수록 가늘게
    cracks.push({ d: path(raySeg[i][0]), w: 4, delay: 0 });
    cracks.push({ d: path(raySeg[i][1]), w: 2.6, delay: 25 });
    const outer = raySeg[i][2];
    cracks.push({ d: path(outer.slice(0, 3 + Math.floor(rnd() * 4))), w: 1.6, delay: 55 });
    if (rnd() < 0.75) cracks.push({ d: path(arcSeg[0][i]), w: 2, delay: 30 });
    if (rnd() < 0.55) cracks.push({ d: path(arcSeg[1][i]), w: 1.4, delay: 60 });
    // 잔금: 선 중간에서 옆으로 짧게 갈라지는 금
    for (const seg of [raySeg[i][1], raySeg[i][2]]) {
      if (rnd() < 0.6) {
        const k = 1 + Math.floor(rnd() * (seg.length - 2));
        const [x, y] = seg[k];
        const a = angles[i] + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.6);
        const l = 2 + rnd() * 5;
        cracks.push({ d: path(jag([x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l * AY], 1.5, 3)), w: 1, delay: 70 });
      }
    }
  }
  return { shards, cracks };
}

export function AbilityCutin({ art, side = "player", onDone }: {
  art: CutinArt; side?: "player" | "opponent"; onDone: () => void;
}) {
  const ready = useLifetime(ABILITY_CUTIN_MS, onDone, [art.src]);
  useEffect(() => { if (ready) { haptic("ability"); try { playAbilityCutinSfx(); } catch { /* 소리 실패는 연출을 막지 않는다 */ } } }, [ready]);
  if (!ready) return null;
  return (
    <div className={`kpc-ability kpc-ability--${side}`} onPointerDown={onDone} role="presentation">
      <div className="kpc-ability__dim" />
      <div className="kpc-ability__band">
        <div className="kpc-ability__dots" />
        <div className="kpc-ability__face" style={{ backgroundImage: `url("${art.src}")`, backgroundPosition: `${art.positionX ?? 50}% ${Math.max(0, (art.positionY ?? 50) - 34)}%` }} />
        <div className="kpc-ability__streaks" />
        <div className="kpc-ability__shine" />
      </div>
    </div>
  );
}

/** 피니셔 카드가 내리꽂히는 순간(ms) — 효과음 '카드 꽂힘'(0.47초)과 맞춘다 */
export const FINISHER_SLAM_MS = 470;
/** 카드가 하얗게 달아오르기 시작하는 순간(ms) */
const FINISHER_CHARGE_MS = 1300;
/** 화면에서 카드 가운데 자리(%) — 금·충격파·조각이 여기서 퍼진다 */
const FX = 50, FY = 44;

/** 불티·파편·번개 자리를 미리 정해 둔다(매번 같은 모양, 화면 그리기는 transform·opacity만) */
function finisherBits() {
  let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const sparks = Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * 360 + r() * 10, d: 26 + r() * 30, w: 2 + r() * 3, l: 18 + r() * 40, delay: r() * 60 }));
  const embers = Array.from({ length: 22 }, () => ({ x: (r() - .5) * 90, y: 10 + r() * 40, s: 3 + r() * 6, dur: 900 + r() * 900, delay: r() * 1600, drift: (r() - .5) * 18 }));
  const inward = Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * 360 + r() * 14, d: 40 + r() * 22, delay: r() * 260 }));
  const bolt = (cx: number, cy: number, ang: number, len: number) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, off = k === 0 || k === 6 ? 0 : (r() - .5) * 7;
      pts.push([cx + Math.cos(ang) * len * t - Math.sin(ang) * off, cy + Math.sin(ang) * len * t + Math.cos(ang) * off]);
    }
    return "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
  };
  const bolts = Array.from({ length: 10 }, (_, i) => {
    const ang = (i / 10) * Math.PI * 2 + r() * .5;
    return { d: bolt(50 + Math.cos(ang) * 20, 50 + Math.sin(ang) * 26, ang, 18 + r() * 14), delay: 560 + r() * 1100, dur: 140 + r() * 160 };
  });
  return { sparks, embers, inward, bolts };
}

export function FinisherSplash({ championName, finisherName, cardArt, card, onDone }: {
  /** 예전 초상화 그림(더 이상 보여 주지 않음, 호출 호환용) */
  art?: CutinArt;
  championName: string; finisherName: string; cardArt?: string;
  /** 실제 카드 모양(주문 카드처럼) — 없으면 카드 그림만 */
  card?: ReactNode;
  onDone: () => void;
}) {
  const ready = useLifetime(FINISHER_SPLASH_MS, onDone, [cardArt]);
  const [phase, setPhase] = useState<"show" | "crack" | "burst">("show");
  const SHATTER = useMemo(() => makeShards(typeof window === "undefined" ? 1.6 : window.innerWidth / Math.max(1, window.innerHeight), FX, FY), []);
  const BITS = useMemo(finisherBits, []);
  useEffect(() => {
    if (!ready) return;
    haptic("finisher");
    let stopSfx = () => {};
    try { stopSfx = playFinisherSplashSfx(FINISHER_CRACK_MS, FINISHER_BURST_MS); } catch { /* 소리 실패는 연출을 막지 않는다 */ }
    const timers = [window.setTimeout(() => setPhase("crack"), FINISHER_CRACK_MS), window.setTimeout(() => setPhase("burst"), FINISHER_BURST_MS)];
    return () => { stopSfx(); timers.forEach(t => window.clearTimeout(t)); };
  }, [ready]);
  // 피니셔 카드가 떠 있는 동안 표시(persona-cutin.css 맨 아래에서 씀)
  useEffect(() => { const root = document.documentElement; if (!ready) return; root.dataset.koFinisherCard = ""; return () => { delete root.dataset.koFinisherCard; }; }, [ready]);
  const theme = finisherTheme(finisherName);
  const vars = { "--slam": `${FINISHER_SLAM_MS}ms`, "--charge": `${FINISHER_CHARGE_MS}ms`, "--crack": `${FINISHER_CRACK_MS}ms`, "--fx": `${FX}%`, "--fy": `${FY}%`, "--g": theme.main, "--h": theme.hot, "--e": theme.ember, "--bg1": theme.bg[0], "--bg2": theme.bg[1] } as CSSProperties;
  const plainCard = cardArt ? <div className="kf-card__art" style={{ backgroundImage: `url("${cardArt}")` }} /> : null;
  const scene = (
    <>
      <div className="kf-bg" />
      <div className="kf-rays" />
      <div className="kf-rays kf-rays--b" />
      <div className="kf-speed" />
      <div className="kf-floor"><div className="kf-floor__ring" /><div className="kf-floor__ring kf-floor__ring--in" /></div>
      <div className="kf-halo"><div className="kf-halo__ring" /><div className="kf-halo__ring kf-halo__ring--b" /></div>
      <div className="kf-aura" />
      <div className="kf-embers">{BITS.embers.map((e, i) => <i key={i} style={{ "--x": `${e.x}vmin`, "--y": `${e.y}vmin`, "--s": `${e.s}px`, "--dur": `${e.dur}ms`, "--delay": `${e.delay}ms`, "--drift": `${e.drift}vmin` } as CSSProperties} />)}</div>
      <div className="kf-inward">{BITS.inward.map((p, i) => <i key={i} style={{ "--a": `${p.a}deg`, "--d": `${p.d}vmin`, "--delay": `${p.delay}ms` } as CSSProperties} />)}</div>
      <div className="kf-cardwrap">
        <div className="kf-card">
          <div className="kf-card__face">{card ?? plainCard}</div>
          <div className="kf-card__shine" />
          <div className="kf-card__hot" />
        </div>
        <svg className="kf-bolts" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {BITS.bolts.map((b, i) => <path key={"g" + i} className="glow" d={b.d} style={{ "--delay": `${b.delay}ms`, "--dur": `${b.dur}ms` } as CSSProperties} />)}
          {BITS.bolts.map((b, i) => <path key={i} d={b.d} style={{ "--delay": `${b.delay}ms`, "--dur": `${b.dur}ms` } as CSSProperties} />)}
        </svg>
      </div>
      <div className="kf-slam"><div className="kf-slam__ring" /><div className="kf-slam__ring kf-slam__ring--b" /><div className="kf-slam__flash" /></div>
      <div className="kf-sparks">{BITS.sparks.map((sp, i) => <i key={i} style={{ "--a": `${sp.a}deg`, "--d": `${sp.d}vmin`, "--w": `${sp.w}px`, "--l": `${sp.l}px`, "--delay": `${sp.delay}ms` } as CSSProperties} />)}</div>
      <div className="kf-bars"><i /><i /></div>
      <div className="kf-copy">
        <span className="kpc-fin__who">{championName}의 피니셔</span>
        <StampText text={finisherName} delay={FINISHER_SLAM_MS + 160} step={55} className="kpc-fin__name" />
      </div>
    </>
  );
  // 조각용 정지 화면: 깨지는 순간의 모습(카드는 하얗게 달아오른 상태)을 가볍게 (조각 수만큼 복사되므로 실제 카드 대신 그림 한 장)
  const still = (
    <div className="kpc-fin__still kf-still">
      <div className="kf-bg" />
      <div className="kf-rays" />
      <div className="kf-rays kf-rays--b" />
      <div className="kf-aura" />
      <div className="kf-cardwrap"><div className="kf-card"><div className="kf-card__face">{plainCard}</div><div className="kf-card__hot" /></div></div>
      <div className="kf-bars"><i /><i /></div>
    </div>
  );
  if (!ready) return null;
  return (
    <div className={`kpc-fin kpc-fin--${phase} kf`} style={vars} data-back={theme.back} data-enter={theme.enter} data-bit={theme.bit} data-circle={theme.circle ? 1 : 0} data-bolts={theme.bolts ? 1 : 0} onPointerDown={() => { stopHaptics(); onDone(); }} role="presentation">
      <div className="kpc-fin__shake">
        <div className="kpc-fin__whole kf-whole">{scene}</div>
        {phase !== "show" && SHATTER.shards.map((shard, i) => (
          <div key={i} className="kpc-fin__shard" style={{ clipPath: shard.clip, "--dx": `${shard.dx}vw`, "--dy": `${shard.dy}vh`, "--rot": `${shard.rot}deg`, "--delay": `${shard.delay}ms` } as CSSProperties}>{still}</div>
        ))}
        {phase === "crack" && (
          <div className="kf-copy kpc-fin__copy--held">
            <span className="kpc-fin__who">{championName}의 피니셔</span>
            <StampText text={finisherName} className="kpc-fin__name" />
          </div>
        )}
        <svg className="kpc-fin__cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {SHATTER.cracks.map((c, i) => <path key={"g" + i} className="glow" d={c.d} style={{ strokeWidth: c.w * 3.2 }} />)}
          {SHATTER.cracks.map((c, i) => <path key={i} d={c.d} style={{ strokeWidth: c.w }} />)}
        </svg>
        <div className="kpc-fin__core" />
      </div>
      <div className="kpc-fin__wave" />
      <div className="kf-open" />
      <div className="kpc-fin__burst-flash" />
    </div>
  );
}

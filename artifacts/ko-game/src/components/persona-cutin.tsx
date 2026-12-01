/**
 * 고유 능력 컷인 / 피니셔 스플래시 (시안).
 * KO 카드게임 색(먹색·금·크림)으로 빠르고 강한 연출: 사선 빛줄기 컷인(능력), 화면 가득 일러스트 + 카드 + 갈라지며 퇴장(피니셔). 고유 능력에는 글자를 넣지 않고, 피니셔에만 카드 이름을 찍는다.
 * 화면을 누르면 바로 끝난다.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import "./persona-cutin.css";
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

type Shard = { clip: string; dx: number; dy: number; rot: number; delay: number; edges: [number, number, number, number][] };
/** 맞은 자리(P)에서 방사형으로 금이 가고, 고리 세 겹으로 나뉜 유리 조각들. */
function makeShards(px = 46, py = 50): { shards: Shard[]; lines: [number, number, number, number][] } {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const rays = 8;
  const angles = Array.from({ length: rays }, (_, i) => (i + 0.25 + rnd() * 0.5) / rays * Math.PI * 2);
  const rings = [12 + rnd() * 3, 34 + rnd() * 6, 200];
  const pt = (ring: number, a: number) => {
    const wobble = ring < 100 ? 1 + (rnd() - 0.5) * 0.35 : 1;
    return [px + Math.cos(a) * rings[ring] * wobble, py + Math.sin(a) * rings[ring] * wobble * 1.15] as [number, number];
  };
  const grid = rings.map((_, r) => angles.map(a => pt(r, a)));
  const shards: Shard[] = [];
  const lines: [number, number, number, number][] = [];
  for (let i = 0; i < rays; i++) {
    const j = (i + 1) % rays;
    const mid = (angles[i] + (j === 0 ? angles[0] + Math.PI * 2 : angles[j])) / 2;
    for (let r = 0; r < rings.length; r++) {
      const poly: [number, number][] = r === 0 ? [[px, py], grid[0][i], grid[0][j]] : [grid[r - 1][i], grid[r][i], grid[r][j], grid[r - 1][j]];
      const dist = (r + 1) * 16 + rnd() * 18;
      shards.push({
        clip: `polygon(${poly.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",")})`,
        dx: Math.cos(mid) * dist, dy: Math.sin(mid) * dist + 10 + rnd() * 12,
        rot: (rnd() - 0.5) * (r === 0 ? 120 : 70), delay: r * 18 + rnd() * 30, edges: [],
      });
      if (r < rings.length - 1) {
        const [x1, y1] = r === 0 ? [px, py] : grid[r - 1][i];
        lines.push([x1, y1, grid[r][i][0], grid[r][i][1]]);
        if (r < 2) lines.push([grid[r][i][0], grid[r][i][1], grid[r][j][0], grid[r][j][1]]);
      }
    }
  }
  return { shards, lines };
}
const SHATTER = makeShards();

export function AbilityCutin({ art, side = "player", onDone }: {
  art: CutinArt; side?: "player" | "opponent"; onDone: () => void;
}) {
  const ready = useLifetime(ABILITY_CUTIN_MS, onDone, [art.src]);
  useEffect(() => { if (ready) { try { playAbilityCutinSfx(); } catch { /* 소리 실패는 연출을 막지 않는다 */ } } }, [ready]);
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

export function FinisherSplash({ art, championName, finisherName, cardArt, onDone }: {
  art: CutinArt; championName: string; finisherName: string; cardArt?: string; onDone: () => void;
}) {
  const ready = useLifetime(FINISHER_SPLASH_MS, onDone, [art.src, cardArt]);
  const [phase, setPhase] = useState<"show" | "crack" | "burst">("show");
  useEffect(() => {
    if (!ready) return;
    let stopSfx = () => {};
    try { stopSfx = playFinisherSplashSfx(FINISHER_CRACK_MS, FINISHER_BURST_MS); } catch { /* 소리 실패는 연출을 막지 않는다 */ }
    const timers = [window.setTimeout(() => setPhase("crack"), FINISHER_CRACK_MS), window.setTimeout(() => setPhase("burst"), FINISHER_BURST_MS)];
    return () => { stopSfx(); timers.forEach(t => window.clearTimeout(t)); };
  }, [ready]);
  const scene = (
    <>
      <div className="kpc-fin__bg" />
      <div className="kpc-fin__rays" />
      <div className="kpc-fin__dots" />
      {cardArt && <div className="kpc-fin__card" style={{ backgroundImage: `url("${cardArt}")` }} />}
      <div className="kpc-fin__hero" style={{ backgroundImage: `url("${art.src}")`, backgroundPosition: `${art.positionX ?? 50}% ${art.positionY ?? 30}%` }} />
      <div className="kpc-fin__copy">
        <span className="kpc-fin__who">{championName}의 피니셔</span>
        <StampText text={finisherName} delay={520} step={55} className="kpc-fin__name" />
      </div>
    </>
  );
  // 조각용 정지 화면: 움직임·그림자 효과 없이 가볍게 (조각 수만큼 복사되므로)
  const still = (
    <div className="kpc-fin__still">
      <div className="kpc-fin__bg" />
      <div className="kpc-fin__rays" />
      {cardArt && <div className="kpc-fin__card" style={{ backgroundImage: `url("${cardArt}")` }} />}
      <div className="kpc-fin__hero" style={{ backgroundImage: `url("${art.src}")`, backgroundPosition: `${art.positionX ?? 50}% ${art.positionY ?? 30}%` }} />
    </div>
  );
  if (!ready) return null;
  return (
    <div className={`kpc-fin kpc-fin--${phase}`} onPointerDown={onDone} role="presentation">
      <div className="kpc-fin__shake">
        <div className="kpc-fin__whole">{scene}</div>
        {phase !== "show" && SHATTER.shards.map((shard, i) => (
          <div key={i} className="kpc-fin__shard" style={{ clipPath: shard.clip, "--dx": `${shard.dx}vw`, "--dy": `${shard.dy}vh`, "--rot": `${shard.rot}deg`, "--delay": `${shard.delay}ms` } as CSSProperties}>{still}</div>
        ))}
        <svg className="kpc-fin__cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {SHATTER.lines.map(([x1, y1, x2, y2], i) => <line key={"g" + i} className="glow" x1={x1} y1={y1} x2={x2} y2={y2} />)}
          {SHATTER.lines.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />)}
        </svg>
      </div>
      <div className="kpc-fin__wave" />
      <div className="kpc-fin__flash" />
      <div className="kpc-fin__burst-flash" />
    </div>
  );
}

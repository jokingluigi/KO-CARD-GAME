/**
 * 고유 능력 컷인 / 피니셔 스플래시 (시안).
 * KO 카드게임 색(검정·금·크림, 포인트 빨강)으로 빠르고 강한 연출: 사선 띠 컷인(능력), 화면 가득 일러스트 + 도장 글씨 + 갈라지며 퇴장(피니셔).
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
export const FINISHER_SPLASH_MS = 2300;

export function AbilityCutin({ art, championName, side = "player", onDone }: {
  art: CutinArt; championName: string; side?: "player" | "opponent"; onDone: () => void;
}) {
  const ready = useLifetime(ABILITY_CUTIN_MS, onDone, [art.src]);
  useEffect(() => { if (ready) playAbilityCutinSfx(Array.from(championName.replace(/\s/g, "")).length, 220, 34); }, [ready, championName]);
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
      <div className="kpc-ability__copy">
        <StampText text={championName} delay={220} step={34} className="kpc-ability__name" />
      </div>
    </div>
  );
}

export function FinisherSplash({ art, championName, finisherName, cardArt, onDone }: {
  art: CutinArt; championName: string; finisherName: string; cardArt?: string; onDone: () => void;
}) {
  const ready = useLifetime(FINISHER_SPLASH_MS, onDone, [art.src, cardArt]);
  useEffect(() => ready ? playFinisherSplashSfx(Array.from(finisherName.replace(/\s/g, "")).length, 520, 55, Math.round(FINISHER_SPLASH_MS * 0.78)) : undefined, [ready, finisherName]);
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
  if (!ready) return null;
  return (
    <div className="kpc-fin" onPointerDown={onDone} role="presentation">
      <div className="kpc-fin__half kpc-fin__half--a">{scene}</div>
      <div className="kpc-fin__half kpc-fin__half--b">{scene}</div>
      <div className="kpc-fin__crack" />
      <div className="kpc-fin__flash" />
    </div>
  );
}

/**
 * 고유 능력 컷인 / 피니셔 스플래시 (시안).
 * 빠르고 강한 3색 대비 연출: 사선 띠 컷인(능력), 화면 가득 일러스트 + 도장 글씨 + 갈라지며 퇴장(피니셔).
 * 화면을 누르면 바로 끝난다.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import "./persona-cutin.css";

export type CutinArt = { src: string; positionX?: number; positionY?: number };

/** 그림에서 가장 선명한 색을 뽑아 테마색으로 쓴다 (실패하면 빨강). */
export function useThemeColor(src: string | undefined, fallback = "#d8222b") {
  const [color, setColor] = useState(fallback);
  useEffect(() => {
    if (!src) return;
    let alive = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 32;
        const g = c.getContext("2d", { willReadFrequently: true });
        if (!g) return;
        g.drawImage(img, 0, 0, 32, 32);
        const d = g.getImageData(0, 0, 32, 32).data;
        const bins = new Map<number, { w: number; c: number; r: number; g: number; b: number }>();
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gg = d[i + 1], b = d[i + 2];
          if (d[i + 3] < 200) continue;
          const max = Math.max(r, gg, b), min = Math.min(r, gg, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          if (sat < 0.45 || max < 90) continue;
          let h: number;
          if (max === r) h = ((gg - b) / (max - min) + 6) % 6; else if (max === gg) h = (b - r) / (max - min) + 2; else h = (r - gg) / (max - min) + 4;
          const key = Math.round(h * 60 / 24) % 15;
          const bin = bins.get(key) ?? { w: 0, c: 0, r: 0, g: 0, b: 0 };
          bin.w += sat; bin.c += 1; bin.r += r; bin.g += gg; bin.b += b;
          bins.set(key, bin);
        }
        let best: { w: number; c: number; r: number; g: number; b: number } | undefined;
        for (const v of bins.values()) if (!best || v.w > best.w) best = v;
        if (!alive || !best) return;
        const avg = [best.r, best.g, best.b].map(v => v / best!.c);
        const top = Math.max(...avg);
        const scale = top > 0 ? 220 / top : 1;
        setColor(`rgb(${avg.map(v => Math.min(255, Math.round(v * scale))).join(",")})`);
      } catch { /* 다른 출처 그림이면 기본색 */ }
    };
    img.src = src;
    return () => { alive = false; };
  }, [src]);
  return color;
}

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

export function AbilityCutin({ art, championName, abilityName, side = "player", onDone }: {
  art: CutinArt; championName: string; abilityName: string; side?: "player" | "opponent"; onDone: () => void;
}) {
  const color = useThemeColor(art.src);
  const ready = useLifetime(ABILITY_CUTIN_MS, onDone, [art.src]);
  if (!ready) return null;
  return (
    <div className={`kpc-ability kpc-ability--${side}`} style={{ "--kpc": color } as CSSProperties} onPointerDown={onDone} role="presentation">
      <div className="kpc-ability__dim" />
      <div className="kpc-ability__band">
        <div className="kpc-ability__dots" />
        <div className="kpc-ability__face" style={{ backgroundImage: `url("${art.src}")`, backgroundPosition: `${art.positionX ?? 50}% ${Math.max(0, (art.positionY ?? 50) - 34)}%` }} />
        <div className="kpc-ability__edge kpc-ability__edge--a" />
        <div className="kpc-ability__edge kpc-ability__edge--b" />
      </div>
      <div className="kpc-ability__copy">
        <span className="kpc-ability__tag">{championName} · 고유 능력</span>
        <StampText text={abilityName} delay={160} step={28} className="kpc-ability__name" />
      </div>
    </div>
  );
}

export function FinisherSplash({ art, championName, finisherName, cardArt, onDone }: {
  art: CutinArt; championName: string; finisherName: string; cardArt?: string; onDone: () => void;
}) {
  const color = useThemeColor(art.src);
  const ready = useLifetime(FINISHER_SPLASH_MS, onDone, [art.src, cardArt]);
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
      <div className="kpc-fin__ko"><span>K</span><span>.</span><span>O</span><span>!</span></div>
    </>
  );
  if (!ready) return null;
  return (
    <div className="kpc-fin" style={{ "--kpc": color } as CSSProperties} onPointerDown={onDone} role="presentation">
      <div className="kpc-fin__half kpc-fin__half--a">{scene}</div>
      <div className="kpc-fin__half kpc-fin__half--b">{scene}</div>
      <div className="kpc-fin__crack" />
      <div className="kpc-fin__flash" />
    </div>
  );
}

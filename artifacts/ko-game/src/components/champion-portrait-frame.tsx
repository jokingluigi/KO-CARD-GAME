import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./presentation-config";
import "./player-ux/player-ux.css";
import "./effect-readability.css";
import { MotionNumber } from "./presentation-motion";
import { displayHealth } from "./match-display-utils";
import "./champion-portrait-frame.css";
import { spawnHealthChunk } from "./hit-feel";
import { rollDuration } from "../lib/rolling-number";

/** HUD chrome inside the existing champion target; never intercepts input. */
export function ChampionPortraitFrame({
  name,
  health,
  maxHealth,
  awakened = false,
}: {
  name: string;
  health: number;
  maxHealth: number;
  awakened?: boolean;
}) {
  const rolled = useRollingNumber(health);
  return (
    <>
      <div className="ko-portrait-arch" aria-hidden="true" />
      <div
        className="ko-portrait-rim"
        data-awakened={awakened}
        aria-hidden="true"
      >
        {awakened && <span className="ko-awakened-crown" />}
        <i />
        <b />
        <svg
          className="ko-portrait-wear"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          data-wear={
            health <= 0 || (health > 0 && health <= 5)
              ? 3
              : health / Math.max(1, maxHealth) <= 0.35
                ? 2
                : health / Math.max(1, maxHealth) <= 0.65
                  ? 1
                  : 0
          }
        >
          <path
            className="ko-wear-light"
            d="M2 53L7 56L2 61M94 31L99 35L94 39"
          />
          <path
            className="ko-wear-medium"
            d="M22 6L25 10L21 13M98 72L93 76L98 81M4 79L8 84L4 88"
          />
          <path
            className="ko-wear-critical"
            d="M60 2L57 7L63 11M10 22L6 28L11 32M77 99L73 94L79 90"
          />
        </svg>
      </div>
      <div className="ko-portrait-plinth" aria-hidden="true" />
      <span className="ko-portrait-name font-display" title={name}>
        {name.replace(/^챔피언\s*/, "")}
      </span>
      <div
        className="ko-portrait-health"
        data-low={health > 0 && health <= 5}
        aria-label={`${name} 체력 ${displayHealth(health)} / ${maxHealth}`}
      >
        <span className="ko-portrait-health__label">체력</span>
        <span className="ko-portrait-health__value font-display">
          <MotionNumber value={health} format={() => displayHealth(rolled)} motion="color" />
          <small> / {maxHealth}</small>
        </span>
        <HealthTrack health={health} maxHealth={maxHealth} />
      </div>
    </>
  );
}

/**
 * 타격감 4차 2: 체력 숫자가 한 번에 바뀌지 않고 '30, 29, 28… 22'처럼 빠르게 굴러 내려간다(발라트로식).
 * 크게 깎일수록 조금 더 오래(최대 0.7초). 화면 읽기(aria-label)는 언제나 진짜 값을 쓴다.
 */
function useRollingNumber(value: number) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    const duration = rollDuration(start, value);
    if (!Number.isFinite(start) || !Number.isFinite(value) || duration <= 0 || prefersReducedMotion()) { setShown(value); return; }
    const t0 = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / duration), e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * e));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); setShown(value); };
  }, [value]);
  return shown;
}

function HealthTrack({
  health,
  maxHealth,
}: {
  health: number;
  maxHealth: number;
}) {
  // 격투게임식 체력바: 맞으면 깎인 부분이 하얗게 남았다가 잠시 뒤 천천히 줄어든다.
  const ratio = Math.max(0, Math.min(1, health / Math.max(1, maxHealth))),
    [trail, setTrail] = useState(ratio),
    [mode, setMode] = useState<"idle" | "hit" | "drain" | "heal">("idle"),
    prior = useRef({ ratio, maxHealth }),
    barRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const old = prior.current;
    prior.current = { ratio, maxHealth };
    if (old.maxHealth !== maxHealth || ratio === old.ratio || prefersReducedMotion()) {
      setTrail(ratio);
      setMode("idle");
      return;
    }
    if (ratio > old.ratio) {
      setTrail(ratio);
      setMode("heal");
      const t = setTimeout(() => setMode("idle"), 700);
      return () => clearTimeout(t);
    }
    setTrail((current) => Math.max(current, old.ratio));
    setMode("hit");
    // 3차 6. 깎인 만큼의 체력바 조각이 떨어져 나간다 (숫자는 그대로 진짜 값)
    // 체력바 위치 측정은 레이아웃을 강제하므로 다음 프레임에서 한다(조각은 1프레임 늦게 떨어질 뿐).
    const chunkFrame = requestAnimationFrame(() => spawnHealthChunk(barRef.current, old.ratio, ratio));
    const hold = setTimeout(() => { setMode("drain"); setTrail(ratio); }, 520);
    const rest = setTimeout(() => setMode("idle"), 1300);
    return () => { cancelAnimationFrame(chunkFrame); clearTimeout(hold); clearTimeout(rest); };
  }, [ratio, maxHealth]);
  return (
    <span ref={barRef} className="ko-portrait-health-track" data-mode={mode} aria-hidden="true">
      <i style={{ width: trail * 100 + "%" }} />
      <b style={{ width: ratio * 100 + "%" }} />
    </span>
  );
}

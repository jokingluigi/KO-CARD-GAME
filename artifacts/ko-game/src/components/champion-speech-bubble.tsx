import { useEffect, useRef } from "react";
import { audioManager } from "../audio/audio-manager";
import "./battle-dialogue.css";
/** Flow content in a reserved speaker dock. No viewport coordinates or transform sampling. */
export function ChampionSpeechBubble({
  speaker,
  text,
  playerId,
  label,
  quest = false,
  ko = false,
  outcome,
  onHold,
  onDismiss,
}: {
  speaker: string;
  text: string;
  playerId: string;
  label?: string;
  quest?: boolean;
  ko?: boolean;
  outcome?: string;
  onHold?: (paused: boolean) => void;
  onDismiss?: () => void;
}) {
  const bubble = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.hidden) return;
    audioManager.playImpactOverlay(
      import.meta.env.BASE_URL + "sfx/dialogue-pop.wav",
      24,
      3,
    );
    window.dispatchEvent(
      new CustomEvent("ko-champion-speak", {
        detail: { playerId, chars: Array.from(text).length },
      }),
    );
  }, [text, playerId]);
  return (
    <div
      ref={bubble}
      className={`ko-champion-speech${quest ? " ko-champion-speech--quest" : ""}`}
      role={ko ? undefined : "status"}
      aria-label={ko ? undefined : "챔피언 대사"}
      data-champion-speaker={playerId}
      data-ko-speaker={ko ? playerId : undefined}
      data-ko-outcome={outcome}
      tabIndex={0}
      onPointerEnter={() => onHold?.(true)}
      onPointerLeave={() => {
        if (!bubble.current?.matches(":focus-within")) onHold?.(false);
      }}
      onFocusCapture={() => onHold?.(true)}
      onBlurCapture={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          !event.currentTarget.matches(":hover")
        )
          onHold?.(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onDismiss?.();
      }}
    >
      <div className="ko-champion-speech__header">
        {label && <span>{label}</span>}
        <strong>{speaker.replace(/^챔피언\s+/u, "")}</strong>
      </div>
      <div className="ko-champion-speech__text">{text}</div>
    </div>
  );
}

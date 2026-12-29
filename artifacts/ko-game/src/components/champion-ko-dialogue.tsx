import { ChampionSpeechBubble } from "./champion-speech-bubble";
import type { KoChampionLine } from "./champion-ko-lines";
import { championCaptionDuration } from "./champion-caption-policy";
import { useEffect, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import "./champion-ko-dialogue.css";
import { fxRoot } from '../lib/fx-root';
/** Explicit result-only stage. Never reuses a normal caption's position or state. */
export function ChampionKoDialogue({
  id,
  lines,
  selfId,
  voiceMs = 0,
  onComplete,
}: {
  id: string;
  lines: KoChampionLine[];
  selfId: string;
  /** 목소리가 다 끝날 때까지 글을 보여 준다 */
  voiceMs?: number;
  selfAnchor?: RefObject<HTMLDivElement | null>;
  opponentAnchor?: RefObject<HTMLDivElement | null>;
  onComplete: () => void;
}) {
  const complete = useRef(onComplete);
  complete.current = onComplete;
  const duration = Math.max(
    3200,
    voiceMs,
    ...lines.map((l) => championCaptionDuration(l.text, l.speaker)),
  );
  const held = useRef(new Set<string>()),
    remaining = useRef(duration),
    started = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedule = () => {
    if (timer.current) clearTimeout(timer.current);
    started.current = Date.now();
    timer.current = setTimeout(() => complete.current(), remaining.current);
  };
  const hold = (playerId: string, paused: boolean) => {
    const previouslyHeld = held.current.size > 0;
    if (paused) held.current.add(playerId);
    else held.current.delete(playerId);
    const nowHeld = held.current.size > 0;
    if (previouslyHeld === nowHeld) return;
    if (nowHeld) {
      if (timer.current) clearTimeout(timer.current);
      remaining.current = Math.max(
        1,
        remaining.current - (Date.now() - started.current),
      );
    } else schedule();
  };
  useEffect(() => {
    remaining.current = duration;
    held.current.clear();
    schedule();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [id, duration]);
  return createPortal(
    <div
      className="ko-champion-dialogue"
      role="status"
      aria-label="챔피언 승패 대사"
    >
      {lines.map((line) => (
        <div
          className="ko-result-caption"
          data-caption-side={line.playerId === selfId ? "self" : "opponent"}
          key={line.playerId}
        >
          <ChampionSpeechBubble
            playerId={line.playerId}
            speaker={line.speaker}
            text={line.text}
            ko
            outcome={line.outcome}
            label={`${line.outcome === "VICTORY" ? "승리" : "패배"} · ${line.playerId === selfId ? "나" : "상대"}`}
            onHold={(paused) => hold(line.playerId, paused)}
            onDismiss={() => complete.current()}
          />
        </div>
      ))}
      <button
        className="ko-result-caption-skip"
        type="button"
        onClick={() => complete.current()}
      >
        대사 넘기기
      </button>
    </div>,
    fxRoot(),
  );
}

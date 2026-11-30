import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { placeSpeech, type SpeechRect, type SpeechSpot } from "./speech-placement";
import { viewportHeight, viewportWidth } from "../lib/viewport-size";
import "./floating-speech.css";

/**
 * 떠 있는 말풍선 하나.
 * - 판 배치에 자리를 차지하지 않는다(대사가 있든 없든 필드·손패 위치가 그대로).
 * - 화면 흔들림이 적용되는 전투 무대 밖(document.body)에 그려서,
 *   흔들림 때문에 엉뚱한 곳으로 튀던 문제가 생기지 않는다.
 * - 말한 사람의 위치(getAnchor)를 기준으로 자리를 고른다.
 */
// [선택자, 가렸을 때의 나쁨 정도]: 필드·손패·핵심 버튼은 3배
const PROTECTED_AREAS: Array<[string, number]> = [
  [".ko-board-slot", 3],
  [".ko-player-hand", 3],
  [".ko-turn-end", 3],
  [".ko-champion-ability", 3],
  [".ko-battle-command", 2],
  [".ko-player-champion", 1],
  [".ko-opponent-champion", 1],
  [".ko-player-stats", 1],
  [".ko-opponent-stats", 1],
  [".ko-player-quest", 1],
  [".ko-opponent-quest", 1],
];

export function FloatingSpeech({
  getAnchor,
  order,
  align = "start",
  kind,
  side,
  protect = true,
  expandable = false,
  children,
}: {
  getAnchor: () => SpeechRect | null;
  order: SpeechSpot[];
  align?: "start" | "end";
  kind: "champion" | "card";
  side: "self" | "opponent";
  protect?: boolean;
  /** 휴대폰: 긴 대사는 3줄까지만 보이고 '전체 보기'로 펼친다(필드를 가리지 않게). */
  expandable?: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const anchorRef = useRef(getAnchor);
  anchorRef.current = getAnchor;
  const [position, setPosition] = useState<{ left: number; top: number; tail: string } | null>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      const anchor = anchorRef.current();
      if (!anchor) return;
      // 말한 사람 자신의 영역은 보호 목록에서 빼고, 계산에서 낮은 비용으로 따로 다룬다.
      const isSpeaker = (rect: DOMRect) =>
        Math.abs(rect.left - anchor.left) < 2 && Math.abs(rect.top - anchor.top) < 2 && Math.abs(rect.width - anchor.width) < 2;
      const protectRects = protect
        ? PROTECTED_AREAS.flatMap(([selector, weight]) =>
            [...document.querySelectorAll<HTMLElement>(selector)].map((node) => {
              const rect = node.getBoundingClientRect();
              return { left: rect.left, top: rect.top, width: rect.width, height: rect.height, weight, rect };
            }),
          ).filter(({ rect }) => rect.width > 0 && rect.height > 0 && !isSpeaker(rect))
        : [];
      const placement = placeSpeech(
        anchor,
        { width: element.offsetWidth, height: element.offsetHeight },
        { width: viewportWidth(), height: viewportHeight() },
        order,
        protectRects,
        align,
      );
      setPosition((previous) =>
        previous &&
        Math.abs(previous.left - placement.left) < 1 &&
        Math.abs(previous.top - placement.top) < 1 &&
        previous.tail === placement.tail
          ? previous
          : { left: placement.left, top: placement.top, tail: placement.tail },
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    place();
    window.addEventListener("resize", schedule);
    // 판 배치가 바뀌는 드문 경우(손패 줄 크기 변화 등)를 위한 가벼운 재확인
    const timer = window.setInterval(schedule, 1000);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.clearInterval(timer);
    };
  }, [order.join(","), align, protect, expanded]);
  // 3줄을 넘는 긴 대사인지 확인(넘을 때만 '전체 보기' 버튼)
  useLayoutEffect(() => {
    if (!expandable || expanded) return;
    const text = box.current?.querySelector<HTMLElement>(".ko-champion-speech__text");
    setClamped(Boolean(text && text.scrollHeight > text.clientHeight + 1));
  }, [expandable, expanded, children]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={box}
      className={`ko-speech-float ko-speech-float--${kind}`}
      data-speech-side={side}
      data-speech-tail={position?.tail ?? "none"}
      data-speech-expandable={expandable ? "true" : undefined}
      data-speech-expanded={expanded ? "true" : "false"}
      data-speech-clamped={clamped && !expanded ? "true" : undefined}
      onClick={(event) => {
        // 말풍선을 누르면 긴 대사를 펼치고 접는다(닫기 버튼은 제외)
        if (!expandable || (!clamped && !expanded)) return;
        if ((event.target as HTMLElement).closest(".ko-caption-dismiss")) return;
        setExpanded((value) => !value);
      }}
      onKeyDown={(event) => {
        if (!expandable || (!clamped && !expanded)) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setExpanded((value) => !value);
        }
      }}
      style={{
        left: position?.left ?? -9999,
        top: position?.top ?? -9999,
        visibility: position ? "visible" : "hidden",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

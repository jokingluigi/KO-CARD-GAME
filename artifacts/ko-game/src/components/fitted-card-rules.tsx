import { fitFontSize } from "../lib/fit-font-size";
import { memo, createContext, useLayoutEffect, useRef, useState } from "react";
import { CardRulesText } from "./card-rules-text";
import { cancelLayoutJob, scheduleLayoutJob } from "../lib/layout-batch";

const PROBE_PROPERTIES = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "white-space",
  "word-break",
  "overflow-wrap",
  "font-synthesis",
];
let probeNode: HTMLSpanElement | null = null;
/**
 * 화면 밖 측정용 요소 하나를 모든 카드가 함께 쓴다.
 * (예전엔 카드가 나타날 때마다 body에 새로 붙였다 떼었는데, body 변경은 body:has(...) 규칙 때문에
 * 페이지 전체 스타일 재계산을 일으켰다. 상세 보기처럼 실제로 필요할 때 한 번만 만든다.)
 */
function sharedProbe() {
  if (probeNode?.isConnected) return probeNode;
  probeNode = document.createElement("span");
  probeNode.setAttribute("aria-hidden", "true");
  probeNode.style.cssText =
    "position:fixed;left:-10000px;top:0;visibility:hidden;display:block;padding:0;border:0;pointer-events:none;contain:layout style paint";
  document.body.append(probeNode);
  return probeNode;
}

/** The archived QA comparison can still render the original, unfitted card face. */
export const FittedCardRulesContext = createContext(true);

/** Fit a card-face snippet; the detail dialog continues to render the full effect. */
function FittedCardRulesView({
  text,
  fitFull = false,
  fitThenClip = false,
  interactive,
  className,
}: {
  text: string;
  fitFull?: boolean;
  /** 읽을 수 있는 최소 크기까지만 줄이고, 그래도 넘치면 "…"로 자른다(스크롤 없음). */
  fitThenClip?: boolean;
  interactive: boolean;
  className: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [copy, setCopy] = useState({ original: text, value: text });
  const [nativeClip, setNativeClip] = useState(false);
  const visible = copy.original === text ? copy.value : text;
  useLayoutEffect(() => {
    const element = ref.current;
    const box = element?.parentElement;
    if (!element || !box) return;
    let disposed = false;
    let lastBox = "";
    const job = {};
    // 단계별 처리: 여러 카드의 맞춤을 한 프레임에 모아 레이아웃 계산을 최소화한다(lib/layout-batch).
    // 각 단계는 읽기 또는 쓰기만 한다. 계산 방식과 결과(글자 크기·줄 수·말줄임)는 이전과 같다.
    let changed = false,
      line = 0,
      height = 0,
      width = 0,
      base = 0,
      style: CSSStyleDeclaration | null = null,
      summaryClip = false,
      chosenSize: number | null = null,
      value = text;
    const summary = !fitFull && !fitThenClip;
    const phases = [
      // 0 읽기: 칸 크기가 바뀌었는지
      () => {
        changed = false;
        if (disposed) return;
        const boxKey = box.clientWidth + ":" + box.clientHeight;
        if (boxKey === lastBox) return;
        lastBox = boxKey;
        changed = true;
      },
      // 1 쓰기: 맞춤 모드는 글자 크기 초기화
      () => {
        if (changed && !summary) element.style.fontSize = "";
      },
      // 2 읽기: 기준 수치
      () => {
        if (!changed) return;
        style = getComputedStyle(element);
        const parent = getComputedStyle(box);
        line = parseFloat(style.lineHeight);
        base = parseFloat(style.fontSize);
        height =
          box.clientHeight -
          parseFloat(parent.paddingTop) -
          parseFloat(parent.paddingBottom);
        width =
          box.clientWidth -
          parseFloat(parent.paddingLeft) -
          parseFloat(parent.paddingRight);
        if (!Number.isFinite(line) || height <= 0 || width <= 0) changed = false;
      },
      // 3 쓰기: 요약은 네이티브 줄 제한, 맞춤 모드는 줄 제한 해제
      () => {
        if (!changed) return;
        if (summary) {
          // Card-face summaries use native line layout: no character-by-character
          // hidden-DOM probes and no second tokenization of a sliced string.
          element.style.display = "-webkit-box";
          element.style.setProperty("-webkit-box-orient", "vertical");
          element.style.setProperty(
            "-webkit-line-clamp",
            String(Math.max(1, Math.floor(height / line))),
          );
          element.style.overflow = "hidden";
        } else {
          element.style.display = "";
          element.style.removeProperty("-webkit-line-clamp");
          element.style.removeProperty("-webkit-box-orient");
          element.style.overflow = "";
        }
      },
      // 4 읽기: 요약은 넘침 여부, 맞춤 모드는 화면 밖 공용 측정 요소로 크기·말줄임 계산
      () => {
        if (!changed || !style) return;
        if (summary) {
          summaryClip = element.scrollHeight > height + 0.5;
          return;
        }
        const probe = sharedProbe();
        for (const property of PROBE_PROPERTIES)
          probe.style.setProperty(property, style.getPropertyValue(property));
        probe.style.width = `${width}px`;
        let limit = Math.max(1, Math.floor(height / line)) * line;
        probe.textContent = text;
        chosenSize = null;
        value = text;
        if (fitThenClip) {
          // 카드 크기에 비례한 최소 글자 크기: 기본의 70% 또는 11px 중 큰 값(너무 작게 줄이지 않는다).
          const ratio = line / base,
            floor = Math.min(base, Math.max(11, base * 0.7));
          const chosen = fitFontSize(base, floor, (size) => {
            probe.style.fontSize = `${size}px`;
            probe.style.lineHeight = `${size * ratio}px`;
            return probe.getBoundingClientRect().height <= height + 0.5;
          });
          chosenSize = chosen;
          probe.style.fontSize = `${chosen}px`;
          probe.style.lineHeight = `${chosen * ratio}px`;
          limit =
            Math.max(1, Math.floor(height / (chosen * ratio))) * chosen * ratio;
        }
        if (fitFull) {
          const ratio = line / base;
          const chosen = fitFontSize(base, 8, (size) => {
            probe.style.fontSize = `${size}px`;
            probe.style.lineHeight = `${size * ratio}px`;
            return probe.getBoundingClientRect().height <= height + 0.5;
          });
          chosenSize = Math.max(8, chosen);
          return;
        }
        if (probe.getBoundingClientRect().height > limit + 0.5) {
          const characters = Array.from(text);
          let low = 0,
            high = characters.length;
          while (low < high) {
            const middle = Math.ceil((low + high) / 2);
            probe.textContent =
              characters.slice(0, middle).join("").trimEnd() + "....";
            if (probe.getBoundingClientRect().height <= limit + 0.5) low = middle;
            else high = middle - 1;
          }
          value = characters.slice(0, low).join("").trimEnd() + "....";
        }
      },
      // 5 쓰기: 결과 반영
      () => {
        if (!changed || disposed) return;
        if (summary) {
          setCopy((previous) =>
            previous.original === text && previous.value === text
              ? previous
              : { original: text, value: text },
          );
          setNativeClip(summaryClip);
          return;
        }
        if (chosenSize !== null) element.style.fontSize = `${chosenSize}px`;
        setNativeClip(false);
        const next = fitFull ? text : value;
        setCopy((previous) =>
          previous.original === text && previous.value === next
            ? previous
            : { original: text, value: next },
        );
      },
    ];
    const schedule = () => {
      if (!disposed) scheduleLayoutJob(job, phases);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(box);

    const fontChanged = () => {
      lastBox = "";
      schedule();
    };
    document.fonts.addEventListener("loadingdone", fontChanged);
    if (document.fonts.status !== "loaded")
      void document.fonts.ready.then(fontChanged);
    schedule();
    return () => {
      disposed = true;
      cancelLayoutJob(job);
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fontChanged);
    };
  }, [text, className, fitFull, fitThenClip]);
  return (
    <span
      ref={ref}
      className={`ko-card-rules-copy ${className}`}
      data-card-rules="true"
      data-truncated={String(nativeClip || visible !== text)}
      data-full-text={text}
    >
      <CardRulesText text={visible} interactive={interactive} />
    </span>
  );
}

export const FittedCardRules = memo(FittedCardRulesView);

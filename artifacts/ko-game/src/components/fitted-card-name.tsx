import { memo, useLayoutEffect, useRef } from "react";
import { cancelLayoutJob, scheduleLayoutJob } from "../lib/layout-batch";
/** Keep the complete title within the actual frame nameplate, including late-loaded custom frames. */
function FittedCardNameView({
  text,
  className,
}: {
  text: string;
  className: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current,
      box = element?.parentElement;
    if (!element || !box) return;
    let disposed = false;
    let lastBox = "",
      boxKey = "";
    const job = {};
    // 단계별 처리(카드 여러 장의 이름을 한 번의 레이아웃으로 맞춘다): 읽기 → 초기화 쓰기 → 읽기 → 적용 쓰기
    let changed = false,
      base = 0,
      line = 0,
      height = 0,
      width = 0,
      scrollWidth = 0;
    const phases = [
      () => {
        changed = false;
        if (disposed || !box.clientWidth || !box.clientHeight) return;
        const key = box.clientWidth + ":" + box.clientHeight;
        if (lastBox === key) return;
        boxKey = key;
        changed = true;
      },
      () => {
        if (changed) element.style.fontSize = "";
      },
      () => {
        if (!changed) return;
        const style = getComputedStyle(element);
        const parent = getComputedStyle(box);
        base = parseFloat(style.fontSize);
        line = parseFloat(style.lineHeight);
        height =
          box.clientHeight -
          parseFloat(parent.paddingTop) -
          parseFloat(parent.paddingBottom);
        width = element.clientWidth;
        scrollWidth = element.scrollWidth;
      },
      () => {
        if (!changed || !base || !line || !width) return;
        const ratio = Math.min(
          1,
          width / Math.max(width, scrollWidth),
          height / line,
        );
        element.style.fontSize = `${Math.max(4, base * ratio * 0.97)}px`;
        lastBox = boxKey;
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
      observer.disconnect();
      cancelLayoutJob(job);
      document.fonts.removeEventListener("loadingdone", fontChanged);
    };
  }, [text, className]);
  return (
    <span
      ref={ref}
      title={text}
      className={`block w-full overflow-hidden whitespace-nowrap ${className}`}
    >
      {text}
    </span>
  );
}

export const FittedCardName = memo(FittedCardNameView);

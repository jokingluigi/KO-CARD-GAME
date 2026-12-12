import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./presentation-config";

/** 3차-16. 화면을 열 때 진행 막대가 0에서 차오른다(값이 바뀔 때도 부드럽게). 움직임 줄이기면 바로 표시. */
export function AnimatedProgress({ value, max, ...rest }: { value: number; max: number } & Omit<React.ProgressHTMLAttributes<HTMLProgressElement>, "value" | "max">) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (prefersReducedMotion()) { setShown(value); return; }
    const start = performance.now(), begin = from.current, duration = 700;
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - k, 3);
      const next = begin + (value - begin) * eased;
      from.current = next; setShown(next);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    const delay = window.setTimeout(() => { frame = requestAnimationFrame(step); }, 150);
    return () => { window.clearTimeout(delay); cancelAnimationFrame(frame); };
  }, [value]);
  return <progress {...rest} value={shown} max={max} />;
}

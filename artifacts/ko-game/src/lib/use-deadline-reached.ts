import { useEffect, useState } from "react";

/** A single intro-deadline wakeup replaces polling the complete online board. */
export function useDeadlineReached(deadline: number | null, offset: number) {
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const wait = deadline - current - offset;
      if (wait > 0)
        timer = setTimeout(update, Math.min(wait + 1, 2_147_483_647));
    };
    update();
    const visible = () => {
      if (!document.hidden) update();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", update);
    };
  }, [deadline, offset]);
  return deadline === null || Date.now() + offset >= deadline;
}

/**
 * 연출 창(서버가 준 최대 연출 시간) 동안 입력을 끝까지 막지 않고, 새 연출 창이 열린 뒤
 * settleMs만 기다린다. 실제 애니메이션은 따로 입력을 막으므로, 애니메이션이 끝났는데도
 * 남은 창 때문에 조작이 멈춰 있는 시간을 없앤다. (턴 시간 정지는 서버 창 그대로 유지)
 */
export function usePresentationSettled(deadline: number | null, offset: number, settleMs = 350) {
  const reached = useDeadlineReached(deadline, offset);
  const [settledFor, setSettledFor] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return;
    setSettledFor(null);
    const timer = setTimeout(() => setSettledFor(deadline), settleMs);
    return () => clearTimeout(timer);
  }, [deadline, settleMs]);
  return reached || settledFor === deadline;
}

import { useEffect } from "react";
import { haptic } from "@/lib/haptics";

// 한 카드(인스턴스)당 한 번만 '탁' 찍힌다 — 다시 그려지거나 새로고침해도 다시 찍히지 않게
const stamped = new Set<string>();

/** 포지션 카드가 필드에 있을 때 카드 모서리의 L / R 도장 (어느 쪽 효과로 나왔는지 양쪽 플레이어 모두 보임) */
export function PositionStamp({ side, instanceId, mine, fresh }: { side: "L" | "R"; instanceId: string; mine: boolean; fresh: boolean }) {
  const key = `${instanceId}:${side}`;
  const animate = fresh && !stamped.has(key);
  useEffect(() => {
    if (!animate) return;
    stamped.add(key);
    if (stamped.size > 400) stamped.delete(stamped.values().next().value!);
    if (!mine) return;
    const timer = window.setTimeout(() => haptic("hitLight"), 260);
    return () => window.clearTimeout(timer);
  }, [animate, key, mine]);
  return (
    <span className="ko-position-stamp" data-side={side} data-animate={animate || undefined}
      aria-label={side === "L" ? "포지션 왼쪽(L) 효과" : "포지션 오른쪽(R) 효과"} title={side === "L" ? "포지션 · 왼쪽(L) 효과" : "포지션 · 오른쪽(R) 효과"}>
      {side}
    </span>
  );
}

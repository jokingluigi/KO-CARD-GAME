import { useEffect, useState, type RefObject } from "react";
export function HandScrollControls({
  scroller,
  count,
}: {
  scroller: RefObject<HTMLDivElement | null>;
  count: number;
}) {
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const update = () =>
      setEdges((old) => {
        const next = {
          left: node.scrollLeft > 1,
          right: node.scrollLeft + node.clientWidth < node.scrollWidth - 1,
        };
        return old.left === next.left && old.right === next.right ? old : next;
      });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    node.addEventListener("scroll", update, { passive: true });
    // 처음 값도 ResizeObserver가 레이아웃 직후 알려 준다(즉시 읽으면 손패가 바뀔 때마다 레이아웃이 강제됨).
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", update);
    };
  }, [count, scroller]);
  const move = (direction: number) => {
    const n = scroller.current;
    if (n)
      n.scrollBy({
        left: direction * Math.max(100, n.clientWidth * 0.7),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  };
  return (
    <nav
      data-hand-navigation
      className="ko-hand-navigation"
      aria-label="손패 이동"
    >
      <button
        type="button"
        disabled={!edges.left}
        aria-label="왼쪽 손패 보기"
        onClick={() => move(-1)}
      >
        ◀
      </button>
      <span role="status">
        손패 {count}장{edges.left && " · 왼쪽에 더 있음"}
        {edges.right && " · 오른쪽에 더 있음"}
      </span>
      <button
        type="button"
        disabled={!edges.right}
        aria-label="오른쪽 손패 보기"
        onClick={() => move(1)}
      >
        ▶
      </button>
    </nav>
  );
}

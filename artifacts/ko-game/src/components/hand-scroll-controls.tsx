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
          left: node.scrollLeft > 4,
          right: node.scrollLeft + node.clientWidth < node.scrollWidth - 4,
        };
        return old.left === next.left && old.right === next.right ? old : next;
      });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    node.addEventListener("scroll", update, { passive: true });
    // 카드 연출(들어오기·되돌아오기) 중에 잰 값이 남지 않도록 가끔 다시 확인 (같으면 화면은 그대로)
    const recheck = window.setInterval(update, 700);
    // 처음 값도 ResizeObserver가 레이아웃 직후 알려 준다(즉시 읽으면 손패가 바뀔 때마다 레이아웃이 강제됨).
    return () => {
      observer.disconnect();
      window.clearInterval(recheck);
      node.removeEventListener("scroll", update);
    };
  }, [count, scroller]);
  // 좁은 화면: 손패가 넘치면 옆으로 넘기지 않아도 다 보이게 카드를 살짝 겹친다 (부채꼴 손패)
  useEffect(() => {
    const node = scroller.current;
    const row = node?.firstElementChild as HTMLElement | null;
    if (!node || !row) return;
    const fit = () => {
      try { fitInner(); } finally { node.dispatchEvent(new Event("scroll")); }
    };
    const fitInner = () => {
      const items = Array.from(row.children) as HTMLElement[];
      row.style.removeProperty("--hand-overlap");
      row.removeAttribute("data-hand-fan");
      if (!window.matchMedia("(max-width: 767px)").matches || items.length < 2 || node.closest("[data-zoomed]")) return;
      const width = items[0].offsetWidth;
      // 원래 줄(여백 포함)이 화면보다 넓을 때만 겹친다
      if (!width || row.scrollWidth <= node.clientWidth) return;
      const overlap = Math.min(width * 0.58, Math.max(1, (items.length * width + 20 - node.clientWidth) / (items.length - 1)));
      row.style.setProperty("--hand-overlap", `${Math.ceil(overlap)}px`);
      row.setAttribute("data-hand-fan", "");
    };
    let frame = 0;
    const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; fit(); }); };
    fit();
    const observer = new ResizeObserver(schedule);
    observer.observe(node);
    observer.observe(row);
    // 카드를 내거나 뽑아 손패가 바뀌면(나가는 연출이 끝난 뒤 포함) 다시 맞춘다
    const mutations = new MutationObserver(schedule);
    mutations.observe(row, { childList: true });
    window.addEventListener("orientationchange", schedule);
    // 새로 뽑은 카드가 들어오는 연출이 끝난 뒤에도 다시 확인
    row.addEventListener("animationend", schedule);
    row.addEventListener("transitionend", schedule);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); mutations.disconnect(); window.removeEventListener("orientationchange", schedule); row.removeEventListener("animationend", schedule); row.removeEventListener("transitionend", schedule); };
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

/**
 * 화면 상태 표시(html 태그의 class).
 * CSS에서 `body:has(.무언가)`처럼 "페이지 어딘가에 ~가 있으면"을 쓰면, 대전 중 불꽃·숫자 같은 요소가
 * 생기고 사라질 때마다 브라우저가 페이지 전체(약 800개)의 스타일을 다시 계산해 공격할 때 렉이 걸렸다
 * (2026-12-03 측정: 휴대폰에서 공격 한 번에 약 1.5초 멈춤).
 * 대신 여기서 상태가 "바뀔 때만" html에 표시를 달고, CSS는 그 표시를 본다.
 */
const FLAGS: [className: string, selector: string][] = [
  ["ko-has-nav", ".ko-game-navigation"],
  ["ko-player-page-on", "main.ko-player-page"],
  ["ko-in-battle", ".ko-game-shell"],
  ["ko-board-preview-on", ".ko-board-preview"],
  ["ko-modal-open", "[aria-modal='true']"],
  ["ko-peek-open", ".ko-touch-inspector[data-peek] .kpk"],
  ["ko-battle-cmd-on", ".ko-battle-command button"],
  ["ko-caption-stage-on", ".ko-caption-stage"],
];

export function startPageFlags() {
  if (typeof document === "undefined") return () => {};
  const root = document.documentElement;
  let frame = 0;
  const update = () => {
    frame = 0;
    for (const [name, selector] of FLAGS) {
      const on = document.querySelector(selector) !== null;
      // 같은 값이면 건드리지 않는다 → 스타일 다시 계산이 일어나지 않음
      if (root.classList.contains(name) !== on) root.classList.toggle(name, on);
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  update();
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal", "data-peek", "class"] });
  return () => { observer.disconnect(); cancelAnimationFrame(frame); };
}

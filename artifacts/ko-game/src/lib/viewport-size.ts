/**
 * 화면 크기 캐시.
 * window.innerWidth/innerHeight를 읽으면, 직전에 DOM이 바뀐 상태일 때 브라우저가 레이아웃을 즉시 다시 계산한다
 * (강제 동기 레이아웃). 전투 중 매 렌더·매 연출 프레임마다 읽으면 그 자체가 렉의 원인이 된다.
 * 크기는 resize/회전 때만 바뀌므로 그때만 갱신한 값을 돌려준다. 값의 의미는 innerWidth/innerHeight와 같다.
 */
let width = 0;
let height = 0;
let dpr = 1;
let ready = false;

function refresh() {
  width = window.innerWidth;
  height = window.innerHeight;
  dpr = window.devicePixelRatio || 1;
}

function ensure() {
  if (ready || typeof window === "undefined") return;
  ready = true;
  refresh();
  const update = () => refresh();
  window.addEventListener("resize", update, { passive: true });
  window.addEventListener("orientationchange", update, { passive: true });
  window.visualViewport?.addEventListener("resize", update, { passive: true });
}

export function viewportWidth(): number {
  if (typeof window === "undefined") return 1024;
  ensure();
  return width;
}

export function viewportHeight(): number {
  if (typeof window === "undefined") return 768;
  ensure();
  return height;
}

export function viewportDpr(): number {
  if (typeof window === "undefined") return 1;
  ensure();
  return dpr;
}

/** 가운데 기준으로 띄우는 글자가 화면 밖으로 잘리지 않게 중심 x를 안쪽으로 민다. */
export function keepInside(x: number, itemWidth: number, screen = viewportWidth(), margin = 6): number {
  const half = itemWidth / 2 + margin;
  return half * 2 >= screen ? screen / 2 : Math.min(screen - half, Math.max(half, x));
}

/** 테스트용: 캐시를 지금 값으로 다시 읽는다. */
export function refreshViewportSize() {
  if (typeof window === "undefined") return;
  ensure();
  refresh();
}

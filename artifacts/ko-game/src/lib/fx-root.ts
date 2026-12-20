/**
 * 연출(효과 그림·캔버스·숫자 등)을 붙이는 공통 자리 (2026-12-20).
 *
 * 예전에는 연출 조각을 <body>에 바로 붙였다. 그런데 화면 CSS에 '형제 선택자'(`> * + *`, `svg ~ *`)가 있어서,
 * body 바로 아래에 조각이 붙거나 떨어질 때마다 브라우저가 게임 화면 전체(약 2000개 요소)의 모양을 다시 계산했다.
 * 연출이 몰리는 순간(처형·연속 타격) 한 번에 40~60ms씩 멈춰 '잔렉'이 생겼다.
 *
 * 이 자리는 `display: contents`라 상자를 만들지 않는다 → 안에 붙인 조각들의 위치·겹침 순서(z-index)는 body에 붙였을 때와 같고,
 * 붙이고 떼는 일이 이 자리 안에서만 일어나 게임 화면을 다시 계산하지 않는다.
 */
let root: HTMLElement | null = null;

export function fxRoot(): HTMLElement {
  if (typeof document === 'undefined') throw new Error('fxRoot: no document');
  if (root?.isConnected) return root;
  root = document.querySelector<HTMLElement>('[data-ko-fx-root]');
  if (!root) {
    root = document.createElement('div');
    root.dataset.koFxRoot = '';
    root.setAttribute('aria-hidden', 'true');
    root.style.display = 'contents';
    document.body.appendChild(root);
  }
  return root;
}

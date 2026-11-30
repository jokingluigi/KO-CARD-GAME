import { isAppShell } from './app-shell';
/**
 * '웹게임 티' 없애기: 브라우저가 끼어드는 기본 동작만 막는다.
 * 게임이 직접 만든 조작(카드 끌어 내기, 공격 겨누기, 손패 넘기기, 길게 눌러 보기)은 건드리지 않는다.
 * - 그림 끌면 따라오는 반투명 사본, 글자 파랗게 선택, 휴대폰 '이미지 저장' 메뉴, 오른쪽 클릭 메뉴
 * - Ctrl+휠/두 손가락 브라우저 확대, 끌어내려 새로고침·화면 튕김
 * 관리자 화면(/admin)과 입력칸은 예외로 평소처럼 쓴다.
 */
const EDITABLE = 'input, textarea, select, [contenteditable="true"], .ko-selectable';

function isAdminPath() {
  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
  return window.location.pathname.slice(base.length).startsWith('/admin');
}
const active = () => document.documentElement.classList.contains('ko-native');
const editable = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest(EDITABLE));

function sync() {
  document.documentElement.classList.toggle('ko-native', !isAdminPath());
  // 설치형 프로그램에서는 게임 전용 마우스 커서
  document.documentElement.classList.toggle('ko-app', !isAdminPath() && isAppShell());
}

/** 메뉴 화면끼리 이동할 때만 넘김 효과(대전 화면·관리자·움직임 줄이기 설정 제외) */
const BATTLE = /\/(ai-match|practice|tutorial|online\/match|draft\/match)/;
function shouldAnimate(url: string | URL | null | undefined) {
  if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function' || !active()) return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (document.querySelector('.ko-game-shell')) return false;
  try {
    const next = new URL(String(url ?? ''), window.location.href);
    if (next.pathname === window.location.pathname) return false;
    return !BATTLE.test(next.pathname) && !BATTLE.test(window.location.pathname) && !next.pathname.includes('/admin');
  } catch { return false; }
}

let started = false;
export function startNativeFeel() {
  if (started || typeof window === 'undefined') return;
  started = true;
  sync();
  // 화면 이동(주소 변경)마다 관리자 화면인지 다시 확인
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method].bind(history);
    history[method] = ((...args: Parameters<History['pushState']>) => {
      if (method === 'pushState' && shouldAnimate(args[2])) {
        let result: unknown;
        // 새 화면이 그려질 때까지(두 프레임) 기다렸다가 넘김 효과
        // 전환 중에는 화면 그리기가 멈춰 requestAnimationFrame이 돌지 않으므로 짧은 타이머로 새 화면 반영을 기다린다
        const transition = document.startViewTransition!(() => { result = original(...args); sync(); return new Promise<void>((done) => setTimeout(done, 40)); });
        for (const step of [transition.ready, transition.finished, transition.updateCallbackDone]) step?.catch(() => {});
        return result as void;
      }
      const result = original(...args); sync(); return result;
    }) as History[typeof method];
  }
  window.addEventListener('popstate', sync);

  // 브라우저 기본 끌기(그림·링크 사본). 게임 끌기는 포인터 이벤트라 영향 없음.
  document.addEventListener('dragstart', (event) => { if (active() && !editable(event.target)) event.preventDefault(); });
  // 오른쪽 클릭·길게 누르기 메뉴(입력칸은 허용 — 붙여넣기 등)
  document.addEventListener('contextmenu', (event) => { if (active() && !editable(event.target)) event.preventDefault(); });
  // 글자 선택 시작(두 번 클릭으로 단어가 파랗게 되는 것 포함)
  document.addEventListener('selectstart', (event) => { if (active() && !editable(event.target)) event.preventDefault(); });
  // Ctrl+휠 브라우저 확대 (게임 안 확대 기능은 따로 있음)
  window.addEventListener('wheel', (event) => { if (active() && event.ctrlKey) event.preventDefault(); }, { passive: false });
  // 아이폰 사파리 두 손가락 확대
  for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (event) => { if (active()) event.preventDefault(); }, { passive: false } as AddEventListenerOptions);
  // Ctrl + / - / 0 브라우저 확대 단축키
  window.addEventListener('keydown', (event) => {
    if (active() && (event.ctrlKey || event.metaKey) && ['+', '=', '-', '_', '0'].includes(event.key)) event.preventDefault();
  });
}

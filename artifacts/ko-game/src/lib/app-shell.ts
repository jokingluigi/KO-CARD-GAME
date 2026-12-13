/** 설치형 프로그램(PC 프로그램·휴대폰 앱·바탕화면에 설치한 웹앱) 안에서 돌고 있는지. 시험용: 주소에 ?app=1 */
declare global { interface Window { koDesktop?: { isApp: boolean; quit?: () => Promise<void>; toggleFullscreen?: () => Promise<boolean>; isFullscreen?: () => Promise<boolean> }; Capacitor?: { isNativePlatform?: () => boolean } } }
export function isAppShell(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('app') === '1') sessionStorage.setItem('ko-app-preview', '1');
    if (sessionStorage.getItem('ko-app-preview') === '1') return true;
  } catch { /* 저장소 사용 불가 */ }
  return Boolean(window.koDesktop?.isApp || window.Capacitor?.isNativePlatform?.() || window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: fullscreen)').matches);
}
export const canQuitApp = () => typeof window !== 'undefined' && typeof window.koDesktop?.quit === 'function';

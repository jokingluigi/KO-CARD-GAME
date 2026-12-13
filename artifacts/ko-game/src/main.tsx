// Load the base cascade before lazily loaded battle component styles.
import './index.css';
import './battle-presentation.css';
import './game-experience.css';
import './lib/native-feel.css';
import './components/game-frame.css';
import './components/pc-readability.css';

import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { startAppInstallation } from '@/lib/install-app';
import { refreshViewportSize } from '@/lib/viewport-size';
import { startNativeFeel } from '@/lib/native-feel';
import { startPageFlags } from '@/lib/page-flags';
import { startMenuSfx } from '@/audio/menu-sfx';
import { autoReloadOnceAfterAssetFailure } from '@/lib/screen-recovery';

// 화면 크기 캐시의 resize 감시를 가장 먼저 등록한다(다른 resize 처리보다 먼저 최신 값이 되도록).
refreshViewportSize();
startAppInstallation();
startNativeFeel();
startPageFlags();
startMenuSfx();

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

// 새 버전 배포 뒤 예전 탭에서 다음 화면 파일을 미리 불러오다 실패하면(파일 이름이 바뀜) 한 번 자동으로 새로 불러온다.
window.addEventListener('vite:preloadError', (event) => {
  if (autoReloadOnceAfterAssetFailure()) event.preventDefault();
});

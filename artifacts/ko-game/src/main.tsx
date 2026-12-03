// Load the base cascade before lazily loaded battle component styles.
import './index.css';
import './battle-presentation.css';
import './game-experience.css';
import './lib/native-feel.css';
import './components/game-frame.css';

import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { startAppInstallation } from '@/lib/install-app';
import { refreshViewportSize } from '@/lib/viewport-size';
import { startNativeFeel } from '@/lib/native-feel';
import { startPageFlags } from '@/lib/page-flags';
import { startMenuSfx } from '@/audio/menu-sfx';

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

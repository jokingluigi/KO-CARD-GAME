import HomeEntry from './home-entry';
import { lazy, Suspense } from 'react';
import { AuthLoading, AuthPage } from './auth-page';
import { useOnlineAuth } from './online-lobby-ui';

const Home = lazy(() => import('@/pages/home'));

function AdminBattlefieldEntry() {
  const { auth, retry } = useOnlineAuth();
  if (auth.status === 'loading') return <AuthLoading />;
  if (auth.status === 'ready' && auth.user.role === 'ADMIN') {
    return <Suspense fallback={<AuthLoading />}><Home initialAuthUser={auth.user} /></Suspense>;
  }
  return <div data-testid="battlefield-unavailable"><AuthPage
    loginOnly
    recoveryMessage="전장 모드는 관리자 테스트 전용입니다. 관리자 계정으로 로그인해 주세요."
    onRetry={retry}
    onAuthenticated={retry}
  /></div>;
}

/** Gate before authentication/catalog loading as well as the mode's launch code. */
export default function AiMatchEntry() {
  if (!import.meta.env.DEV && new URLSearchParams(window.location.search).get('mode') === 'battlefield') {
    return <AdminBattlefieldEntry />;
  }
  return <HomeEntry />;
}

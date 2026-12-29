import './components/product-experience.css';
import './components/menu-theme.css';
import './components/lux.css';
import './components/lux-quiet.css';
import {installClientDiagnostics} from '@/lib/client-diagnostics';
import {InterfaceMotionBridge} from "@/components/motion/interface-motion";
import {InterfacePressBridge} from "@/components/motion/interface-press";
import {ReadingAccessibilityBridge} from "@/components/player-ux/reading-accessibility";
import { GameNavigation } from '@/components/game-navigation';
import {ServerMaintenanceGate} from '@/components/server-maintenance';
import {SitePresenceBridge} from '@/components/site-presence';
import { type ReactNode, useEffect, lazy, Suspense } from 'react';
// 개발 전용 연출 시안 화면: 배포판에는 들어가지 않는다
const CutinPreview = import.meta.env.DEV ? lazy(() => import("@/pages/cutin-preview")) : null;
import { GameLoading } from '@/components/game-loading';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pageTitleFor } from '@/lib/page-title';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import Home from '@/components/home-entry';
import AiMatchEntry from '@/components/ai-match-entry';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';
import { audioManager } from '@/audio/audio-manager';
import { readStoredBgmMute, readStoredBgmVolume, readStoredSfxVolume, readStoredEntranceVolume, readStoredVoiceVolume } from '@/audio/audio-settings';
import { musicContextForPath, shouldLoadMainBgm } from '@/audio/music-route';
import { fetchMainContent } from '@/lib/main-content-client';
import { GamepadNavigation } from '@/components/gamepad-navigation';

const GameGuide=lazy(()=>import('@/pages/game-guide'));
const BossMode=lazy(()=>import('@/pages/boss'));
const Settings=lazy(()=>import('@/pages/settings'));
const AccountRecovery=lazy(()=>import('@/pages/account-recovery'));
const PlayerNotebook=lazy(()=>import("@/pages/player-notebook"));
const Cosmetics = lazy(() => import("@/pages/cosmetics"));
const Draft = lazy(() => import("@/pages/draft"));
const NotFound = lazy(() => import("@/pages/not-found"));
const Admin = lazy(() => import("@/pages/admin"));
const Decks = lazy(() => import("@/pages/decks"));
const Collection = lazy(() => import("@/pages/collection"));
const Packs = lazy(() => import("@/pages/packs"));
const Shop = lazy(() => import("@/pages/shop"));
const Battlefield = lazy(() => import("@/pages/battlefield"));
const Online = lazy(() => import("@/pages/online"));
const OnlineQuick = lazy(() => import("@/pages/online-quick"));
const OnlineFriendly = lazy(() => import("@/pages/online-friendly"));
const OnlineMatch = lazy(() => import("@/pages/online-match"));
const DailyQuests = lazy(() => import("@/pages/daily-quests"));
const Attendance = lazy(() => import("@/pages/attendance"));

const queryClient = new QueryClient();

function Router() {
  return (
    <RoutedErrorBoundary>
      <SitePresenceBridge />
      <InterfaceMotionBridge/>
      <InterfacePressBridge/>
      <ReadingAccessibilityBridge/>
      <GameNavigation />
      <Suspense fallback={<GameLoading />}><Switch>
        <Route path="/admin/:section?" component={Admin} />
        <Route path="/admin/draft/match/:matchId">{() => <OnlineMatch draft />}</Route>
        <Route path="/player-notebook" component={PlayerNotebook}/>
        <Route path="/cosmetics" component={Cosmetics}/>
        <Route path="/draft" component={Draft} />
        <Route path="/draft/match/:matchId">{() => <OnlineMatch draft />}</Route>
        <Route path="/guide" component={GameGuide}/>
        <Route path="/boss" component={BossMode}/>
        <Route path="/settings" component={Settings}/>
        <Route path="/account-recovery" component={AccountRecovery}/>
        <Route path="/practice" component={Home}/>
        <Route path="/ai-match" component={AiMatchEntry} />
        <Route path="/tutorial" component={Home} />
        <Route path="/online/match/:matchId">{() => <OnlineMatch />}</Route>
        <Route path="/daily-quests" component={DailyQuests} />
        <Route path="/attendance" component={Attendance} />
        <Route path="/online/quick" component={OnlineQuick} />
        <Route path="/online/friendly" component={OnlineFriendly} />
        <Route path="/battlefield" component={Battlefield} />
        <Route path="/online" component={Online} />
        <Route path="/decks" component={Decks} />
        <Route path="/collection" component={Collection} />
        <Route path="/packs" component={Packs} />
        <Route path="/shop" component={Shop} />
        {CutinPreview && <Route path="/cutin-preview" component={CutinPreview} />}
        <Route path="/" component={Home} />
        <Route component={NotFound} />
      </Switch></Suspense>
    </RoutedErrorBoundary>
  );
}

function GlobalAudioBridge() {
  const [location] = useLocation();

  useEffect(() => {
    audioManager.setBgmVolume(readStoredBgmVolume());
    audioManager.setSfxVolume(readStoredSfxVolume());
    audioManager.setEntranceVolume(readStoredEntranceVolume());
    audioManager.setVoiceVolume(readStoredVoiceVolume());
    audioManager.setBgmMuted(readStoredBgmMute());
  }, []);

  useEffect(() => {
    audioManager.setMusicContext(musicContextForPath(location));
  }, [location]);

  useEffect(() => {
    if (!shouldLoadMainBgm(location)) return;
    let cancelled = false;
    void fetchMainContent()
      .then((content) => {
        if (cancelled || !content.bgm) return;
        audioManager.playBgm(content.bgm.assetUrl, content.bgm.volume);
      })
      .catch((error) => {
        if (!cancelled) console.warn('메인 BGM을 불러오지 못했습니다.', error);
      });
    return () => {
      cancelled = true;
    };
  }, [location]);

  useEffect(() => {
    const unlock = () => audioManager.unlockAudio();
    let lastFeedback=0;
    const feedback=(event:MouseEvent)=>{
      if(event.defaultPrevented||window.location.pathname.startsWith('/admin'))return;
      const target=event.target instanceof Element?event.target.closest('button,a[href],[role="button"]'):null;
      if(!target||target.hasAttribute('disabled')||target.getAttribute('aria-disabled')==='true'||target.closest('.ko-game-shell'))return;
      if(performance.now()-lastFeedback<100)return;lastFeedback=performance.now();
      audioManager.playImpactOverlay(import.meta.env.BASE_URL+'vendor/kenney/interface/click_001.wav',20,2);
    };
    window.addEventListener('click',feedback);
    // PC 프로그램은 브라우저의 '한 번 눌러야 소리' 제한이 없다 → 켜자마자 타이틀 음악이 나오게 바로 연다
    if (window.koDesktop?.isApp) unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchend', unlock, { passive: true });
    return () => {
      window.removeEventListener('click',feedback);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchend', unlock);
    };
  }, []);

  return null;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  useEffect(() => { document.title = pageTitleFor(location); }, [location]);
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  useEffect(()=>installClientDiagnostics(),[]);
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <ServerMaintenanceGate>
          <GlobalAudioBridge />
          <Router />
          <GamepadNavigation />
          </ServerMaintenanceGate>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;

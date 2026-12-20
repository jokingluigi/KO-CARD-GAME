import {fetchBattlefieldPool} from '@/lib/battlefield-client';
import { hasSignature } from '@/components/signature-fx';
import { withPresentationWindow } from '@workspace/game-engine';
import { GameNavigation } from "@/components/game-navigation";
import { dispatchLocalGameAction } from "@/game/actions/local-game-action";
import { useMatchMusicPreload } from '@/audio/use-match-music-preload';

import {acceptsEffectSelection} from '@/lib/online-target-actions';
import {enableBattlefield} from '@/game/engine/battlefield';
import {createAIDecisionClient} from "@/lib/ai-decision-client";
import {useTutorialAutoReward} from "@/components/tutorial/tutorial-rewards";
import {fetchTutorialCatalog} from '@/components/tutorial/tutorial-client';
import { LESSONS, lessonUnavailable, createTutorialLesson, tutorialGoal, tutorialActionAllowed, type LessonId, type TutorialCatalog } from '@/components/tutorial/lesson-engine';
import { TutorialMenu, TutorialCoach, readTutorialProgress, saveTutorialProgress } from '@/components/tutorial/lesson-ui';
import { recordJourney } from '@/lib/visitor-journey';
import {resolveLaunchDeck,launchDeckEditor} from "@/lib/launch-deck";
import {confirmedCounterDamage} from "@/components/attack-animation-utils";
import { specialBattleMusic } from '@/components/quest-media';
import {prepareIntroPortraits} from '@/game/match-assets';
import {optionalCosmetics} from '@/lib/cosmetics-client';
import {fetchQuickAI,releaseQuickAI} from '@/lib/quick-ai-client';
import {championSpriteSkin,cosmeticImage,cosmeticImageSettings,type MatchCosmetics} from '@workspace/cosmetics';
import {completeBoss,readBossHandoff,type BossInfo,type BossResult} from '@/lib/boss-client';
import {celebrate} from '@/lib/celebrate';
import {spawnBossIntro} from '@/components/battle-juice';
import { createSecondsStore, type SecondsStore } from '@/lib/seconds-store';
import {BossDialogue,type DialogueActor} from '@/components/boss-dialogue';
import type {BossDialogueLine} from '@/game';
import { completeMinionACatalog } from '../game/champions/minion-a';
import {startAdminTestDeckGame} from '@/lib/admin-test-deck';
import {AdminTestDeck} from '@/components/admin-test-deck';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { generateCardInstance, canonicalCardCatalog } from '@/game/cards/generation';

import { prepareAdminCardTest } from '@/game/engine/admin-card-test';
import { enterField } from '@/game/engine/enter-field';
import {
  createInitialGameState,
  startGame,
  type BoardSlot,
  type AttackTarget,
  type GameState,
  type GameAction,
  type CardDefinition,
  type ChampionDefinition,
  runAITurn,
  fetchPublishedWrestlerCards,
  fetchMinionACardDefinitions,
  fetchPublishedCardDefinitions,
  fetchAiTestCardDefinitions,
  cardRecordToDefinition,
  getCardDefinition,
  setRuntimeCardDefinitions,
  fetchPublishedChampions,
  fetchAiTestChampions,
  championRecordToDefinition,
  fetchGameMedia,
  emptyGameMediaCatalog,
  processChampionQuestEvents,
  type GameMediaCatalog,
  preloadMatchAssets,
  createDeterministicRandom,
  TRAINING_DUMMY_DEFINITIONS,
  TEST_CARD_DEFINITIONS,
  TEST_CHAMPIONS,
  createTestDeck,
} from '@/game';
import { GameStatePreview } from '@/components/game-state-preview';
import { MatchResultOverlay } from '@/components/match-result-overlay';
import { MainMenu } from '@/components/main-menu';
import { AuthPage } from '@/components/auth-page';
import { AuthRequestError, fetchCurrentUser, logout, type AuthUser } from '@/lib/auth-client';
import { audioManager } from '@/audio/audio-manager';
import { combatHitSound } from '@/audio/combat-hit-sound';
import {
  BGM_MUTE_STORAGE_KEY,
  BGM_VOLUME_STORAGE_KEY,
  readStoredBgmMute,
  readStoredBgmVolume,
} from '@/audio/audio-settings';
import { fetchDecks, fetchSelectedDecks, type Deck } from '@/lib/decks-client';
import { ROUTES } from '@/lib/routes';
import { fetchAIDecks, type AIDeck } from '@/lib/ai-decks-client';
import { createLocalAIMatchId, seedForAIMatch, selectAIOpponentDeck } from '@/lib/ai-match-selection';
import { AiMatchSetup } from '@/components/ai-match-setup';
import { MatchIntroOverlay } from '@/components/online-match-intro';
import { createAiMatchOpening, isAiMatchOpeningActive, type AiMatchOpening } from '@/lib/ai-match-opening';
import { completeAIMatchQuestProgress, prepareAIMatchQuest } from '@/lib/rewards-client';
import type { CardPlayAnimationState, CardPlayGeometry } from '@/components/card-play-animation-utils';
import { landingImpactLevel } from '@/components/card-play-animation-utils';
import type { AttackAnimationState } from '@/components/attack-animation-utils';
import {
  attackDamageImpactLevel,
  attackImpactLevel,
} from '@/components/attack-animation-utils';

const TURN_TIME_LIMIT_SECONDS = 90;
const ENTRANCE_EFFECT_DELAY_MS = 180;
const RESULT_SCREEN_SETTLE_DELAY_MS = 650;
function actualAttackDamage(
  before: GameState,
  after: GameState,
  attackingPlayerId: string,
  attackerInstanceId: string,
  target: AttackTarget,
) {
  const defendingPlayerBefore = before.players.find((player) => player.id === target.playerId);
  const directChampionBefore = defendingPlayerBefore?.board.find(
    (card) => card?.isDirectDeployedChampion,
  );
  const damageEvent = after.events
    .slice(before.events.length)
    .find((event) => {
      if (
        event.type !== 'DAMAGE_DEALT' ||
        event.source?.type !== 'CARD' ||
        event.source.cardInstanceId !== attackerInstanceId
      ) {
        return false;
      }

      if (target.type === 'WRESTLER') {
        return (
          event.reason === 'COMBAT' &&
          event.target?.type === 'CARD' &&
          event.target.cardInstanceId === target.cardInstanceId
        );
      }

      return directChampionBefore
        ? event.target?.type === 'CARD' &&
            event.target.cardInstanceId === directChampionBefore.instanceId
        : event.target?.type === 'PLAYER' &&
            event.target.playerId === target.playerId;
    });

  if (
    directChampionBefore &&
    directChampionBefore.keywords.includes('DODGE') &&
    Math.max(
      directChampionBefore.dodgeCharges ?? 0,
      directChampionBefore.dodgeAvailable ? 1 : 0,
    ) > 0
  ) {
    return 0;
  }

  return Math.max(0, damageEvent?.amount ?? 0);
}

export default function Home({ initialAuthUser }: { initialAuthUser?: AuthUser } = {}) {

  const [, navigate] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const isTutorial = window.location.pathname.endsWith('/tutorial') || window.location.pathname.endsWith('/practice');
  const isAiMatch = window.location.pathname.endsWith('/ai-match');
  const quickMatchId = isAiMatch ? (searchParams.get('quickMatch') ?? searchParams.get('boss')) : null;
  const isBossMatch = isAiMatch && Boolean(searchParams.get('boss'));
  const testCardId = searchParams.get('testCardId');
  const testChampionId = searchParams.get('testChampionId');
  const isAdminSource = searchParams.get('source') === 'admin';
  const isBattlefieldMatch = (import.meta.env.DEV || initialAuthUser?.role === 'ADMIN') && isAiMatch && !quickMatchId && !isAdminSource && searchParams.get('mode')==='battlefield';
  const [testDeckOpen,setTestDeckOpen]=useState(false);
  const [isAdminTestMatch, setIsAdminTestMatch] = useState(isAdminSource);
  const [authStatus, setAuthStatus] = useState<'loading' | 'authenticated' | 'unauthenticated' | 'error'>(initialAuthUser ? 'authenticated' : 'loading');
  const [authUser, setAuthUser] = useState<AuthUser | null>(initialAuthUser ?? null);
  const [authError, setAuthError] = useState<string | null>(null);
  const authRequestGeneration = useRef(0);
  const [practiceCatalog,setPracticeCatalog]=useState<TutorialCatalog|null>(null);
  const [tutorialLesson,setTutorialLesson]=useState<LessonId|null>(null);
  const [tutorialCancelled,setTutorialCancelled]=useState(false);
  const [tutorialRetry,setTutorialRetry]=useState(0);
  const [practiceCompleted,setPracticeCompleted]=useState<LessonId[]>([]);
  const tutorialGeneration=useRef(0);
  const tutorialActionsRef=useRef<GameAction[]>([]);
  const [mediaCatalog, setMediaCatalog] = useState<GameMediaCatalog>(emptyGameMediaCatalog);
  const [gameState, setGameState] = useState<GameState>(() =>
    startGame(createInitialGameState()),
  );

  function addTrainingDummy(immortal: boolean) {
    const definition = TRAINING_DUMMY_DEFINITIONS[immortal ? 0 : 1]!;
    setGameState((state) => {
      if (state.status !== 'IN_PROGRESS' || state.targetingState?.active) return state;
      const opponent = state.players[1];
      const slot = opponent?.board.findIndex((card) => card === null) ?? -1;
      if (!opponent || slot < 0) return state;
      const instance = createTestDeck('admin-training', [definition])[0]!;
      return {
        ...state,
        cardPool: state.cardPool?.some((card) => card.id === definition.id)
          ? state.cardPool : [...(state.cardPool ?? []), definition],
        players: state.players.map((player) => player.id === opponent.id ? {
          ...player,
          board: player.board.map((card, index) => index === slot ? {
            ...instance,
            instanceId: `admin-training-${Date.now()}-${slot}`,
            boardSlot: slot as 0 | 1 | 2 | 3,
            isTrainingDummy: immortal,
          } : card) as typeof player.board,
        } : player),
      };
    });
  }
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [selectedAttackerId, setSelectedAttackerId] = useState<string | null>(
    null,
  );
  const [playError, setPlayError] = useState<string | null>(null);
  // 턴 시계: 1초마다 바뀌어도 시계만 다시 그려지도록 저장소에 담는다 (잔렉 방지)
  const turnClock = useRef<SecondsStore | null>(null);
  turnClock.current ??= createSecondsStore(TURN_TIME_LIMIT_SECONDS,);
  const setTurnSecondsRemaining = turnClock.current.set;
  const turnSecondsRemaining = turnClock.current;
  const [bgmMuted, setBgmMuted] = useState(readStoredBgmMute);
  const [bgmVolume, setBgmVolume] = useState(readStoredBgmVolume);
  const [playAnimation, setPlayAnimation] = useState<CardPlayAnimationState | null>(null);
  const [attackAnimation, setAttackAnimation] = useState<AttackAnimationState | null>(null);
  const [attackImpactTriggered, setAttackImpactTriggered] = useState(false);
  const [matchReady, setMatchReady] = useState(false);
  const [aiDecks, setAiDecks] = useState<Deck[] | null>(null);
  const [availableAIDecks, setAvailableAIDecks] = useState<AIDeck[] | null>(null);
  const [aiMatchStarted, setAiMatchStarted] = useState(false);
  const [aiOpening, setAiOpening] = useState<AiMatchOpening | null>(null);
  const [bossInfo, setBossInfo] = useState<BossInfo | null>(null);
  const [bossSirenDone, setBossSirenDone] = useState(false);
  const [bossDialogue, setBossDialogue] = useState<{ key: string; lines: BossDialogueLine[]; banner?: { title: string; subtitle?: string } } | null>(null);
  const [bossResult, setBossResult] = useState<BossResult | null>(null);
  const bossShownRef = useRef<Set<string>>(new Set());
  const [aiOpeningNow, setAiOpeningNow] = useState(() => Date.now());
  const [aiOpeningSkipped, setAiOpeningSkipped] = useState(false);
  const aiMatchQuestContextRef = useRef<{ deckId: string; aiDeckId: string; matchId: string; difficulty: AIDeck["difficulty"] } | null>(null);
  const aiMatchStartingRef = useRef(false);
  const [aiStarting,setAiStarting]=useState(false);
  const aiAutoLaunchRef=useRef(false);
  const [aiSetupRetry,setAiSetupRetry]=useState(0);
  const [aiSetupError,setAiSetupError]=useState<string|null>(null);
  const [aiSetupMessage,setAiSetupMessage]=useState('출전 덱과 상대 정보를 확인하고 있어요.');

  const [aiQuestError,setAiQuestError]=useState<string|null>(null);
  const aiMatchActionsRef = useRef<Array<GameAction & { actor?: 'AI' }>>([]);
  const submittedAIMatchRef = useRef<string | null>(null);
  const [aiMatchData, setAiMatchData] = useState<{
    definitions: CardDefinition[];
    minionACardPool: CardDefinition[];
    champions: ChampionDefinition[];
    media: GameMediaCatalog;
  } | null>(null);
  const aiActionRunningRef = useRef(false);
  const aiSchedulerGenerationRef = useRef(0);
  const presentationBusyRef = useRef(false);
  const presentationIdleWaitersRef = useRef(new Set<() => void>());
  const [presentationBusy, setPresentationBusy] = useState(false);
  const [matchResultVisible, setMatchResultVisible] = useState(false);
  const [aiMatchReward, setAiMatchReward] = useState<{ amount: number; sourceType: string } | null>(null);
  const [aiRewardStatus, setAiRewardStatus] = useState<'pending' | 'success' | 'error'>('pending');
  const [aiRewardError, setAiRewardError] = useState<string | null>(null);
  const [aiRewardRetry, setAiRewardRetry] = useState(0);
  const turnKey = `${gameState.turn}:${gameState.activePlayerId ?? 'none'}`;
  const aiOpeningActive = isAiMatch && aiMatchStarted &&
    isAiMatchOpeningActive(aiOpening, gameState.gameId, aiOpeningNow);
  const gameplayReady = matchReady && !aiOpeningActive && !testDeckOpen && !bossDialogue;
  const turnStartedAtRef = useRef(Date.now());
  const timeoutHandledTurnRef = useRef<string | null>(null);
  const processedAudioEventsRef = useRef(new Set<string>());
  const lastAudioEventCountRef = useRef<number | null>(null);

  function recordHumanAIMatchAction(action: GameAction) {
    if(isTutorial){tutorialActionsRef.current.push(structuredClone(action));return;}
    if (!isAiMatch || isAdminSource || !aiMatchStarted) return;
    aiMatchActionsRef.current.push(action);
  }
  const processedAttackSoundsRef = useRef(new Set<string>());
  const latestGameStateRef = useRef(gameState);
  const matchReadyRef = useRef(matchReady);
  matchReadyRef.current = matchReady;
  latestGameStateRef.current = gameState;
  const executeLocalAction = (action: GameAction) => {
    const previous=latestGameStateRef.current;
    const result=dispatchLocalGameAction(latestGameStateRef,action);
    if(result.success){result.state=withPresentationWindow(previous,result.state,Date.now());latestGameStateRef.current=result.state;}
    return result;
  };

  useEffect(() => {
    if (!aiOpeningActive || !aiOpening) return;
    const timer = window.setTimeout(
      () => setAiOpeningNow(Date.now()),
      Math.max(1, aiOpening.gameplayStartsAt - Date.now() + 1),
    );
    return () => window.clearTimeout(timer);
  }, [aiOpening, aiOpeningActive, aiOpeningNow]);

  useEffect(() => {
    if (!matchReady || gameState.status !== 'IN_PROGRESS') return;

    const guardState = { koMatchNavigationGuard: true };
    window.history.pushState(guardState, '', window.location.href);
    let leaving = false;
    const handlePopState = () => {
      if (leaving) return;
      if (window.confirm('진행 중인 경기에서 나갈까요? 현재 진행 상황이 사라질 수 있어요.')) {
        leaving = true;
        window.history.back();
      } else {
        window.history.pushState(guardState, '', window.location.href);
      }
    };
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving) return;
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      leaving = true;
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [gameState.status, matchReady]);

  useEffect(() => {
    if (gameState.status !== 'FINISHED') {
      setMatchResultVisible(false);
      return;
    }
    if (presentationBusy) {
      setMatchResultVisible(false);
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setMatchResultVisible(true);
    }, RESULT_SCREEN_SETTLE_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [gameState.events.length, gameState.status, presentationBusy]);

  useEffect(() => {
    if (!matchResultVisible) return;
    audioManager.stopAttack();
    audioManager.stop();
  }, [matchResultVisible]);

  const checkAuthentication = useCallback(() => {
    const generation = ++authRequestGeneration.current;
    setAuthStatus('loading');
    setAuthError(null);
    void (async () => {
      // A cold server can take longer than several request timeouts to wake.
      // Restore the session in the background while the entry form remains usable.
      for (let attempt = 0; generation === authRequestGeneration.current; attempt += 1) {
        try {
          const result = await fetchCurrentUser();
          if (generation !== authRequestGeneration.current) return;
          setAuthUser(result.authenticated ? result.user : null);
          setAuthStatus(result.authenticated && result.user ? 'authenticated' : 'unauthenticated');
          return;
        } catch (error) {
          if (generation !== authRequestGeneration.current) return;
          const retryable = error instanceof AuthRequestError &&
            (error.status === undefined || error.status === 503 || error.status === 502);
          if (retryable) {
            await new Promise((resolve) => window.setTimeout(resolve, Math.min(5_000, 700 * (attempt + 1))));
            continue;
          }
          setAuthUser(null);
          setAuthError(error instanceof Error ? error.message : '인증 상태를 확인하지 못했어요.');
          setAuthStatus('error');
          return;
        }
      }
    })();
  }, []);

  useEffect(() => {
    if (initialAuthUser) return;
    checkAuthentication();
    return () => {
      authRequestGeneration.current += 1;
    };
  }, [checkAuthentication, initialAuthUser]);

  useEffect(() => {
    let cancelled = false;
    if (
      authStatus !== 'authenticated' ||
      ((testCardId || testChampionId || isAdminSource) && authUser?.role !== 'ADMIN')
    ) {
      setMatchReady(false);
      return () => {
        cancelled = true;
      };
    }
    if (isTutorial) {
      setMatchReady(false); setPracticeCatalog(null); setTutorialLesson(null); setPlayError(null);
      setPracticeCompleted(readTutorialProgress(authUser!.id));
      const controller=new AbortController();
      const timeout=window.setTimeout(()=>{cancelled=true;controller.abort();setPlayError('연습 데이터를 불러오는 시간이 길어졌어요. 다시 시도해 주세요.');},12000);
      Promise.all([fetchTutorialCatalog(controller.signal),fetchGameMedia().catch(()=>emptyGameMediaCatalog)]).then(([catalog,media])=>{
        if(cancelled)return;
        clearTimeout(timeout);
        setRuntimeCardDefinitions(catalog.cards);setMediaCatalog(media);setPracticeCatalog(catalog);
      }).catch(()=>{if(!cancelled){clearTimeout(timeout);setPlayError('공개 카드와 챔피언을 불러오지 못했어요. 다시 시도해 주세요.');}});
      return ()=>{cancelled=true;controller.abort();clearTimeout(timeout);};
    }
    if (isAiMatch && !quickMatchId) {
      setMatchReady(false);setAiMatchStarted(false);setAiDecks(null);setAiMatchData(null);setAvailableAIDecks(null);
      setAiSetupError(null);setPlayError(null);setAiSetupMessage('출전 덱과 상대 정보를 확인하고 있어요.');
      aiAutoLaunchRef.current=false;
      const controller=new AbortController(),options={signal:controller.signal};
      const timeout=window.setTimeout(()=>{
        cancelled=true;controller.abort();setAiSetupError('대전 준비 응답이 늦어지고 있어요. 다시 시도해 주세요.');
      },30000);
      const deckOptions={...options,onRetry:()=>{if(!cancelled)setAiSetupMessage('서버 연결을 다시 확인하고 있어요. 출전 덱 선택은 유지돼요.');}};
      Promise.all([
        isAdminSource?fetchDecks(deckOptions):fetchSelectedDecks(deckOptions),
        fetchAIDecks(isAdminSource ? searchParams.get("aiDeckId") : undefined,options),
        isAdminSource ? fetchAiTestCardDefinitions(options) : fetchPublishedCardDefinitions(options),
        isAdminSource ? fetchAiTestChampions(options) : fetchPublishedChampions(options),
        fetchGameMedia(options),
        fetchMinionACardDefinitions(options),
      ]).then(([decks, aiDeckResult, definitions, champions, media, minionACardPool]) => {
        if (cancelled) return;
        clearTimeout(timeout);
        setAiDecks(decks);setAvailableAIDecks(aiDeckResult.decks);
        const mergedDefinitions = [...new Map([...definitions, ...aiDeckResult.extraCards.map(cardRecordToDefinition)].map((item) => [item.id, item])).values()];
        const mergedChampions = [...new Map([...champions, ...aiDeckResult.extraChampions.map(championRecordToDefinition)].map((item) => [item.id, item])).values()];
        setAiMatchData({ definitions: mergedDefinitions, champions: mergedChampions, media, minionACardPool });
        setMediaCatalog(media);setRuntimeCardDefinitions([...minionACardPool, ...mergedDefinitions]);
        setAiSetupError(null);setPlayError(null);
      }).catch(reason=>{
        if(cancelled)return;
        clearTimeout(timeout);controller.abort();
        setAiMatchData(null);setAiSetupError(reason instanceof Error?reason.message:'AI 대전 정보를 불러오지 못했어요. 다시 시도해 주세요.');
      });
      return ()=>{cancelled=true;controller.abort();clearTimeout(timeout);};
    }
    if (!testCardId && !testChampionId && !isAdminSource) {
      setMatchReady(false);
      return () => {
        cancelled = true;
      };
    }
    if (testCardId) {
      Promise.all([
        fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/admin/cards/${encodeURIComponent(testCardId)}/test`, {
          credentials: 'include',
        }).then(async (response) => {
          if (!response.ok) throw new Error('관리자 테스트 카드를 불러오지 못했어요.');
          return (await response.json()) as { card: Parameters<typeof cardRecordToDefinition>[0]; relatedCards?: Array<Parameters<typeof cardRecordToDefinition>[0]> };
        }),
        fetchGameMedia(),
        fetchMinionACardDefinitions(),
        fetchAiTestChampions(),
      ]).then(([{ card, relatedCards }, media, fullCatalog, replacementChampions]) => {
          if (cancelled) return;
          const definition = cardRecordToDefinition(card);
          const relatedDefinitions = (relatedCards ?? []).map(cardRecordToDefinition);
          const isTechnique = definition.cardType === 'TECHNIQUE';
          const filler = TEST_CARD_DEFINITIONS[0]!;
          const testChampions = TEST_CHAMPIONS.map((champion) => ({ ...champion, quest: null }));
          const testState = isTechnique || definition.isToken || definition.isChampionToken
            ? createInitialGameState(undefined, [definition, filler], testChampions, [
                Array.from({ length: 25 }, (_, index) => index === 0 && !definition.isToken && !definition.isChampionToken ? definition.id : filler.id),
                Array.from({ length: 25 }, () => filler.id),
              ])
            : createInitialGameState(undefined, [definition], testChampions);
          testState.championPool = replacementChampions;
          testState.cardPool = [...new Map([...fullCatalog, ...relatedDefinitions, ...(testState.cardPool ?? [])].map(entry => [entry.id, entry])).values()];
          setMediaCatalog(media);
          setRuntimeCardDefinitions(testState.cardPool);
          preloadMatchAssets([definition], []);
          let started = startGame(testState, undefined, media);
          if (isTechnique || definition.isToken || definition.isChampionToken) {
            const owner = started.players[0]!;
            if (!owner.hand.some((card) => card.definitionId === definition.id)) {
              const candidate = owner.deck.find((card) => card.definitionId === definition.id);
              const replaced = owner.hand[0];
              if (replaced) {
                const testCard = candidate ?? generateCardInstance(definition, { instanceId: `admin-test-${definition.id}`, isGenerated: true });
                started.players[0] = {
                  ...owner,
                  hand: [testCard, ...owner.hand.slice(1)],
                  deck: candidate ? owner.deck.map((card) => card.instanceId === candidate.instanceId ? replaced : card) : owner.deck,
                };
              }
            }
            started.players[0] = { ...started.players[0]!, currentGold: Math.max(10, started.players[0]!.currentGold) };
          }
          // Isolated card tests include real catalog targets for entrance-rule verification.
          const testName = definition.name.replace(/\s+/gu, '');
          if (testName === '도금구슬마스터') {
            const high = relatedDefinitions.find(d => d.cost >= 6 && !d.isToken && !d.isChampionToken);
            const low = relatedDefinitions.find(d => d.cost === 5 && !d.isToken && !d.isChampionToken);
            if (high) {
              started.players[0]!.hand = [generateCardInstance(definition, {instanceId:'admin-master'}), generateCardInstance(high, {instanceId:'admin-high-hand'}), ...(low ? [generateCardInstance(low, {instanceId:'admin-low-hand'})] : [])];
              started.players[0]!.deck[0] = generateCardInstance(high, {instanceId:'admin-high-deck'});
              started.players[0]!.currentGold = 10;
            }
          }
          if (testName === '오젠') {
            const eligible = relatedDefinitions.filter(d => d.cardType === 'WRESTLER' && !d.isToken && !d.isChampionToken && d.rarity !== 'CHAMPION');
            const cheap = eligible.find(d => d.cost <= 1 && d.abilities.length === 0) ?? eligible.find(d => d.cost <= 1);
            const expensive = eligible.find(d => d.cost > 1 && d.abilities.length === 0) ?? eligible.find(d => d.cost > 1);
            for (const [slot, target] of [cheap, expensive].entries()) if (target) started.players[1]!.board[slot] = {...generateCardInstance(target, {instanceId:`admin-ozen-target-${slot}`}), boardSlot:slot as 0 | 1};
            started.players[0]!.currentGold = 10;
          }
          if (!['오젠', '도금구슬마스터'].includes(testName)) started = prepareAdminCardTest(started, definition);
          if (definition.isChampionToken) {
            const token = started.players[0]!.hand.find(card => card.definitionId === definition.id)!;
            started.players[0]!.hand = started.players[0]!.hand.filter(card => card.instanceId !== token.instanceId);
            started = enterField(started, started.players[0]!.id, token, 0, undefined, undefined, 'CHAMPION_DEPLOY');
          }
          setRuntimeCardDefinitions(started.cardPool ?? [definition]);
          setGameState(started);
          setIsAdminTestMatch(true);
          setSelectedCardId(null);
          setSelectedAttackerId(null);
           setPlayError(null);
           setMatchReady(true);
        })
        .catch(() => {
          if (!cancelled) {
            setPlayError('관리자 테스트 카드를 불러오지 못했어요.');
             setRuntimeCardDefinitions([]);
             setMatchReady(false);
          }
        });
      return () => { cancelled = true; };
    }
    if (testChampionId) {
      Promise.all([
        fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/admin/champions/${encodeURIComponent(testChampionId)}/test`, {
          credentials: 'include',
        }).then(async (response) => {
          if (!response.ok) throw new Error('관리자 테스트 챔피언을 불러오지 못했어요.');
          return (await response.json()) as { champion: Parameters<typeof championRecordToDefinition>[0] };
        }),
        fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/admin/cards`, {
          credentials: 'include',
        }).then(async (response) => {
          if (!response.ok) throw new Error('테스트용 카드 데이터를 불러오지 못했어요.');
          return (await response.json()) as { cards: Array<Parameters<typeof cardRecordToDefinition>[0]> };
        }),
        fetchAiTestChampions(),
        fetchGameMedia(),
      ]).then(([{ champion }, { cards }, publishedChampions, media]) => {
        if (cancelled) return;
        const testChampion = championRecordToDefinition(champion);
        const opponent = publishedChampions.find((item) => item.id !== testChampion.id) ?? publishedChampions[0];
        if (!opponent) throw new Error('테스트용 상대 챔피언이 없어요.');
        const runtimeDefinitions = cards
          .filter((card) => card.status !== 'DISABLED')
          .map(cardRecordToDefinition);
        if (runtimeDefinitions.length === 0) throw new Error('테스트용 카드가 없어요.');
        setMediaCatalog(media);
        const minionACardPool = completeMinionACatalog(cards);
        setRuntimeCardDefinitions([...minionACardPool, ...runtimeDefinitions]);
        preloadMatchAssets(runtimeDefinitions, [testChampion, opponent]);
        setGameState(startGame(
          createInitialGameState(
            [testChampion.id, opponent.id],
            runtimeDefinitions,
            [testChampion, ...publishedChampions.filter(c => c.id !== testChampion.id)],
            undefined, { minionACardPool },
          ),
          undefined,
          media,
        ));
        setIsAdminTestMatch(true);
        setSelectedCardId(null);
        setSelectedAttackerId(null);
        setPlayError(null);
        setMatchReady(true);
      }).catch(() => {
        if (!cancelled) {
          setPlayError('관리자 테스트 챔피언과 게임 데이터를 불러오지 못했어요.');
          setRuntimeCardDefinitions([]);
          setMatchReady(false);
        }
      });
      return () => { cancelled = true; };
    }
    Promise.all([
      fetchPublishedWrestlerCards(),
      fetchMinionACardDefinitions(),
      fetchPublishedCardDefinitions(),
      fetchPublishedChampions(),
      fetchGameMedia(),
    ])
      .then(([definitions, minionACardPool, publishedDefinitions, champions, media]) => {
        if (cancelled) return;
        if (definitions.length === 0) {
          setPlayError('공개된 카드가 없어 게임을 시작할 수 없어요.');
          setRuntimeCardDefinitions([]);
          setMatchReady(false);
          return;
        }
        if (champions.length < 2) {
          setPlayError('공개된 챔피언이 2명 이상 필요해 게임을 시작할 수 없어요.');
          setRuntimeCardDefinitions([]);
          setMatchReady(false);
          return;
        }
        setMediaCatalog(media);
        const runtimeDefinitions = publishedDefinitions;
        setRuntimeCardDefinitions([...minionACardPool, ...runtimeDefinitions]);
        preloadMatchAssets(runtimeDefinitions, champions.slice(0,2));
        const selected = champions.length >= 2
          ? [champions[0]!.id, champions[1]!.id] as [string, string]
          : undefined;
        setGameState(startGame(createInitialGameState(selected, runtimeDefinitions,
          selected ? champions : undefined, undefined, { minionACardPool }), undefined, media));
        setSelectedCardId(null);
        setSelectedAttackerId(null);
        setPlayError(null);
        setMatchReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setPlayError('공개 카드와 게임 데이터를 불러오지 못했어요. 다시 시도해 주세요.');
          setRuntimeCardDefinitions([]);
          setMatchReady(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [authStatus, authUser?.role, isAdminSource, isAiMatch, quickMatchId, testCardId, testChampionId, isTutorial, tutorialRetry, aiSetupRetry]);

  useEffect(()=>{
    if(!quickMatchId||authStatus!=='authenticated'||!authUser)return;
    const controller=new AbortController();let loaded=false;
    setMatchReady(false);setPlayError(null);
    void Promise.all([isBossMatch?Promise.resolve().then(()=>readBossHandoff(quickMatchId) as unknown as Awaited<ReturnType<typeof fetchQuickAI>>&{boss?:BossInfo}):fetchQuickAI(quickMatchId,controller.signal),fetchGameMedia(),optionalCosmetics()]).then(async ([handoff,media,loadout])=>{
      if(controller.signal.aborted)return;
      const random=createDeterministicRandom(handoff.matchId);
      const next={...handoff.state,backgroundId:media.backgrounds[Math.floor(random()*media.backgrounds.length)]?.id??null,bgmId:media.bgms[Math.floor(random()*media.bgms.length)]?.id??null};
      aiMatchQuestContextRef.current={deckId:handoff.deckId,aiDeckId:handoff.aiDeckId,difficulty:handoff.difficulty,matchId:handoff.matchId};
      aiMatchActionsRef.current=[];submittedAIMatchRef.current=null;
      setBossInfo((handoff as {boss?:BossInfo}).boss??null);setBossSirenDone(false);setBossResult(null);setBossDialogue(null);bossShownRef.current=new Set();
      setAiRewardStatus('pending');setAiRewardError(null);setAiQuestError(null);
      setRuntimeCardDefinitions(next.cardPool??[]);setAiCosmetics({[next.players[0].id]:loadout,...(handoff.opponentCosmetics?{[next.players[1].id]:handoff.opponentCosmetics}:{})});
      await prepareIntroPortraits([cosmeticImage(loadout,'CHAMPION_SKIN',next.players[0].champion!.id,'intro',handoff.selfChampion.imageUrl),cosmeticImage(handoff.opponentCosmetics,'CHAMPION_SKIN',next.players[1].champion!.id,'intro',handoff.opponentChampion.imageUrl)]);
      if(controller.signal.aborted)return;
      const startedAt=Date.now();
      setAiOpening(createAiMatchOpening(next.gameId,authUser.nickname,handoff.opponentName,{...handoff.selfChampion,originalPortraitUrl:handoff.selfChampion.imageUrl,imageUrl:cosmeticImage(loadout,'CHAMPION_SKIN',next.players[0].champion!.id,'intro',handoff.selfChampion.imageUrl)},{...handoff.opponentChampion,originalPortraitUrl:handoff.opponentChampion.imageUrl,imageUrl:cosmeticImage(handoff.opponentCosmetics,'CHAMPION_SKIN',next.players[1].champion!.id,'intro',handoff.opponentChampion.imageUrl)},startedAt,handoff.intro));
      setAiOpeningNow(startedAt);setAiOpeningSkipped(false);
      latestGameStateRef.current=next;setGameState(next);setMediaCatalog(media);
      setSelectedCardId(null);setSelectedAttackerId(null);setAiMatchStarted(true);setMatchReady(true);loaded=true;
    }).catch(error=>{if(!controller.signal.aborted)setPlayError(error instanceof Error?error.message:'대전을 준비하지 못했어요.');});
    return()=>{controller.abort();if(loaded&&!isBossMatch)void releaseQuickAI(quickMatchId);};
  },[quickMatchId,authStatus,authUser?.id]);
  useEffect(()=>{if(quickMatchId&&!isBossMatch&&gameState.status==='FINISHED')void releaseQuickAI(quickMatchId);},[quickMatchId,gameState.status]);
  // 보스전 대화: 시작 → 페이즈 전환 → 클리어
  useEffect(()=>{
    if(!isBossMatch||!bossInfo||!matchReady||aiOpeningActive||bossDialogue)return;
    const shown=bossShownRef.current;
    const show=(key:string,lines:BossDialogueLine[],banner?:{title:string;subtitle?:string})=>{shown.add(key);setBossDialogue({key,lines,banner});};
    if(!bossSirenDone){if(!shown.has('siren')){shown.add('siren');spawnBossIntro(bossInfo.name,bossInfo.subtitle||'BOSS BATTLE');window.setTimeout(()=>setBossSirenDone(true),2700);}return;}
    if(!shown.has('intro')){show('intro',bossInfo.introDialogue,{title:bossInfo.name,subtitle:bossInfo.subtitle||'보스전'});return;}
    const phaseIndex=gameState.boss?.phaseIndex??0;
    if(phaseIndex>0&&!shown.has('phase:'+phaseIndex)){const phase=gameState.boss?.phases[phaseIndex];show('phase:'+phaseIndex,phase?.dialogue??[],{title:phase?.name||`${phaseIndex+1}페이즈`,subtitle:'보스가 다시 일어섰다!'});return;}
    if(gameState.status==='FINISHED'&&gameState.winnerId===gameState.players[0]?.id&&!shown.has('clear')){show('clear',bossInfo.clearDialogue,{title:'보스 격파!',subtitle:bossInfo.name});}
  },[isBossMatch,bossInfo,bossSirenDone,matchReady,aiOpeningActive,bossDialogue,gameState.boss?.phaseIndex,gameState.status,gameState.winnerId]);
  useEffect(()=>{if(bossResult?.cleared&&bossResult.firstClear&&!bossDialogue)void celebrate('boss');},[bossResult?.cleared,bossResult?.firstClear,bossDialogue]);
  const bossActor=(playerIndex:0|1):DialogueActor=>{
    const player=gameState.players[playerIndex];const champion=player?.champion;
    const phase=playerIndex===1?gameState.boss?.phases[gameState.boss.phaseIndex]:undefined;
    const config=champion?championSpriteSkin({championId:champion.id,loadout:aiCosmetics?.[player!.id],base:champion.presentationLines?.BATTLE_SPRITE,normal:champion.imageUrl,awakened:false}).config:null;
    const fallback=playerIndex===1?(phase?.portraitUrl||bossInfo?.imageUrl||config?.frames.default?.url||champion?.imageUrl||null):(config?.frames.default?.url||champion?.imageUrl||null);
    return {name:playerIndex===1?(bossInfo?.name??champion?.name??''):(champion?.name??''),image:(expression)=>(expression&&config?.frames[expression]?.url)||fallback};
  };

  const [aiCosmetics,setAiCosmetics]=useState<MatchCosmetics|undefined>(undefined);
  const aiRestartErrorRef=useRef<string|null>(null);
  useEffect(()=>{
    if(!isAiMatch||isAdminSource||quickMatchId||aiMatchStarted||!aiDecks||!aiMatchData||aiAutoLaunchRef.current)return;
    const launch=resolveLaunchDeck(aiDecks);
    if(launch.reason||!launch.deck)return;
    aiAutoLaunchRef.current=true;
    void startAiMatch(launch.deck.id);
  },[isAiMatch,isAdminSource,quickMatchId,aiMatchStarted,aiDecks,aiMatchData]);
  async function startAiMatch(deckId: string) {
    aiRestartErrorRef.current=null;
    if (aiMatchStartingRef.current) return;
    const deck = aiDecks?.find((candidate) => candidate.id === deckId);
    const data = aiMatchData;
    if (!deck?.isValid || !deck.championDefinitionId || !data) {aiRestartErrorRef.current="이전 덱을 사용할 수 없어요. 덱을 다시 선택하세요.";return;}
    const matchId = createLocalAIMatchId();
    const aiDeck = selectAIOpponentDeck(availableAIDecks ?? [], matchId);
    if (!aiDeck) {
      aiRestartErrorRef.current='사용 가능한 AI 덱이 없어요.';setPlayError(aiRestartErrorRef.current);
      return;
    }
    let userChampion = data.champions.find((champion) => champion.id === deck.championDefinitionId);
    let aiChampion = data.champions.find((champion) => champion.id === aiDeck.championDefinitionId);
    const aiDeckDefinitionIds = aiDeck.cardDefinitionIds;
    const neededCardIds = new Set([...deck.cardDefinitionIds, ...aiDeckDefinitionIds]);
    const collectReferences = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(collectReferences);
        return;
      }
      if (!value || typeof value !== "object") return;
      const record = value as Record<string, unknown>;
      for (const key of ["cardDefinitionId", "championTokenDefinitionId"]) {
        if (typeof record[key] === "string") neededCardIds.add(record[key]);
      }
      Object.values(record).forEach(collectReferences);
    };
    data.definitions.forEach((definition) => {
      if (neededCardIds.has(definition.id)) collectReferences(definition.effectConfig);
    });
    for (const champion of data.champions) {
      if (champion.id === deck.championDefinitionId || champion.id === aiDeck.championDefinitionId) {
        if (champion.championTokenDefinitionId) neededCardIds.add(champion.championTokenDefinitionId);
      }
    }
    const matchDefinitions = data.definitions.filter(
      (definition) => definition.status === "PUBLISHED" || neededCardIds.has(definition.id),
    );
    const matchChampions = data.champions.filter(
      (champion) =>
        champion.status === "PUBLISHED" ||
        champion.id === deck.championDefinitionId ||
        champion.id === aiDeck.championDefinitionId,
    );
    if (!authUser || !userChampion || !aiChampion || deck.cardDefinitionIds.length < 20 || !aiDeckDefinitionIds.length) {
      aiRestartErrorRef.current='AI 대전을 시작할 수 있는 공개 카드와 챔피언이 부족해요.';setPlayError(aiRestartErrorRef.current);
      return;
    }
    let nextState = startGame(
      createInitialGameState(
        [userChampion.id, aiChampion.id],
         canonicalCardCatalog(matchDefinitions),
         matchChampions,
        [deck.cardDefinitionIds, aiDeckDefinitionIds],
        { gameId: matchId, randomSeed: seedForAIMatch(matchId), minionACardPool: data.minionACardPool },
      ),
      createDeterministicRandom(matchId),
      data.media,
      { flexibleDeckPlayerId: 'player-2' },
    );
    aiMatchStartingRef.current=true;
    setAiStarting(true);
    let resolvedOpeningDialogue: import("@/lib/ai-match-opening").MatchIntroDialogue | undefined;
    try {
      const prepared=isBattlefieldMatch ? {state:enableBattlefield(nextState,seedForAIMatch(matchId),(await fetchBattlefieldPool()).rules),intro:undefined} : await prepareAIMatchQuest({deckId:deck.id,aiDeckId:aiDeck.id,matchId});
      await prepareIntroPortraits([userChampion.imageUrl,cosmeticImage(aiDeck.cosmetics,'CHAMPION_SKIN',aiChampion.id,'intro',aiChampion.imageUrl)]);
      resolvedOpeningDialogue=prepared.intro;
      nextState={...prepared.state,backgroundId:nextState.backgroundId,bgmId:nextState.bgmId};
      userChampion=nextState.players[0].champion??userChampion;
      aiChampion=nextState.players[1].champion??aiChampion;
      setRuntimeCardDefinitions(nextState.cardPool??matchDefinitions);
    }catch(error){aiRestartErrorRef.current=error instanceof Error?error.message:'경기를 준비하지 못했어요.';setPlayError(aiRestartErrorRef.current);return;}
    finally{aiMatchStartingRef.current=false;setAiStarting(false);}
    aiMatchQuestContextRef.current = {
      deckId: deck.id,
      aiDeckId: aiDeck.id,
      difficulty: "BOSS",
      matchId,
    };
    aiMatchActionsRef.current = [];
    submittedAIMatchRef.current = null;
    setAiMatchReward(null);
    setAiRewardStatus(isBattlefieldMatch?'success':'pending');
    setAiRewardError(null);
    setAiQuestError(null);
    const frozenLoadout=await optionalCosmetics();
    setAiCosmetics({[nextState.players[0].id]:frozenLoadout,...(aiDeck.cosmetics?{[nextState.players[1].id]:aiDeck.cosmetics}:{})});
    await prepareIntroPortraits([cosmeticImage(frozenLoadout,"CHAMPION_SKIN",userChampion.id,"intro",userChampion.imageUrl),cosmeticImage(aiDeck.cosmetics,'CHAMPION_SKIN',aiChampion.id,'intro',aiChampion.imageUrl)]);
    const openingStartedAt = Date.now();
    setAiOpening(createAiMatchOpening(
      nextState.gameId,
      authUser.nickname,
      aiDeck.name,
      {...userChampion,originalPortraitUrl:userChampion.imageUrl,imageUrl:cosmeticImage(frozenLoadout,"CHAMPION_SKIN",userChampion.id,"intro",userChampion.imageUrl)},
      {...aiChampion,originalPortraitUrl:aiChampion.imageUrl,imageUrl:cosmeticImage(aiDeck.cosmetics,'CHAMPION_SKIN',aiChampion.id,'intro',aiChampion.imageUrl)},
      openingStartedAt,
      resolvedOpeningDialogue,
    ));
    setAiOpeningNow(openingStartedAt);
    setAiOpeningSkipped(false);
    setGameState(nextState);
    setMediaCatalog(data.media);
    setSelectedCardId(null);
    setSelectedAttackerId(null);
    setPlayError(null);
    setAiMatchStarted(true);
    setMatchReady(true);
  }

  useEffect(() => {
    if (
      !isAiMatch ||
      !aiMatchStarted ||
      !matchReady ||
      aiOpeningActive ||
      Boolean(bossDialogue) ||
      gameState.status !== 'IN_PROGRESS' ||
      (gameState.targetingState?.active ? gameState.targetingState.playerId !== gameState.players[1]?.id : gameState.activePlayerId !== gameState.players[1]?.id) ||
      aiActionRunningRef.current
    ) {
      return;
    }

    let cancelled = false;
    const schedulerGeneration = aiSchedulerGenerationRef.current + 1;
    aiSchedulerGenerationRef.current = schedulerGeneration;
    aiActionRunningRef.current = true;
    const wait = (milliseconds: number) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
    const waitForPresentationIdle = () => {
      if (!presentationBusyRef.current) return Promise.resolve();
      return new Promise<void>((resolve) => {
        presentationIdleWaitersRef.current.add(resolve);
      });
    };

    const aiDecision=createAIDecisionClient();
    void runAITurn(gameState, gameState.players[1]!.id, {
      chooseAction: aiDecision.choose,
      difficulty: aiMatchQuestContextRef.current?.difficulty,
      wait,
      waitForPresentationIdle,
      isCancelled: () => cancelled || aiSchedulerGenerationRef.current !== schedulerGeneration,
      // Give the human time to read each AI move (the default pacing felt rushed).
      actionDelayMs: 1900,
      onAction: (action) => { aiMatchActionsRef.current.push({ ...action, actor: 'AI' }); },
      getState: () => latestGameStateRef.current,
      onState: (state) => { const next=withPresentationWindow(latestGameStateRef.current,state,Date.now()); latestGameStateRef.current = next; setGameState(next); },
    }).finally(() => {
      aiDecision.dispose();
      if (aiSchedulerGenerationRef.current === schedulerGeneration) {
        aiActionRunningRef.current = false;
      }
    });

    return () => {
      cancelled = true;
      aiDecision.dispose();
      if (aiSchedulerGenerationRef.current === schedulerGeneration) {
        aiActionRunningRef.current = false;
      }
    };
  }, [gameState.activePlayerId, gameState.status, gameState.targetingState?.playerId, isAiMatch, aiMatchStarted, matchReady, aiOpeningActive, bossDialogue]);

  useEffect(() => {
    const match = aiMatchQuestContextRef.current;
    if (
      !isAiMatch ||
      isAdminSource ||
      isBattlefieldMatch ||
      !aiMatchStarted ||
      gameState.status !== 'FINISHED' ||
      !match ||
      submittedAIMatchRef.current === match.matchId
    ) {
      return;
    }

    submittedAIMatchRef.current = match.matchId;
    if (isBossMatch) {
      const transcript = aiMatchActionsRef.current.slice(0, 4000);
      void (async () => {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try { setBossResult(await completeBoss(match.matchId, transcript)); return; }
          catch { await new Promise((resolve) => window.setTimeout(resolve, 700 * (attempt + 1))); }
        }
      })();
    }
    setAiRewardStatus('pending');
    setAiRewardError(null);
    void (async () => {
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const result = await completeAIMatchQuestProgress({
            ...match,
            outcome: gameState.winnerId === gameState.players[0]?.id ? 'WIN' : 'LOSS',
            actions: aiMatchActionsRef.current.slice(0, 2000) as unknown as Array<Record<string, unknown>>,
          });
          setAiMatchReward(result.reward);
          // Credits are settled independently of optional daily-quest replay.
          // A successful response must never retry or report paid credits as failed.
          setAiRewardStatus('success');
          setAiQuestError(result.completed ? null : result.message ?? '일반 퀘스트 진행도를 확인하지 못했어요. 다시 저장해 주세요.');
          return;
        } catch (error) {
          lastError = error;
          if (attempt < 2) {
            await new Promise((resolve) => window.setTimeout(resolve, 600 * (attempt + 1)));
          }
        }
      }
      submittedAIMatchRef.current = null;
      setAiRewardStatus('error');
      setAiRewardError(lastError instanceof Error ? lastError.message : '잠시 후 다시 시도해 주세요.');
    })();
  }, [gameState.status, isAdminSource, isAiMatch, isBattlefieldMatch, aiMatchStarted, aiRewardRetry]);

  useMatchMusicPreload(gameState, mediaCatalog, aiCosmetics);

  useEffect(() => {
    if (!matchReady || (isAiMatch && !aiMatchStarted)) {
      audioManager.stopBattleAudio();
      return;
    }
    const completedMusic = specialBattleMusic(gameState,aiCosmetics);
    if (completedMusic) {
      audioManager.playQuestComplete(completedMusic.assetUrl, completedMusic.volume);
    } else {
      const bgm = mediaCatalog.bgms.find((item) => item.id === gameState.bgmId);
      if (bgm) {
      audioManager.playMatchBgm(bgm.assetUrl, bgm.volume);
      } else {
        // 배경음악이 없는 경기: 바탕 음악만 끈다(이 효과는 카드를 낼 때마다 다시 돌므로 등장 음악까지 끄면 안 됨)
        audioManager.stopMatchBgm();
      }
    }
  }, [gameState.status, gameState.bgmId, gameState.latestQuestCompletedChampionId, gameState.players, mediaCatalog.bgms, isAiMatch, aiMatchStarted, matchReady, aiCosmetics]);

  useEffect(() => {
    audioManager.setBgmVolume(bgmVolume);
    audioManager.setBgmMuted(bgmMuted);
    try {
      window.localStorage.setItem(BGM_MUTE_STORAGE_KEY, String(bgmMuted));
      window.localStorage.setItem(BGM_VOLUME_STORAGE_KEY, String(bgmVolume));
    } catch {
      // Audio preference persistence is optional and must not affect gameplay.
    }
  }, [bgmMuted, bgmVolume]);

  useEffect(() => () => {
    if (matchReadyRef.current) audioManager.stopGameAudio();
    for (const resolve of presentationIdleWaitersRef.current) resolve();
    presentationIdleWaitersRef.current.clear();
  }, []);

  useEffect(() => {
    if (matchReady && gameState.status === "FINISHED") {
      audioManager.stopBattleAudio();
    }
  }, [gameState.status, matchReady]);

  useEffect(() => {
    if (!isAiMatch || isBattlefieldMatch || isBossMatch || isAdminSource || isAdminTestMatch || !matchReady || !authUser || authUser.id.startsWith('guest-')) return;
    recordJourney('first_ai_start',authUser);
    if (gameState.status === 'FINISHED') recordJourney('first_ai_complete',authUser);
  }, [isAiMatch,isBattlefieldMatch,isBossMatch,isAdminSource,isAdminTestMatch,matchReady,authUser?.id,gameState.status]);

  useEffect(() => {
    if (lastAudioEventCountRef.current === null) {
      lastAudioEventCountRef.current = gameState.events.length;
      return;
    }
    if (gameState.events.length < lastAudioEventCountRef.current) {
      processedAudioEventsRef.current.clear();
    }
    const startIndex = gameState.events.length < lastAudioEventCountRef.current
      ? 0
      : lastAudioEventCountRef.current;
    gameState.events.slice(startIndex).forEach((event, offset) => {
      const eventIndex = startIndex + offset;
      const eventKey = `${eventIndex}:${event.type}:${event.cardInstanceId ?? ""}:${event.championId ?? ""}`;
      if (processedAudioEventsRef.current.has(eventKey)) return;
      processedAudioEventsRef.current.add(eventKey);
      if (event.type === "ENTER_FIELD" && event.cardInstanceId) {
        const card = gameState.players.flatMap((player) => [
          ...player.deck,
          ...player.hand,
          ...player.board.filter((entry): entry is NonNullable<typeof entry> => entry !== null),
          ...player.graveyard,
          ...player.removedFromGame,
        ]).find((entry) => entry.instanceId === event.cardInstanceId);
        if (card?.entranceAudioEnabled && card.entranceAudioUrl) {
          const entranceAudio = {
            url: card.entranceAudioUrl,
            volume: card.entranceAudioVolume ?? 100,
            isLegendary: getCardDefinition(card.definitionId)?.rarity === 'LEGENDARY',
          };
          if (entranceAudio.isLegendary) {
            audioManager.playLegendaryEntrance(entranceAudio.url, entranceAudio.volume);
          } else {
            audioManager.playCardEntrance(entranceAudio.url, entranceAudio.volume);
          }
        }
      }
    });
    lastAudioEventCountRef.current = gameState.events.length;
  }, [gameState.events, playAnimation]);

  function handlePlayAnimationComplete() {
    const completing=playAnimation;
    // 레전더리 고유 연출은 '쾅' 순간에 끝나도록 이미 맞춰져 있다 → 기다리지 않는다(파괴·숫자가 그 순간 바로 나오게).
    window.setTimeout(() => setPlayAnimation(current=>current===completing?null:current), completing&&hasSignature(completing.card.definitionId)?0:ENTRANCE_EFFECT_DELAY_MS);
  }

  useEffect(() => {
    if (!playError || !gameplayReady) return;
    const timeoutId = window.setTimeout(() => setPlayError(null), 2500);
    return () => window.clearTimeout(timeoutId);
  }, [playError,gameplayReady]);

  useEffect(() => {
    if (isTutorial || gameState.status !== 'IN_PROGRESS' || !gameplayReady) {
      setTurnSecondsRemaining(gameState.status === 'IN_PROGRESS' ? TURN_TIME_LIMIT_SECONDS : 0);
      return;
    }

    turnStartedAtRef.current = Math.max(Date.now(),gameState.presentationDeadlineAt??0);
    const initialCredit=gameState.presentationClockMs??0;
    timeoutHandledTurnRef.current = null;
    setTurnSecondsRemaining(TURN_TIME_LIMIT_SECONDS);

    const intervalId = window.setInterval(() => {
      const elapsedSeconds = Math.floor(
        (Date.now() - turnStartedAtRef.current - Math.max(0,(latestGameStateRef.current.presentationClockMs??0)-initialCredit)) / 1000,
      );
      const secondsRemaining = Math.max(
        0,
        Math.min(TURN_TIME_LIMIT_SECONDS,TURN_TIME_LIMIT_SECONDS - elapsedSeconds),
      );
      setTurnSecondsRemaining(secondsRemaining);

      if (
        secondsRemaining === 0 &&
        timeoutHandledTurnRef.current !== turnKey
      ) {
        handleEndTurn(true);
      }
    }, 250);

    return () => window.clearInterval(intervalId);
  }, [turnKey, gameState.status, gameplayReady, isTutorial]);

  const practiceGoal=isTutorial&&tutorialLesson&&practiceCatalog?tutorialGoal(tutorialLesson,gameState,practiceCatalog,tutorialCancelled):null;
  useTutorialAutoReward(authUser?.id,isTutorial&&tutorialLesson&&practiceGoal?.complete?{lessonId:tutorialLesson,gameId:gameState.gameId,actions:tutorialActionsRef.current}:undefined);
  useEffect(()=>{
    if(!isTutorial||!tutorialLesson||!practiceGoal?.complete||!authUser)return;
    saveTutorialProgress(authUser.id,tutorialLesson);
    const completed=readTutorialProgress(authUser.id);
    setPracticeCompleted(completed);
    if (authUser.id.startsWith('guest-') && completed.length === LESSONS.length) recordJourney('practice_complete');
  },[isTutorial,tutorialLesson,practiceGoal?.complete,authUser?.id]);
  function startPractice(id:LessonId) {
    if(!practiceCatalog)return;
    try{
      tutorialActionsRef.current=[];
      const state=createTutorialLesson(practiceCatalog,id,`tutorial:${Date.now()}:${++tutorialGeneration.current}`);
      aiMatchQuestContextRef.current=null;setAiMatchStarted(false);setIsAdminTestMatch(false);
      setSelectedCardId(null);setSelectedAttackerId(null);setPlayAnimation(null);setAttackAnimation(null);setAttackImpactTriggered(false);
      setPresentationBusy(false);presentationBusyRef.current=false;
      latestGameStateRef.current=state;setGameState(state);setTutorialCancelled(false);setTutorialLesson(id);setPlayError(null);setMatchReady(true);
      if (authUser?.id.startsWith('guest-')) recordJourney('practice_start');
    }catch(error){setPlayError(error instanceof Error?error.message:'실습을 시작하지 못했어요.');}
  }
  function allowPractice(action:GameAction) {
    if(!isTutorial||!tutorialLesson||!practiceGoal)return true;
    if(tutorialActionAllowed(tutorialLesson,practiceGoal,action,tutorialCancelled))return true;
    setPlayError(`잠깐! 지금은 다른 걸 할 차례예요. ${practiceGoal.hint}`);return false;
  }
  function handleMulligan(cardInstanceIds: string[]) {
    const current = latestGameStateRef.current;
    const action: GameAction = { type: 'MULLIGAN', playerId: current.players[0].id, cardInstanceIds };
    if(!allowPractice(action))return;
    const result = executeLocalAction(action);
    if (!result.success) { setPlayError(result.message); return; }
    recordHumanAIMatchAction(action);
    latestGameStateRef.current = result.state;
    setGameState(result.state);
    setSelectedCardId(null);
    setPlayError(null);
  }

  function handleEndTurn(isTimeout = false) {
    if(!allowPractice({type:'END_TURN',playerId:gameState.players[0].id}))return;
    const currentState = latestGameStateRef.current;
    if (!gameplayReady || currentState.status !== 'IN_PROGRESS') return;
    if (!isTimeout && (playAnimation || attackAnimation)) return;
    const actingPlayerId = isTimeout
      ? currentState.activePlayerId
      : currentState.players[0]?.id;
    if (!actingPlayerId) return;
    const result = executeLocalAction({type:'END_TURN', playerId:actingPlayerId});
    if (!result.success) {
      setPlayError(result.message);
      return;
    }
    if (actingPlayerId === currentState.players[0]?.id) {
      recordHumanAIMatchAction({ type: 'END_TURN', playerId: actingPlayerId });
    } else if (isAiMatch && aiMatchStarted) {
      // A timeout is a committed AI action too; otherwise result replay misses
      // an entire turn transition. The scheduler observes it via getState.
      aiMatchActionsRef.current.push({ type: 'END_TURN', playerId: actingPlayerId, actor: 'AI' });
    }

    if (isAiMatch && aiMatchStarted) {
      latestGameStateRef.current = result.state;
      if (!isTimeout) {
        timeoutHandledTurnRef.current = turnKey;
      }
      if (isTimeout) timeoutHandledTurnRef.current = turnKey;
      setGameState(result.state);
      setSelectedCardId(null);
      setSelectedAttackerId(null);
      setPlayError(isTimeout ? '시간 초과로 턴이 자동 종료되었어요.' : null);
      return;
    }

    // A turn-end effect may finish the match before the admin shortcut
    // advances the opponent. Commit that terminal state instead of asking
    // the turn engine to advance a finished match.
    if (result.state.status !== 'IN_PROGRESS') {
      timeoutHandledTurnRef.current = turnKey;
      setGameState(result.state);
      setSelectedCardId(null);
      setSelectedAttackerId(null);
      setPlayError(isTimeout ? '시간 초과로 턴이 자동 종료되었어요.' : null);
      return;
    }

    // 관리자 테스트 게임에서는 상대 턴을 즉시 종료해 플레이어 1의 다음 턴으로 돌아온다.
    const opponentId = currentState.players[1].id;
    const opponentTurnResult = executeLocalAction({type:'END_TURN', playerId:opponentId});
    if (!opponentTurnResult.success) {
      setPlayError(opponentTurnResult.message);
      return;
    }

    // 수동/자동 종료 모두 실제 전환이 성공한 뒤에만 같은 턴의 재시도를 막는다.
    timeoutHandledTurnRef.current = turnKey;

    setGameState(opponentTurnResult.state);
    setSelectedCardId(null);
    setSelectedAttackerId(null);
    setPlayError(
      isTimeout ? '시간 초과로 턴이 자동 종료되었어요.' : null,
    );
  }

  function handleSurrender() {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    const result = executeLocalAction({type:'SURRENDER', playerId:gameState.players[0].id});
    if (!result.success) {
      setPlayError(result.message);
      return;
    }
    recordHumanAIMatchAction({ type: 'SURRENDER', playerId: gameState.players[0].id });

    latestGameStateRef.current = result.state;
    setGameState(result.state);
    setSelectedCardId(null);
    setSelectedAttackerId(null);
    setPlayError(null);
  }

  function handleSelectCard(cardInstanceId: string) {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    if (gameState.targetingState?.active) {
      if (gameState.targetingState.validTargetIds.includes(cardInstanceId)) {
        return handleEffectTarget(cardInstanceId);
      }
      return;
    }
    setSelectedAttackerId(null);
    setSelectedCardId((current) =>
      current === cardInstanceId ? null : cardInstanceId,
    );
    setPlayError(null);
  }

  function handleSelectAttacker(cardInstanceId: string) {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    if (gameState.targetingState?.active) {
      if (gameState.targetingState.validTargetIds.includes(cardInstanceId)) {
        handleEffectTarget(cardInstanceId);
      }
      return;
    }
    setSelectedCardId(null);
    setSelectedAttackerId((current) =>
      current === cardInstanceId ? null : cardInstanceId,
    );
    setPlayError(null);
  }

  function playAttackSound(animation: Pick<AttackAnimationState, "damage" | "impactLevel" | "soundKey" | "finishingBlow">) {
    if (processedAttackSoundsRef.current.has(animation.soundKey)) return;
    processedAttackSoundsRef.current.add(animation.soundKey);
    const url = combatHitSound(animation.damage, animation.finishingBlow);
    if (!url) return;
    const sound = mediaCatalog.attackSounds[animation.impactLevel === "LIGHT"
      ? "LIGHT_ATTACK"
      : animation.impactLevel === "NORMAL"
        ? "NORMAL_ATTACK"
        : animation.impactLevel === "HEAVY"
          ? "HEAVY_ATTACK"
          : "VERY_HEAVY_ATTACK"];
    audioManager.playAttack(
      url,
      sound?.volume ?? 90,
      1,
    );
  }

  function handleAttackWrestler(
    targetCardInstanceId: string,
    geometry?: AttackAnimationState["geometry"],
  ) {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    if (gameState.targetingState?.active) {
      handleEffectTarget(targetCardInstanceId);
      return;
    }
    if (!selectedAttackerId) {
      setPlayError('먼저 공격할 선수를 선택하세요.');
      return;
    }

    if(!allowPractice({type:'ATTACK',playerId:gameState.players[0].id,attackerInstanceId:selectedAttackerId!,target:{type:'WRESTLER',playerId:gameState.players[1].id,cardInstanceId:targetCardInstanceId}}))return;
    const result = executeLocalAction({type:'ATTACK', playerId:gameState.players[0].id,
      attackerInstanceId:selectedAttackerId, target:{type:'WRESTLER',playerId:gameState.players[1].id,cardInstanceId:targetCardInstanceId}});
    if (!result.success) {
      setPlayError(result.message);
      return;
    }

    recordHumanAIMatchAction({
      type: 'ATTACK',
      playerId: gameState.players[0].id,
      attackerInstanceId: selectedAttackerId,
      target: {
        type: 'WRESTLER',
        playerId: gameState.players[1].id,
        cardInstanceId: targetCardInstanceId,
      },
    });
    const attacker = gameState.players[0].board.find(
      (card) => card?.instanceId === selectedAttackerId,
    );
    const target = gameState.players[1].board.find(
      (card) => card?.instanceId === targetCardInstanceId,
    );
    const attackTarget: AttackTarget = {
      type: 'WRESTLER',
      playerId: gameState.players[1].id,
      cardInstanceId: targetCardInstanceId,
    };
    const attackEventIndex = result.state.events.findIndex(
      (event, index) =>
        index >= gameState.events.length &&
        event.type === "ATTACK_DECLARED" &&
        event.cardInstanceId === selectedAttackerId,
    );
    if(attackEventIndex<0){setGameState(result.state);setSelectedAttackerId(null);setPlayError(null);return;}
    const sourceSnapshot=result.state.events[attackEventIndex]?.sourceSnapshot;
    const currentAttack = sourceSnapshot?.currentAttack ?? attacker?.currentAttack ?? 0;
    const animationAttacker=attacker?{...attacker,currentAttack,currentHealth:sourceSnapshot?.currentHealth??attacker.currentHealth}:undefined;
    const damage = actualAttackDamage(
      gameState,
      result.state,
      gameState.players[0].id,
      selectedAttackerId,
      attackTarget,
    );
    const animation: AttackAnimationState | null = animationAttacker && geometry
      ? {
          attacker:animationAttacker,
          attackerPlayerId: gameState.players[0].id,
          targetPlayerId: gameState.players[1].id,
          target: target ?? null,
          targetKind: "CARD",
          counterDamage:confirmedCounterDamage(result.state.events,attackEventIndex,selectedAttackerId),
          geometry,
          currentAttack,
          impactLevel: attackImpactLevel(currentAttack),
          damage,
          damageImpactLevel: attackDamageImpactLevel(damage),
          soundKey: `${attackEventIndex}:${selectedAttackerId}:${targetCardInstanceId}`,
        }
      : null;
    setGameState(result.state);
    setAttackImpactTriggered(false);
    setAttackAnimation(animation);
    if (!animation) {
      playAttackSound({
        damage,
        impactLevel: attackImpactLevel(currentAttack),
        soundKey: `${attackEventIndex}:${selectedAttackerId}:${targetCardInstanceId}`,
      });
    }
    setSelectedAttackerId(null);
    setPlayError(null);
  }
  function handleEffectTarget(targetId: string) {
    if(!allowPractice({type:'SELECT_EFFECT_TARGET',playerId:gameState.players[0].id,targetId}))return;
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS') return;
    if (!acceptsEffectSelection(gameState.targetingState,targetId)) {
      setPlayError('선택할 수 없는 대상이에요.');
      return;
    }
    const before = gameState;
    if (isAiMatch && aiMatchStarted && !isAdminSource) {
      const action: GameAction = before.targetingState?.phase === 'PRE_COMMIT'
        ? { type: 'CONFIRM_PRECOMMIT_TARGET', playerId: before.players[0].id, targetId }
        : { type: 'SELECT_EFFECT_TARGET', playerId: before.players[0].id, targetId };
      const result = executeLocalAction(action);
      if (!result.success) {
        setPlayError(result.message);
        return;
      }
      recordHumanAIMatchAction(action);
      setGameState(result.state);
      setPlayError(null);
      return;
    }
    const selected=executeLocalAction(before.targetingState?.phase==='PRE_COMMIT'
      ?{type:'CONFIRM_PRECOMMIT_TARGET',playerId:before.players[0].id,targetId}
      :{type:'SELECT_EFFECT_TARGET',playerId:before.players[0].id,targetId});
    if(!selected.success){setPlayError(selected.message);return;}
    if(isTutorial)recordHumanAIMatchAction(before.targetingState?.phase==='PRE_COMMIT'?{type:'CONFIRM_PRECOMMIT_TARGET',playerId:before.players[0].id,targetId}:{type:'SELECT_EFFECT_TARGET',playerId:before.players[0].id,targetId});
    const next=selected.state;
    if (next === before) {
      setPlayError('선택할 수 없는 대상이에요.');
      return;
    }
    setGameState(next);
    setPlayError(null);
  }
  function handleCancelEffectTargeting() {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS') return;
    if (isAiMatch && aiMatchStarted && !isAdminSource) {
      const action: GameAction = { type: 'CANCEL_EFFECT_TARGET', playerId: gameState.players[0].id };
      const result = executeLocalAction(action);
      if (!result.success) {
        setPlayError(result.message);
        return;
      }
      recordHumanAIMatchAction(action);
      setGameState(result.state);
      setPlayError(null);
      return;
    }
    const cancelled=executeLocalAction({type:"CANCEL_EFFECT_TARGET",playerId:gameState.players[0].id});
    if(!cancelled.success){setPlayError(cancelled.message);return;}
    if(isTutorial)recordHumanAIMatchAction({type:"CANCEL_EFFECT_TARGET",playerId:gameState.players[0].id});
    const next = cancelled.state;
    if (next === gameState) return;
    if(isTutorial&&tutorialLesson==='spell'&&gameState.targetingState?.phase==='PRE_COMMIT'&&!next.targetingState?.active)setTutorialCancelled(true);
    setGameState(next);
    setPlayError(null);
  }

  function handleAttackPlayer(geometry?: AttackAnimationState["geometry"]) {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    if (gameState.targetingState?.active) {
      handleEffectTarget(gameState.players[1].id);
      return;
    }
    if (!selectedAttackerId) {
      setPlayError('먼저 공격할 선수를 선택하세요.');
      return;
    }

    const attackTarget: AttackTarget = {
      type: 'PLAYER',
      playerId: gameState.players[1].id,
    };
    if(!allowPractice({type:'ATTACK',playerId:gameState.players[0].id,attackerInstanceId:selectedAttackerId!,target:{type:'PLAYER',playerId:gameState.players[1].id}}))return;
    const result = executeLocalAction({type:'ATTACK',playerId:gameState.players[0].id,attackerInstanceId:selectedAttackerId,target:attackTarget});
    if (!result.success) {
      setPlayError(result.message);
      return;
    }

    recordHumanAIMatchAction({
      type: 'ATTACK',
      playerId: gameState.players[0].id,
      attackerInstanceId: selectedAttackerId,
      target: { type: 'PLAYER', playerId: gameState.players[1].id },
    });
    const attacker = gameState.players[0].board.find(
      (card) => card?.instanceId === selectedAttackerId,
    );
    const attackEventIndex = result.state.events.findIndex(
      (event, index) =>
        index >= gameState.events.length &&
        event.type === "ATTACK_DECLARED" &&
        event.cardInstanceId === selectedAttackerId,
    );
    if(attackEventIndex<0){setGameState(result.state);setSelectedAttackerId(null);setPlayError(null);return;}
    const sourceSnapshot=result.state.events[attackEventIndex]?.sourceSnapshot;
    const currentAttack = sourceSnapshot?.currentAttack ?? attacker?.currentAttack ?? 0;
    const animationAttacker=attacker?{...attacker,currentAttack,currentHealth:sourceSnapshot?.currentHealth??attacker.currentHealth}:undefined;
    const damage = actualAttackDamage(
      gameState,
      result.state,
      gameState.players[0].id,
      selectedAttackerId,
      attackTarget,
    );
    const animation: AttackAnimationState | null = animationAttacker && geometry
      ? {
          attacker:animationAttacker,
          attackerPlayerId: gameState.players[0].id,
          targetPlayerId: gameState.players[1].id,
          target: null,
          targetKind: "CHAMPION",
          geometry,
          currentAttack,
          impactLevel: attackImpactLevel(currentAttack),
          damage,
          damageImpactLevel: attackDamageImpactLevel(damage),
          soundKey: `${attackEventIndex}:${selectedAttackerId}:${gameState.players[1].id}`,
          finishingBlow: result.state.status === 'FINISHED' &&
            result.state.loserId === gameState.players[1].id && damage > 0,
        }
      : null;
    setGameState(result.state);
    setAttackImpactTriggered(false);
    setAttackAnimation(animation);
    if (!animation) {
      playAttackSound({
        damage,
        impactLevel: attackImpactLevel(currentAttack),
        soundKey: `${attackEventIndex}:${selectedAttackerId}:${gameState.players[1].id}`,
        finishingBlow: result.state.status === 'FINISHED' && result.state.loserId === gameState.players[1].id && damage > 0,
      });
    }
    setSelectedAttackerId(null);
    setPlayError(null);
  }

  function handleAttackImpact() {
    if (!attackAnimation) return;
    setAttackImpactTriggered(true);
    playAttackSound(attackAnimation);
  }

  function handleOpponentAttackPresentation(animation: AttackAnimationState) {
    if (attackAnimation || playAnimation) return;
    setAttackImpactTriggered(false);
    setAttackAnimation(animation);
  }

  function handleAttackAnimationComplete() {
    setAttackAnimation(current=>current===attackAnimation?null:current);
    setAttackImpactTriggered(false);
  }

  const handlePresentationBusyChange = useCallback((busy: boolean) => {
    presentationBusyRef.current = busy;
    setPresentationBusy(busy);
    if (!busy) {
      for (const resolve of presentationIdleWaitersRef.current) resolve();
      presentationIdleWaitersRef.current.clear();
    }
  }, []);

  function handleSelectSlot(slot: BoardSlot, geometry?: CardPlayGeometry) {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    if (!selectedCardId) {
      setPlayError('먼저 손패에서 선수를 선택하세요.');
      return;
    }
    if(!allowPractice({type:'PLAY_WRESTLER',playerId:gameState.players[0].id,cardInstanceId:selectedCardId,boardSlot:slot}))return;
    const result = executeLocalAction({type:'PLAY_WRESTLER',playerId:gameState.players[0].id,cardInstanceId:selectedCardId,boardSlot:slot});
    if (!result.success) {
      setPlayError(result.message);
      return;
    }

    recordHumanAIMatchAction({
      type: 'PLAY_WRESTLER',
      playerId: gameState.players[0].id,
      cardInstanceId: selectedCardId,
      boardSlot: slot,
    });
    const card = gameState.players[0].hand.find((entry) => entry.instanceId === selectedCardId);
    if (card && geometry) {
      setGameState(result.state);
      setPlayAnimation({
        kind: "WRESTLER",
        card,
        geometry: { source: geometry.source, target: geometry.target! },
        impactLevel: landingImpactLevel(card.baseCost, card.currentCost),
      });
    } else {
      setGameState(result.state);
    }
    setSelectedCardId(null);
    setPlayError(null);
  }

  function handleUseTechnique(cardInstanceId: string, source: CardPlayGeometry["source"]) {
    if(!allowPractice({type:'BEGIN_TARGETED_ACTION',playerId:gameState.players[0].id,action:{type:'PLAY_TECHNIQUE',cardInstanceId}}))return;
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    const card = gameState.players[0].hand.find((entry) => entry.instanceId === cardInstanceId);
    if (!card) return;
    const result = executeLocalAction({
      type: 'BEGIN_TARGETED_ACTION',
      playerId: gameState.players[0].id,
      action: { type: 'PLAY_TECHNIQUE', cardInstanceId },
    });
    if (!result.success) {
      setPlayError(result.message);
      return;
    }
    recordHumanAIMatchAction({
      type: 'BEGIN_TARGETED_ACTION',
      playerId: gameState.players[0].id,
      action: { type: 'PLAY_TECHNIQUE', cardInstanceId },
    });
    setGameState(result.state);
    setSelectedCardId(null);
    setPlayError(null);
  }

  function handleUseActive(cardInstanceId?: string) {
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    const targetCardInstanceId = cardInstanceId ?? selectedAttackerId;
    if (!targetCardInstanceId) return;
    if(!allowPractice({type:'USE_ACTIVE',playerId:gameState.players[0].id,cardInstanceId:targetCardInstanceId}))return;
    const result = executeLocalAction({
      type: 'BEGIN_TARGETED_ACTION',
      playerId: gameState.players[0].id,
      action: { type: 'USE_ACTIVE', cardInstanceId: targetCardInstanceId },
    });
    if (!result.success) {
      setPlayError(result.message);
      return;
    }
    recordHumanAIMatchAction({
      type: 'BEGIN_TARGETED_ACTION',
      playerId: gameState.players[0].id,
      action: { type: 'USE_ACTIVE', cardInstanceId: targetCardInstanceId },
    });
    setGameState(result.state);
    setPlayError(null);
  }

  function handleUseChampionAbility() {
    if(!allowPractice({type:'USE_CHAMPION_ABILITY',playerId:gameState.players[0].id}))return;
    if (!gameplayReady || gameState.status !== 'IN_PROGRESS' || playAnimation || attackAnimation) return;
    const result = executeLocalAction({
      type: 'BEGIN_TARGETED_ACTION',
      playerId: gameState.players[0].id,
      action: { type: 'USE_CHAMPION_ABILITY' },
    });
    if (!result.success) {
      setPlayError(result.message);
      return;
    }
    recordHumanAIMatchAction({
      type: 'BEGIN_TARGETED_ACTION',
      playerId: gameState.players[0].id,
      action: { type: 'USE_CHAMPION_ABILITY' },
    });
    setGameState(result.state);
    setPlayError(null);
  }

  async function handleLogout() {
    await logout();
    setAuthUser(null);
    setAuthStatus('unauthenticated');
    setMatchReady(false);
  }

  if (authStatus !== 'authenticated') {
    return (
      <AuthPage
        recoveryMessage={authError}
        onRetry={checkAuthentication}
        onAuthenticated={(user) => {
          // A late pre-login response must never replace the successful login.
          authRequestGeneration.current += 1;
          setAuthUser(user);
          setAuthError(null);
          setAuthStatus('authenticated');
        }}
      />
    );
  }

  if ((testCardId || testChampionId || isAdminSource) && authUser?.role !== 'ADMIN') {
    return (
      <main className="ko-auth-screen flex min-h-screen items-center justify-center px-5 text-white">
        <section className="w-full max-w-sm text-center">
          <p className="font-display text-xs font-bold tracking-[0.45em] text-amber-400">KO</p>
          <h1 className="mt-4 text-xl font-black">관리자 권한이 필요해요</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-500">
            이 테스트 게임은 관리자 계정으로 로그인한 경우에만 열 수 있어요.
          </p>
          <button
            type="button"
            onClick={() => {
               navigate(ROUTES.MAIN_MENU);
            }}
            className="mt-7 rounded bg-amber-400 px-5 py-3 text-sm font-black text-black hover:bg-amber-300"
          >
            메인 메뉴로
          </button>
        </section>
      </main>
    );
  }

  // 연습 목록 화면은 다른 메뉴 화면과 같은 게임 액자·아래 메뉴로 (연습 대전이 시작되면 메뉴는 사라짐)
  if(isTutorial&&!tutorialLesson)return <><main className="ko-player-page"><TutorialMenu accountId={authUser?.id} catalog={practiceCatalog} error={playError} completed={practiceCompleted} onStart={startPractice} onBack={()=>navigate('/')} onDeckEdit={()=>navigate(authUser?.id.startsWith('guest-')?'/?auth=register&next=%2Fdecks':ROUTES.DECKS)} onRetry={()=>setTutorialRetry(v=>v+1)}/></main><GameNavigation force/></>;
  if (!testCardId && !testChampionId && !isAdminSource && !isAiMatch && !isTutorial) {
    return (
      <MainMenu
        user={authUser ?? undefined}
        onNicknameChanged={setAuthUser}
        onLogout={handleLogout}
        onAiMatch={() => navigate(ROUTES.AI_MATCH)}
        onDeckEdit={() => {
          navigate(ROUTES.DECKS);
        }}
      />
    );
  }

  if(isAiMatch&&!quickMatchId&&!isAdminSource&&!aiMatchStarted){
    const launch=aiDecks?resolveLaunchDeck(aiDecks):null;
    const message=aiSetupError??playError??launch?.reason;
    return <main className="grid min-h-[100dvh] place-content-center bg-black p-6 text-white" data-testid="ai-match-setup" data-state={aiSetupError?'ERROR':message?'BLOCKED':'LOADING'}><section className="max-w-md space-y-4"><h1 className="text-xl text-amber-200">{isBattlefieldMatch?"전장 모드 · AI 상대":"AI 대전"}</h1>{isBattlefieldMatch&&<p>무작위 전장 하나가 3턴 시작에 공개되고, 6턴 시작부터 양쪽에 적용돼요. 시험 모드로 일반전 보상·퀘스트 진행은 지급하지 않아요.</p>}<p role="status">{message??(aiStarting?"출전 덱으로 경기를 준비하고 있어요.":aiSetupMessage)}</p>{launch?.deck&&<p>출전 덱 · {launch.deck.name}</p>}<div className="flex flex-wrap gap-3">{message&&<button type="button" disabled={aiStarting} className="min-h-11 border border-amber-500 bg-amber-300 px-4 text-black disabled:opacity-50" onClick={()=>{aiAutoLaunchRef.current=false;setAiDecks(null);setAiMatchData(null);setAiSetupError(null);setPlayError(null);setAiSetupRetry(x=>x+1);}}>다시 시도</button>}<button type="button" className="min-h-11 border border-amber-700 px-4" onClick={()=>navigate(launchDeckEditor(launch?.deck?.id))}>덱 편집기</button><button type="button" className="min-h-11 px-4" onClick={()=>navigate(ROUTES.MAIN_MENU)}>메인 메뉴</button></div></section></main>;
  }
  if (isAiMatch && !quickMatchId && !aiMatchStarted) {
    return (
      <AiMatchSetup
        decks={aiDecks}
        aiDecks={availableAIDecks}
        error={aiSetupError??playError}
        onRetry={()=>setAiSetupRetry(x=>x+1)}
        onStart={startAiMatch}
        starting={aiStarting}
        onBack={() => navigate(ROUTES.MAIN_MENU)}
      />
    );
  }

  if (!matchReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080808] px-6 text-white">
        <section className="w-full max-w-md rounded-xl border border-neutral-800 bg-neutral-950/95 p-8 text-center shadow-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-amber-400">KO</p>
          <h1 className="text-xl font-black">게임을 준비하는 중이에요</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-400">
            {playError ?? '공개 카드와 게임 데이터를 불러오고 있어요.'}
          </p>
          {playError && (
            <button
              type="button"
              onClick={() => {
                if (quickMatchId) { window.location.reload(); return; }
                setPlayError(null);
                setMatchReady(false);
                navigate(isAiMatch ? `${ROUTES.AI_MATCH}${window.location.search}` : ROUTES.MAIN_MENU);
              }}
              className="mt-6 rounded-lg bg-amber-400 px-5 py-3 text-sm font-black text-black transition hover:bg-amber-300"
            >
              다시 시도
            </button>
          )}
        </section>
      </main>
    );
  }

  return (
    <>
      {aiOpeningActive && aiOpening && (
        aiOpeningSkipped ? (
          <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/80 text-sm font-bold text-amber-200" data-testid="match-intro-wait">
            경기 시작을 기다리는 중… 곧 게임이 시작돼요.
          </div>
        ) : (
          <MatchIntroOverlay
            key={`intro:${aiOpening.gameId}`}
            self={{...aiOpening.self,portraitSettings:cosmeticImageSettings(aiCosmetics?.[gameState.players[0].id],"CHAMPION_SKIN",gameState.players[0].champion?.id??"","intro")}}
            opponent={{...aiOpening.opponent,portraitSettings:cosmeticImageSettings(aiCosmetics?.[gameState.players[1].id],"CHAMPION_SKIN",gameState.players[1].champion?.id??"","intro")}}
            firstSpeaker={aiOpening.firstSpeaker}
            startedAt={aiOpening.startedAt}
            gameplayStartsAt={aiOpening.gameplayStartsAt}
            matchLabel="AI 대전"
            onSkipRequest={() => setAiOpeningSkipped(true)}
          />
        )
      )}
    {isAdminTestMatch && testDeckOpen && <AdminTestDeck initialChampionIds={[gameState.players[0].champion!.id,gameState.players[1].champion!.id]} onClose={()=>setTestDeckOpen(false)} onStart={async(cards,decks,champions,championIds)=>{
      try {
        setRuntimeCardDefinitions(cards);
        const state=startAdminTestDeckGame(cards,champions,championIds,decks,mediaCatalog);
        setGameState(state);
        setPlayAnimation(null);setAttackAnimation(null);
        setSelectedCardId(null);setSelectedAttackerId(null);setPlayError(null);setTestDeckOpen(false);
      } catch {throw new Error('테스트 덱으로 경기를 시작하지 못했어요. 다시 시도해 주세요.');}
    }}/>}
    <GameStatePreview adminTestTools={isAdminTestMatch ? <div className="grid gap-2 text-xs text-amber-200">
        <strong>테스트 경기 도구</strong>
        {<button type="button" onClick={()=>setTestDeckOpen(true)} className="min-h-11 border border-amber-600 bg-amber-950 px-3 text-amber-100">테스트 덱 구성</button>}
        <button type="button" onClick={()=>addTrainingDummy(true)} className="min-h-11 border border-amber-600 px-3">안 죽는 샌드백</button>
        <button type="button" onClick={()=>addTrainingDummy(false)} className="min-h-11 border border-amber-600 px-3">체력 1 샌드백</button>
      </div> : undefined} cosmetics={isAiMatch?aiCosmetics:undefined} localImageEmotes
      playerNickname={isAiMatch?authUser?.nickname:undefined}
      opponentNickname={isAiMatch?aiOpening?.opponent.displayName:undefined}
      key={`game:${gameState.gameId}`}
      endTurnAllowed={!isTutorial || practiceGoal?.focus==='END_TURN'}
      tutorialFocus={practiceGoal?.focus}
      tutorialGuide={isTutorial&&tutorialLesson&&practiceGoal&&practiceCatalog?<TutorialCoach accountId={authUser?.id} rewardProof={practiceGoal.complete&&tutorialLesson?{lessonId:tutorialLesson,gameId:gameState.gameId,actions:tutorialActionsRef.current}:undefined} key={gameState.gameId} id={tutorialLesson} goal={practiceGoal} error={playError} busy={presentationBusy||Boolean(playAnimation)||Boolean(attackAnimation)} setup={tutorialLesson==='basics'?`공개 선수 ‘${practiceCatalog.unit!.name}’로 연습해요. 시작 골드는 1이고, 상대 체력은 공격 한 번으로 끝낼 수 있게 ${practiceCatalog.unit!.attack}로 맞췄어요. 실전의 시작 체력과 덱 구성은 이 연습 상황과 달라요.`:tutorialLesson==='champion'?`${practiceCatalog.champion!.name}의 실제 고유능력과 피니셔 준비 조건이에요. 빠르게 완료를 경험하도록 준비 진행도와 골드를 미리 준비했어요.`:'공개 카드의 실제 효과를 사용해요. 이전 턴부터 필드에 있던 선수와 골드 6을 준비했어요. 제한 시간 없이 안내된 행동을 연습하세요.'} onRestart={()=>startPractice(tutorialLesson)} onCourses={()=>{setMatchReady(false);setTutorialLesson(null);setPlayError(null);}} onNext={()=>{const next=LESSONS.slice(LESSONS.findIndex(l=>l.id===tutorialLesson)+1).find(l=>!lessonUnavailable(practiceCatalog,l.id));if(next&&practiceCatalog)startPractice(next.id);else{setMatchReady(false);setTutorialLesson(null);}}}/>:undefined}
      showTurnTimer={!isTutorial}
      state={gameState}
      selectedCardId={selectedCardId}
      selectedAttackerId={selectedAttackerId}
      mediaCatalog={mediaCatalog}
      interactionStatus={playAnimation || attackAnimation ? "전투 연출 중이에요. 잠시만 기다려 주세요." : null}
      playError={playError}
      turnSecondsRemaining={turnSecondsRemaining}
      onEndTurn={handleEndTurn}
      onMulligan={handleMulligan}
      introActive={aiOpeningActive || testDeckOpen || Boolean(bossDialogue)}
      canEndTurn={Boolean(
        gameplayReady &&
        gameState.activePlayerId === gameState.players[0].id &&
        !gameState.targetingState?.active &&
        !playAnimation &&
        !attackAnimation,
      )}
      bgmMuted={bgmMuted}
      onBgmMutedChange={setBgmMuted}
      bgmVolume={bgmVolume}
      onBgmVolumeChange={setBgmVolume}
      onSurrender={handleSurrender}
      onEmote={(emote) => {
        const current = latestGameStateRef.current;
        const action: GameAction = { type: 'EMOTE', playerId: current.players[0].id, emote };
        const result = executeLocalAction(action);
        if (result.success) {
          recordHumanAIMatchAction(action);
          latestGameStateRef.current = result.state;
          setGameState(result.state);
        }
      }}
      onSelectCard={handleSelectCard}
      onSelectSlot={handleSelectSlot}
      onUseTechnique={handleUseTechnique}
      playAnimation={playAnimation}
      onPlayAnimationComplete={handlePlayAnimationComplete}
      attackAnimation={attackAnimation}
      attackImpactTriggered={attackImpactTriggered}
      onAttackImpact={handleAttackImpact}
      onAttackImpactSound={() => { if (attackAnimation) playAttackSound(attackAnimation); }}
      onAttackAnimationComplete={handleAttackAnimationComplete}
      onSelectAttacker={handleSelectAttacker}
      onAttackWrestler={handleAttackWrestler}
      onAttackPlayer={handleAttackPlayer}
      onOpponentAttackPresentation={handleOpponentAttackPresentation}
      onUseActive={handleUseActive}
      onUseChampionAbility={handleUseChampionAbility}
      onCancelEffectTargeting={handleCancelEffectTargeting}
      onEffectTarget={handleEffectTarget}
       onPresentationBusyChange={handlePresentationBusyChange}
      onReturnToAdmin={isAdminTestMatch ? () => {
        navigate(ROUTES.ADMIN);
      } : undefined}
    />
     {bossDialogue && (
       <BossDialogue key={bossDialogue.key} lines={bossDialogue.lines} banner={bossDialogue.banner} boss={bossActor(1)} onDone={()=>setBossDialogue(null)} />
     )}
     {isBossMatch && gameState.boss && gameState.status==='IN_PROGRESS' && (
       <div className="pointer-events-none fixed left-1/2 top-[max(6px,env(safe-area-inset-top))] z-[120] -translate-x-1/2 rounded-full border border-amber-500/70 bg-black/75 px-3 py-1 text-[11px] font-extrabold tracking-wide text-amber-200 shadow-lg" data-testid="boss-phase-badge">
         보스 · {gameState.boss.phases[gameState.boss.phaseIndex]?.name || `${gameState.boss.phaseIndex+1}페이즈`} ({gameState.boss.phaseIndex+1}/{gameState.boss.phases.length})
       </div>
     )}
     {isBossMatch && matchResultVisible && !bossDialogue && bossResult?.cleared && (
       <div className="fixed left-1/2 top-[max(10px,env(safe-area-inset-top))] z-[400] -translate-x-1/2 rounded-xl border-2 border-amber-400 bg-gradient-to-b from-amber-950 to-black px-5 py-2 text-center text-sm font-extrabold text-amber-100 shadow-2xl" data-testid="boss-clear-banner">
         {bossResult.test ? '테스트 보스전 클리어 (보상 없음)' : bossResult.reward ? `첫 클리어 보상 +${bossResult.reward.amount} 크레딧!` : bossResult.firstClear ? '첫 클리어!' : '보스 클리어! (첫 클리어 보상은 이미 받았어요)'}
       </div>
     )}
     {matchResultVisible && !isTutorial && !bossDialogue && (
       <MatchResultOverlay deckRecord={aiMatchQuestContextRef.current ? {id:aiMatchQuestContextRef.current.deckId,name:aiDecks?.find(d=>d.id===aiMatchQuestContextRef.current?.deckId)?.name??"AI 대전 덱"}:undefined} onRematch={isAiMatch&&!quickMatchId&&aiMatchQuestContextRef.current ? async()=>{await startAiMatch(aiMatchQuestContextRef.current!.deckId);if(aiRestartErrorRef.current)throw Error(aiRestartErrorRef.current);}:undefined} onChooseDeck={isBossMatch?()=>navigate('/boss'):isAiMatch?()=>window.location.assign(launchDeckEditor(aiMatchQuestContextRef.current?.deckId)):undefined} cosmetics={isAiMatch ? aiCosmetics : undefined}
         opponentNickname={isAiMatch?aiOpening?.opponent.displayName:undefined}
         state={gameState}
         mediaCatalog={mediaCatalog}
         reward={isAiMatch ? aiMatchReward : null}
         rewardStatus={isAiMatch ? aiRewardStatus : undefined}
         rewardError={isAiMatch ? aiRewardError : undefined}
         questError={isAiMatch ? aiQuestError : undefined}
         onRetryQuest={isAiMatch ? () => {submittedAIMatchRef.current=null;setAiQuestError(null);setAiRewardRetry(count=>count+1);} : undefined}
         onRetryReward={isAiMatch ? () => setAiRewardRetry((count) => count + 1) : undefined}
         onReturnToMainMenu={() => navigate(ROUTES.MAIN_MENU)}
       />
     )}
    </>
  );
}

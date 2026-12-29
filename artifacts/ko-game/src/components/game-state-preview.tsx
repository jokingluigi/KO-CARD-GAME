import { GraveyardModal } from './graveyard-modal';
import {BattleObserver} from './observer/battle-observer';
import {notifyObserver} from './observer/observer-policy';
import { planEventFx } from './battle-event-fx-plan';
import { fxEndTurnPress, fxTauntDeny, runEventFx } from './battle-event-fx';
import { artRecoil, effectHitFlash } from './hit-feel-4';
import { attackKoIds } from '../lib/attack-ko-preview';
import { cardStatTones } from '@/lib/card-stat-tone';
import { cardTriggerMarks } from '@/lib/card-trigger-marks';
import {isVariableTargetSelection} from '../game/effects/target-selection';
import {waveDelays} from './effect-missile-model';
import {preloadFx} from './fx-particles';
import {presentationIdentity} from '../lib/presentation-identity';
import { positionSideOf } from "@/lib/position-keyword";
import { PositionStamp } from "./position-stamp";
import { haptic, hitHaptic } from "@/lib/haptics";
import { useDeadlineReached, usePresentationSettled } from '../lib/use-deadline-reached';
import { HandScrollControls } from './hand-scroll-controls';
import { targetChoiceProgress } from '../lib/target-choice-progress';
import { actionUnavailableReason } from '../game/actions/action-availability';
import { ownsEffectChoice, effectChoiceExplanation, championAbilityExplanation } from '../lib/battle-action-explanation';
import { cardPlayPreview, cardPlayPreviewShortText, cardPlayPreviewText, summonSpacePreview, summonSpaceText } from '../lib/card-play-preview';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import './battle-action-explanation.css';
import './perf-smooth.css';
import { readSeconds, useSecondsValue, type SecondsStore } from '@/lib/seconds-store';
import { TableScene } from "./table-scene";
import { ScrollText, Settings } from "lucide-react";

import {questPortraitForSkin} from './quest-media';
import {BattleCardChoiceDialog} from './battle-card-choice-dialog';
import {FinisherProgress,championPreparationProgress} from './finisher-progress';
import {FinisherChoiceDialog} from './finisher-choice-dialog';
import { SpellUseButton } from './spell-use-button';
import { hasPendingProgram, hasPendingFinisherCast } from '../game/engine/program';
import { ChampionProtection } from './champion-protection';
import { isChampionProtectedByToken } from '@/game/engine/direct-champion';
import { HandOverflowDialog } from './hand-overflow-dialog';
import { OverdrawReveal } from './overdraw-reveal';
import { currentChampionAbility } from '@/game/champions/types';
import {GameGuideDialogTrigger} from './game-guide/game-guide-dialog';
import {useBattleEventCaption} from "./player-ux/use-battle-event-caption";
import {AttackForecast,LocalActionFeedback,useBattleContextGuide} from './player-ux/battle-decision-tools';
import {TargetSelectionFocus} from "./player-ux/target-selection-focus";
import {BattleAttention} from "./player-ux/battle-attention";
import {HandReader,BattleHelp} from "./player-ux/battle-reading";
import {handUnavailableReason} from "./player-ux/policy";
import {readCombatPreferences} from "./combat-preferences";
import {BattleTurnClock} from "./battle-turn-clock";
import {secondsUntil} from "../lib/battle-clock";
import {generatedPlayBatch} from "./generated-play-batch";
import "./player-ux/player-ux.css";
import {SaveBattleImage} from "./player-tools/result-tools";
import {PublicCards,usePublicCardIds} from "./player-tools/battle-tools";
import {BattleZoneVisuals} from "./battle-zone-visuals";
import {confirmedCounterDamage} from "./attack-animation-utils";
import {ChampionPortraitFrame} from "./champion-portrait-frame";
import {ChampionBattleActor} from "./champion-battle-actor";
import {championSwapArt} from './champion-swap-art';
import { legendaryDialogueDuration } from "./wrestler-dialogue-timing";
import {ChampionCaptionDock} from "./champion-caption-dock";
import {useChampionCaptions} from "./use-champion-captions";
import {WrestlerDialogue,WrestlerBubble,type WrestlerSpeech} from "./wrestler-dialogue";
import {FloatingSpeech} from "./floating-speech-layer";
import {ChampionSpeechBubble} from "./champion-speech-bubble";
import { ChampionKoDialogue } from "./champion-ko-dialogue";
import { koChampionLines, type KoChampionLine } from "./champion-ko-lines";
import { ChampionDefeatBurst } from './champion-defeat-burst';
import { questPortrait } from './quest-media';
import "./battle-board.css";
import {optionalCosmetics} from '@/lib/cosmetics-client';
import {cosmeticImage,cosmeticImageSettings} from '@workspace/cosmetics';
import {BattleCosmeticsContext,CosmeticBack,CosmeticEmoteTools,CosmeticEmoteOverlay,useHideCosmeticEmotes} from './cosmetic-battle';
import type {MatchCosmetics,ImageEmoteEvent,CosmeticItem} from '@workspace/cosmetics';
import { BattleAttackDrag } from './battle-attack-drag';
import { AttackAim } from './attack-aim';
import { BattleCardDrag } from './battle-card-drag';
import { wrestlerEventLine } from './wrestler-event-line';
import { viewportHeight, viewportWidth } from "../lib/viewport-size";
import { wrestlerPlayCost } from '@/game/engine/play-wrestler';
import { AwakeningStatus } from './awakening-status';
import { ChampionEmoteMenu } from './champion-emote-menu';
import React from 'react';
import {BattlefieldIndicator} from './battlefield-indicator';
import { battlefieldDefinition } from '@/game/engine/battlefield';
import { battlefieldTone } from './battlefield-cinematic-policy';
import { matchTurnNumber } from '@workspace/game-engine/rules';
import { hushChampions, playHitVoice, speakAttack, speakChampion, useChampionVoices, useLineVoices } from '../audio/line-voices';
import { correctCopySpelling } from '../lib/korean-copy-display';
import { EntranceVolumeControl, SfxVolumeControl, VoiceVolumeControl } from './sfx-volume-control';
import { CardRenderer } from './card-renderer';
import { CardArtwork } from './card-artwork';
import { useTagLabels } from '../lib/tag-labels';
import {
  getCardDefinition as defaultCardDefinition,
  getLegalActions,
  getAttackLegality,
  isCurrentPlayer,
  canUseChampionAbility,
  getPlayerSurvivalHealth,
  type BoardSlot as BoardSlotIndex,
  type CardInstance,
  type GameState,
  type GameMediaCatalog,
} from '@/game';
import { ActionHistory } from './action-history';
import {
  CardPlayAnimation,
} from './card-play-animation';
import { AttackAnimation } from './attack-animation';
import { hasCommittedFusion } from '../game/engine/fusion';
import { CardLeaveAnimation, type CardLeaveAnimationState } from './card-leave-animation';
import { isFinisherSpell, landingImpactLevel, spellTiming, rectSnapshot, type CardAnimationRect, type CardPlayAnimationState } from './card-play-animation-utils';
import { SignatureShakeBridge } from './signature-fx/shake-bridge';
import { noteSignatureBoard, setSignatureCutinActive } from './signature-fx';
import { warmGpu } from './signature-fx/gpu';
import { noteStriker, preloadStrike } from './signature-fx/strikes';
import { preloadLegendSounds } from './signature-fx/sounds';
import { strikeKindOf, strikeMotionOf, strikeOn } from './strike-model';
import { combatContact } from './combat-contact';
import { appendSignatureEffects, finisherActive, hasFinisherSignature, hasSignature, hasSignatureTrigger, isTriggerEvent, signatureShake, startSignatureTrigger, heldStatShift, preloadSignature, signatureHoldActive, signatureStatVersion, stashSignatureEffects, subscribeSignatureHold, whenSignatureHit } from './signature-fx';
import type {
  AttackAnimationState,
  AttackDamageImpactLevel,
} from './attack-animation-utils';
import type { EnterFieldEvent } from '@/game/events/types';
import { BattleCutinLayer, pickCutin, useCutinPreload, type CutinRequest } from './battle-cutins';
import {
  attackDamageImpactLevel,
  attackImpactLevel,
} from './attack-animation-utils';
import {
  AltInspectProvider,
  CardInspectContent,
  ChampionAbilityInspectContent,
  ChampionQuestInspectContent,
  Inspectable,
  justLongPressed,
  quietHoverPeek,
} from './alt-inspector';
import { useBattleMotion, useHandMotion, MotionNumber } from './presentation-motion';
import { withEffectSources, statusPresentation, mergeStatusPresentation } from './presentation-event-feedback';
import { enqueuePresentation, presentationBatch, presentationBatchThrough, presentationGap } from './presentation-policy';
import { PresentationFeedback, type PresentationCue } from './presentation-feedback';
import { presentationCueDrafts, presentationEventKey, presentationBlocksActions, visibleStatFeedback } from './presentation-feedback-utils';
import { canMulligan } from '../game/engine/mulligan';
import { installCursorLight, spawnGaugeAbsorb } from './visual-polish';
import { AudienceLayer } from './audience-layer';
import { audience, shout } from './audience-bus';
import { MulliganStage, MulliganExitStage, mulliganExitDuration, type MulliganExit } from './mulligan-stage';
import {CombatSettings} from './combat-settings';
import { messengerKind } from './keyword-fx';
import { MessengerRevelation } from './messenger-revelation';
import { InspectHint } from './inspect-hint';
import {ScreenShakeSetting} from './screen-impact';
import { CinematicProvider, CinematicCue, CinematicIntro, CardRevealPresentation } from './cinematic-layer';
import { QuestPresentation } from './quest-presentation';
import { canPresentBattleQuest } from './quest-presentation-policy';
import { audioManager } from '../audio/audio-manager';
import { installBoardTaps, preloadTurnBands, spawnCoinToss, startDangerPulse } from './battle-moments';
import { useBattleAtmosphere } from './battle-atmosphere';
import { noteHit, pressButton, revealDrawnCard, springHandReflow } from './battle-juice';
import { TargetingArrow } from './targeting-arrow';
import { combatHitSound } from '../audio/combat-hit-sound';
import { MatchTutorial } from './match-tutorial';
import { prefersReducedMotion } from './presentation-config';
/** 연출 허용 시간이 지난 뒤에 온 효과(늦게 고른 대상 등)를 보여 줄 시간 */
const LATE_CUES_MS = 2400;
import { displayHealth } from './match-display-utils';
import { getCardRuntimeRulesText, getVisibleCardKeywords } from '../lib/card-display-state';
import { getActiveCardKeywords } from '../game/cards/granted-text';
import { type ChampionEmote } from '../game/champions/types';
import "./battle-viewport.css";
import "./mobile-champion-layout.css";
import "./hs-board-cues.css";
import "./battle-declutter.css";
import "./battle-polish.css";
import { FinalBlowLens } from "./final-blow";
import "./field-frame.css";
import "./champion-caption-layout.css";
import "./playtest-readability.css";
import "./battle-fx-2.css";
import "./pc-battle-fit.css";
import { ChampionSwapSlam, useChampionSwaps } from "./champion-swap-slam";

// CLASSIC is retained for isolated visual comparisons; production uses the reviewed board.

interface GameStatePreviewProps {
  boardTheme?: "BLACK_GOLD" | "CLASSIC";
  localImageEmotes?:boolean;
  cosmetics?:MatchCosmetics;
  imageEmotes?:Record<string,ImageEmoteEvent>;
  onImageEmote?:(choice:number|string)=>void;
  state: GameState;
  mediaCatalog: GameMediaCatalog;
  backgroundAssetUrl?: string;
  selectedCardId: string | null;
  selectedAttackerId: string | null;
  playError: string | null;
  turnSecondsRemaining: number | SecondsStore;
  pendingCardInstanceId?:string|null;
  turnDeadlineAt?: number | null;
  serverOffset?: number;
  showTurnTimer?: boolean;
  autoPresentOwnActions?: boolean;
  onEndTurn: () => void;
  onMulligan?: (cardInstanceIds: string[]) => void;
  introActive?: boolean;
  cinematicIntro?: {id:string;kind:'BOSS'|'HIDDEN_BOSS';title:string;subtitle:string;art?:string|null};
  guidedTutorial?: boolean;
  tutorialGuide?: React.ReactNode;
  tutorialFocus?: string;
  endTurnAllowed?: boolean;
  canEndTurn?: boolean;
  bgmMuted: boolean;
  onBgmMutedChange: (muted: boolean) => void;
  bgmVolume: number;
  onBgmVolumeChange: (volume: number) => void;
  onSurrender: () => void;
  onBattleInfo?: () => void;
  onEmote?: (emote: ChampionEmote) => void;
  onSelectCard: (cardInstanceId: string) => void;
  onSelectSlot: (slot: BoardSlotIndex, geometry?: { source: CardAnimationRect; target: CardAnimationRect }) => void;
  onUseTechnique: (cardInstanceId: string, source: CardAnimationRect) => void;
  playAnimation: CardPlayAnimationState | null;
  onPlayAnimationComplete: () => void;
  attackAnimation: AttackAnimationState | null;
  attackImpactTriggered: boolean;
  onAttackImpact: () => void;
  /** 맞는 소리만 기기 소리 지연만큼 먼저 (없으면 onAttackImpact에서 함께 재생) */
  onAttackImpactSound?: () => void;
  onAttackAnimationComplete: () => void;
  onSelectAttacker: (cardInstanceId: string) => void;
  onAttackWrestler: (cardInstanceId: string, geometry?: AttackAnimationState["geometry"]) => void;
  onAttackPlayer: (geometry?: AttackAnimationState["geometry"]) => void;
  onOpponentAttackPresentation?: (animation: AttackAnimationState) => void;
  onSelfPlayPresentation?: (card: CardInstance, playerId: string) => void;
  onUseActive: (cardInstanceId: string) => void;
  interactionStatus?: string | null;
  onUseChampionAbility: () => void;
  onCancelEffectTargeting: () => void;
  onEffectTarget: (targetId: string) => void;
  onPresentationBusyChange: (busy: boolean) => void;
  presentationPlayerId?: string;
  playerNickname?: string | null;
  playerChampionName?: string | null;
  opponentNickname?: string | null;
  opponentChampionName?: string | null;
  onReturnToAdmin?: () => void;
  adminTestTools?: React.ReactNode;
  onReturnToMainMenu?: () => void;
}

const RenderCardCatalog=React.createContext(defaultCardDefinition);
/** Keywords as they work on the field right now: '방어' only lasts until its owner's next turn. */
type ZoneCard = CardInstance & { zone: 'HAND' | 'BOARD' | 'GRAVE' | 'REMOVED' | 'DECK'; ownerId: string };
/** 카드마다 지금 어느 구역에 있는지(이펙트 묶음 2용) */
function zoneCards(nextState: GameState): Map<string, ZoneCard> {
  const cards = new Map<string, ZoneCard>();
  for (const player of nextState.players) {
    const zones: Array<[ZoneCard['zone'], ReadonlyArray<CardInstance | null | undefined>]> = [['DECK', player.deck], ['HAND', player.hand], ['GRAVE', player.graveyard], ['REMOVED', player.removedFromGame], ['BOARD', player.board]];
    for (const [zone, list] of zones) for (const card of list) if (card) cards.set(card.instanceId, { ...card, zone, ownerId: player.id });
  }
  return cards;
}

function fieldKeywords(card: CardInstance) {
  const keywords = getActiveCardKeywords(card);
  return card.entryDefenseActive === false ? keywords.filter((keyword) => keyword !== 'DEFENSE') : keywords;
}

export function GameStatePreview({
  boardTheme,
  localImageEmotes=false,cosmetics:providedCosmetics,imageEmotes:providedImageEmotes,onImageEmote:providedOnImageEmote,
  state,
  mediaCatalog,
  backgroundAssetUrl,
  selectedCardId,
  selectedAttackerId,
  playError,
  turnSecondsRemaining,
  pendingCardInstanceId,
  turnDeadlineAt,
  serverOffset = 0,
  showTurnTimer = true,
  autoPresentOwnActions = false,
  onEndTurn,
  onMulligan,
  introActive = false,
  cinematicIntro,
  guidedTutorial = false,
  tutorialGuide, tutorialFocus, endTurnAllowed=true,
  canEndTurn: canEndTurnOverride,
  bgmMuted,
  onBgmMutedChange,
  bgmVolume,
  onBgmVolumeChange,
  onSurrender,
  onBattleInfo,
  onEmote,
  onSelectCard,
  onSelectSlot,
  onUseTechnique,
  playAnimation,
  onPlayAnimationComplete,
  attackAnimation,
  attackImpactTriggered,
  onAttackImpact,
  onAttackImpactSound,
  onAttackAnimationComplete,
  onSelectAttacker,
  onAttackWrestler,
  onAttackPlayer,
  onOpponentAttackPresentation,
  onSelfPlayPresentation,
  onUseActive,
  interactionStatus: providedInteractionStatus = null,
  onUseChampionAbility,
  onCancelEffectTargeting,
  onEffectTarget,
  onPresentationBusyChange,
  presentationPlayerId,
  playerNickname,
  playerChampionName,
  opponentNickname,
  opponentChampionName,
  onReturnToAdmin,
  adminTestTools,
  onReturnToMainMenu,
}: GameStatePreviewProps) {
  // The reviewed board is the default in every battle mode. CLASSIC remains
  // available to the isolated comparison scene without relying on browser storage.
  const blackGold = boardTheme !== "CLASSIC";
  const getCardDefinition=React.useCallback((id:string)=>state.cardPool?.find(c=>c.id===id)??defaultCardDefinition(id),[state.cardPool]);
  const [hideImageEmotes,setHideImageEmotes]=useHideCosmeticEmotes();
  const [localCosmetics,setLocalCosmetics]=React.useState<MatchCosmetics>({});
  const [localEmotes,setLocalEmotes]=React.useState<Record<string,ImageEmoteEvent>>({});
  const localEmoteTime=React.useRef(0);
  React.useEffect(()=>{let cancelled=false;setLocalCosmetics({});setLocalEmotes({});if(providedCosmetics===undefined)void optionalCosmetics().then(loadout=>{if(!cancelled)setLocalCosmetics({[state.players[0].id]:loadout});});return()=>{cancelled=true;};},[state.gameId,providedCosmetics===undefined]);
  const cosmetics=providedCosmetics??localCosmetics;
  const imageEmotes=providedImageEmotes??localEmotes;
  const onImageEmote=(providedOnImageEmote||providedCosmetics===undefined||localImageEmotes)?(item:CosmeticItem)=>{
    if(providedOnImageEmote){providedOnImageEmote(item.id);return;}
    const now=Date.now(),playerId=state.players[0].id;
    if(state.status==='FINISHED'||now-localEmoteTime.current<800||!item?.imageAssets.art)return;
    localEmoteTime.current=now;setLocalEmotes(old=>({...old,[playerId]:{type:'IMAGE_EMOTE',matchId:state.gameId,playerId,requestId:crypto.randomUUID(),itemId:item.id,imageUrl:item.imageAssets.art!,name:item.name,expiresAt:now+2000}}));
  }:undefined;
  const [openGraveyardPlayerId, setOpenGraveyardPlayerId] = React.useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [emoteOpen, setEmoteOpen] = React.useState(false);
  React.useEffect(() => {
    audioManager.preloadAttackSounds(['1-2', '3-5', '6-9', '10-plus'].map((tier) => `${import.meta.env.BASE_URL}sfx/combat-hit-${tier}.wav?v=1`).concat(`${import.meta.env.BASE_URL}sfx/combat-finisher.wav?v=1`,`${import.meta.env.BASE_URL}sfx/champion-glass-shatter.wav`));
    // 기술 카드 타격음·처치음 등도 미리 풀어 둔다 → 휴대폰에서 '맞는 순간' 바로 소리가 난다.
    const B=import.meta.env.BASE_URL;
    audioManager.preloadImpactBuffers(['light','normal','heavy','very-heavy','finisher'].map(t=>`${B}sfx/impact-${t}.wav`).concat(
      ['fire-impact.mp3','fire-launch.mp3','magic-launch.mp3','shadow-launch.mp3'].map(f=>`${B}vendor/fx-sfx/${f}`),
      ['armor','card-destroy','card-retire','heal','card-draw','card-lift','board-knock','card-burn','dialogue-pop','combat-movement','spell-cast','spell-impact','spell-dissolve','turn-start','ability-cast','summon-bass-heavy'].map(f=>`${B}sfx/${f}.wav`),
      ['stat-up.mp3','stat-down.mp3','armor-ting.mp3','combo-hit.mp3','dodge-whoosh.mp3','ko-bell.mp3','crowd-roar.mp3','crowd-cheer.mp3','armor-shatter.mp3','arena-tail.mp3','silence-smear.mp3'].map(f=>`${B}vendor/ko-synth/${f}`),
      [`${B}vendor/kenney/scifi/low_frequency_explosion_000.ogg`,`${B}vendor/kenney/interface/click_001.wav`,`${B}vendor/kenney/rpg/handle_coins.ogg`]));
  }, []);
  const [wrestlerSpeech,setWrestlerSpeech]=React.useState<WrestlerSpeech[]>([]);
  const wrestlerSpeechRef=React.useRef(wrestlerSpeech);wrestlerSpeechRef.current=wrestlerSpeech;
  const markSpeechLanding=React.useCallback((instanceId:string)=>setWrestlerSpeech(lines=>{
    const index=lines.findIndex(line=>line.instanceId===instanceId&&!line.ready);
    return index<0?lines:lines.map((line,i)=>i===index?{...line,ready:true}:line);
  }),[]);
  // 2026-12-09: 낸 카드가 칸에 '쿵' 닿는 순간 진짜 필드 카드를 바로 보여 준다.
  // 예전엔 손패 모양 카드가 칸 위에 0.6초쯤 더 머물다 갑자기 필드 모양으로 바뀌어(위치도 살짝 어긋남) 어색했다.
  const [landedPlayIds,setLandedPlayIds]=React.useState<ReadonlySet<string>>(()=>new Set());
  const onPlayLanded=React.useCallback((instanceId:string)=>{
    markSpeechLanding(instanceId);
    quietHoverPeek(1400);
    setLandedPlayIds(current=>{if(current.has(instanceId))return current;const next=new Set(current);next.add(instanceId);return next;});
  },[markSpeechLanding]);
  const publicCardIds=usePublicCardIds(state);
  const [controlsSeen,setControlsSeen]=React.useState(()=>{try{return localStorage.getItem('ko-controls-hint-v1')==='done';}catch{return false;}});
  // 2026-12-12: '손패를 빈 칸으로 끌어 소환해요' 안내가 확인을 누를 때까지 경기 내내 자리를 차지했다 →
  // 내가 카드를 한 장이라도 내면(조작법을 안 것) 저절로 닫는다.
  const controlsSeenRef=React.useRef(controlsSeen);controlsSeenRef.current=controlsSeen;
  React.useEffect(()=>{
    if(controlsSeenRef.current)return;
    if(state.events.some(e=>e.type==='CARD_PLAYED'&&(e as {playerId?:string}).playerId===state.players[0]?.id)){setControlsSeen(true);try{localStorage.setItem('ko-controls-hint-v1','done');}catch{}}
  },[state.events,state.players]);
  const [handSort,setHandSort]=React.useState("DRAW");
  const [commentaryHost,setCommentaryHost]=React.useState<HTMLSpanElement|null>(null);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [abilityDetails, setAbilityDetails] = React.useState(false);
  const [effectDetails, setEffectDetails] = React.useState(false);
  React.useEffect(() => {setAbilityDetails(false);setEffectDetails(false);}, [state.gameId]);
  React.useEffect(() => { setHistoryOpen(false); }, [state.gameId, state.status]);
  const [tutorialStep, setTutorialStep] = React.useState<number | null>(null);
  const [mulliganSeconds, setMulliganSeconds] = React.useState(20);
  const [mulliganExit, setMulliganExit] = React.useState<MulliganExit | null>(null);
  const audienceStateRef = React.useRef(state);
  audienceStateRef.current = state;
  const audienceNamesRef = React.useRef({ me: playerChampionName, opp: opponentChampionName });
  audienceNamesRef.current = { me: playerChampionName, opp: opponentChampionName };
  const firstBloodRef = React.useRef(new Set<string>());
  const submitMulligan = React.useCallback((ids: string[]) => {
    if (!onMulligan) return;
    setMulliganExit({ hand: state.players[0].hand, selected: ids, startedAt: Date.now() });
    onMulligan(ids);
  }, [onMulligan, state.players]);
  React.useEffect(() => {
    if (!mulliganExit) return;
    const timer = window.setTimeout(() => setMulliganExit(null), mulliganExitDuration(mulliganExit));
    return () => window.clearTimeout(timer);
  }, [mulliganExit]);
  React.useEffect(() => { setMulliganExit(null); }, [state.gameId]);
  const mulliganSubmitRef = React.useRef(submitMulligan);
  mulliganSubmitRef.current = submitMulligan;
  const mulliganSelectionRef = React.useRef<string[]>([]);
  React.useEffect(() => {
    if (!onMulligan || introActive || !canMulligan(state, state.players[0].id)) return;
    const deadline = Date.now() + 20_000;
    setMulliganSeconds(20);
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setMulliganSeconds(remaining);
      if (!remaining) { window.clearInterval(timer); mulliganSubmitRef.current?.(mulliganSelectionRef.current); }
    }, 200);
    return () => window.clearInterval(timer);
  }, [state.gameId, state.openingMulligan, state.players[0].mulliganUsed, introActive, Boolean(onMulligan)]);
  // First player: a coin toss once the opening (intro / mulligan) is out of the way.
  const mulliganOpen=Boolean(onMulligan)&&canMulligan(state,state.players[0].id);
  React.useEffect(()=>{
    if(introActive||mulliganOpen||mulliganExit||state.status!=='IN_PROGRESS'||state.turn!==1||!state.activePlayerId)return;
    spawnCoinToss(state.gameId,state.activePlayerId===state.players[0].id,sound=>audioManager.playImpactOverlay(import.meta.env.BASE_URL+(sound==='flip'?'sfx/coin-flip.wav':'sfx/board-knock.wav'),sound==='flip'?40:46,4));
  },[state.gameId,state.turn,state.activePlayerId,state.status,introActive,mulliganOpen,Boolean(mulliganExit)]);
  // Low health: the screen edges throb red with a quiet heartbeat.
  const inDanger=state.status==='IN_PROGRESS'&&state.players[0].health>0&&state.players[0].health<=5;
  React.useEffect(()=>{
    if(!inDanger)return;
    return startDangerPulse(()=>audioManager.playImpactOverlay(import.meta.env.BASE_URL+'sfx/heartbeat.wav',22,1));
  },[inDanger]);
  const [mulliganSelection, setMulliganSelection] = React.useState<string[]>([]);
  mulliganSelectionRef.current = mulliganSelection;
  const [coachStage, setCoachStage] = React.useState(0);
  const [coachDismissed, setCoachDismissed] = React.useState(() => {
    try { return localStorage.getItem("ko-match-coach-v1") === "done"; } catch { return false; }
  });
  const [surrenderConfirming, setSurrenderConfirming] = React.useState(false);
  const [localReason,setLocalReason]=React.useState<{id:string;message:string}|null>(null);
  const [combatPreferences,setCombatPreferences]=React.useState(readCombatPreferences);
  const eventCaption=useBattleEventCaption(state,combatPreferences.visualEventCaptions);
  React.useEffect(()=>{const changed=()=>setCombatPreferences(readCombatPreferences());window.addEventListener("ko-combat-preferences",changed);return()=>window.removeEventListener("ko-combat-preferences",changed);},[]);
  React.useEffect(()=>{setLocalReason(null);},[state.gameId,state.turn]);
  React.useEffect(()=>{if(!localReason)return;const t=setTimeout(()=>setLocalReason(null),4000);return()=>clearTimeout(t);},[localReason]);
  const explainAt=(id:string,message:string)=>{const node=id===state.players[0].id?playerChampionRef.current:id===state.players[1].id?championRef.current:handCardRefs.current.get(id)??boardCardRefs.current.get(id);setAttackHint(node?null:message);setLocalReason({id,message});};
  const [attackHint, setAttackHint] = React.useState<string | null>(null);
  React.useEffect(()=>{if(!attackHint)return;const timer=setTimeout(()=>setAttackHint(null),4000);return()=>clearTimeout(timer);},[attackHint]);
  React.useEffect(()=>{setAttackHint(null);},[state.gameId,state.turn]);
  const [confirmEndTurn, setConfirmEndTurn] = React.useState(false);
  const [hapticsEnabled, setHapticsEnabled] = React.useState(() => {
    try { return window.localStorage.getItem('ko-match-haptics') !== 'off'; } catch { return true; }
  });
  React.useEffect(() => { setConfirmEndTurn(false); }, [state.turn, state.activePlayerId]);
  React.useEffect(() => {
    const cancel = () => {
      if (tutorialStep !== null) setTutorialStep(null);
      else if (openGraveyardPlayerId) setOpenGraveyardPlayerId(null);
      else if (settingsOpen) { setSettingsOpen(false); setSurrenderConfirming(false); }
      else if (state.targetingState?.active) {if((!(state.targetingState?.catalogChoice || state.targetingState?.championChoice) && !((isVariableTargetSelection(state.targetingState))) && !hasPendingProgram(state) && (!hasPendingFinisherCast(state) || state.targetingState?.cancelable))&&!state.targetingState.finisherChoice&&!state.targetingState.handAddition&&!state.targetingState.championRewardReplacement&&(!hasCommittedFusion(state.targetingState)||state.targetingState.cancelable))onCancelEffectTargeting();}
      else if (selectedCardId) onSelectCard(selectedCardId);
      else if (selectedAttackerId) onSelectAttacker(selectedAttackerId);
    };
    const settings = () => { setSettingsOpen((open) => !open); setSurrenderConfirming(false); };
    // PC: ESC는 고른 것·겨누기를 먼저 취소하고, 취소할 게 없으면 메뉴(설정·항복)를 연다 (PC 게임 관례)
    const nothingToCancel = () => tutorialStep === null && !openGraveyardPlayerId && !settingsOpen && !state.targetingState?.active && !selectedCardId && !selectedAttackerId;
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented&&!(e.target as Element)?.closest?.('[role=dialog]')){if(nothingToCancel()&&state.status!=='FINISHED')settings();else cancel();}};
    window.addEventListener('keydown',key);
    window.addEventListener('ko-gamepad-cancel', cancel);
    window.addEventListener('ko-gamepad-settings', settings);
    return () => {
      window.removeEventListener('keydown',key);
      window.removeEventListener('ko-gamepad-cancel', cancel);
      window.removeEventListener('ko-gamepad-settings', settings);
    };
  }, [tutorialStep, openGraveyardPlayerId, settingsOpen, state.targetingState?.active, selectedCardId, selectedAttackerId,
    onCancelEffectTargeting, onSelectCard, onSelectAttacker]);
  React.useEffect(() => {
    if (!guidedTutorial || coachDismissed) return;
    if (coachStage === 0 && state.events.some((event) => event.type === 'CARD_PLAYED' && event.playerId === state.players[0]?.id)) setCoachStage(1);
    if (coachStage === 1 && state.events.some((event) => event.type === 'ATTACK_DECLARED' && event.playerId === state.players[0]?.id)) setCoachStage(2);
    if (coachStage === 2 && state.events.some((event) => event.type === 'TURN_ENDED' && event.playerId === state.players[0]?.id)) setCoachStage(3);
    if (coachStage === 3 && state.events.some((event) => event.type === 'CHAMPION_QUEST_PROGRESS' && event.playerId === state.players[0]?.id)) setCoachStage(4);
  }, [state.events, state.players, guidedTutorial, coachDismissed, coachStage]);
  const handCardRefs = React.useRef(new Map<string, HTMLDivElement>());
  useHandMotion(handCardRefs, `${state.gameId}:${handSort}:${state.players[0]?.hand.map(card=>card.instanceId+':'+card.currentCost).join(':') ?? ''}`);
  const motion = useBattleMotion();
  const playerHandRef = React.useRef<HTMLDivElement | null>(null);
  // Hearthstone mobile: the first tap on the hand lifts it up big and readable; the next tap picks a card.
  const [handZoom, setHandZoom] = React.useState(false);
  React.useEffect(() => { setHandZoom(false); }, [selectedCardId, state.turn]);
  React.useEffect(() => {
    if (!handZoom) return;
    const away = (event: PointerEvent) => { if (!playerHandRef.current?.contains(event.target as Node)) setHandZoom(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [handZoom]);
  const playerDeckRef = React.useRef<HTMLDivElement | null>(null);
  const opponentDeckRef = React.useRef<HTMLDivElement | null>(null);
  const boardSlotRefs = React.useRef(new Map<number, HTMLDivElement>());
  const opponentBoardSlotRefs = React.useRef(new Map<number, HTMLDivElement>());
  const boardCardRefs = React.useRef(new Map<string, HTMLDivElement>());
  // 휴대폰 배치(999px 이하)에서는 챔피언 대사를 떠 있는 말풍선으로, PC는 기존 대사 줄 그대로.
  const [compactSpeech,setCompactSpeech]=React.useState(()=>typeof window!=='undefined'&&!!window.matchMedia?.('(max-width: 999px)').matches);
  React.useEffect(()=>{const query=window.matchMedia?.('(max-width: 999px)');if(!query)return;const update=()=>setCompactSpeech(query.matches);update();query.addEventListener?.('change',update);return()=>query.removeEventListener?.('change',update);},[]);
  const opponentHandRef = React.useRef<HTMLDivElement | null>(null);
  const championRef = React.useRef<HTMLDivElement | null>(null);
  const playerChampionRef = React.useRef<HTMLDivElement | null>(null);

  const spellDropTargetRef=React.useRef<{cardId:string;targetId:string;gameId:string;turn:number;createdAt:number}|null>(null);
  const [generatedPlayAnimations, setGeneratedPlayAnimations] = React.useState<CardPlayAnimationState[]>([]);
  // 연출이 끝난 카드는 목록에서 뺀다(같은 카드를 손으로 되돌려 다시 낼 때 날아가는 동안 미리 보이지 않게)
  React.useEffect(()=>{
    const flying=new Set([...(playAnimation?[playAnimation.card.instanceId]:[]),...generatedPlayAnimations.map(a=>a.card.instanceId)]);
    setLandedPlayIds(current=>{if(![...current].some(id=>!flying.has(id)))return current;return new Set([...current].filter(id=>flying.has(id)));});
  },[playAnimation,generatedPlayAnimations]);
  const [cardLeaveAnimations, setCardLeaveAnimations] = React.useState<CardLeaveAnimationState[]>([]);
  const lateCuesUntilRef=React.useRef(0);
  const [lateCuesTick,setLateCuesTick]=React.useState(0);
  const [burntSpells,setBurntSpells]=React.useState<ReadonlySet<CardPlayAnimationState>>(()=>new Set());
  const [readableSpells,setReadableSpells]=React.useState<Set<CardPlayAnimationState>>(()=>new Set());
  // 2026-12-18: 고유 연출 카드가 효과로 다른 카드를 소환하면(레인보우 라이더 → 덱의 히어로) 그 카드는 '쾅' 뒤에 날아온다.
  // 2026-12-20: 피니셔 주문이 소환하는 카드(전설의 드래곤 → 본모습, 프로젝트 P → 폭주)도 주문 카드 위로 먼저 튀어나오지 않게,
  // 주문 카드가 터지고 화면 가득 피니셔 연출이 시작된 뒤에 날아온다.
  // (실험실·상대 차례처럼 주문 카드 자체도 '효과로 나온 연출' 목록으로 오는 경우: 그 피니셔 카드만 먼저 보여 준다)
  const finisherGeneratedPlay = generatedPlayAnimations.find(a => a.kind === 'TECHNIQUE' && hasFinisherSignature(a.card.definitionId)) ?? null;
  const finisherRunning = React.useSyncExternalStore(subscribeSignatureHold, finisherActive, () => false);
  // 2026-12-23: 피니셔가 '파괴하고 소환'하면(파괴의 강림·대폭주) 쾅 → 부서짐 → 새 카드 등장 순서로. 부서지는 0.7초 뒤에 소환 카드를 띄운다.
  const [finisherAftermath, setFinisherAftermath] = React.useState(false);
  const finisherVictims = finisherAftermath && cardLeaveAnimations.length > 0;
  React.useEffect(() => {
    if (finisherRunning) { setFinisherAftermath(true); return; }
    const timer = window.setTimeout(() => setFinisherAftermath(false), 700);
    return () => window.clearTimeout(timer);
  }, [finisherRunning]);
  // 피니셔에 쓰러진 카드는 뒤이어 소환될 카드를 기다리지 않는다(소환이 다 끝날 때까지 유지)
  const finisherReleaseRef = React.useRef(false);
  if (finisherRunning) finisherReleaseRef.current = true;
  else if (!generatedPlayAnimations.length && !cardLeaveAnimations.length) finisherReleaseRef.current = false;
  const signatureSummonHold = Boolean(finisherRunning || finisherVictims || finisherGeneratedPlay || (playAnimation && !playAnimation.batchId && (
    (playAnimation.kind === 'WRESTLER' && hasSignature(playAnimation.card.definitionId)) ||
    (playAnimation.kind === 'TECHNIQUE' && hasFinisherSignature(playAnimation.card.definitionId)))));
  const activeGeneratedPlays = React.useMemo(() => finisherGeneratedPlay ? [finisherGeneratedPlay] : signatureSummonHold ? [] : [...generatedPlayAnimations.filter(a=>readableSpells.has(a)),...generatedPlayBatch(generatedPlayAnimations.filter(a=>!readableSpells.has(a)))], [generatedPlayAnimations,readableSpells,signatureSummonHold,finisherGeneratedPlay]);
  const playBlocksInput=!!playAnimation&&!readableSpells.has(playAnimation);
  // 주문 카드가 판을 가리고 있는 동안에는 효과(숫자·파괴)를 미뤘다가 카드가 타서 사라지는 순간 보여 준다. 입력 잠금은 예전 그대로.
  const spellCovers=!prefersReducedMotion()&&[playAnimation,...activeGeneratedPlays].some(a=>a?.kind==='TECHNIQUE'&&!burntSpells.has(a)&&!isFinisherSpell(a.card,getCardDefinition(a.card.definitionId)));
  const noteBurnt=React.useCallback((a:CardPlayAnimationState)=>setBurntSpells(current=>new Set([...[...current].slice(-6),a])),[]);
  const generatedBlocksInput=generatedPlayAnimations.some(a=>!readableSpells.has(a));
  React.useEffect(()=>setReadableSpells(current=>{const valid=new Set([...generatedPlayAnimations,...playAnimation?[playAnimation]:[]]);const next=new Set([...current].filter(a=>valid.has(a)));return next.size===current.size?current:next;}),[playAnimation,generatedPlayAnimations]);
  const opponentAttackPresentationRef = React.useRef(onOpponentAttackPresentation);
  opponentAttackPresentationRef.current = onOpponentAttackPresentation;
  const selfPlayPresentationRef = React.useRef(onSelfPlayPresentation);
  selfPlayPresentationRef.current = onSelfPlayPresentation;
  React.useEffect(()=>{
    const head=wrestlerSpeech[0];
    const combatAction=attackAnimation || playAnimation?.kind==='TECHNIQUE' || generatedPlayAnimations[0]?.kind==='TECHNIQUE';
    if(combatAction && head?.ready && head.phase==='ENTER_FIELD' && getCardDefinition(head.definitionId)?.rarity==='LEGENDARY')setWrestlerSpeech(lines=>lines.filter(line=>line.id!==head.id));
  },[attackAnimation,playAnimation?.kind,generatedPlayAnimations[0]?.kind,wrestlerSpeech[0]?.id,wrestlerSpeech[0]?.ready,getCardDefinition]);
  const [destroyBursts, setDestroyBursts] = React.useState<Array<{ id: string; left: number; top: number; width: number; height: number }>>([]);
  React.useEffect(() => {
    if (!destroyBursts.length) return;
    const timer = window.setTimeout(() => setDestroyBursts([]), 560);
    return () => window.clearTimeout(timer);
  }, [destroyBursts]);
  const [drawFlights, setDrawFlights] = React.useState<Array<{ id: string; wait: number; cardId?: string; owner?: string; width: number; fromX: number; fromY: number; toX: number; toY: number; opponent: boolean }>>([]);
  React.useEffect(() => {
    if (!drawFlights.length) return;
    const timer = window.setTimeout(() => setDrawFlights([]), 720 + Math.min(5, drawFlights.length) * 110 + Math.max(...drawFlights.map(f => f.wait)));
    return () => window.clearTimeout(timer);
  }, [drawFlights]);
  const [presentationQueue, setPresentationQueue] = React.useState<PresentationCue[]>([]);
  // 고유 능력 컷인·피니셔 스플래시: 나오는 동안 다른 효과 표시는 잠깐 기다린다
  const [cutin, setCutin] = React.useState<CutinRequest | null>(null);
  React.useEffect(() => { setSignatureCutinActive(Boolean(cutin)); }, [cutin]);
  useCutinPreload(state);
  // 개발 서버 전용: 화면 확인용으로 컷인을 직접 띄우는 스위치 (배포판에는 없음)
  React.useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __koCutin?: (kind: 'ABILITY' | 'FINISHER', who?: 'me' | 'opp') => void };
    w.__koCutin = (kind, who = 'me') => {
      const pl = state.players[who === 'me' ? 0 : 1];
      const fid = (pl?.champion as unknown as { quest?: { finisher?: { cardDefinitionId?: string } } } | undefined)?.quest?.finisher?.cardDefinitionId;
      if (pl) setCutin({ id: `dev:${Date.now()}`, kind, playerId: pl.id, definitionId: fid });
    };
    return () => { delete w.__koCutin; };
  }, [state.players]);
  // Poking bare board: a little thud and puff of dust (only when nothing is selected).
  const idleBoardRef=React.useRef(true);
  idleBoardRef.current=!selectedCardId&&!selectedAttackerId&&!state.targetingState?.active;
  React.useEffect(()=>{
    const stage=document.querySelector<HTMLElement>('.ko-game-stage');
    if(!stage)return;
    return installBoardTaps(stage,()=>{if(!idleBoardRef.current)return false;audioManager.playImpactOverlay(import.meta.env.BASE_URL+'sfx/board-knock.wav',30,1);return true;});
  },[]);
  // 12. 테이블 조명이 마우스를 살짝 따라온다
  React.useEffect(()=>installCursorLight(document.querySelector<HTMLElement>('.ko-game-stage')),[]);
  // 관중: 첫 피해, 턴 시작 조명, 위기 응원, 레전드 등장, 승부 결정

  const lowSeenRef=React.useRef(new Set<string>());
  React.useEffect(()=>{
    if(state.status!=='IN_PROGRESS')return;
    for(const player of state.players){
      const hp=getPlayerSurvivalHealth(state,player.id),key=state.gameId+player.id;
      if(hp>0&&hp<=5&&!lowSeenRef.current.has(key)){
        lowSeenRef.current.add(key);
        const name=player.id===me.id?(playerChampionName||me.champion?.name):(opponentChampionName||opp.champion?.name);
        audience({type:'chant'});shout('low');
        audience({type:'caption',text:`${name??'챔피언'}, 위기에 몰려요!`,tone:'danger'});
      }
    }
  },[state]);
  const legendSeenRef=React.useRef(new Set<string>());
  React.useEffect(()=>{
    for(const player of state.players)for(const card of player.board){
      if(!card)continue;const key=state.gameId+card.instanceId;if(legendSeenRef.current.has(key))continue;legendSeenRef.current.add(key);
      const def=getCardDefinition(card.definitionId);
      if(state.turn>0&&(def?.rarity==='LEGENDARY'||def?.rarity==='CHAMPION')&&state.status==='IN_PROGRESS'){
        audience({type:'caption',text:`${def.name} 등장!`,tone:'hype'});audience({type:'mood',mood:'excited'});audience({type:'hype',amount:2});shout('legend');
      }
    }
  },[state]);
  React.useEffect(()=>{
    if(state.status!=='FINISHED')return;
    const winner=state.winnerId===me.id?(playerChampionName||me.champion?.name):(opponentChampionName||opp.champion?.name);
    audience({type:'caption',text:`경기 종료! ${winner??'챔피언'} 승리!`,tone:'hype'});audience({type:'hype',amount:6});
    if(hapticsEnabled) window.setTimeout(()=>haptic(state.winnerId===me.id?'victory':'defeat'),900);
  },[state.status,state.gameId]);
  // 10. 피니셔 준비가 오르면 빛 알갱이가 게이지로 빨려 들어간다
  const questProgressRef=React.useRef<Record<string,number>>({});
  React.useEffect(()=>{
    const seen=questProgressRef.current;
    for(const player of state.players){
      if(!player.champion?.quest)continue;
      const now=championPreparationProgress(player.champion).current,before=seen[state.gameId+player.id];
      seen[state.gameId+player.id]=now;
      if(before!==undefined&&now>before){
        const meter=document.querySelector(`[data-quest-meter="${player.id}"]`);
        spawnGaugeAbsorb(meter);
      }
    }
  },[state]);
  // 태그 이름·태그별 기본 무기를 받아 둔다
  useTagLabels();
  // 반격 데미지 숫자는 비어 있는 칸이 아니라 '지금 상대 앞에 가 있는' 공격 카드 위에 띄운다
  const counterSpots = React.useRef(new Map<string, { dx: number; dy: number }>());
  const placedCue = (cue: (typeof presentationQueue)[number]) => {
    if (cue.combat && attackAnimation && cue.cardInstanceId === attackAnimation.attacker.instanceId && !counterSpots.current.has(cue.id)) {
      const motionKind = strikeMotionOf(strikeKindOf(getCardDefinition(attackAnimation.attacker.definitionId)));
      const c = motionKind === 'shoot' || motionKind === 'cast' ? { dx: 0, dy: 0 } : combatContact(attackAnimation.geometry.source, attackAnimation.geometry.target);
      counterSpots.current.set(cue.id, { dx: c.dx * .92, dy: c.dy * .92 });
      if (counterSpots.current.size > 12) counterSpots.current.delete(counterSpots.current.keys().next().value!);
    }
    const spot = counterSpots.current.get(cue.id);
    return spot ? { ...cue, front: true, glide: { dx: -spot.dx, dy: -spot.dy }, left: cue.left + spot.dx, top: cue.top + spot.dy } : cue;
  };
  // 묶음과 묶음 사이 0.25초 쉬는 동안엔 아무것도 재생하지 않는다 (대표 결정 E-1)
  const [cueResting, setCueResting] = React.useState(false);
  // 공격이 맞는 순간엔 그 공격 피해(와 앞에 밀린 연출)를 기다리지 않고 바로 재생
  const impactGroup = attackAnimation && attackImpactTriggered ? presentationQueue.find(cue => cue.combat)?.group : undefined;
  const presentationBatchNow = React.useMemo(() => impactGroup ? presentationBatchThrough(presentationQueue, impactGroup) : presentationBatch(presentationQueue), [presentationQueue, impactGroup]);
  // 2026-12-18 레전더리 고유 연출이 효과 부분을 트는 동안(착지 뒤 결과가 온 경우)엔 숫자·파괴 연출을 '쾅'까지 기다린다.
  const signatureHold = React.useSyncExternalStore(subscribeSignatureHold, signatureHoldActive, () => false);
  // 레전더리 고유 연출의 '쾅' 전에는 효과로 바뀐 공격력·체력 숫자를 바뀌기 전 값으로 보여 준다(값이 바뀌면 다시 그림)
  React.useSyncExternalStore(subscribeSignatureHold, signatureStatVersion, () => 0);
  // 고유 연출 카드가 손·필드에 보이면 그 이펙트 그림을 미리 받아 둔다.
  const signatureDefs = state.players.flatMap((p) => [...p.hand, ...p.board]).map((c) => c?.definitionId).filter(Boolean).join('|');
  React.useEffect(() => {
    let legend = false;
    for (const id of new Set(signatureDefs.split('|'))) { preloadSignature(id); preloadStrike(id); const r = getCardDefinition(id)?.rarity; legend ||= r === 'LEGENDARY' || r === 'CHAMPION'; }
    if (legend) preloadLegendSounds();
  }, [signatureDefs]);
  // 효과 데미지도 그 카드의 무기로 보이게: 어떤 카드가 준 효과인지 카드 번호로 찾을 수 있게 적어 둔다
  React.useEffect(() => { for (const p of state.players) for (const c of [...p.hand, ...p.board]) if (c) noteStriker(c.instanceId, c.definitionId); }, [state.players]);
  // 타격·고유 연출용 그래픽 준비(쉬는 시간에 조금씩)
  React.useEffect(() => { warmGpu(); }, []);
  const activePresentationCues = React.useMemo(() => (cueResting || cutin || signatureHold) && !impactGroup ? [] as typeof presentationBatchNow : presentationBatchNow, [cueResting, cutin, signatureHold, impactGroup, presentationBatchNow]);
  const presentationQueueRef = React.useRef(presentationQueue);
  presentationQueueRef.current = presentationQueue;
  const activeBatchIdsRef = React.useRef<string[]>([]);
  activeBatchIdsRef.current = activePresentationCues.map(cue => cue.id);
  const cueRestTimerRef = React.useRef<number | null>(null);
  React.useEffect(() => () => { if (cueRestTimerRef.current !== null) window.clearTimeout(cueRestTimerRef.current); }, []);
  const [pendingEffectFinisher, setPendingEffectFinisher] = React.useState(false);
  const [effectFinisher, setEffectFinisher] = React.useState(false);
  const effectFinisherTimerRef = React.useRef<number | null>(null);
  const [koSpeech, setKoSpeech] = React.useState<{ gameId: string; lines: KoChampionLine[]; voiceMs: number } | null>(null);
  React.useEffect(() => setKoSpeech(null), [state.gameId]);
  const koSpeechActive = koSpeech?.gameId === state.gameId;
  const [defeatPhase,setDefeatPhase]=React.useState<'NONE'|'WAITING'|'FREEZE'|'PLAYING'|'DONE'>('NONE');
  const previousMatch=React.useRef({id:state.gameId,status:state.status});
  React.useEffect(()=>{
    const previous=previousMatch.current;previousMatch.current={id:state.gameId,status:state.status};
    if(state.status!=='FINISHED'||previous.id!==state.gameId){setDefeatPhase('NONE');return;}
    if(previous.status!=='FINISHED'&&state.players.some(p=>p.id===state.loserId&&p.health<=0))setDefeatPhase('WAITING');
  },[state.gameId,state.status,state.loserId]);
  React.useEffect(()=>{
    if(defeatPhase==='WAITING'&&!cutin&&!playAnimation&&!attackAnimation&&!generatedPlayAnimations.length&&!cardLeaveAnimations.length&&!presentationQueue.length&&!pendingEffectFinisher&&!effectFinisher)setDefeatPhase('FREEZE');
  },[defeatPhase,cutin,playAnimation,attackAnimation,generatedPlayAnimations.length,cardLeaveAnimations.length,presentationQueue.length,pendingEffectFinisher,effectFinisher]);

  // Final blow (Hearthstone-style): the lethal hit plays in slow motion while the camera leans in on the
  // beaten champion and the rest of the board stops; the zoom holds through the shatter.
  const shellRef=React.useRef<HTMLDivElement>(null);
  const [finalLens,setFinalLens]=React.useState<{x:number;y:number;strike:boolean}|null>(null);
  useBattleAtmosphere(state, blackGold);
  const handSpringRef=React.useRef<HTMLDivElement>(null);
  const handSignature=state.players[0]?.hand.map(card=>card.instanceId).join(',')??'';
  React.useLayoutEffect(()=>{springHandReflow(handSpringRef.current);},[handSignature,handSort]);
  React.useEffect(()=>{
    const a=attackAnimation;if(!a||a.damage<=0)return;
    const def=getCardDefinition(a.attacker.definitionId);
    const owner=a.attackerPlayerId??state.players.find(p=>[...p.board,...p.graveyard].some(c=>c?.instanceId===a.attacker.instanceId))?.id;
    const target=a.targetKind==='CHAMPION'?(state.players.find(p=>p.id===a.targetPlayerId)?.champion?.name??'챔피언'):(a.target?getCardDefinition(a.target.definitionId)?.name??'카드':'카드');
    noteHit(state.gameId,{damage:a.damage,attacker:def?.name??'카드',art:cosmeticImage(owner?cosmetics[owner]:undefined,'CARD_SKIN',a.attacker.definitionId,'art',def?.imageUrl),target,finisher:Boolean(a.finishingBlow)});
  },[attackAnimation?.soundKey]);
  // 공격 대사: 공격을 시작하는 순간 카드 위 작은 말풍선 + 목소리. 게임 진행은 기다리지 않는다.
  const [attackSpeech,setAttackSpeech]=React.useState<WrestlerSpeech|null>(null);
  React.useEffect(()=>{
    const a=attackAnimation,def=a&&getCardDefinition(a.attacker.definitionId),text=def?.attackLine?.trim();
    if(!a||!def||!text)return;
    const playerId=a.attackerPlayerId??state.players.find(p=>[...p.board,...p.graveyard].some(c=>c?.instanceId===a.attacker.instanceId))?.id??state.activePlayerId??me.id;
    const ms=speakAttack(def.id,a.attacker.instanceId),id='attack-line:'+a.soundKey;
    setAttackSpeech({id,text:correctCopySpelling(text),speaker:def.name,playerId,instanceId:a.attacker.instanceId,definitionId:def.id,phase:'ATTACK',ready:true});
    window.setTimeout(()=>setAttackSpeech(line=>line?.id===id?null:line),Math.max(1500,ms+350));
  },[attackAnimation?.soundKey]);
  const lethalStrike=Boolean(attackAnimation&&attackAnimation.targetKind==='CHAMPION'&&state.status==='FINISHED'&&attackAnimation.damage>0&&(attackAnimation.targetPlayerId===undefined||attackAnimation.targetPlayerId===state.loserId));
  const aimFinalCamera=React.useCallback((x:number,y:number,strike:boolean)=>{
    const shell=shellRef.current;
    if(shell){const b=shell.getBoundingClientRect();shell.style.setProperty('--fb-x',`${x-b.left}px`);shell.style.setProperty('--fb-y',`${y-b.top}px`);}
    document.documentElement.style.setProperty('--fbv-x',`${x}px`);document.documentElement.style.setProperty('--fbv-y',`${y}px`);
    setFinalLens({x,y,strike});
  },[]);
  React.useLayoutEffect(()=>{
    if(!lethalStrike||!attackAnimation)return;
    const t=attackAnimation.geometry.target;aimFinalCamera(t.left+t.width/2,t.top+t.height/2,true);
    document.documentElement.dataset.finalStrike='';
    return()=>{delete document.documentElement.dataset.finalStrike;};
  },[lethalStrike,attackAnimation?.soundKey]);
  React.useEffect(()=>{
    if(defeatPhase!=='FREEZE')return;
    if(!finalLens){const anchor=(state.loserId===me.id?playerChampionRef:championRef).current;
      if(anchor){const a=anchor.getBoundingClientRect();aimFinalCamera(a.left+a.width/2,a.top+a.height/2,false);}}
    const t=window.setTimeout(()=>setDefeatPhase('PLAYING'),finalLens?.strike?450:1100);
    return()=>window.clearTimeout(t);
  },[defeatPhase]);
  React.useEffect(()=>{if(defeatPhase==='NONE'&&!lethalStrike)setFinalLens(null);if(defeatPhase==='DONE'){const t=window.setTimeout(()=>setFinalLens(null),700);return()=>window.clearTimeout(t);}return undefined;},[defeatPhase,lethalStrike]);
  const finalCamera=lethalStrike?'strike':finalLens&&(defeatPhase==='WAITING'||defeatPhase==='FREEZE')?'freeze':finalLens&&defeatPhase==='PLAYING'?'burst':undefined;

  const processedEventCountRef = React.useRef<number | null>(null);
  React.useEffect(()=>{championCaptions.clear();setWrestlerSpeech([]);setCutin(null);setLandedPlayIds(new Set());processedEventCountRef.current=null;},[state.gameId]);
  React.useEffect(()=>{
    if(state.status==='FINISHED'){setWrestlerSpeech([]);return;}
    if(wrestlerSpeech[0]&&!wrestlerSpeech[0].ready&&!playAnimation&&!generatedPlayAnimations.length)markSpeechLanding(wrestlerSpeech[0].instanceId);
  },[state.status,wrestlerSpeech[0]?.id,wrestlerSpeech[0]?.ready,playAnimation,generatedPlayAnimations.length,markSpeechLanding]);

  const processedEventKeysRef = React.useRef(new Set<string>());
  const presentedQuestCompletionsRef = React.useRef(new Set<string>());
  const questPresentationAllowed = canPresentBattleQuest(state);
  const championCaptions = useChampionCaptions(state,questPresentationAllowed);
  useChampionVoices(state,championCaptions.lines);
  React.useEffect(() => {
    if (!questPresentationAllowed) setPresentationQueue(current => current.filter(cue => !['QUEST_COMPLETE', 'QUEST_PROGRESS'].includes(cue.kind)));
  }, [questPresentationAllowed]);
  const lastCardPositionsRef = React.useRef(new Map<string, { left: number; top: number; width: number; height: number }>());
  /** 이펙트 묶음 2: 직전 상태의 카드(어느 구역·누구 것인지 포함) */
  const previousZoneCardsRef = React.useRef<Map<string, ZoneCard> | null>(null);
  const lastHandPositionsRef = React.useRef(new Map<string, DOMRect>());
  React.useEffect(()=>{lastHandPositionsRef.current.clear();},[state.gameId]);
  const previousCardStatsRef = React.useRef(new Map<string, { attack: number; health: number; maxHealth:number }>());
  const previousCardsRef = React.useRef(new Map<string, CardInstance>());
  const observerRetiresRef=React.useRef({gameId:state.gameId,groups:new Map<string,Set<string>>()});
  const handlePresentationQueueComplete = React.useCallback((id: string) => {
    const ended=presentationQueueRef.current.find(c=>c.id===id),live=audienceStateRef.current;
    if(ended&&!ended.quiet&&live.status!=='FINISHED'){
      if(observerRetiresRef.current.gameId!==live.gameId)observerRetiresRef.current={gameId:live.gameId,groups:new Map()};
      if(['RETIRE','DESTROY'].includes(ended.kind)&&ended.group&&ended.cardInstanceId){const groups=observerRetiresRef.current.groups,cards=groups.get(ended.group)??new Set<string>();cards.add(ended.cardInstanceId);groups.set(ended.group,cards);if(groups.size>128)groups.delete(groups.keys().next().value!);if(cards.size>=2)notifyObserver({gameId:live.gameId,key:ended.id,group:ended.group,kind:'startled',major:true});}
      const k=ended.kind,champion=live.players.find(p=>p.id===ended.playerId||p.champion?.id===ended.championId),survivalHealth=champion?getPlayerSurvivalHealth(live,champion.id):0;
      const kind=k==='QUEST_COMPLETE'?'impressed':k==='DAMAGE'&&(ended.value??0)>=6?'startled':k==='DAMAGE'&&!ended.cardInstanceId&&survivalHealth===1?'relieved':k==='HEAL'&&!ended.cardInstanceId&&(ended.value??0)>=6&&survivalHealth>5?'relieved':k==='TRANSFORM'?'intrigued':k==='BLOCK'||k==='DODGE'?'skeptical':null;
      if(kind)notifyObserver({gameId:live.gameId,key:ended.id,group:ended.group,kind,major:['impressed','startled','relieved'].includes(kind)});
    }
    const next = presentationQueueRef.current.filter(cue => cue.id !== id);
    const batchLeft = activeBatchIdsRef.current.filter(other => other !== id);
    // 지금 묶음의 마지막 연출이 끝났고 기다리는 게 있으면 잠깐 숨 고르기
    if (next.length && !next.some(cue => batchLeft.includes(cue.id))) {
      setCueResting(true);
      if (cueRestTimerRef.current !== null) window.clearTimeout(cueRestTimerRef.current);
      cueRestTimerRef.current = window.setTimeout(() => { cueRestTimerRef.current = null; setCueResting(false); }, presentationGap(next.length));
    }
    setPresentationQueue((current) => current.filter(cue => cue.id !== id));
  }, []);
  const startedDamageCueRef=React.useRef('');
  const handlePresentationCueStart=React.useCallback((cue:PresentationCue)=>{
    const target=cue.cardInstanceId ? boardCardRefs.current.get(cue.cardInstanceId) ?? handCardRefs.current.get(cue.cardInstanceId) : (cue.playerId===state.players[0]?.id || cue.championId===state.players[0]?.champion?.id) ? playerChampionRef.current : championRef.current;
    const spriteTarget=Boolean(target?.querySelector('.ko-sprite-visual'));
    if(cue.kind==='EFFECT'){if(!spriteTarget)motion.react(target,'EFFECT');return;}
    if(['BUFF','DEBUFF','MAX_HEALTH','HEAL'].includes(cue.kind)){
      const stat=cue.stat==='attack'?'attack':cue.stat==='cost'?'cost':'health';
      const numeric=target?.querySelector<HTMLElement>(`[data-card-stat="${stat}"]`);
      if(numeric)motion.react(numeric,'EFFECT');
    }
    // 관중: 상대가 내 카드를 침묵·파괴하면 야유 (이 함수는 오래 유지되므로 최신 상태를 ref로 읽는다)
    const live=audienceStateRef.current,liveMe=live.players[0],liveOpp=live.players[1];
    if((cue.kind==='SILENCE'||cue.kind==='DESTROY')&&cue.cardInstanceId&&live.activePlayerId===liveOpp.id){
      const mine=[...liveMe.board,...liveMe.graveyard,...liveMe.removedFromGame,...liveMe.hand].some(c=>c?.instanceId===cue.cardInstanceId);
      if(mine){audience({type:'boo'});shout('boo');}
    }
    if(cue.kind==='QUEST_COMPLETE'){
      const who=cue.playerId===liveMe.id?(audienceNamesRef.current.me||liveMe.champion?.name):(audienceNamesRef.current.opp||liveOpp.champion?.name);
      audience({type:'caption',text:`${who??'챔피언'}, 피니셔 준비 완료!`,tone:'hype'});audience({type:'mood',mood:'excited'});audience({type:'hype',amount:3});
    }
    if(cue.kind==='DAMAGE'&&(cue.value??0)>0&&cue.cardInstanceId){
      const id=cue.cardInstanceId,definitionId=(currentCards(live).get(id)??previousCardsRef.current.get(id))?.definitionId;
      if(definitionId)playHitVoice({instanceId:id,definitionId,falling:wrestlerSpeechRef.current.some(line=>line.instanceId===id&&line.phase!=='ENTER_FIELD')},cue.left);
    }
    if(cue.kind==='DAMAGE'&&(cue.value??0)>0){
      if(!firstBloodRef.current.has(live.gameId)){firstBloodRef.current.add(live.gameId);audience({type:'caption',text:'선제공격! 경기가 달아올라요',tone:'info'});}
      if((cue.value??0)>=6){
        const name=cue.cardInstanceId?getCardDefinition(currentCards(live).get(cue.cardInstanceId)?.definitionId??'')?.name:(cue.playerId===liveMe.id?(audienceNamesRef.current.me||liveMe.champion?.name):(audienceNamesRef.current.opp||liveOpp.champion?.name));
        audience({type:'caption',text:`${name??'상대'}에게 ${cue.value} 데미지! ${(cue.value??0)>=10?'경기장이 흔들려요!':'강력한 한 방!'}`,tone:'hype'});
      }
    }
    if(cue.kind==='SILENCE'){if(!spriteTarget){motion.react(target?.querySelector<HTMLElement>('img')??target,'SILENCE');motion.react(target?.querySelector<HTMLElement>('[data-card-rules]'),'SILENCE');}return;}
    if(cue.kind==='DAMAGE'&&!cue.combat&&!spriteTarget){
      motion.react(target,'HIT',Math.min(3,(cue.value??1)/3));
      // 타격감 4차: 기술 데미지에 맞은 카드도 순간 번쩍(짧게 멈춘 듯) + 그림만 맞은 방향으로 출렁
      if(!cue.quiet&&(cue.value??0)>0){
        effectHitFlash(target,cue.value??0);
        artRecoil(target,cue.left-(cue.sourceLeft??cue.left),cue.top-(cue.sourceTop??(cue.top+(cue.top<window.innerHeight/2?200:-200))),cue.value??0);
      }
    }
    if(cue.kind!=='DAMAGE'||cue.combat) return;
    const key=`${state.gameId}:${cue.id}`;
    if(startedDamageCueRef.current===key) return;
    startedDamageCueRef.current=key;
    const damage=cue.value??0;
    if(state.status!=='FINISHED'){
      const sound=combatHitSound(damage);
      if(sound) audioManager.playAttack(sound,86);
    }
    if(hapticsEnabled) hitHaptic(damage);
    if(prefersReducedMotion()) return;

  },[state.gameId,state.status,hapticsEnabled,motion.react]);

  React.useEffect(()=>{preloadFx();preloadTurnBands();},[]); // 효과 그림 미리 받기(약 110KB, 한 번)
  // 광역 물결: 같은 출처가 여러 장을 맞히면 가까운 카드부터 차례로(12-09)
  const presentationWave=React.useMemo(()=>waveDelays(activePresentationCues as never),[activePresentationCues]);
  const presentationDeadlineReached=useDeadlineReached(state.presentationDeadlineAt??null,serverOffset);
  // 입력 잠금용: 연출 창 시작 후 잠깐만 기다리고, 그 뒤엔 실제 애니메이션이 있을 때만 막는다.
  const presentationSettled=usePresentationSettled(state.presentationDeadlineAt??null,serverOffset);
  const presentationWindowExpired=presentationDeadlineReached&&state.presentationDeadlineAt!==undefined&&state.status==='IN_PROGRESS';
  React.useEffect(() => {
    onPresentationBusyChange(!presentationWindowExpired && Boolean(
      !presentationSettled || playBlocksInput ||
      attackAnimation ||
      generatedBlocksInput ||
      cardLeaveAnimations.length ||
      presentationBlocksActions(activePresentationCues) ||
      pendingEffectFinisher ||
      effectFinisher || defeatPhase==='WAITING' || defeatPhase==='FREEZE' || defeatPhase==='PLAYING' || koSpeechActive,
    ));
  }, [
    presentationWindowExpired,
    presentationDeadlineReached,
    presentationSettled,
    attackAnimation,
    cardLeaveAnimations.length,
    generatedBlocksInput,
    playBlocksInput,
    onPresentationBusyChange,
    playAnimation,
    activePresentationCues,
    pendingEffectFinisher,
    effectFinisher,
    defeatPhase,
    koSpeechActive,
  ]);

  React.useEffect(() => {
    if (!pendingEffectFinisher || playAnimation || generatedPlayAnimations.length || attackAnimation) return;
    setPendingEffectFinisher(false);
    setEffectFinisher(true);
    audioManager.playAttack(combatHitSound(10, true)!, 92);
    if (effectFinisherTimerRef.current !== null) window.clearTimeout(effectFinisherTimerRef.current);
    effectFinisherTimerRef.current = window.setTimeout(() => {
      setEffectFinisher(false);
      effectFinisherTimerRef.current = null;
    }, prefersReducedMotion() ? 180 : 1050);
  }, [pendingEffectFinisher, playAnimation, generatedPlayAnimations.length, attackAnimation]);

  React.useEffect(() => () => {
    if (effectFinisherTimerRef.current !== null) window.clearTimeout(effectFinisherTimerRef.current);
  }, []);

  React.useLayoutEffect(() => {
    const currentCardStats = new Map<string, { attack: number; health: number; maxHealth:number }>();
    for (const player of state.players) {
      for (const card of [...player.hand, ...player.deck, ...player.graveyard, ...player.removedFromGame, ...player.board]) {
        if (card) currentCardStats.set(card.instanceId, {
          attack: card.currentAttack,
          health: card.currentHealth,
          maxHealth:card.maxHealth,
        });
      }
    }
    const currentCardSnapshot=currentCards(state);
    const eventLogReset = processedEventCountRef.current !== null &&
      state.events.length < processedEventCountRef.current;
    if (processedEventCountRef.current === null || eventLogReset) {
      processedEventCountRef.current = state.events.length;
      processedEventKeysRef.current = new Set(
        state.events.map((event, index) => presentationEventKey(event, index, state.events)),
      );
      previousCardStatsRef.current = currentCardStats;
      previousCardsRef.current = currentCardSnapshot;
      previousZoneCardsRef.current = zoneCards(state);
      if (eventLogReset) {
        championCaptions.clear();setWrestlerSpeech([]);

        setGeneratedPlayAnimations([]);
        setCardLeaveAnimations([]);
        setDestroyBursts([]);
        setDrawFlights([]);
        setPresentationQueue([]);
        setPendingEffectFinisher(false);
        setEffectFinisher(false);
      }
      return;
    }

    // 이벤트는 뒤에 추가만 된다. 이미 처리한 앞부분 전체의 키를 매번 다시 만들면
    // 긴 경기에서 상태가 바뀔 때마다 수천 개의 문자열을 만들게 된다(렉).
    // 처리하지 않은 부분 + 안전 여유 64개만 키를 만들어 확인한다(이미 처리한 키는 그대로 기억).
    const keyWindowStart = Math.max(0, Math.min(processedEventCountRef.current ?? 0, state.events.length) - 64);
    const eventKeys = state.events.slice(keyWindowStart).map((event, offset) =>
      presentationEventKey(event, keyWindowStart + offset, state.events),
    );
    const newEventEntries = state.events.slice(keyWindowStart)
      .map((event, offset) => ({ event, key: eventKeys[offset]! }))
      .filter(({ key }) => !processedEventKeysRef.current.has(key))
      .filter(({ event }) => questPresentationAllowed || (!['CHAMPION_QUEST_COMPLETED', 'CHAMPION_QUEST_PROGRESS'].includes(event.type) && event.reason !== 'CHAMPION_QUEST_REWARD' && !(event.type === 'ENTER_FIELD' && 'entryCause' in event && event.entryCause === 'CHAMPION_DEPLOY')));
    const newEvents = newEventEntries.map(({ event }) => event);
    // 주문과 함께 일어난 일(뽑기·표시)도 주문 카드가 사라진 뒤에 보여 준다
    const cast = newEvents.find(event => event.type === 'CARD_PLAYED' && getCardDefinition((currentCardSnapshot.get(event.cardInstanceId ?? '') ?? previousCardsRef.current.get(event.cardInstanceId ?? ''))?.definitionId ?? '')?.cardType === 'TECHNIQUE');
    const castCard = cast ? currentCardSnapshot.get(cast.cardInstanceId ?? '') ?? previousCardsRef.current.get(cast.cardInstanceId ?? '') : undefined;
    const spellWait = cast && castCard && !prefersReducedMotion() && !isFinisherSpell(castCard, getCardDefinition(castCard.definitionId)) ? spellTiming(cast.playerId === state.players[0]?.id, false, 0).burn : 0;
    const flights = newEventEntries.flatMap(({ event, key }) => {
      if (event.type !== 'CARD_DRAWN' || event.reason==='OVERDRAW' || !event.playerId) return [];
      const opponent = event.playerId !== state.players[0]?.id;
      const from = (opponent ? opponentDeckRef : playerDeckRef).current?.getBoundingClientRect();
      const destination = !opponent && event.cardInstanceId ? handCardRefs.current.get(event.cardInstanceId) ?? playerHandRef.current : opponentHandRef.current;
      const to = destination?.getBoundingClientRect();
      motion.react((opponent ? opponentDeckRef : playerDeckRef).current,"ZONE");
      return [{ id: key, wait: spellWait, cardId: event.cardInstanceId, owner: event.playerId, width: to && !opponent && handCardRefs.current.has(event.cardInstanceId ?? '') ? to.width : 0, fromX: from ? from.left + from.width / 2 : viewportWidth() * .9,
        fromY: from ? from.top + from.height / 2 : viewportHeight() * .45,
        toX: to ? to.left + to.width / 2 : viewportWidth() * .4,
        toY: to ? to.top + to.height / 2 : opponent ? viewportHeight() * .1 : viewportHeight() * .85,
        opponent }];
    });
    if (flights.length) {
      setDrawFlights(current=>[...current,...flights].slice(-12));
      // 날아오는 동안 손패의 진짜 카드는 감춰 두었다가, 도착하는 순간 뒤집히며 앞면을 보인다(예전엔 도착 전에 이미 앞면이 보였다)
      flights.forEach((flight, index) => { if (!flight.opponent && flight.cardId) revealDrawnCard(handCardRefs.current.get(flight.cardId), spellWait + (index % 6) * 110); });
    }
    // 이펙트 묶음 2(2026-12-12): 능력 발동 반짝, 손패에 생긴 카드, 금화, 수배, 버리기, 변신, 업그레이드, 기절·침묵, 카운트다운, 연속 KO, 오버킬, 능력 변경, 항복
    {
      const nextZoneCards = zoneCards(state);
      const beforeZoneCards = previousZoneCardsRef.current ?? nextZoneCards;
      previousZoneCardsRef.current = nextZoneCards;
      const plan = planEventFx(newEvents, beforeZoneCards, nextZoneCards, state.players[0]?.id);
      // 2026-12-18 레전더리 고유 연출: 이 카드가 일으킨 사건을 연출에 맡기고, 효과 반짝임은 연출의 '쾅'에 맞춰 낸다.
      const signatureIds: string[] = [];
      noteSignatureBoard(lastCardPositionsRef.current);
      newEvents.forEach((event, index) => {
        if ((event.type !== 'CARD_PLAYED' && !(event.type === 'ENTER_FIELD' && 'entryCause' in event && event.entryCause === 'SUMMON')) || !event.cardInstanceId) return;
        const definitionId = event.cardDefinitionId ?? currentCardSnapshot.get(event.cardInstanceId)?.definitionId;
        if (!hasSignature(definitionId)) return;
        const next = newEvents.findIndex((e, i) => i > index && e.type === 'CARD_PLAYED');
        // 스타킬러처럼 손패에서 공개된 뒤 효과(수배 처형)를 먼저 일으키고 소환되는 카드: 공개 순간부터의 효과를 이 연출에 맡긴다
        const revealAt = newEvents.findIndex((e, i) => i < index && e.type === 'CARD_REVEALED' && e.cardInstanceId === event.cardInstanceId);
        const slice = newEvents.slice(revealAt >= 0 ? revealAt : index, next < 0 ? undefined : next);
        stashSignatureEffects(event.cardInstanceId, slice, plan.flatMap(fx => fx.kind === 'silence' || fx.kind === 'stun' || fx.kind === 'keyword-gain' ? [fx.cardId] : []));
        if (event.type === 'CARD_PLAYED') signatureIds.push(event.cardInstanceId);
      });
      if (!signatureIds.length) { const pending = appendSignatureEffects(newEvents, plan.flatMap(fx => fx.kind === 'silence' || fx.kind === 'stun' || fx.kind === 'keyword-gain' ? [fx.cardId] : [])); if (pending) signatureIds.push(pending); }
      // 2026-12-19: 판 위 레전더리가 등장이 아닌 때(턴 종료·콤보·변신·퇴장 등) 효과를 일으키면 그 카드다운 연출로 잇고, '쾅'에 반짝임·숫자를 푼다.
      {
        const playedNow = new Set(newEvents.flatMap((e) => (e.type === 'CARD_PLAYED' || e.type === 'ENTER_FIELD') && e.cardInstanceId ? [e.cardInstanceId] : []));
        // 같은 순간 낸 주문 카드가 화면 가운데 크게 뜨면, 그 카드가 사라진 뒤에 연출을 시작한다(2026-12-21)
        const spellPlayedNow = newEvents.some((e) => e.type === 'CARD_PLAYED' && (e.cardType === 'TECHNIQUE' || currentCardSnapshot.get(e.cardInstanceId ?? '')?.cardType === 'TECHNIQUE' || previousCardsRef.current.get(e.cardInstanceId ?? '')?.cardType === 'TECHNIQUE'));
        const sources = [...new Set(newEvents.flatMap((e) => e.source?.type === 'CARD' ? [e.source.cardInstanceId] : []))].filter((id) => !playedNow.has(id) && !signatureIds.includes(id));
        for (const sourceId of sources) {
          const before = previousCardsRef.current.get(sourceId), now = currentCardSnapshot.get(sourceId);
          const definitionId = [before?.definitionId, now?.definitionId].find((d) => hasSignatureTrigger(d));
          if (!definitionId) continue;
          const events = newEvents.filter((e) => isTriggerEvent(e, sourceId));
          if (!events.length) continue;
          const owner = (now ?? before) as { ownerId?: string } | undefined;
          if (startSignatureTrigger({ definitionId, instanceId: sourceId, mine: owner?.ownerId ? owner.ownerId === state.players[0]?.id : true, events, lastBox: lastCardPositionsRef.current.get(sourceId) ?? null, shake: signatureShake, afterSpell: spellPlayedNow })) signatureIds.push(sourceId);
        }
      }
      if (plan.length) {
        const rectOf = (node: Element | null | undefined) => { if (!node) return null; const r = node.getBoundingClientRect(); return r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null; };
        const meId = state.players[0]?.id;
        const runPlan = () => runEventFx(plan, {
          card: id => rectOf(boardCardRefs.current.get(id)) ?? lastCardPositionsRef.current.get(id) ?? null,
          cardElement: id => boardCardRefs.current.get(id) ?? null,
          handCard: id => rectOf(handCardRefs.current.get(id)) ?? lastHandPositionsRef.current.get(id) ?? null,
          hand: pid => rectOf(pid === meId ? playerHandRef.current : opponentHandRef.current),
          gold: pid => rectOf(document.querySelector(pid === meId ? '.ko-player-stats [data-resource="gold"]' : '.ko-opponent-stats [data-resource="gold"]')),
          champion: pid => rectOf(pid === meId ? playerChampionRef.current : championRef.current),
          ability: pid => pid === meId ? document.querySelector<HTMLElement>('.ko-champion-ability') : null,
          board: () => null,
          deck: pid => document.querySelector<HTMLElement>(`[data-zone-deck="${pid === meId ? 'player' : 'opponent'}"]`),
          grave: pid => document.querySelector<HTMLElement>(`[data-zone-grave="${pid === meId ? 'player' : 'opponent'}"]`),
          handCardElement: id => handCardRefs.current.get(id) ?? null,
        });
        // 피니셔는 카드 화면(2.6초) + '필살기 직전' 장면 + 본 연출까지 4초를 넘길 수 있어 더 오래 기다린다(2026-12-23)
        const finisherHit = signatureIds.some((id) => hasFinisherSignature((currentCardSnapshot.get(id) ?? previousCardsRef.current.get(id))?.definitionId));
        if (signatureIds.length) whenSignatureHit(signatureIds[0]!, runPlan, finisherHit ? 7500 : undefined); else if (spellWait) window.setTimeout(runPlan, spellWait); else runPlan();
      }
    }
    const incomingSpeech:WrestlerSpeech[]=[];
    for (const event of newEvents) {
      const wrestlerLine = wrestlerEventLine(event, state.cardPool ?? [], previousCardsRef.current, currentCardSnapshot);
      if (wrestlerLine && event.playerId && event.cardInstanceId && state.status!=='FINISHED') {
        const instance=currentCardSnapshot.get(event.cardInstanceId)??previousCardsRef.current.get(event.cardInstanceId);
        const definitionId=event.cardDefinitionId??instance?.definitionId;
        if(definitionId)incomingSpeech.push({id:newEventEntries.find(entry=>entry.event===event)!.key,text:wrestlerLine.text,speaker:wrestlerLine.speaker,playerId:event.playerId,instanceId:event.cardInstanceId,definitionId,phase:event.type as WrestlerSpeech['phase'],ready:event.type!=='ENTER_FIELD'});
      }
    }
    if(incomingSpeech.length)setWrestlerSpeech(current=>[...current,...incomingSpeech].slice(0,8));
    const newEventKeys = newEventEntries.map(({ key }) => key);
    if (state.status === "FINISHED" && state.loserId &&
      !newEvents.some((event) => event.type === "ATTACK_DECLARED") &&
      newEvents.some((event) => event.type === "DAMAGE_DEALT" && (event.amount ?? 0) > 0 &&
        event.target?.type === "PLAYER" && event.target.playerId === state.loserId && event.reason !== "FATIGUE")) {
      setPendingEffectFinisher(true);
    }
    for (const key of eventKeys) processedEventKeysRef.current.add(key);
    processedEventCountRef.current = state.events.length;
    const previousCardStats = previousCardStatsRef.current;
    const previousCards = previousCardsRef.current;
    previousCardStatsRef.current = currentCardStats;
    previousCardsRef.current = currentCardSnapshot;

    if (hapticsEnabled) {
      if (newEvents.some((event) => event.type === 'CHAMPION_QUEST_COMPLETED')) haptic('quest');
      else if (newEvents.some((event) => event.type === 'ENTER_FIELD')) haptic('enter');
    }
    if (state.status !== 'FINISHED' || newEvents.some((event) => event.type === 'CARD_PLAYED')) {
      const nextCutin = pickCutin(state, newEventEntries);
      if (nextCutin) setCutin(nextCutin);
    }
    const animations: CardPlayAnimationState[] = [];
    const leaveAnimations: CardLeaveAnimationState[] = [];
    const savedRect = (cardInstanceId: string) => {
      const element = boardCardRefs.current.get(cardInstanceId);
      if (element) return rectSnapshot(element.getBoundingClientRect());
      const previous = lastCardPositionsRef.current.get(cardInstanceId);
      return previous;
    };

    for (const [eventIndex, event] of newEvents.entries()) {
      if (
        event.type === "ATTACK_DECLARED" &&
        (event.playerId === state.players[1]?.id || (autoPresentOwnActions && event.playerId === state.players[0]?.id)) &&
        event.cardInstanceId &&
        opponentAttackPresentationRef.current
      ) {
        const attacker = previousCards.get(event.cardInstanceId);
        const source = savedRect(event.cardInstanceId);
        const targetId = event.target?.type === "CARD" ? event.target.cardInstanceId : undefined;
        const targetPlayerId = event.target?.type === "PLAYER" ? event.target.playerId : undefined;
        const target = targetId ? previousCards.get(targetId) ?? null : null;
        const targetRect = targetId
          ? savedRect(targetId)
          : targetPlayerId === me.id
            ? playerChampionRef.current
              ? rectSnapshot(playerChampionRef.current.getBoundingClientRect())
              : undefined
            : targetPlayerId === opp.id && championRef.current
              ? rectSnapshot(championRef.current.getBoundingClientRect())
              : undefined;
        const damageEvent = newEvents.slice(eventIndex + 1).find((candidate) =>
          candidate.type === "DAMAGE_DEALT" &&
          candidate.source?.type === "CARD" &&
          candidate.source.cardInstanceId === event.cardInstanceId &&
          (targetId
            ? candidate.target?.type === "CARD" && candidate.target.cardInstanceId === targetId
            : candidate.target?.type === "PLAYER" && candidate.target.playerId === targetPlayerId),
        );
        if (attacker && source && targetRect) {
          const currentAttack = event.sourceSnapshot?.currentAttack ?? attacker.currentAttack;
          const damage = damageEvent?.amount ?? 0;
          opponentAttackPresentationRef.current({
            attackerPlayerId: event.sourceSnapshot?.playerId ?? event.playerId,
            targetPlayerId: event.targetSnapshot?.playerId ?? targetPlayerId,
            attacker,
            target,
            targetKind: targetId ? "CARD" : "CHAMPION",
            counterDamage:confirmedCounterDamage(newEvents,eventIndex,event.cardInstanceId),
            geometry: { source, target: targetRect },
            currentAttack,
            impactLevel: attackImpactLevel(currentAttack),
            damage,
            damageImpactLevel: attackDamageImpactLevel(damage),
            finishingBlow: state.status === "FINISHED" &&
              targetPlayerId !== undefined && state.loserId === targetPlayerId && damage > 0,
            soundKey: `opponent:${state.events.length}:${event.cardInstanceId}:${targetId ?? state.players[0]?.id}`,
          });
        }
      }
      if (event.type === 'FUSION' && event.reason === 'FUSION_SOURCE' && event.source?.type === 'CARD' && event.target?.type === 'CARD') {
        const card = previousCards.get(event.source.cardInstanceId);
        const slots = event.playerId === state.players[0]?.id ? boardSlotRefs : opponentBoardSlotRefs;
        const from = event.sourceSnapshot?.boardSlot !== null && event.sourceSnapshot?.boardSlot !== undefined ? slots.current.get(event.sourceSnapshot.boardSlot)?.getBoundingClientRect() : undefined;
        const to = boardCardRefs.current.get(event.target.cardInstanceId)?.getBoundingClientRect();
        if (card && from && to) leaveAnimations.push({ id: 'fusion:' + newEventKeys[newEvents.indexOf(event)], card, cosmeticOwnerId:event.playerId, kind: 'FUSION', geometry: { left: from.left, top: from.top, width: from.width, height: from.height }, destination: { left: to.left + to.width / 2, top: to.top + to.height / 2 }, effectTriggered: true, delay: 0 });
      }
      if (event.type === 'CARD_VANISHED' && event.cardInstanceId && !newEvents.some(e => e.type === 'FUSION' && e.reason === 'FUSION_SOURCE' && e.cardInstanceId === event.cardInstanceId)) {
        const card = previousCards.get(event.cardInstanceId), geometry = lastCardPositionsRef.current.get(event.cardInstanceId);
        if (card && geometry) leaveAnimations.push({ id: 'vanish:' + newEventKeys[newEvents.indexOf(event)], card, cosmeticOwnerId:event.playerId, kind: 'VANISH', geometry, delay: 0 });
      }
      if (
        (event.type === "CARD_RETIRED" || event.type === "CARD_DESTROYED" || event.type === "CARD_REMOVED") &&
        event.cardInstanceId
      ) {
        const card = previousCards.get(event.cardInstanceId);
        const geometry = lastCardPositionsRef.current.get(event.cardInstanceId);
        if (card && geometry) {
          const precedingDamage = newEvents.some(
            (candidate) =>
              candidate.type === "DAMAGE_DEALT" &&
              candidate.target?.type === "CARD" &&
              candidate.target.cardInstanceId === event.cardInstanceId &&
              newEvents.indexOf(candidate) < newEvents.indexOf(event),
          );
          const graveyard = (event.playerId === state.players[0]?.id ? playerDeckRef : opponentDeckRef).current?.parentElement?.querySelector("button");
          const graveyardRect = graveyard?.getBoundingClientRect();
          if(event.type === "CARD_RETIRED") motion.react(graveyard as HTMLElement | null, "ZONE");
          leaveAnimations.push({
            id: `leave:${state.events.length}:${event.cardInstanceId}:${event.type}`,
            card,
            kind: event.type === "CARD_RETIRED" ? "RETIRE" : event.type === "CARD_DESTROYED" ? "DESTROY" : "REMOVE",
            geometry,
            cosmeticOwnerId:event.playerId,
            effectTriggered: event.type === "CARD_RETIRED" && newEvents.some(candidate => candidate.source?.type === "CARD" && candidate.source.cardInstanceId === event.cardInstanceId && candidate.type !== "CARD_RETIRED"),
            destination: event.type === "CARD_RETIRED" && graveyardRect ? { left:graveyardRect.left+graveyardRect.width/2,top:graveyardRect.top+graveyardRect.height/2 } : undefined,
            delay: precedingDamage ? 220 : 0,
          });
        } else if (event.type === 'CARD_DESTROYED' && event.boardSlot !== undefined) {
          // A card may enter and be destroyed in the same server update, so it
          // never appears in the previous rendered snapshot.
          const slot = (event.playerId === state.players[0]?.id ? boardSlotRefs : opponentBoardSlotRefs).current.get(event.boardSlot);
          if (slot) {
            const rect = slot.getBoundingClientRect();
            setDestroyBursts((current) => [...current, { id: `${state.events.length}:${event.cardInstanceId}`, left: rect.left,
              top: rect.top, width: rect.width, height: rect.height }]);
          }
        }
      }
      if (event.type === "CARD_PLAYED" && event.cardType === "TECHNIQUE" && event.cardInstanceId) {
        // The opponent's hand is deliberately projected as card backs. Once a
        // Technique is played its public instance is in the graveyard, so use
        // the current snapshot as the presentation source when the previous
        // snapshot could not contain the hidden card identity.
        const technique = previousCards.get(event.cardInstanceId) ?? currentCardSnapshot.get(event.cardInstanceId);
        if (technique) {
          const sourceElement = event.playerId === me.id
            ? handCardRefs.current.get(event.cardInstanceId)
            : opponentHandRef.current;
          const source = sourceElement
            ? rectSnapshot(sourceElement.getBoundingClientRect())
            : { left: viewportWidth() / 2 - 90, top: viewportHeight() * 0.42 - 135, width: 180, height: 270 };
          animations.push({
            kind: "TECHNIQUE",
            card: technique,
            playerId: event.playerId,
            geometry: { source },
          });
        }
      }
      if (event.type !== 'ENTER_FIELD' || event.boardSlot === undefined) continue;
      const enterFieldEvent = event as EnterFieldEvent;
      const enteredCard = state.players
        .flatMap((player) => player.board)
        .find((card): card is CardInstance => card?.instanceId === event.cardInstanceId);
      if (
        enteredCard &&
        selfPlayPresentationRef.current &&
        event.playerId === me.id &&
        enterFieldEvent.entryCause === "PLAY_FROM_HAND"
      ) {
        selfPlayPresentationRef.current(enteredCard, me.id);
        // The owned hand-play overlay already presents this exact card, even
        // if it was originally generated. Do not fly a second copy over it.
        continue;
      }
      const shouldAnimateOpponentPlay =
        (event.playerId === opp.id || (autoPresentOwnActions && event.playerId === me.id)) &&
        enterFieldEvent.entryCause === "PLAY_FROM_HAND";
      // Legendary / champion wrestlers that arrive by an effect (e.g. Star Killer's draw-reveal summon)
      // still get their full arrival instead of simply appearing.
      const specialEffectArrival = Boolean(enteredCard) && enterFieldEvent.entryCause !== "PLAY_FROM_HAND" && enterFieldEvent.entryCause !== "CHAMPION_DEPLOY" &&
        ['LEGENDARY','CHAMPION'].includes(String(getCardDefinition(enteredCard!.definitionId)?.rarity ?? ''));
      if (!enteredCard || (!enteredCard.isGenerated && !shouldAnimateOpponentPlay && !specialEffectArrival)) continue;

      const targetElement = event.playerId === me.id
        ? boardSlotRefs.current.get(event.boardSlot)
        : opponentBoardSlotRefs.current.get(event.boardSlot);
      if (!targetElement) continue;
      const target = rectSnapshot(targetElement.getBoundingClientRect());
      const ownerHandElement = event.playerId === me.id && event.cardInstanceId
        ? handCardRefs.current.get(event.cardInstanceId)
        : opponentHandRef.current;
      const sourceElement =
        (event.source?.type === 'CARD' ? boardCardRefs.current.get(event.source.cardInstanceId) : undefined) ??
        ownerHandElement;
      const source = sourceElement
        ? rectSnapshot(sourceElement.getBoundingClientRect())
        : {
            left: target.left,
            top: target.top - target.height * 1.35,
            width: target.width,
            height: target.height,
          };

      animations.push({
        kind: 'WRESTLER',
        card: enteredCard,
        playerId: event.playerId,
        geometry: { source, target },
        impactLevel: landingImpactLevel(enteredCard.baseCost, enteredCard.currentCost),
      });
    }

    if (animations.length) {
      const batchId = `${state.gameId}:${state.events.length}`;
      setGeneratedPlayAnimations((current) => [...current, ...animations.map(animation => ({...animation, batchId}))]);
    }
    if (leaveAnimations.length) {
      setCardLeaveAnimations((current) => [
        ...current.filter((entry) => !leaveAnimations.some((next) => next.id === entry.id)),
        ...leaveAnimations,
      ]);
    }
    const drafts = withEffectSources(presentationCueDrafts(newEvents, 0, newEventKeys, presentationPlayerId ?? state.players[0]?.id) /* AI 대전·튜토리얼은 presentationPlayerId가 없어 내 턴도 "상대 턴"으로 떴다(2026-12-12) */);
    // Some confirmed transformations (TRANSFORM_SOURCE) change the exact
    // instance's definition without emitting CARD_TRANSFORMED. Preserve identity.
    for(const [id,after] of currentCardSnapshot){
      const before=previousCards.get(id);
      if(before && before.definitionId!==after.definitionId && !drafts.some(c=>c.kind==='TRANSFORM'&&c.cardInstanceId===id))
        drafts.push({id:`transform:${state.events.length}:${id}:${after.definitionId}`,kind:'TRANSFORM',label:'변신',cardInstanceId:id,duration:400});
    }
    const statusCues = statusPresentation(newEvents, previousCards, currentCardSnapshot, `${state.gameId}:${state.events.length}`);
    // 출처가 안 적힌 상태 변화(침묵·기절·수배·강화·회복)는, 이번 묶음에서 행동한 카드·챔피언이 딱 하나면 그쪽을 출처로 본다(투사체용).
    const actors=[...new Set(newEvents.flatMap(event=>event.type==='CARD_PLAYED'&&event.cardInstanceId?[event.cardInstanceId]:event.type==='CHAMPION_ABILITY_USED'&&event.championId?[`champion-${event.championId}`]:[]))];
    const batchSource=actors.length===1?actors[0]:undefined;
    const cues = mergeStatusPresentation(drafts, statusCues, newEventKeys).map((draft) => draft.sourceCardInstanceId||!batchSource||!['SILENCE','DEBUFF','BUFF','HEAL','MAX_HEALTH'].includes(draft.kind)||draft.cardInstanceId===batchSource?draft:{...draft,sourceCardInstanceId:batchSource}).map((draft) => {
      // 챔피언 고유 능력이 준 효과는 그 챔피언 초상화에서 출발(효과 데미지 투사체용)
      const championSource = draft.sourceCardInstanceId?.startsWith('champion-')
        ? (state.players[0]?.champion && draft.sourceCardInstanceId.startsWith(`champion-${state.players[0].champion.id}`) ? playerChampionRef.current
          : state.players[1]?.champion && draft.sourceCardInstanceId.startsWith(`champion-${state.players[1].champion.id}`) ? championRef.current : null)
        : null;
      // 전장 효과(출처 'battlefield:…')는 전장 버튼에서 날아간다
      const battlefieldSource = draft.sourceCardInstanceId?.startsWith('battlefield:')
        ? document.querySelector<HTMLElement>('[data-testid="battlefield-indicator"]') : null;
      const source = draft.sourceCardInstanceId
        ? boardCardRefs.current.get(draft.sourceCardInstanceId) ?? handCardRefs.current.get(draft.sourceCardInstanceId) ?? championSource ?? battlefieldSource
        : null;
      const rect = source?.getBoundingClientRect() ?? (draft.sourceCardInstanceId ? lastHandPositionsRef.current.get(draft.sourceCardInstanceId) ?? lastCardPositionsRef.current.get(draft.sourceCardInstanceId) : undefined);
      const before = draft.kind === 'TRANSFORM' && draft.cardInstanceId
        ? previousCards.get(draft.cardInstanceId) : undefined;
      const after = draft.kind === 'TRANSFORM' && draft.cardInstanceId
        ? currentCardSnapshot.get(draft.cardInstanceId) : undefined;
      const artwork = (card?: CardInstance) => {
        if (!card) return undefined;
        const original=(state.cardPool?.find((entry) => entry.id === card.definitionId) ?? getCardDefinition(card.definitionId))?.imageUrl;
        const owner=state.players.find(p=>[...p.board,...p.hand,...p.graveyard,...p.removedFromGame].some(c=>c?.instanceId===card.instanceId));
        return cosmeticImage(owner ? cosmetics[owner.id] : undefined,'CARD_SKIN',card.definitionId,'art',original);
      };
      return {
        ...draft,
        label: draft.kind === "QUEST_PROGRESS" ? '피니셔 준비 진행' : draft.label,
        ...(draft.kind === 'DAMAGE' && draft.cardInstanceId && (previousCards.get(draft.cardInstanceId)?.currentHealth ?? Infinity) < (draft.value ?? 0)
          ? { overkill: (draft.value ?? 0) - Math.max(0, previousCards.get(draft.cardInstanceId)!.currentHealth) } : {}),
        ...cuePosition(draft),
        targetWidth:(draft.cardInstanceId?boardCardRefs.current.get(draft.cardInstanceId)??handCardRefs.current.get(draft.cardInstanceId):draft.playerId===state.players[0]?.id?playerChampionRef.current:championRef.current)?.getBoundingClientRect().width,

        ...(rect?.width && rect.height ? { sourceLeft: rect.left + rect.width / 2, sourceTop: rect.top + rect.height / 2 } : {}),
        ...(before && after && before.definitionId !== after.definitionId
          ? { previousArtwork: artwork(before) ?? undefined, nextArtwork: artwork(after) ?? undefined } : {}),
      };
    });
    const hasDamageEvent = newEvents.some((event) =>
      event.type === "DAMAGE_DEALT" ||
      event.type === "CARD_RETIRED" ||
      event.type === "CARD_DESTROYED" ||
      event.type === "CARD_REMOVED",
    );
    if (!hasDamageEvent && !newEvents.some((event) => event.type === 'STAT_CHANGED')) {
      for (const [cardInstanceId, current] of currentCardStats) {
        const previous = previousCardStats.get(cardInstanceId);
        if (!previous || previousCards.get(cardInstanceId)?.definitionId!==currentCardSnapshot.get(cardInstanceId)?.definitionId) continue;
        const attackDelta = current.attack - previous.attack;
        const healthDelta = current.health - previous.health;
        const maxDelta=current.maxHealth-previous.maxHealth;
        if (attackDelta === 0 && healthDelta === 0 && maxDelta===0) continue;
        const positive = attackDelta > 0 || healthDelta > 0;
        const kind = maxDelta>0 ? "MAX_HEALTH" as const : positive
          ? healthDelta > 0 && attackDelta <= 0 ? "HEAL" as const : "BUFF" as const
          : "DEBUFF" as const;
        const parts = [
          attackDelta ? `공격력 ${attackDelta > 0 ? "+" : ""}${attackDelta}` : "",
          healthDelta ? `체력 ${healthDelta > 0 ? "+" : ""}${healthDelta}` : "",
          maxDelta ? `최대 체력 ${maxDelta>0?"+":""}${maxDelta}`:"",
        ].filter(Boolean);
        const draft = {
          id: `stats:${state.events.length}:${cardInstanceId}`,
          kind,
          label: parts.join(" · "),
          value: attackDelta || healthDelta || maxDelta,
          // The card's own number pops (Hearthstone-style), so say which one changed.
          stat: (attackDelta ? "attack" : maxDelta ? "maxHealth" : "health") as "attack" | "maxHealth" | "health",
          cardInstanceId,
          duration: 700,
        };
        cues.push({ ...draft, ...cuePosition(draft),targetWidth:undefined });
      }
    }
    if (cues.length) {
      const visibleCardIds = new Set(state.players.flatMap(player => [
        ...player.board.filter((card): card is CardInstance => card !== null),
        ...(player.id === state.players[0]?.id ? player.hand : []),
      ]).map(card => card.instanceId));
      const onceCues = cues.filter(cue => {
        // These already update their HUD/quest bar or draw flight. Repeated
        // cosmetic notices delayed damage feedback and lit up whole cards.
        if (['GOLD', 'DRAW', 'QUEST_PROGRESS'].includes(cue.kind)) return false;
        if (!visibleStatFeedback(cue, visibleCardIds)) return false;
        if (cue.kind !== 'QUEST_COMPLETE') return true;
        if (!questPresentationAllowed) return false;
        const key = `${state.gameId}:${cue.playerId ?? ''}:${cue.championId ?? ''}`;
        if (presentedQuestCompletionsRef.current.has(key)) return false;
        presentedQuestCompletionsRef.current.add(key);
        return true;
      });
      // 2026-12-29: 대상을 고르는 사이 '연출 허용 시간'이 끝나 버리면, 뒤이어 온 데미지·강화 연출이 나오자마자 통째로 지워졌다
      // (투사체만 날아가고 숫자·타격이 없던 문제). 늦게 온 연출에는 짧은 시간을 따로 준다. 입력은 예전처럼 막지 않는다.
      if (onceCues.length) {
        lateCuesUntilRef.current = Date.now() + LATE_CUES_MS;
        window.setTimeout(() => setLateCuesTick(tick => tick + 1), LATE_CUES_MS + 30);
      }
      setPresentationQueue(current => {
        const existingIds = new Set(current.map(cue => cue.id));
        const fresh = onceCues.filter(cue => !existingIds.has(cue.id));
        return fresh.length ? enqueuePresentation(current, fresh) : current;
      });
    }
  }, [autoPresentOwnActions, state.gameId, state.events, state.players]);

  if (!state || !state.players || state.players.length < 2) {
    return <div className="flex h-screen items-center justify-center bg-black font-sans text-white">게임을 초기화하는 중이에요...</div>;
  }

  const handScrollRef=React.useRef<HTMLDivElement>(null);
  const releasedWindow=React.useRef('');
  React.useEffect(()=>{
    const key=[lateCuesTick,state.gameId,state.presentationDeadlineAt,playAnimation?presentationIdentity(playAnimation):0,attackAnimation?presentationIdentity(attackAnimation):0,presentationQueue.length,generatedPlayAnimations.length,cardLeaveAnimations.length,pendingEffectFinisher,effectFinisher].join(':');
    if(!presentationWindowExpired||releasedWindow.current===key)return;
    releasedWindow.current=key;
    // 방금 들어온 효과 숫자·리타이어는 마저 보여 주고(최대 2.4초), 나머지 밀린 연출만 정리한다
    if(Date.now()>=lateCuesUntilRef.current){setPresentationQueue([]);setCardLeaveAnimations([]);}
    setGeneratedPlayAnimations([]);setPendingEffectFinisher(false);setEffectFinisher(false);
    if(playAnimation)onPlayAnimationComplete();if(attackAnimation)onAttackAnimationComplete();
  },[lateCuesTick,presentationWindowExpired,state.gameId,state.presentationDeadlineAt,playAnimation,attackAnimation,presentationQueue.length,generatedPlayAnimations.length,cardLeaveAnimations.length,pendingEffectFinisher,effectFinisher,onPlayAnimationComplete,onAttackAnimationComplete]);
  const visualInputBusy=!presentationWindowExpired&&Boolean(cutin||!presentationSettled||playBlocksInput||attackAnimation||generatedBlocksInput||cardLeaveAnimations.length||presentationBlocksActions(activePresentationCues)||pendingEffectFinisher||effectFinisher);
  const interactionStatus=providedInteractionStatus??(visualInputBusy?'전투 연출 중이에요. 이 시간은 턴 시간에서 빠져요.':null);
  const me = state.players[0];
  const renderMulliganCard = (card: typeof me.hand[number]) => {
    const def = getCardDefinition(card.definitionId);
    return <CardRenderer name={def?.name ?? '카드'} cardType={card.cardType} cost={card.currentCost} attack={card.currentAttack} health={card.currentHealth} rulesText={getCardRuntimeRulesText(card, def?.rulesText ?? '')} cardId={card.definitionId} cosmeticOwnerId={me.id} imageUrl={def?.imageUrl} rarity={def?.rarity} size="hand" imageDisplaySettings={def} className="pointer-events-none w-full" />;
  };
  const mulliganBack = cosmetics[me.id]?.cardBack?.imageAssets?.art ? <img src={cosmetics[me.id]!.cardBack!.imageAssets!.art} alt="" /> : undefined;
  const opp = state.players[1];
  React.useEffect(()=>{
    const pending=spellDropTargetRef.current;if(!pending)return;
    const targeting=state.targetingState;
    if(pending.gameId!==state.gameId||pending.turn!==state.turn||state.status!=="IN_PROGRESS"||performance.now()-pending.createdAt>5000||playError){spellDropTargetRef.current=null;return;}
    if(targeting?.active){
      spellDropTargetRef.current=null;
      const action=targeting.pendingAction;
      const matches=targeting.sourceInstanceId===pending.cardId || action?.type==="PLAY_TECHNIQUE"&&action.cardInstanceId===pending.cardId;
      if(matches&&targeting.playerId===state.players[0].id&&targeting.validTargetIds.includes(pending.targetId))onEffectTarget(pending.targetId);
    }else if(!state.players[0].hand.some(c=>c.instanceId===pending.cardId))spellDropTargetRef.current=null;
  },[state,onEffectTarget,playError]);

  const pendingEffect = Boolean(state.targetingState?.active);
  const effectTargeting = ownsEffectChoice(state, me.id);
  const otherEffectTargeting = pendingEffect && !effectTargeting;
  const effectExplanation = effectChoiceExplanation(state, me.id);
  const abilityExplanation = championAbilityExplanation(me.champion);
  // Modal card choices own their backdrop; the board spotlight must not cover them.
  // 피니셔 카드 연출(cutin)이 끝난 뒤에 고르기 창을 띄운다(흉내내기처럼 쓰자마자 고르는 피니셔가 연출을 가리지 않게)
  const cardChoiceDialogOpen = Boolean(
    state.status === "IN_PROGRESS" && effectTargeting && !cutin &&
    state.targetingState?.playerId === me.id &&
    ((state.targetingState.catalogChoice || state.targetingState.championChoice) ||
      (isVariableTargetSelection(state.targetingState))),
  );
  const validEffectTargetIds = new Set(state.targetingState?.playerId === me.id ? state.targetingState.validTargetIds : []);
  const choiceProgress=targetChoiceProgress(state);
  const selectedEffectTargetIds = new Set(effectTargeting ? choiceProgress?.selectedIds ?? [] : []);

  const isMyTurn = state.activePlayerId === me.id;
  // 18. 상대가 고민하는 모습(2026-12-12): 상대 턴에 상대 손패 카드가 하나씩 살짝 들썩인다(하스스톤 느낌). 움직임 줄이기면 끈다.
  const opponentThinking = !isMyTurn && state.status !== 'FINISHED' && !introActive;
  React.useEffect(() => {
    if (!opponentThinking || prefersReducedMotion()) return;
    let last = -1;
    const timer = window.setInterval(() => {
      const cards = Array.from(opponentHandRef.current?.children ?? []) as HTMLElement[];
      if (cards.length < 2 || document.hidden) return;
      let pick = Math.floor(Math.random() * cards.length);
      if (pick === last) pick = (pick + 1) % cards.length;
      last = pick;
      try { cards[pick]!.animate([{ transform: 'translateY(0) rotate(2deg)' }, { transform: 'translateY(9px) rotate(-1deg)', offset: .4 }, { transform: 'translateY(0) rotate(2deg)' }], { duration: 900, easing: 'ease-in-out' }); } catch { /* 꾸밈 */ }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [opponentThinking]);
  // 내 차례가 시작되면 톡톡 (첫 차례·관전 제외)
  const myTurnHapticRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!isMyTurn || state.status !== 'IN_PROGRESS' || !hapticsEnabled) return;
    const key = `${state.gameId}:${state.turn}`;
    if (myTurnHapticRef.current === key) return;
    const first = myTurnHapticRef.current === '';
    myTurnHapticRef.current = key;
    if (!first) haptic('myTurn');
  }, [isMyTurn, state.gameId, state.turn, state.status, hapticsEnabled]);
  const selectedHandCard = me.hand.find((card) => card.instanceId === selectedCardId);
  const attackerSelectionActive = isMyTurn && !selectedHandCard && !effectTargeting;

  const canEndTurn = !interactionStatus && !pendingEffect && (canEndTurnOverride ?? (
    isCurrentPlayer(state, me.id) && !pendingEffect
  ));
  const legalActions = getLegalActions(state, me.id);
  const playableHandIds = new Set(legalActions.flatMap(action => action.type === "PLAY_WRESTLER" || action.type === "PLAY_TECHNIQUE" ? [action.cardInstanceId] : []));
  // 3차-9. 일격 표시: 지금 상대 챔피언을 칠 수 있는 내 선수들의 공격력 합이 상대 체력 이상이면 조준선
  const lethalOnBoard = (() => {
    if (!isMyTurn || state.status === 'FINISHED' || !combatPreferences.lethalHint) return false;
    const attackers = new Set(legalActions.flatMap(action => action.type === 'ATTACK' && action.target.type === 'PLAYER' && action.target.playerId === opp.id ? [action.attackerInstanceId] : []));
    if (!attackers.size) return false;
    let total = 0;
    for (const card of me.board) if (card && attackers.has(card.instanceId)) total += Math.max(0, card.currentAttack) * (getActiveCardKeywords(card).includes('MULTI_STRIKE') ? 2 : 1);
    return total >= opp.health;
  })();
  // 3차-1. 내 턴이 시작될 때 낼 수 있는 손패 카드가 한 번 반짝(왼쪽부터 차례로)
  const playableKey = isMyTurn && !introActive ? `${state.turn}:${[...playableHandIds].join(',')}` : '';
  const flashedTurnRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!playableKey || flashedTurnRef.current === state.turn) return;
    flashedTurnRef.current = state.turn;
    if (prefersReducedMotion()) return;
    const ids = me.hand.map(card => card.instanceId).filter(id => playableHandIds.has(id));
    ids.forEach((id, index) => window.setTimeout(() => {
      const node = handCardRefs.current.get(id);
      if (!node) return;
      node.dataset.koPlayableFlash = 'true';
      window.setTimeout(() => { delete node.dataset.koPlayableFlash; }, 760);
    }, 900 + index * 90));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playableKey]);
  const selectedPlayPreviews = React.useMemo(() => {
    const previews = new Map<number, { short: string; full: string }>();
    if (!selectedHandCard || pendingEffect || state.activePlayerId !== me.id) return previews;
    for (const action of getLegalActions(state, me.id)) {
      if ((action.type === 'PLAY_WRESTLER' || action.type === 'PLAY_TECHNIQUE') && action.cardInstanceId === selectedHandCard.instanceId) {
        const slot = action.type === 'PLAY_WRESTLER' ? action.boardSlot : 0;
        const preview = cardPlayPreview(state, me.id, selectedHandCard, slot);
        // 추가 소환이 칸 부족으로 생략되면 사용 전에 알린다(I).
        const space = summonSpacePreview(state, me.id, selectedHandCard, slot);
        const spaceNote = space ? summonSpaceText(space) : '';
        if (preview) previews.set(slot, { short: [cardPlayPreviewShortText(preview), spaceNote].filter(Boolean).join(' · '), full: [cardPlayPreviewText(preview), spaceNote].filter(Boolean).join(' · ') });
        else if (spaceNote) previews.set(slot, { short: spaceNote, full: spaceNote });
      }
    }
    return previews;
  }, [state, me.id, selectedHandCard, pendingEffect]);
  // 비용 안내는 중앙 상태 줄 한 곳에만 짧게. 전체 계산식은 툴팁·접근성 이름으로.
  const selectedUpgradeHint = [...new Set([...selectedPlayPreviews.values()].map((preview) => preview.short))].join(' / ');
  const selectedUpgradeDetail = [...new Set([...selectedPlayPreviews.values()].map((preview) => preview.full))].join(' / ');
  const remainingActions = legalActions.filter((action) => ['ATTACK', 'USE_ACTIVE', 'USE_CHAMPION_ABILITY'].includes(action.type));
  const selectedAttacker = selectedAttackerId
    ? me.board.find((card) => card?.instanceId === selectedAttackerId)
    : null;
  const legalAttackTargets = new Set(legalActions.flatMap((action) =>
    action.type === 'ATTACK' && action.attackerInstanceId === selectedAttackerId
      ? [action.target.type === 'PLAYER' ? action.target.playerId : action.target.cardInstanceId]
      : [],
  ));
  // 타격감 4차 17: 이번 공격으로 확실히 쓰러뜨릴 수 있는 상대 선수 (K.O. 표시)
  const koPreviewIds = React.useMemo(() => {
    if (!selectedAttackerId) return new Set<string>();
    const toPreview = (card: CardInstance) => ({ instanceId: card.instanceId, currentAttack: card.currentAttack, currentHealth: card.currentHealth, armor: card.armor, keywords: getActiveCardKeywords(card) as readonly string[] });
    const attacker = me.board.find((card) => card?.instanceId === selectedAttackerId) ?? null;
    return attackKoIds(attacker ? toPreview(attacker) : null, opp.board.filter((card): card is CardInstance => Boolean(card)).map(toPreview), legalAttackTargets);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAttackerId, me.board, opp.board, legalActions]);
  const attackBaseDamage = selectedAttacker ? Math.max(0, selectedAttacker.currentAttack) : 0;
  const legalActiveCardIds = new Set(
    legalActions
      .filter((action) => action.type === 'USE_ACTIVE')
      .map((action) => action.cardInstanceId),
  );
  const contextGuide=useBattleContextGuide(effectTargeting?"TARGET":selectedAttackerId?"ATTACK":selectedHandCard?.cardType==="WRESTLER"?"SUMMON":isMyTurn&&legalActiveCardIds.size?"ACTIVE":null);
  const selectedChampionAbility = currentChampionAbility(me.champion);
  const championAbilityCost = selectedChampionAbility?.cost ?? me.champion?.abilityCost ?? 0;
  const canUseChampion = legalActions.some(action=>action.type==='USE_CHAMPION_ABILITY');
  const championActionReady = canUseChampion && canEndTurn && !effectTargeting && !interactionStatus;
  // 공격이 날아가는 중(맞기 전)에는 맞을 쪽 체력을 '맞기 직전 진짜 값'으로 보여준다.
  // 서버 결과는 공격 시작과 동시에 오지만, 숫자는 맞는 순간에 줄어야 순서가 맞다.
  const holdingHit = Boolean(attackAnimation && !attackImpactTriggered && attackAnimation.damage > 0);
  // 대표 결정 E: 아직 재생되지 않은 피해·회복 연출만큼 체력을 되돌려 보여준다.
  // → 숫자는 그 연출이 재생되는 순간에 바뀐다 (반응으로 생긴 피해도 차례가 올 때까지 기다림).
  const activeCueIds = new Set(activePresentationCues.map(cue => cue.id));
  const pendingHealthShift = new Map<string, number>();
  for (const cue of presentationQueue) {
    if (activeCueIds.has(cue.id)) continue;
    if (cue.combat && holdingHit) continue; // 날아가는 공격은 아래 holdingHit이 이미 붙잡고 있음
    const key = cue.cardInstanceId ? `c:${cue.cardInstanceId}` : cue.playerId ? `p:${cue.playerId}` : null;
    if (!key) continue;
    const shift = cue.kind === 'DAMAGE' ? (cue.value ?? 0) : cue.kind === 'HEAL' ? -(cue.value ?? 0) : 0;
    if (shift) pendingHealthShift.set(key, (pendingHealthShift.get(key) ?? 0) + shift);
  }
  const heldChampionHealth = (playerId: string, actual: number) =>
    (holdingHit && attackAnimation!.targetKind === 'CHAMPION' && attackAnimation!.targetPlayerId === playerId
      ? actual + attackAnimation!.damage
      : actual) + (pendingHealthShift.get(`p:${playerId}`) ?? 0);
  const heldBoardCard = <T extends { instanceId: string; currentHealth: number } | null>(card: T): T => {
    if (!card) return card;
    const queued = pendingHealthShift.get(`c:${card.instanceId}`) ?? 0;
    const sig = heldStatShift(card.instanceId);
    const withSig = sig ? { ...card, currentHealth: card.currentHealth + sig.health, ...('currentAttack' in card ? { currentAttack: (card as { currentAttack: number }).currentAttack + sig.attack } : {}), ...(sig.text && 'grantedText' in card ? { grantedText: undefined } : {}) } : card;
    const withQueued = queued ? { ...withSig, currentHealth: withSig.currentHealth + queued } : withSig;
    if (!attackAnimation || attackImpactTriggered) return withQueued;
    if (attackAnimation.targetKind === 'CARD' && attackAnimation.target?.instanceId === card.instanceId && attackAnimation.damage > 0)
      return { ...withQueued, currentHealth: withQueued.currentHealth + attackAnimation.damage };
    if (attackAnimation.attacker.instanceId === card.instanceId && (attackAnimation.counterDamage ?? 0) > 0)
      return { ...withQueued, currentHealth: withQueued.currentHealth + (attackAnimation.counterDamage ?? 0) };
    return withQueued;
  };
  const realMinHealth = Math.min(getPlayerSurvivalHealth(state, me.id), getPlayerSurvivalHealth(state, opp.id));
  const audienceLow = state.status === 'IN_PROGRESS' && realMinHealth > 0 && realMinHealth <= 5;
  const audienceTension = Math.max(0, Math.min(1, ((20 - realMinHealth) / 15) * .7 + Math.min(1, state.turn / 20) * .3));
  const mySurvivalHealth = heldChampionHealth(me.id, getPlayerSurvivalHealth(state, me.id));
  const opponentSurvivalHealth = heldChampionHealth(opp.id, getPlayerSurvivalHealth(state, opp.id));
  const myMaxGold = Math.min(Math.max(me.personalTurn, 1), 6);
  const opponentMaxGold = Math.min(Math.max(opp.personalTurn, 1), 6);
  const opponentChampionProtected = state.status !== 'FINISHED' && isChampionProtectedByToken(state, opp.id);
  const playerChampionProtected = state.status !== 'FINISHED' && isChampionProtectedByToken(state, me.id);
  const activePresentationCue = presentationQueue[0];
  const activePresentationCardId = activePresentationCue?.cardInstanceId;
  const activePresentationChampionId = activePresentationCue?.championId;
  // 상대 턴에는 엔진도 항상 '상대의 턴이에요.'를 돌려준다. 상대 턴 동안 상태가 바뀔 때마다
  // 전체 상태를 복제해 시험 실행하지 않도록 같은 문구를 바로 쓴다(내 턴에는 기존처럼 실제 엔진으로 확인).
  const championUnavailableReason = championActionReady ? ''
    : state.status === 'IN_PROGRESS' && !state.openingMulligan && state.activePlayerId !== me.id && !state.targetingState?.active ? '상대의 턴이에요.'
    : actionUnavailableReason(state,{type:'USE_CHAMPION_ABILITY',playerId:me.id});
  const selectedBackground = mediaCatalog.backgrounds.find(
    (item) => item.id === state.backgroundId,
  );
  const originalOpponentPortrait = questPortrait(opp.champion);
  const originalPlayerPortrait = questPortrait(me.champion);

  const opponentChampionPortrait=questPortraitForSkin(opp.champion,cosmetics[opp.id]);
  const playerChampionPortrait=questPortraitForSkin(me.champion,cosmetics[me.id]);
  const championSwaps=useChampionSwaps(state.gameId,[me,opp],id=>{const p=id===me.id?me:opp;return championSwapArt(p.champion,cosmetics[id],id===me.id,p.health<=5,blackGold);});
  const completeChampionSwap=(playerId:string,id:string)=>{
    const swap=championSwaps.swaps[playerId];
    if(!swap || swap.id!==id)return;
    championCaptions.speakSwap(swap.gameId,playerId,swap.championId,swap.id);
    championSwaps.done(playerId,id);
  };

  const visibleCaption=(playerId:string)=>{
    const line=championCaptions.lines[playerId];
    return line && line.gameId===state.gameId && state.status!=='FINISHED' && !championSwaps.swaps[playerId] && !koSpeechActive && !activePresentationCues.some(c=>c.kind==='TURN'||c.kind==='QUEST_COMPLETE') && !introActive && !effectTargeting && !selectedCardId && !selectedAttackerId && !settingsOpen && !historyOpen && !emoteOpen && !openGraveyardPlayerId && (line.kind!=='QUEST_COMPLETE'||questPresentationAllowed) ? line : undefined;
  };
  // 대사 표시(J): 일반 선수 대사는 말한 카드 위 작은 말풍선이라 가운데 안내를 가리지 않으므로,
  // 선택·대상 지정 중에도 보인다. 레전더리 스포트라이트는 기존 조건 그대로.
  // 공격에 쓰러지는 카드(맞은 쪽·반격당한 쪽)의 대사는 실제로 맞는 순간부터. 때리기도 전에 비명 글이 먼저 뜨지 않게 한다.
  const speechHeld=!!attackAnimation && !attackImpactTriggered && !!wrestlerSpeech[0] && wrestlerSpeech[0].phase!=='ENTER_FIELD' && [attackAnimation.attacker.instanceId,attackAnimation.target?.instanceId].includes(wrestlerSpeech[0].instanceId);
  const speechScreenFree=wrestlerSpeech[0]?.ready && !speechHeld && !koSpeechActive && state.status!=='FINISHED' && !introActive && !settingsOpen && !historyOpen && !emoteOpen && !openGraveyardPlayerId;
  const headIsLegendary=!!wrestlerSpeech[0] && getCardDefinition(wrestlerSpeech[0].definitionId)?.rarity==='LEGENDARY';
  const visibleWrestlerSpeech=speechScreenFree && headIsLegendary && !playError && !attackHint && !effectTargeting && !selectedCardId && !selectedAttackerId && !confirmEndTurn ? wrestlerSpeech[0] : null;
  const bubbleWrestlerSpeech=speechScreenFree && !headIsLegendary ? wrestlerSpeech[0] : null;
  const headSpeech=speechHeld && wrestlerSpeech[0] ? {...wrestlerSpeech[0],ready:false} : wrestlerSpeech[0];
  // 목소리가 있는 대사는 말이 끝날 때까지 글도 같이 보여 준다
  const voiceHold=useLineVoices(state,me.id,headSpeech);
  const speechDuration=Math.max(voiceHold,headSpeech && getCardDefinition(headSpeech.definitionId)?.rarity==='LEGENDARY' ? legendaryDialogueDuration(headSpeech.text) : 2600);
  const speechShownAt=React.useRef({id:'',at:0});
  React.useEffect(()=>{
    if(!headSpeech?.ready)return;
    if(speechShownAt.current.id!==headSpeech.id)speechShownAt.current={id:headSpeech.id,at:Date.now()};
    const id=headSpeech.id, deadline=speechShownAt.current.at+speechDuration;
    // The queue owns expiry. Hiding/remounting a presentation must not restart it.
    const expire=()=>setWrestlerSpeech(lines=>lines.filter(line=>line.id!==id));
    const resume=()=>{if(Date.now()>=deadline)expire();};
    const timer=window.setTimeout(expire,Math.max(0,deadline-Date.now()));
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('pageshow',resume);
    return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('pageshow',resume);};
  },[state.gameId,headSpeech?.id,headSpeech?.ready,speechDuration]);
  const legendarySpotlight=!!visibleWrestlerSpeech && getCardDefinition(visibleWrestlerSpeech.definitionId)?.rarity==="LEGENDARY";
  const [observerVisible,setObserverVisible]=React.useState(false);
  const observerCommandAvailable=!tutorialGuide&&!playError&&!interactionStatus&&!attackHint&&!confirmEndTurn&&!effectTargeting&&!otherEffectTargeting&&!selectedUpgradeHint&&!contextGuide.text&&!selectedAttackerId&&!selectedHandCard&&(controlsSeen||!isMyTurn);
  const observerBlocked=state.status!=='IN_PROGRESS'||!!(introActive||mulliganOpen||mulliganExit||tutorialGuide||settingsOpen||historyOpen||emoteOpen||openGraveyardPlayerId||effectTargeting||otherEffectTargeting||selectedCardId||selectedAttackerId||cardChoiceDialogOpen||abilityDetails||effectDetails||confirmEndTurn||playError||attackHint||visibleWrestlerSpeech||bubbleWrestlerSpeech||koSpeechActive||Object.keys(championCaptions.lines).length);
  const wrestlerDialogue=visibleWrestlerSpeech ? <WrestlerDialogue key={visibleWrestlerSpeech.id} speech={visibleWrestlerSpeech} definition={getCardDefinition(visibleWrestlerSpeech.definitionId)} cosmetics={cosmetics} selfId={me.id} durationMs={speechDuration} onComplete={()=>setWrestlerSpeech(lines=>lines.filter(line=>line.id!==visibleWrestlerSpeech.id))} /> : null;
  // 피니셔 준비 후 그림이 바뀌지 않으므로(12-09) 각성 그림을 미리 받지 않는다.

  function closeSettings() {
    setSettingsOpen(false);
    setSurrenderConfirming(false);
  }

  // 카드가 화면에 붙는 순간(React 반영 도중) 위치를 재면 카드마다 레이아웃이 강제 계산된다.
  // 붙을 때의 위치는 다음 프레임에 한 번에 모아서 잰다. 떠날 때의 마지막 위치 측정은 그대로 유지.
  const pendingPositionReads = React.useRef(new Map<string, () => void>());
  const positionReadFrame = React.useRef(0);
  const queuePositionRead = (key: string, read: () => void) => {
    pendingPositionReads.current.set(key, read);
    if (positionReadFrame.current) return;
    positionReadFrame.current = requestAnimationFrame(() => {
      positionReadFrame.current = 0;
      const reads = [...pendingPositionReads.current.values()];
      pendingPositionReads.current.clear();
      for (const read of reads) read();
    });
  };
  React.useEffect(() => () => cancelAnimationFrame(positionReadFrame.current), []);
  // 2026-12-20: 붙을 때 한 번만 재면 그 뒤 판 배치가 자리 잡기 전 위치를 기억한다(소멸·파괴 연출이 엉뚱한 칸에서 터짐).
  // 화면이 그려지고 잠잠해지면(0.5초 뒤) 판 위 카드 자리를 한 번에 다시 잰다(최대 8장, 계속 그려지는 동안엔 미룬다).
  const boardRemeasureTimer = React.useRef(0);
  React.useEffect(() => {
    window.clearTimeout(boardRemeasureTimer.current);
    boardRemeasureTimer.current = window.setTimeout(() => queuePositionRead('board:*', () => {
      for (const [cardId, node] of boardCardRefs.current) {
        if (!node.isConnected) continue;
        const rect = node.getBoundingClientRect();
        if (rect.width > 0) lastCardPositionsRef.current.set(cardId, { left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      }
    }), 500);
  });
  React.useEffect(() => () => window.clearTimeout(boardRemeasureTimer.current), []);
  function setHandCardRef(cardId: string, element: HTMLDivElement | null) {
    if (element) { handCardRefs.current.set(cardId, element); queuePositionRead('hand:' + cardId, () => { if (element.isConnected) lastHandPositionsRef.current.set(cardId, element.getBoundingClientRect()); }); }
    else { const old=handCardRefs.current.get(cardId); if(old?.isConnected)lastHandPositionsRef.current.set(cardId,old.getBoundingClientRect()); handCardRefs.current.delete(cardId); }
  }

  function setBoardSlotRef(slot: number, element: HTMLDivElement | null) {
    if (element) boardSlotRefs.current.set(slot, element);
    else boardSlotRefs.current.delete(slot);
  }

  function setOpponentBoardSlotRef(slot: number, element: HTMLDivElement | null) {
    if (element) opponentBoardSlotRefs.current.set(slot, element);
    else opponentBoardSlotRefs.current.delete(slot);
  }

  function setBoardCardRef(cardId: string, element: HTMLDivElement | null) {
    const remember = (node: HTMLDivElement) => {
      const rect = node.getBoundingClientRect();
      lastCardPositionsRef.current.set(cardId, { left: rect.left, top: rect.top, width: rect.width, height: rect.height });
    };
    if (element) { boardCardRefs.current.set(cardId, element); queuePositionRead('board:' + cardId, () => { if (element.isConnected) remember(element); }); }
    // 떠나는 순간에 재면, 같은 줄 카드가 여러 장 한꺼번에 빠질 때 앞 카드가 먼저 빠져 뒤 카드가 왼쪽으로 밀린 자리를 잰다
    // (2026-12-20 소멸 연출이 모두 첫 칸에서 터지던 원인). 이미 잰 자리가 있으면 그것을 쓴다.
    else { const old = boardCardRefs.current.get(cardId); if (old?.isConnected && !lastCardPositionsRef.current.has(cardId)) remember(old); boardCardRefs.current.delete(cardId); }
  }
  // 잔렉 방지: 카드마다 '고정된' 연결 함수를 써서, 화면이 다시 그려질 때마다
  // 모든 카드 위치를 다시 재지 않게 한다 (카드가 새로 생기거나 사라질 때만 잰다).
  const stableRefCallbacks = React.useRef(new Map<string, (element: HTMLDivElement | null) => void>());
  const stableCardRef = (kind: 'hand' | 'board', cardId: string) => {
    const key = kind + ':' + cardId;
    let callback = stableRefCallbacks.current.get(key);
    if (!callback) {
      callback = (element) => (kind === 'hand' ? setHandCardRefLive.current : setBoardCardRefLive.current)(cardId, element);
      stableRefCallbacks.current.set(key, callback);
    }
    return callback;
  };
  const setHandCardRefLive = React.useRef(setHandCardRef); setHandCardRefLive.current = setHandCardRef;
  const setBoardCardRefLive = React.useRef(setBoardCardRef); setBoardCardRefLive.current = setBoardCardRef;

  function cuePosition(cue: { kind: string; cardInstanceId?: string; playerId?: string; championId?: string }) {
    const cardElement = cue.cardInstanceId
      ? boardCardRefs.current.get(cue.cardInstanceId) ?? handCardRefs.current.get(cue.cardInstanceId)
      : undefined;
    if (cardElement) {
      const rect = cardElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { left: rect.left + rect.width / 2, top: rect.top + rect.height * 0.35 };
      }
    }
    if (cue.cardInstanceId) {
      const rect = lastCardPositionsRef.current.get(cue.cardInstanceId);
      if (rect) return { left: rect.left + rect.width / 2, top: rect.top + rect.height * 0.35 };
    }
    if (cue.playerId === me.id || cue.championId === me.champion?.id) {
      const rect = playerChampionRef.current?.getBoundingClientRect();
      if (rect) return { left: rect.left + rect.width / 2, top: rect.top + rect.height * 0.35 };
    }
    if (cue.playerId === opp.id || cue.championId === opp.champion?.id) {
      const rect = championRef.current?.getBoundingClientRect();
      if (rect) return { left: rect.left + rect.width / 2, top: rect.top + rect.height * 0.35 };
    }
    if (cue.kind === "QUEST_COMPLETE") {
      return { left: viewportWidth() / 2, top: viewportHeight() / 2 };
    }
    return { left: viewportWidth() / 2, top: viewportHeight() * 0.42 };
  }

  function currentCards(nextState: GameState) {
    const cards = new Map<string, CardInstance>();
    for (const player of nextState.players) {
      for (const card of [
        ...player.hand,
        ...player.deck,
        ...player.graveyard,
        ...player.removedFromGame,
        ...player.board,
      ]) {
        // Local engine helpers can mutate card objects before publishing the
        // next state. Keep primitive visual state independent of those objects.
        if (card) cards.set(card.instanceId, {...card,keywords:[...card.keywords]});
      }
    }
    return cards;
  }

  function attackGeometry(targetElement: HTMLDivElement | null) {
    const attackerElement = selectedAttackerId
      ? boardCardRefs.current.get(selectedAttackerId)
      : undefined;
    if (!attackerElement || !targetElement) return undefined;
    return {
      source: rectSnapshot(attackerElement.getBoundingClientRect()),
      target: rectSnapshot(targetElement.getBoundingClientRect()),
    };
  }

  function handleAttackCardTarget(cardId: string) {
    if (effectTargeting) {
      onEffectTarget(cardId);
      return;
    }
    if (!selectedAttackerId) return;
    if (!legalAttackTargets.has(cardId)) {
      // 2026-12-12: 도발에 막힌 경우 도발 선수의 방패가 빛나고 흔들린다
      const tauntIds = opp.board.filter((card): card is CardInstance => Boolean(card) && getActiveCardKeywords(card!).includes('TAUNT') && legalAttackTargets.has(card!.instanceId)).map(card => card.instanceId);
      if (tauntIds.length) {
        fxTauntDeny(tauntIds.map(id => boardCardRefs.current.get(id)).filter((node): node is HTMLDivElement => Boolean(node)));
        explainAt(cardId,'도발 선수를 먼저 쓰러뜨려야 해요.');
        return;
      }
      explainAt(cardId,'이 대상은 공격할 수 없어요. 강조된 대상을 선택하세요.');
      return;
    }
    setAttackHint(null);
    onAttackWrestler(cardId, attackGeometry(boardCardRefs.current.get(cardId) ?? null));
  }

  function handleAttackChampion() {
    if (effectTargeting) {
      onEffectTarget(opp.id);
      return;
    }
    if (!selectedAttackerId) return;
    if (!legalAttackTargets.has(opp.id)) {
      { const tauntIds = opp.board.filter((card): card is CardInstance => Boolean(card) && getActiveCardKeywords(card!).includes('TAUNT') && legalAttackTargets.has(card!.instanceId)).map(card => card.instanceId);
        if (tauntIds.length && !opponentChampionProtected) { fxTauntDeny(tauntIds.map(id => boardCardRefs.current.get(id)).filter((node): node is HTMLDivElement => Boolean(node))); explainAt(opp.id,'도발 선수를 먼저 쓰러뜨려야 해요.'); return; } }
      explainAt(opp.id,opponentChampionProtected ? '챔피언 토큰이 보호하는 동안 본체를 공격할 수 없어요.' : '이 대상은 공격할 수 없어요. 강조된 대상을 선택하세요.');
      return;
    }
    setAttackHint(null);
    onAttackPlayer(attackGeometry(championRef.current));
  }

  function handlePlaySlot(slot: BoardSlotIndex) {
    if (!selectedCardId) {
      onSelectSlot(slot);
      return;
    }
    const sourceElement = handCardRefs.current.get(selectedCardId);
    const targetElement = boardSlotRefs.current.get(slot);
    const source = sourceElement ? rectSnapshot(sourceElement.getBoundingClientRect()) : undefined;
    const target = targetElement ? rectSnapshot(targetElement.getBoundingClientRect()) : undefined;
    onSelectSlot(
      slot,
      source && target ? { source, target } : undefined,
    );
  }

  function handleDragTechnique(cardInstanceId:string,source:CardAnimationRect,point:{x:number;y:number}){
    const contains=(node:HTMLElement|null|undefined)=>{if(!node)return false;const r=node.getBoundingClientRect();return point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom;};
    const targetId=Array.from(boardCardRefs.current).find(([,node])=>contains(node))?.[0]
      ?? (contains(championRef.current)?opp.id:contains(playerChampionRef.current)?me.id:undefined);
    spellDropTargetRef.current=targetId?{cardId:cardInstanceId,targetId,gameId:state.gameId,turn:state.turn,createdAt:performance.now()}:null;
    onUseTechnique(cardInstanceId,source);
  }

  function handleUseTechnique(cardInstanceId: string) {
    spellDropTargetRef.current=null;
    const sourceElement = handCardRefs.current.get(cardInstanceId);
    if (!sourceElement) return;
    onUseTechnique(cardInstanceId, rectSnapshot(sourceElement.getBoundingClientRect()));
  }

  // Keep the action with its card, outside the card artwork motion layer.
  const techniqueUseAction = selectedHandCard?.cardType === 'TECHNIQUE' && !effectTargeting ? (
    <SpellUseButton key={selectedHandCard.instanceId}
      title={`${getCardDefinition(selectedHandCard.definitionId)?.name ?? '주문'} · ${selectedHandCard.currentCost} 골드`}
      disabled={!isMyTurn || !canEndTurn || !playableHandIds.has(selectedHandCard.instanceId) || !!interactionStatus || introActive || !!playAnimation || !!attackAnimation}
      onUse={()=>handleUseTechnique(selectedHandCard.instanceId)} />
  ) : null;

  const opponentZones = (<ZoneStack
                    className="ko-opponent-zones" cosmeticLoadout={cosmetics[opp.id]}
                   deckRef={opponentDeckRef}
                   deckCount={opp.deck.length}
                   graveyardCount={opp.graveyard.length}
                   isOpponent
                   onGraveyardClick={() => setOpenGraveyardPlayerId(opp.id)}
                   extra={state.battlefield ? <BattlefieldIndicator state={state}/> : undefined}
                 />);
  const playerZones = (<ZoneStack
                    className="ko-player-zones" cosmeticLoadout={cosmetics[me.id]}
                   deckRef={playerDeckRef}
                   deckCount={me.deck.length}
                   graveyardCount={me.graveyard.length}
                   onGraveyardClick={() => setOpenGraveyardPlayerId(me.id)}
                 />);

  return (
    <BattleCosmeticsContext.Provider value={cosmetics}><RenderCardCatalog.Provider value={getCardDefinition}><CinematicProvider key={state.gameId} allowQuestCompletion={questPresentationAllowed}><SignatureShakeBridge /><AltInspectProvider>
     <div ref={shellRef} data-final-blow={finalCamera} data-tutorial-focus={tutorialFocus} data-quiet-board={combatPreferences.quietBoard} className={`ko-game-shell ko-caption-layout ${blackGold ? `ko-board-preview${backgroundAssetUrl || selectedBackground ? " ko-board-preview--scenic" : " ko-has-table"}` : ""} flex min-h-[100dvh] w-full flex-col overflow-x-hidden overflow-y-auto bg-neutral-950 font-sans text-neutral-100 selection:bg-primary selection:text-black md:overflow-hidden`}>
      <Dialog open={effectDetails && effectTargeting} onOpenChange={setEffectDetails}>
        <DialogContent className="ko-action-explanation-dialog" overlayClassName="ko-action-explanation-overlay">
          <DialogTitle>{effectExplanation?.name ?? '효과 설명'}</DialogTitle>
          <DialogDescription>{effectExplanation?.description || '현재 처리 중인 효과의 대상을 선택해요.'}</DialogDescription>
          <p>{choiceProgress ? `${choiceProgress.step}/${choiceProgress.total} 단계 · ` : ''}{choiceProgress?.target ?? effectExplanation?.target} · {state.targetingState?.minTargets ?? 1}개 선택</p>
          {!!choiceProgress?.selected.length && <p>선택 완료: {choiceProgress.selected.map(c=>c.name).join(' · ')}</p>}
          <p>{choiceProgress?.cost ?? effectExplanation?.cost}</p>
          <p>현재 선택 가능한 대상: {validEffectTargetIds.size}개</p>
        </DialogContent>
      </Dialog>
      <Dialog open={abilityDetails} onOpenChange={setAbilityDetails}>
        <DialogContent className="ko-action-explanation-dialog" overlayClassName="ko-action-explanation-overlay">
          <DialogTitle>고유 능력</DialogTitle>
          <DialogDescription>{abilityExplanation?.targets || '대상 지정 없이 발동하는 능력이에요.'}</DialogDescription>
          {me.champion && <ChampionAbilityInspectContent champion={me.champion} available={championActionReady} unavailableReason={interactionStatus ?? championUnavailableReason}/>}
        </DialogContent>
      </Dialog>
      <BattleCardDrag state={state} enabled={isMyTurn && state.status === 'IN_PROGRESS' && !introActive && !effectTargeting && !settingsOpen && !historyOpen && !emoteOpen && !playAnimation && !attackAnimation && canEndTurn} selectedCardId={selectedCardId} hand={handCardRefs} slots={boardSlotRefs} select={onSelectCard} cancel={id=>{if(selectedCardId===id)onSelectCard(id);}} summon={onSelectSlot} spell={handleDragTechnique} />
      <BattleAttackDrag state={state} enabled={isMyTurn && state.status === 'IN_PROGRESS' && !introActive && !effectTargeting && !settingsOpen && !historyOpen && !emoteOpen && !playAnimation && !attackAnimation && canEndTurn} selectedAttackerId={selectedAttackerId} cards={boardCardRefs} champion={championRef} select={onSelectAttacker} attackCard={onAttackWrestler} attackChampion={onAttackPlayer} />
      {selectedAttackerId && !effectTargeting && !attackAnimation && <AttackAim source={boardCardRefs.current.get(selectedAttackerId)??null} targets={boardCardRefs} champion={championRef.current} championId={opp.id} valid={legalAttackTargets} />}
      <CardRevealPresentation state={state} />
      {cinematicIntro && <CinematicIntro event={cinematicIntro} />}
      {activePresentationCue && <CinematicCue cue={activePresentationCue} state={state} spriteManaged={blackGold} />}
      <BattleCutinLayer request={cutin} state={state} meId={me.id} onDone={() => {if(cutin?.kind==='FINISHER')notifyObserver({gameId:state.gameId,key:cutin.id,kind:'impressed',major:true});setCutin(null);}} />
      <LocalActionFeedback message={!settingsOpen&&!historyOpen&&!emoteOpen?localReason?.message??null:null} node={localReason?.id===me.id?playerChampionRef.current:localReason?.id===opp.id?championRef.current:localReason?handCardRefs.current.get(localReason.id)??boardCardRefs.current.get(localReason.id)??null:null}/>
      <p role="status" aria-live="polite" aria-atomic="true" className="ko-battle-event-reader" data-testid="battle-event-caption">{eventCaption}</p>
      <OverdrawReveal state={state}/>
      {cardChoiceDialogOpen && <BattleCardChoiceDialog key={state.gameId+':'+state.targetingState?.sourceInstanceId+':'+state.targetingState?.effectIndex} state={state} playerId={me.id} onSelect={onEffectTarget}/>}
      {state.status==='IN_PROGRESS' && state.targetingState?.finisherChoice && state.targetingState.playerId===me.id && <FinisherChoiceDialog key={state.gameId+':'+state.targetingState.sourceInstanceId} state={state} playerId={me.id} onConfirm={onEffectTarget}/>}
      {state.status==='IN_PROGRESS' && state.waitingForFinisherCastPlayerId && state.waitingForFinisherCastPlayerId!==me.id && <div role="status" className="pointer-events-none fixed left-1/2 top-4 z-40 -translate-x-1/2 rounded border border-amber-700 bg-neutral-950/95 p-3 text-sm text-amber-200">상대가 피니셔 효과의 대상을 선택하고 있어요.</div>}
      {state.status==='IN_PROGRESS' && state.waitingForChampionChoicePlayerId && state.waitingForChampionChoicePlayerId!==me.id && <div role="status" className="pointer-events-none fixed left-1/2 top-4 z-40 -translate-x-1/2 rounded border border-amber-700 bg-neutral-950/95 p-3 text-sm text-amber-200">상대가 교체할 챔피언을 선택하고 있어요.</div>}
      {state.status==='IN_PROGRESS' && state.waitingForFinisherPlayerId && state.waitingForFinisherPlayerId!==me.id && <div role="status" className="pointer-events-none fixed left-1/2 top-4 z-40 -translate-x-1/2 rounded border border-amber-700 bg-neutral-950/95 p-3 text-sm text-amber-200">상대가 피니셔를 선택하고 있어요.</div>}
      {state.status==='IN_PROGRESS' && state.targetingState?.handAddition && state.targetingState.playerId===me.id && <HandOverflowDialog key={state.gameId+':'+state.targetingState.handAddition.cards[0]?.card.instanceId} state={state} playerId={me.id} onConfirm={onEffectTarget}/>}
      {state.status==='IN_PROGRESS' && state.waitingForProgramPlayerId && state.waitingForProgramPlayerId!==me.id && <div role="status" className="pointer-events-none fixed left-1/2 top-4 z-40 -translate-x-1/2 rounded border border-amber-700 bg-neutral-950/95 p-3 text-sm text-amber-200">상대가 업그레이드 효과의 대상을 선택하고 있어요.</div>}
      {state.status==='IN_PROGRESS' && (state.waitingForHandDiscardPlayerId && state.waitingForHandDiscardPlayerId!==me.id || state.targetingState?.handAddition && state.targetingState.playerId!==me.id) && <div role="status" className="pointer-events-none fixed left-1/2 top-4 z-40 -translate-x-1/2 rounded border border-amber-700 bg-neutral-950/95 p-3 text-sm text-amber-200">상대가 손패에서 버릴 카드를 선택하고 있어요.</div>}
      <ActionHistory state={state} viewerPlayerId={presentationPlayerId ?? me.id} mobileOpen={historyOpen} onMobileClose={() => setHistoryOpen(false)} />

      {blackGold && !backgroundAssetUrl && !selectedBackground && <TableScene ambientTone={state.battlefield?.activatedAtTurn !== undefined ? battlefieldTone(battlefieldDefinition(state)?.effect?.type) : undefined} />}
      {blackGold && <BattleObserver gameId={state.gameId} turn={state.turn} blocked={observerBlocked} busy={!!(visualInputBusy||cutin||activePresentationCues.length||playAnimation||attackAnimation||generatedPlayAnimations.length||cardLeaveAnimations.length)} commandAvailable={observerCommandAvailable} onVisible={setObserverVisible}/>}
      {blackGold && <AudienceLayer captionHost={commentaryHost} captionsAllowed={!observerVisible&&!interactionStatus&&!introActive&&!effectTargeting&&!Object.keys(championCaptions.lines).length&&!activePresentationCues.some(c=>c.kind==='TURN'||c.kind==='QUEST_COMPLETE')} gameId={state.gameId} tension={audienceTension} lowHp={audienceLow} finished={state.status==='FINISHED'} />}
      {/* Background Ambience */}
      <div className="ko-cinematic-background pointer-events-none absolute inset-0 z-0 bg-neutral-950">
        {(backgroundAssetUrl || selectedBackground) && (
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: `url("${backgroundAssetUrl ?? selectedBackground?.assetUrl}")` }}
          />
        )}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(26,26,36,0.08)_0%,_rgba(5,5,5,0.18)_100%)]" />
      </div>

      <div data-effect-targeting={Boolean(effectTargeting&&state.targetingState?.playerId===me.id)} data-hand-selection={Boolean(selectedCardId)} data-active-side={isMyTurn ? "player" : "opponent"} data-targeting={Boolean(effectTargeting || selectedAttackerId)} onClick={event=>{const target=event.target as Element;if(target!==event.currentTarget&&!target.matches('.ko-opponent-board-row,.ko-player-board-row,.ko-board-cards'))return;if(effectTargeting){if((!(state.targetingState?.catalogChoice || state.targetingState?.championChoice) && !((isVariableTargetSelection(state.targetingState))) && !hasPendingProgram(state) && (!hasPendingFinisherCast(state) || state.targetingState?.cancelable))&&!state.targetingState!.finisherChoice&&!state.targetingState!.handAddition&&!state.targetingState!.championRewardReplacement&&(!hasCommittedFusion(state.targetingState)||state.targetingState!.cancelable))onCancelEffectTargeting();}else if(selectedCardId)onSelectCard(selectedCardId);else if(selectedAttackerId)onSelectAttacker(selectedAttackerId);}} data-critical={me.health > 0 && me.health <= 5} className={`ko-game-stage ko-caption-stage ${blackGold ? "ko-champion-arena" : ""} relative mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-1 flex-col justify-between pb-0 pt-2 md:h-[100dvh] md:min-h-0 md:pt-4 `} style={{
        '--shake-direction': attackAnimation?.geometry
          ? Math.sign(attackAnimation.geometry.target.left - attackAnimation.geometry.source.left) || 1
          : 1,
      } as React.CSSProperties}>

         {blackGold && <><BattleAttention state={state}/></>}
         <TargetSelectionFocus active={Boolean(effectTargeting&&!abilityDetails&&!effectDetails&&!cardChoiceDialogOpen&&!state.targetingState?.finisherChoice&&!state.targetingState?.handAddition&&state.targetingState?.playerId===me.id&&!introActive&&!settingsOpen&&!historyOpen&&!emoteOpen&&!me.graveyard.some(card=>validEffectTargetIds.has(card.instanceId)))} ids={[...validEffectTargetIds,...selectedEffectTargetIds]} selfId={me.id} opponentId={opp.id} hand={handCardRefs} board={boardCardRefs} self={playerChampionRef} opponent={championRef}/>
         <BattleZoneVisuals state={state} hand={handCardRefs} board={boardCardRefs} introActive={introActive}/>
         {/* TOP BAR: Opponent Info */}
         <div className="ko-opponent-header relative z-[90] h-24 shrink-0 px-2 md:h-32 md:px-4">
            {/* Opponent Hand: centered like the player's hand */}
              <div
                ref={opponentHandRef}
                className="ko-opponent-hand absolute left-1/2 top-0 z-[100] flex -translate-x-1/2 items-start -space-x-2 md:-space-x-4"
              >
               {opp.hand.length === 0 ? (
                 <span className="text-xs font-bold text-neutral-600">손패 없음</span>
               ) : (
                 /* 2026-12-17: 카드가 겹쳐 아이콘 하나처럼 보여도 상대 손패 수가 한눈에 보이게 숫자를 붙인다. */
                 <>{opp.hand.map((_, i) => (
                   <div key={`opp-hand-${i}`} className="relative flex h-14 w-10 rotate-2 transform items-center justify-center overflow-hidden rounded-sm border-2 border-neutral-600 bg-neutral-800 shadow-md transition-transform hover:-translate-y-1 hover:rotate-0 md:h-20 md:w-14">
                     <CosmeticBack loadout={cosmetics[opp.id]}/><div className="absolute inset-1 border border-neutral-700/50"></div>
                     <div className="h-6 w-6 rotate-45 border border-neutral-700/50 md:h-8 md:w-8"></div>
                   </div>
                 ))}
                 <span className="ko-opp-hand-count" aria-label={`상대 손패 ${opp.hand.length}장`}>{opp.hand.length}</span></>
               )}
            </div>

            <ChampionCaptionDock playerId={opp.id} self={false} line={compactSpeech||visibleCaption(opp.id)?.kind==='SWAP_IN'?undefined:visibleCaption(opp.id)} onHold={championCaptions.hold} onDismiss={championCaptions.dismiss}/>
            {/* Mirrored opponent HUD */}
            <div className="ko-opponent-hud ml-auto flex w-[180px] flex-col items-end gap-1 md:w-48 md:gap-2">
                  {blackGold && opponentZones}
                  <span className="ko-champion-heading max-w-full truncate text-[11px] font-black text-white md:text-sm" data-testid="text-online-opponent-nickname">
                   {blackGold ? (opponentNickname || "상대") : `${opponentNickname || "상대"} · ${opponentChampionName || opp.champion?.name || "챔피언"}`}
                 </span>
                <div className="ko-champion-core flex items-start gap-2 md:gap-3">
                 <div
                    ref={championRef} data-sig-champion="opponent"
                    data-lethal={lethalOnBoard || undefined}
                    data-champion-owner={opp.id}
                    data-champion-protected={opponentChampionProtected}
                    data-defeated={state.status === "FINISHED" && state.loserId === opp.id}
                    className={`ko-opponent-champion group relative flex h-28 w-20 flex-col items-center justify-center rounded-sm border-2 bg-neutral-900 md:h-40 md:w-28 ${
                      !blackGold && attackImpactTriggered &&
                      attackAnimation?.targetKind === "CHAMPION" &&
                      attackAnimation.damage > 0
                        ? `attack-target-hit--${attackAnimation.damageImpactLevel.toLowerCase()}`
                        : ""
                    } ${
                       (effectTargeting && validEffectTargetIds.has(opp.id)) || (selectedAttackerId && legalAttackTargets.has(opp.id))
                        ? 'cursor-crosshair border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.4)]'
                        : 'border-red-900'
                     } ${activePresentationChampionId === opp.champion?.id || activePresentationCue?.playerId === opp.id ? 'presentation-card-pulse' : ''}`}
                       role="button"
                       tabIndex={0}
                       aria-label="상대 챔피언 대상"
                       aria-description={blackGold ? `${opponentChampionName || opp.champion?.name || '챔피언'}, 체력 ${displayHealth(opponentSurvivalHealth)} / ${opp.champion?.maxHealth ?? 20}${opponentChampionProtected ? ', 무적: 챔피언 토큰이 보호 중' : ''}` : undefined}
                       onClick={effectTargeting
                         ? handleAttackChampion
                         : selectedAttackerId ? handleAttackChampion : undefined}
                       onKeyDown={(event) => {
                         if (event.key !== 'Enter' && event.key !== ' ') return;
                         event.preventDefault();
                         handleAttackChampion();
                       }}
                 >
                   {blackGold && <ChampionPortraitFrame awakened={false} name={opponentChampionName || opp.champion?.name || "챔피언"} health={opponentSurvivalHealth} maxHealth={opp.champion?.maxHealth ?? 20}/>}
                   <CosmeticEmoteOverlay anchor={championRef} playerId={opp.id} event={imageEmotes[opp.id]} hide={hideImageEmotes}/><div className="ko-portrait-window"><ChampionBattleActor key={state.gameId+opp.id+opp.champion?.id} attackActive={Boolean(attackAnimation)} hitContact={attackImpactTriggered} state={state} playerId={opp.id} self={false} framed={blackGold} loadout={cosmetics[opp.id]} portrait={opponentChampionPortrait} original={originalOpponentPortrait} name={opp.champion?.name??"챔피언"}/>{opponentChampionProtected && <ChampionProtection/>}</div>{championSwaps.swaps[opp.id]&&<ChampionSwapSlam key={championSwaps.swaps[opp.id]!.id} swap={championSwaps.swaps[opp.id]!} anchor={championRef} self={false} onComplete={()=>completeChampionSwap(opp.id,championSwaps.swaps[opp.id]!.id)}/>}

                  {selectedAttackerId && (
                    <div className="pointer-events-none absolute inset-0 z-10 bg-black/15" />
                  )}
                  {selectedAttackerId && legalAttackTargets.has(opp.id) && attackBaseDamage >= opponentSurvivalHealth && opponentSurvivalHealth > 0 && !opponentChampionProtected && (
                    <span className="kj-lethal-reticle" aria-hidden="true"><i /><b>K.O.</b></span>
                  )}
                  {selectedAttackerId && legalAttackTargets.has(opp.id) && (
                    <span className={`ko-champion-target-hint pointer-events-none absolute -bottom-4 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded bg-red-950 px-1.5 py-0.5 text-[8px] font-bold text-white ${attackBaseDamage >= opponentSurvivalHealth && opponentSurvivalHealth > 0 && !opponentChampionProtected ? 'kj-lethal-hint' : ''}`}>{attackBaseDamage >= opponentSurvivalHealth && opponentSurvivalHealth > 0 && !opponentChampionProtected ? `KO 가능! 데미지 ${attackBaseDamage}` : `기본 데미지 ${attackBaseDamage}`}</span>
                  )}
                </div>
                <div className="ko-opponent-stats flex w-[76px] shrink-0 flex-col items-start gap-1">
                  <div data-resource="gold" className="w-full rounded border border-neutral-700 bg-neutral-900/80 px-2 py-1 text-right md:px-3">
                    <div className="text-[8px] font-bold text-neutral-500 md:text-[10px]">골드</div>
                    <div className="font-display text-sm font-black text-primary md:text-xl">
                      <MotionNumber palette="gold" value={opp.currentGold} /> / {opponentMaxGold}
                    </div>
                  </div>
                  {!blackGold && <div className="w-full rounded border border-red-800 bg-red-950/80 px-2 py-1 text-right">
                    <div className="text-[7px] font-bold text-red-300 md:text-[9px]">챔피언 체력</div>
                    <div className="font-display text-sm font-black text-white md:text-lg">
                      <MotionNumber value={opponentSurvivalHealth} format={displayHealth} /> / {opp.champion?.maxHealth ?? 20}
                    </div>
                  </div>}
                </div>
              </div>
              {opp.champion?.quest && (
                <Inspectable
                  content={<ChampionQuestInspectContent champion={opp.champion} />}
                  className="ko-opponent-quest"
                >
                  <div tabIndex={0} className={`rounded border px-2 py-1 text-[8px] font-bold md:text-[10px] ${opp.champion.questCompleted ? 'border-rose-400 bg-rose-950/90 text-rose-100' : 'border-purple-900 bg-purple-950/70 text-purple-200'}`}>
                    {opp.champion.quest.finisherChoices?.length ? <FinisherProgress champion={opp.champion} compact/> : <>피니셔 준비 {opp.champion.questCompleted ? '완료' : <><MotionNumber value={championPreparationProgress(opp.champion).current} />/{championPreparationProgress(opp.champion).required}</>}
                     <span className="ko-quest-meter" data-quest-meter={opp.id} aria-hidden="true" data-near={Math.max(0,Math.min(1,championPreparationProgress(opp.champion).current/Math.max(1,championPreparationProgress(opp.champion).required)))>=.8?"true":undefined}><i style={{transform:`scaleX(${Math.max(0,Math.min(1,championPreparationProgress(opp.champion).current/Math.max(1,championPreparationProgress(opp.champion).required)))})`}} /></span>
                    <AwakeningStatus champion={opp.champion} />
                    {!opp.champion.questCompleted && championPreparationProgress(opp.champion).current === championPreparationProgress(opp.champion).required - 1 && <span className="ml-1 text-amber-300">· 달성 임박</span>}</>}
                  </div>
                </Inspectable>
              )}
            </div>
         </div>

         {/* BOARDS AREA */}
          <div className="ko-board-area relative flex min-h-0 flex-1 flex-col items-center justify-center gap-4 py-2 md:gap-6 md:py-4">
            {/* 2026-12-12: 전장 발동 중에는 판 가장자리에 전장 성격에 맞는 은은한 빛(조용히 숨 쉬듯). 조작을 막지 않는다. */}

            {!blackGold && effectTargeting && <div role="status" className="pointer-events-none absolute left-1/2 top-0 z-[115] max-w-[74vw] -translate-x-1/2 rounded border border-amber-400/70 bg-black/90 px-3 py-1 text-center text-[11px] font-bold text-amber-100 shadow-lg md:text-sm">
              {state.targetingState?.fusion?.stage === 'CHOOSE' ? '합체할 다른 아군 선수 1장을 선택하세요.' : state.targetingState?.championRewardReplacement ? '토큰 소환: 돌려보낼 아군 선수 1장을 선택하세요.' : <>{state.targetingState?.pendingAction?.type === 'USE_CHAMPION_ABILITY' ? me.champion?.name : state.cardPool?.find((card) => card.id === state.targetingState?.sourceCard?.definitionId)?.name ?? getCardDefinition(state.targetingState?.sourceCard?.definitionId ?? '')?.name ?? '선수'} 효과의 대상을 선택하세요</>}
            </div>}

             {/* Opponent Board + Zones */}
              <div className="ko-opponent-board-row flex w-full items-center justify-center gap-2 md:gap-4">
                 <div className="ko-board-cards flex gap-2 md:gap-4">
               {opp.board.map((card, i) => (
                 <BoardSlot
                   key={`opp-board-${i}`} cosmeticOwnerId={opp.id}
                   card={heldBoardCard(card)}
                   isOpponent={true}
                   slotIndex={i as BoardSlotIndex}
                   selectable={false}
                   selected={false}
                   attackReady={!!card && !!selectedAttackerId && legalAttackTargets.has(card.instanceId)}
                    attackSelectionActive={!!selectedAttackerId && !effectTargeting}
                    attackReason={undefined}
                    targetingActive={!!effectTargeting}
                    presentationActive={activePresentationCardId === card?.instanceId || (!!effectTargeting && state.targetingState?.sourceInstanceId === card?.instanceId)}
                     targetable={!!card && (effectTargeting ? validEffectTargetIds.has(card.instanceId) : !!selectedAttackerId && legalAttackTargets.has(card.instanceId))}
                    attackPreview={undefined}
                    activeReady={false}
                    activeUsable={false}
                    onUseActive={() => undefined}
                      slotRef={(element) => setOpponentBoardSlotRef(i, element)}
                     cardRef={card ? stableCardRef('board', card.instanceId) : undefined}
                     hit={Boolean(
                       attackImpactTriggered &&
                       attackAnimation && attackAnimation.damage > 0 &&
                       attackAnimation?.targetKind === "CARD" &&
                       attackAnimation.target?.instanceId === card?.instanceId,
                     )}
                      animating={
                        (!!card && !!playAnimation && playAnimation.card.instanceId === card.instanceId && !landedPlayIds.has(playAnimation.card.instanceId)) ||
                        activeGeneratedPlays.some((animation) => animation.card.instanceId === card?.instanceId && !landedPlayIds.has(animation.card.instanceId)) || (signatureSummonHold && generatedPlayAnimations.some((animation) => animation.card.instanceId === card?.instanceId)) ||
                        attackAnimation?.attacker.instanceId === card?.instanceId ||
                        attackAnimation?.target?.instanceId === card?.instanceId
                      }
                     hitImpactLevel={attackAnimation?.damageImpactLevel}
                     onClick={(id) => handleAttackCardTarget(id as string)}
                 />
               ))}
                </div>
                  {!blackGold && opponentZones}
            </div>

           <aside className="ko-game-controls absolute right-2 top-36 z-[110] flex w-24 flex-col items-stretch gap-2 rounded border border-neutral-800 bg-black/85 p-2 shadow-2xl backdrop-blur-md md:fixed md:right-4 md:top-1/2 md:w-32 md:-translate-y-1/2 md:p-3">
              <button
                type="button"
                aria-label="설정 열기"
                aria-expanded={settingsOpen}
                onClick={() => {
                  setSettingsOpen((open) => !open);
                  setSurrenderConfirming(false);
                }}
                className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-[10px] font-bold text-neutral-300 transition-colors hover:border-primary hover:text-primary md:text-xs"
              >
                <Settings aria-hidden="true" className="inline h-3.5 w-3.5 align-[-2px]" /> 설정
              </button>
              <button type="button" data-testid="button-battle-match-history" aria-label="경기 로그 열기" aria-expanded={historyOpen} onClick={() => setHistoryOpen(true)} className="ko-battle-log-button border border-amber-700 bg-black text-amber-200"><ScrollText aria-hidden="true" className="h-4 w-4" /><span>로그</span></button>
             {effectTargeting && (
               <div className="ko-effect-target-controls rounded border border-amber-500 bg-amber-950/90 px-2 py-2 text-center text-[10px] font-bold text-amber-100">
                 <strong className="block break-keep text-amber-200">{state.targetingState!.pendingAction?.type === 'USE_CHAMPION_ABILITY'
                   ? '고유 능력'
                   : state.targetingState!.sourceCard?.definitionId
                     ? `${state.cardPool?.find((card) => card.id === state.targetingState!.sourceCard!.definitionId)?.name ?? getCardDefinition(state.targetingState!.sourceCard!.definitionId)?.name ?? '선수'}의 효과`
                     : '효과'} 발동 중</strong>
                 {effectExplanation?.description && <p className="ko-effect-description">{effectExplanation.description}</p>}
                 {effectExplanation && <p className="ko-effect-description">{choiceProgress&&`${choiceProgress.step}/${choiceProgress.total} 단계 · `}{choiceProgress?.target??effectExplanation.target} · {effectExplanation.cost}</p>}
                 {choiceProgress&&<><p className="ko-effect-description">{choiceProgress.cost}</p>{choiceProgress.selected.length>0&&<p className="ko-effect-description">선택 완료: {choiceProgress.selected.map(c=>c.name).join(' · ')} · 앞 단계는 이미 확정됨</p>}</>}
                 {state.targetingState!.fusion?.stage === 'CHOOSE' ? '합체 대상 선택 · 취소하면 카드와 골드 복원' : state.targetingState!.championRewardReplacement ? '준비 완료 토큰 소환: 돌려보낼 아군 선수 1장을 선택하세요' : <>대상 선택 ({state.targetingState!.selectedTargetIds.length}/{state.targetingState!.minTargets})</>}
                 {state.targetingState!.championRewardReplacement && <span className="block">손패가 가득 차면 기존 손패 1장을 골라 버린 뒤 받아요.</span>}
                 <span className="mt-1 block text-[9px] text-amber-200/80">금색으로 강조된 대상만 선택 가능</span>
                 {(!(state.targetingState?.catalogChoice || state.targetingState?.championChoice) && !((isVariableTargetSelection(state.targetingState))) && !hasPendingProgram(state) && (!hasPendingFinisherCast(state) || state.targetingState?.cancelable)) && !state.targetingState!.finisherChoice&&!state.targetingState!.handAddition && !state.targetingState!.championRewardReplacement && (!hasCommittedFusion(state.targetingState) || state.targetingState!.cancelable) && <button type="button" onClick={onCancelEffectTargeting} className="mt-1 block w-full rounded border border-amber-600 px-1 py-0.5 text-[9px]">{choiceProgress?.cancelLabel??'취소'}</button>}
               </div>
             )}
             {!blackGold && effectTargeting && (!(state.targetingState?.catalogChoice || state.targetingState?.championChoice) && !((isVariableTargetSelection(state.targetingState))) && !hasPendingProgram(state) && (!hasPendingFinisherCast(state) || state.targetingState?.cancelable)) && !state.targetingState!.finisherChoice&&!state.targetingState!.handAddition && !state.targetingState!.championRewardReplacement && (!hasCommittedFusion(state.targetingState) || state.targetingState!.cancelable) && (
               <button type="button" onClick={onCancelEffectTargeting} className="ko-mobile-target-cancel hidden rounded border border-amber-600 text-amber-200">취소</button>
             )}
             <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-2 md:flex-col md:items-stretch">
               <div className="text-right md:text-center">
                 <div className="whitespace-nowrap text-base font-black text-amber-300 md:text-xl" data-testid="match-turn-number" aria-label={`현재 ${matchTurnNumber(state.turn)}턴`} title="내 턴과 상대 턴을 한 묶음으로 계산해요.">제 {matchTurnNumber(state.turn)}턴</div>
                 <div className={`text-xs font-black md:text-base ${isMyTurn ? 'text-primary' : 'text-red-400'}`}>
                   {isMyTurn ? '내 턴' : '상대 턴'}
                 </div>
               </div>
               {showTurnTimer && <TurnClockSlot source={turnSecondsRemaining} deadline={turnDeadlineAt} offset={serverOffset} pauseUntil={state.presentationDeadlineAt} />}
            </div>
            <button
              type="button"
              disabled={!canEndTurn || !endTurnAllowed}
              data-actions-remain={Boolean(remainingActions.length&&isMyTurn)}
              data-busy={(isMyTurn && Boolean(interactionStatus)) || undefined}
              data-turn-state={!isMyTurn?undefined:(remainingActions.length||legalActions.some(action=>action.type==='PLAY_WRESTLER'||action.type==='PLAY_TECHNIQUE'))?'moves':'done'}
              aria-label={confirmEndTurn?'남은 행동이 있지만 턴 종료 확정':`턴 종료${remainingActions.length&&isMyTurn?' · 사용 가능한 공격 또는 능력 남음':''}`}
              onClick={(event) => {
                pressButton(event.currentTarget);
                if(selectedCardId||selectedAttackerId){if(selectedCardId)onSelectCard(selectedCardId);if(selectedAttackerId)onSelectAttacker(selectedAttackerId);setAttackHint('선택을 해제했어요. 턴을 끝내려면 다시 눌러주세요.');return;}
                if (readCombatPreferences().confirmEndTurn && remainingActions.length && secondsUntil(turnDeadlineAt,serverOffset,Date.now(),readSeconds(turnSecondsRemaining)) > 10 && !confirmEndTurn) {
                  setConfirmEndTurn(true);
                  return;
                }
                setConfirmEndTurn(false);
                fxEndTurnPress(event.currentTarget);
                onEndTurn();
              }}
              className={`ko-turn-end rounded px-2 py-2 text-[10px] font-black transition-all md:py-3 md:text-sm ${
                canEndTurn
                  ? 'bg-primary text-black shadow-[0_0_12px_rgba(234,179,8,0.3)] hover:bg-yellow-400'
                  : 'cursor-not-allowed bg-neutral-800 text-neutral-600'
              }`}
            >
              {confirmEndTurn ? '그래도 종료' : '턴 종료'}
            </button>
            {!blackGold && confirmEndTurn && <div role="status" className="rounded border border-amber-700 bg-black/90 p-2 text-[10px] text-amber-200">
              공격이나 능력 사용이 남아 있어요.
              <button type="button" className="mt-1 block font-bold underline" onClick={() => setConfirmEndTurn(false)}>계속 플레이</button>
            </div>}
            {!blackGold && interactionStatus && <p role="status" className="text-xs text-amber-200">{interactionStatus}</p>}
            {!blackGold && playError && (
              <div className="absolute right-0 top-full mt-2 w-44 rounded border border-red-500 bg-red-950/95 px-3 py-2 text-[10px] font-bold text-red-200 shadow-xl">
                {playError}
              </div>
            )}
              {!blackGold && attackHint && (
                <div
                  className="absolute right-0 top-full mt-2 w-44 rounded border border-blue-500/70 bg-blue-950/95 px-3 py-2 text-[10px] font-bold text-blue-100 shadow-xl"
                  role="status"
                >
                  {attackHint}
                </div>
              )}
            {blackGold && state.status !== "FINISHED" && <div className="ko-battle-command" data-testid="battle-command-strip" data-quiet={(!tutorialGuide && !playError && !interactionStatus && !attackHint && !confirmEndTurn && !effectTargeting && !otherEffectTargeting && !selectedUpgradeHint && !contextGuide.text && !selectedAttackerId && !selectedHandCard && (controlsSeen || !isMyTurn)) || undefined}>
              {tutorialGuide || (<p role="status" aria-live="polite" className={playError ? 'text-red-200' : ''} title={selectedUpgradeDetail || undefined}>
                {playError || interactionStatus || (selectedUpgradeHint && !effectTargeting && !otherEffectTargeting ? selectedUpgradeHint : null) || attackHint || (confirmEndTurn ? '아직 공격이나 능력 사용이 남아 있어요.'
                  : effectTargeting ? state.targetingState?.fusion?.stage === 'CHOOSE' ? '합체할 다른 아군 선수를 선택하세요.'
                    : state.targetingState?.championRewardReplacement ? '돌려보낼 아군 선수를 선택하세요. 손패가 가득 차면 기존 손패 1장을 골라 버려요.'
                    : `${choiceProgress?`${choiceProgress.step}/${choiceProgress.total} 단계 · `:''}${choiceProgress?.selected.length?`선택 완료: ${choiceProgress.selected.map(c=>c.name).join('·')} · `:''}${effectExplanation?.name??"현재 효과"} · ${choiceProgress?.cost??effectExplanation?.cost??''} · ${choiceProgress?.target??effectExplanation?.target ?? '강조된 대상'} ${state.targetingState?.minTargets ?? 1}개 · ${state.targetingState?.selectedTargetIds.length ?? 0}/${state.targetingState?.minTargets ?? 1}`
                  : otherEffectTargeting ? '상대가 효과의 대상을 선택하고 있어요.'
                  : selectedUpgradeHint ? selectedUpgradeHint
                  : contextGuide.text ? contextGuide.text
                  : !controlsSeen && isMyTurn && !selectedCardId && !selectedAttackerId ? '손패를 빈 칸으로 끌어 소환해요. 조작법은 설정에 있어요.'
                  : eventCaption && !selectedCardId && !selectedAttackerId ? <span aria-hidden="true">{eventCaption}</span>
                  : !isMyTurn ? '상대가 행동하고 있어요.'
                  : selectedAttackerId ? '상대 선수나 챔피언을 선택해 공격하세요.'
                  : selectedHandCard ? selectedHandCard.cardType === 'TECHNIQUE' ? '주문을 사용하거나 대상에게 드래그하세요.' : '빈 슬롯을 선택하거나 드래그해 소환하세요.'
                  : !controlsSeen ? '손패를 빈 칸으로 끌어 소환해요. 조작법은 설정에 있어요.' : '')}
                <span ref={setCommentaryHost} className="ko-commentary-host"/>
              </p>)}
              <AttackForecast state={state} attackerId={selectedAttackerId} valid={legalAttackTargets} board={boardCardRefs} champion={championRef} enabled={!interactionStatus&&!settingsOpen&&!historyOpen&&!emoteOpen&&!attackAnimation&&!effectTargeting&&!confirmEndTurn}/>
              {!tutorialGuide&&contextGuide.text&&!effectTargeting&&!selectedCardId&&!selectedAttackerId&&<button type="button" onClick={contextGuide.dismiss}>안내 확인</button>}
              <div className="ko-battle-command-actions">
              {effectTargeting && effectExplanation && <button type="button" onClick={() => setEffectDetails(true)}>효과 설명</button>}
              {confirmEndTurn ? <button type="button" onClick={() => setConfirmEndTurn(false)}>계속 플레이</button>
                : effectTargeting ? (!(state.targetingState?.catalogChoice || state.targetingState?.championChoice) && !((isVariableTargetSelection(state.targetingState))) && !hasPendingProgram(state) && (!hasPendingFinisherCast(state) || state.targetingState?.cancelable)) && !state.targetingState!.finisherChoice&&!state.targetingState!.handAddition && !state.targetingState!.championRewardReplacement && (!hasCommittedFusion(state.targetingState) || state.targetingState!.cancelable) && <button type="button" onClick={onCancelEffectTargeting}>{choiceProgress?.cancelLabel??'선택 취소'}</button>
                : selectedCardId ? <button type="button" onClick={() => {contextGuide.dismiss();onSelectCard(selectedCardId);}}>선택 취소</button>
                : selectedAttackerId ? <button type="button" onClick={() => {contextGuide.dismiss();onSelectAttacker(selectedAttackerId);}}>선택 취소</button> : !tutorialGuide&&!controlsSeen&&isMyTurn&&!wrestlerDialogue ? <button type="button" onClick={()=>{setControlsSeen(true);try{localStorage.setItem('ko-controls-hint-v1','done');}catch{}}}>확인</button> : null}
              </div>
            </div>}
          </aside>
             {/* My Board + Zones */}
              <div className="ko-player-board-row flex w-full items-center justify-center gap-2 md:gap-4">
                 <div className="ko-board-cards flex gap-2 md:gap-4">
               {me.board.map((card, i) => (
                 <BoardSlot
                   key={`me-board-${i}`}
                   card={heldBoardCard(card)}
                   isOpponent={false} cosmeticOwnerId={me.id}
                   slotIndex={i as BoardSlotIndex}
                   playHint={selectedPlayPreviews.get(i)?.full}
                    selectable={canEndTurn && !!selectedHandCard && selectedHandCard.cardType !== "TECHNIQUE" && !card}
                    slotRef={(element) => setBoardSlotRef(i, element)}
                     cardRef={card ? stableCardRef('board', card.instanceId) : undefined}
                     hit={Boolean(
                       attackImpactTriggered &&
                       attackAnimation && attackAnimation.damage > 0 &&
                       attackAnimation?.targetKind === "CARD" &&
                       attackAnimation.target?.instanceId === card?.instanceId,
                     )}
                    hitImpactLevel={attackAnimation?.damageImpactLevel}
                    animating={
                      (playAnimation?.kind === "WRESTLER" &&
                        playAnimation.card.instanceId === card?.instanceId && !landedPlayIds.has(playAnimation.card.instanceId)) ||
                      activeGeneratedPlays.some((animation) => animation.card.instanceId === card?.instanceId && !landedPlayIds.has(animation.card.instanceId)) || (signatureSummonHold && generatedPlayAnimations.some((animation) => animation.card.instanceId === card?.instanceId)) ||
                         attackAnimation?.attacker.instanceId === card?.instanceId ||
                         attackAnimation?.target?.instanceId === card?.instanceId
                    }
                     selected={card?.instanceId === selectedAttackerId || !!card && selectedEffectTargetIds.has(card.instanceId)}
                    attackReady={!interactionStatus && !!card && getAttackLegality(state, me.id, card.instanceId).allowed}
                    attackSelectionActive={attackerSelectionActive}
                    attackReason={card
                      ? (() => {
                          const legality = getAttackLegality(state, me.id, card.instanceId);
                          return legality.allowed ? undefined : legality.message;
                        })()
                      : undefined}
                    targetingActive={!!effectTargeting}
                    presentationActive={activePresentationCardId === card?.instanceId || (!!effectTargeting && state.targetingState?.sourceInstanceId === card?.instanceId)}
                    targetable={!!card && !!effectTargeting && validEffectTargetIds.has(card.instanceId)}
                     activeReady={!!card && !card.isSilenced && !card.isAbilityDisabled && card.abilities.some(ability => ability.trigger === 'ACTIVE')}
                     activeUsable={!interactionStatus && !!card && legalActiveCardIds.has(card.instanceId)}
                     onUseActive={() => {if(interactionStatus)explainAt(card!.instanceId,interactionStatus);else onUseActive(card!.instanceId);}}
                   onClick={(idOrIdx) => {
                      if (typeof idOrIdx === 'string') {
                        if(interactionStatus){explainAt(idOrIdx,interactionStatus);return;}
                        if (effectTargeting) {
                          onEffectTarget(idOrIdx);
                        } else {
                           if (
                             attackerSelectionActive &&
                             card &&
                             !getAttackLegality(state, me.id, card.instanceId).allowed
                           ) {
                              const legality = getAttackLegality(state, me.id, card.instanceId);
                              if(!legality.allowed)explainAt(card.instanceId,legality.message);else setAttackHint(null);
                             return;
                           }
                           setAttackHint(null);
                           onSelectAttacker(idOrIdx);
                        }
                      }
                      else handlePlaySlot(idOrIdx as BoardSlotIndex);
                   }}
                 />
               ))}
                </div>
                  {!blackGold && playerZones}
            </div>
         </div>



           {settingsOpen && (
             <>
               <div
                 data-capture-exclude className="fixed inset-0 z-[150]"
                 aria-hidden="true"
                 onClick={closeSettings}
               />
               <div
                 role="dialog"
                 aria-modal="true"
                 data-capture-exclude aria-label="게임 설정"
                  className="ko-settings-dialog fixed right-2 z-[151] w-56 rounded-lg border border-neutral-700 bg-neutral-950 p-4 shadow-2xl md:right-40"
                 style={{top:"50%",maxHeight:"calc(100dvh - 24px)",overflowY:"auto",transform:"translateY(-50%)",translate:"none"}}
                 onClick={(event) => event.stopPropagation()}
               >
                 <div className="mb-3 flex items-center justify-between border-b border-neutral-800 pb-2">
                   <h2 className="text-sm font-black text-white">설정</h2>
                   <button
                     type="button"
                     aria-label="설정 닫기"
                     onClick={closeSettings}
                     className="min-h-11 min-w-11 rounded px-2 py-1 text-neutral-400 hover:bg-neutral-800 hover:text-white"
                   >
                     ×
                   </button>
                 </div>
                 {!surrenderConfirming ? (
                   <div className="space-y-3">
                     {adminTestTools && <section aria-label="관리자 테스트 도구" className="border-b border-amber-800 pb-3" onClick={event=>{if((event.target as HTMLElement).closest('button'))closeSettings();}}>{adminTestTools}</section>}
                     {/* 설정을 용도별로 묶는다(Q). 각 항목의 동작·저장값은 그대로. */}
                     <section aria-label="도움말 · 기록" className="ko-settings-group ko-settings-group--help space-y-2">
                       <h3 className="ko-settings-group__title">도움말 · 기록</h3>
                       <button type="button" onClick={() => { closeSettings(); setTutorialStep(0); }}
                       className="w-full rounded border border-amber-600 bg-amber-950/40 px-3 py-2 text-xs font-black text-amber-200">
                       빠른 조작 안내
                     </button>
                       <GameGuideDialogTrigger/>
                       <button type="button" data-testid="button-open-match-history" className="min-h-10 w-full border border-amber-700 bg-black px-3 text-left text-xs font-bold text-amber-300" onClick={() => { setSettingsOpen(false); setHistoryOpen(true); }}>경기 로그 보기</button>
                       {onBattleInfo&&<button type="button" className="min-h-12 w-full border border-primary bg-black px-3 text-primary" onClick={()=>{setSettingsOpen(false);onBattleInfo();}}>능력·유물 정보</button>}
                       <div data-testid="player-battle-tools" className="flex shrink-0 flex-col gap-2 text-amber-100"><label className="text-xs">손패 정렬 <select aria-label="손패 정렬" className="min-h-11 bg-neutral-950" value={handSort} onChange={e=>setHandSort(e.target.value)}><option value="DRAW">획득순</option><option value="COST">비용순</option></select></label><HandReader state={state} definition={getCardDefinition}/><BattleHelp/><PublicCards state={state} ids={publicCardIds}/><SaveBattleImage state={state}/></div>
                     </section>
                     <section aria-label="소리 · 진동" className="ko-settings-group space-y-3">
                       <h3 className="ko-settings-group__title">소리 · 진동</h3>
                       <label className="flex items-center justify-between gap-3 text-xs font-bold text-neutral-300">
                       {/* '음소거 OFF'(=음악 켜짐)가 헷갈려서 '배경 음악 켜짐/꺼짐'으로(2026-12-12) */}
                       <span>배경 음악</span>
                       <button
                         type="button"
                         role="switch"
                         aria-label="배경 음악 켜기"
                         aria-checked={!bgmMuted}
                         onClick={() => onBgmMutedChange(!bgmMuted)}
                         className={`rounded-full border px-3 py-1 text-[10px] font-black transition-colors ${
                           bgmMuted
                             ? 'border-neutral-700 bg-neutral-800 text-neutral-400'
                             : 'border-primary bg-primary text-black'
                         }`}
                       >
                         {bgmMuted ? '꺼짐' : '켜짐'}
                       </button>
                     </label>
                       <label className="block text-xs font-bold text-neutral-300">
                       <span className="flex items-center justify-between gap-3">
                         <span>배경 음악 볼륨</span>
                         <span className="text-[10px] text-amber-300">{bgmVolume}%</span>
                       </span>
                       <input
                         type="range"
                         min="0"
                         max="100"
                         step="1"
                         value={bgmVolume}
                         onChange={(event) => onBgmVolumeChange(Number(event.target.value))}
                         className="mt-2 w-full accent-amber-400"
                         aria-label="배경 음악 볼륨"
                       />
                     </label>
                       <SfxVolumeControl />
                       <EntranceVolumeControl />
                       <VoiceVolumeControl />
                       <label className="flex items-center justify-between gap-2 text-xs font-bold text-neutral-300">
                       모바일 진동
                       <input type="checkbox" checked={hapticsEnabled} className="h-4 w-4 accent-amber-400"
                         onChange={(event) => {
                           setHapticsEnabled(event.target.checked);
                           try { window.localStorage.setItem('ko-match-haptics', event.target.checked ? 'on' : 'off'); } catch { /* optional */ }
                         }} />
                     </label>
                     </section>
                     <ScreenShakeSetting /><CombatSettings />
                     <section aria-label="경기" className="ko-settings-group space-y-2">
                       <h3 className="ko-settings-group__title">경기</h3>
                       {onReturnToAdmin && (
                        <button
                          type="button"
                          onClick={onReturnToAdmin}
                          className="w-full rounded border border-amber-700 bg-amber-950/40 px-3 py-2 text-xs font-black text-amber-200 transition-colors hover:bg-amber-900/60"
                        >
                          관리자로 돌아가기
                        </button>
                      )}
                       {onReturnToMainMenu && (
                         <button
                           type="button"
                           data-testid="button-return-to-main-menu-settings"
                           onClick={onReturnToMainMenu}
                           className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-black text-neutral-200 transition-colors hover:border-amber-500 hover:bg-neutral-800 hover:text-amber-200"
                         >
                           메인 화면으로
                         </button>
                       )}
                     <button
                       type="button"
                       disabled={state.status === 'FINISHED'}
                       onClick={() => setSurrenderConfirming(true)}
                       className="w-full rounded border border-red-900 bg-red-950/50 px-3 py-2 text-xs font-black text-red-300 transition-colors hover:bg-red-900/70 disabled:cursor-not-allowed disabled:opacity-40"
                     >
                       항복
                     </button>
                     </section>
                   </div>
                 ) : (
                   <div className="space-y-3">
                     <p className="text-xs font-bold leading-5 text-neutral-200">
                       정말 항복할까요?<br />
                       항복하면 이번 게임에서 패배해요.
                     </p>
                     <div className="flex gap-2">
                       <button
                         type="button"
                         onClick={() => {
                           closeSettings();
                           onSurrender();
                         }}
                         className="flex-1 rounded bg-red-700 px-2 py-2 text-[11px] font-black text-white hover:bg-red-600"
                       >
                         항복하기
                       </button>
                       <button
                         type="button"
                         onClick={() => setSurrenderConfirming(false)}
                         className="flex-1 rounded border border-neutral-700 px-2 py-2 text-[11px] font-bold text-neutral-300 hover:bg-neutral-800"
                       >
                         취소
                       </button>
                     </div>
                   </div>
                 )}
               </div>
             </>
           )}

          {onMulligan && !introActive && !mulliganExit && canMulligan(state, state.players[0].id) && (
            <MulliganStage
              key={state.gameId}
              hand={state.players[0].hand}
              nameOf={(card) => getCardDefinition(card.definitionId)?.name ?? '카드'}
              seconds={mulliganSeconds}
              selection={mulliganSelection}
              onToggle={(id) => setMulliganSelection((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id])}
              onKeep={() => submitMulligan([])}
              onConfirm={() => submitMulligan(mulliganSelection)}
              confirmDisabled={mulliganSelection.length > state.players[0].deck.length}
              renderCard={renderMulliganCard}
              back={mulliganBack}
            />
          )}
          {mulliganExit && (
            <MulliganExitStage key={mulliganExit.startedAt} exit={mulliganExit} hand={state.players[0].hand} renderCard={renderMulliganCard} back={mulliganBack} />
          )}
          {onMulligan && !introActive && !mulliganExit && state.openingMulligan && me.mulliganUsed && (
            <div className="fixed inset-0 z-[205] flex items-center justify-center bg-black/75 p-4" role="status">
              <div className="rounded-xl border border-amber-500 bg-neutral-950 p-6 text-center text-amber-200">상대의 시작 손패 교체를 기다리고 있어요.</div>
            </div>
          )}
          {guidedTutorial && !coachDismissed && state.status === 'IN_PROGRESS' && !canMulligan(state, me.id) && (
            <div className="fixed left-1/2 top-3 z-[140] w-[min(94vw,480px)] -translate-x-1/2 rounded-lg border border-sky-400 bg-slate-950/95 p-3 text-sm text-white shadow-xl" role="status">
              <div className="flex items-start justify-between gap-3"><strong className="text-sky-300">실전 조작 힌트</strong>
                <button type="button" onClick={() => { setCoachDismissed(true); try { localStorage.setItem('ko-match-coach-v1', 'done'); } catch {} }} className="text-xs text-neutral-300">닫기</button></div>
              <p className="mt-1">{coachStage === 4 ? '피니셔 준비가 진행됐어요! 화면의 피니셔 준비 표시를 눌러 조건과 보상을 확인해 보세요.'
                : state.activePlayerId !== state.players[0].id ? '상대의 턴이에요. 다음 턴을 기다려 주세요.'
                : selectedCardId ? '빈 필드 구역을 눌러 선택한 선수를 소환하세요.'
                : selectedAttackerId ? '상대 선수나 챔피언을 눌러 공격하세요.'
                : state.players[0].board.some((card) => card && !card.enteredThisTurn && card.attacksUsedThisTurn === 0)
                  ? '필드의 내 선수를 눌러 공격 대상을 지정해 보세요.'
                  : state.players[0].hand.some((card) => card.cardType === 'WRESTLER' && wrestlerPlayCost(state, state.players[0].id, card) <= state.players[0].currentGold)
                    ? '손패에서 비용을 낼 수 있는 선수를 눌러 보세요.'
                    : '지금은 턴 종료를 눌러 다음 턴으로 넘어가세요.'}</p>
            </div>
          )}
          {tutorialStep !== null && (
            <MatchTutorial step={tutorialStep} onStepChange={setTutorialStep} onClose={() => setTutorialStep(null)} />
          )}
          {effectTargeting && me.graveyard.some(card => validEffectTargetIds.has(card.instanceId)) && (
            <GraveyardModal getCardDefinition={getCardDefinition} keywordsForCard={fieldKeywords}
              player={{ ...me, graveyard: me.graveyard.filter(card => validEffectTargetIds.has(card.instanceId)) }}
              onClose={onCancelEffectTargeting}
              onSelect={onEffectTarget}
            />
          )}
          {openGraveyardPlayerId && !effectTargeting && (
            <GraveyardModal getCardDefinition={getCardDefinition} keywordsForCard={fieldKeywords}
              player={state.players.find((player) => player.id === openGraveyardPlayerId)!}
              onClose={() => setOpenGraveyardPlayerId(null)}
            />
          )}

         {/* BOTTOM BAR: Player info & Hand */}
           <div className="ko-player-footer relative z-[90] flex min-h-[160px] shrink-0 items-end justify-start px-2 pb-2 md:min-h-[220px] md:px-4 md:pb-4">

            {/* Player Stats & Champion */}
             <ChampionCaptionDock playerId={me.id} self line={compactSpeech||visibleCaption(me.id)?.kind==='SWAP_IN'?undefined:visibleCaption(me.id)} onHold={championCaptions.hold} onDismiss={championCaptions.dismiss}/>
             <div className="ko-player-info z-[95] flex w-[180px] shrink-0 flex-col gap-1 md:w-48 md:gap-2">
               {blackGold && playerZones}
               <span className="ko-champion-heading !flex min-w-0 items-center gap-1 text-[11px] font-black text-white md:text-sm"><span className="min-w-0 flex-1 truncate" data-testid="text-online-player-nickname">{blackGold ? (playerNickname || "나") : `${playerNickname || "나"} · ${playerChampionName || me.champion?.name || "챔피언"}`}</span><CosmeticEmoteTools onSend={onImageEmote} hide={hideImageEmotes} onHide={setHideImageEmotes} onChampionEmote={onEmote}/></span>
              <div className="ko-champion-core flex items-start gap-2 md:gap-3">
                <div className="relative shrink-0">
                  <div
                    ref={playerChampionRef} data-sig-champion="player" data-champion-protected={playerChampionProtected}
                    data-defeated={state.status === "FINISHED" && state.loserId === me.id}
                    role="button"
                    tabIndex={0}
                    aria-label={effectTargeting ? '내 챔피언 대상' : '내 챔피언 감정표현 열기'}
                    aria-description={blackGold ? `${playerChampionName || me.champion?.name || '챔피언'}, 체력 ${displayHealth(mySurvivalHealth)} / ${me.champion?.maxHealth ?? 20}${playerChampionProtected ? ', 무적: 챔피언 토큰이 보호 중' : ''}` : undefined}
                    aria-expanded={!effectTargeting && emoteOpen}
                    onClick={() => { if (effectTargeting) onEffectTarget(me.id); else if (onEmote && state.status === 'IN_PROGRESS') setEmoteOpen((open) => !open); }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        if (effectTargeting) onEffectTarget(me.id);
                        else if (onEmote && state.status === 'IN_PROGRESS') setEmoteOpen((open) => !open);
                      }
                    }}
                    data-champion-owner={me.id}
                    className={`ko-player-champion relative flex h-28 w-20 shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-sm border-2 bg-neutral-900 md:h-40 md:w-28 ${effectTargeting && validEffectTargetIds.has(me.id) ? 'cursor-crosshair border-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.5)]' : 'border-blue-600 shadow-[0_0_15px_rgba(37,99,235,0.2)]'} ${activePresentationChampionId === me.champion?.id || activePresentationCue?.playerId === me.id ? 'presentation-card-pulse' : ''}`}
                  >
                    {blackGold && <ChampionPortraitFrame awakened={false} name={playerChampionName || me.champion?.name || "챔피언"} health={mySurvivalHealth} maxHealth={me.champion?.maxHealth ?? 20}/>}
                    <CosmeticEmoteOverlay self anchor={playerChampionRef} playerId={me.id} event={imageEmotes[me.id]}/><div className="ko-portrait-window"><ChampionBattleActor key={state.gameId+me.id+me.champion?.id} attackActive={Boolean(attackAnimation)} hitContact={attackImpactTriggered} state={state} playerId={me.id} self={true} framed={blackGold} loadout={cosmetics[me.id]} portrait={playerChampionPortrait} original={originalPlayerPortrait} name={me.champion?.name??"챔피언"}/>{playerChampionProtected && <ChampionProtection/>}</div>{championSwaps.swaps[me.id]&&<ChampionSwapSlam key={championSwaps.swaps[me.id]!.id} swap={championSwaps.swaps[me.id]!} anchor={playerChampionRef} self onComplete={()=>completeChampionSwap(me.id,championSwaps.swaps[me.id]!.id)}/>}

               </div>

                {onEmote && emoteOpen && !effectTargeting && <ChampionEmoteMenu anchor={playerChampionRef} onEmote={onEmote} onClose={() => setEmoteOpen(false)} />}
                </div>

                <div className="ko-player-stats flex min-w-0 flex-col gap-1">
                <div data-resource="gold" className="rounded border border-neutral-700 bg-neutral-900/80 px-2 py-1">
                  <div className="text-[7px] font-bold text-neutral-400 md:text-[9px]">골드</div>
                    <div className="font-display text-sm font-black text-primary md:text-xl">
                      <MotionNumber palette="gold" value={me.currentGold} /> / {myMaxGold}
                   </div>
                </div>
                {!blackGold && <div className="rounded border border-blue-800 bg-blue-950/80 px-2 py-1">
                 <div className="text-[7px] font-bold text-blue-300 md:text-[9px]">챔피언 체력</div>
                  <div className="font-display text-sm font-black text-white md:text-xl">
                    <MotionNumber value={mySurvivalHealth} format={displayHealth} /> / {me.champion?.maxHealth ?? 20}
                 </div>
                </div>}
               </div>
              </div>

               {me.champion?.quest && (
                 <Inspectable className="ko-player-quest" content={<ChampionQuestInspectContent champion={me.champion} />}>
                  <div tabIndex={0} className={`rounded border px-2 py-1 text-[8px] font-bold md:text-[10px] ${me.champion.questCompleted ? 'border-amber-400 bg-amber-950/90 text-amber-100' : 'border-purple-900 bg-purple-950/70 text-purple-200'} ${activePresentationCue?.kind === "QUEST_COMPLETE" ? "presentation-card-pulse" : ""}`}>
                     {me.champion.quest.finisherChoices?.length ? <FinisherProgress champion={me.champion} compact/> : <>피니셔 준비 {me.champion.questCompleted ? '완료' : <><MotionNumber value={championPreparationProgress(me.champion).current} />/{championPreparationProgress(me.champion).required}</>}
                     <span className="ko-quest-meter" data-quest-meter={me.id} aria-hidden="true" data-near={Math.max(0,Math.min(1,championPreparationProgress(me.champion).current/Math.max(1,championPreparationProgress(me.champion).required)))>=.8?"true":undefined}><i style={{transform:`scaleX(${Math.max(0,Math.min(1,championPreparationProgress(me.champion).current/Math.max(1,championPreparationProgress(me.champion).required)))})`}} /></span>
                     <AwakeningStatus champion={me.champion} />
                     {!me.champion.questCompleted && championPreparationProgress(me.champion).current === championPreparationProgress(me.champion).required - 1 && <span className="ml-1 text-amber-300">· 다음 1회!</span>}</>}
                     {activePresentationCue?.kind === 'QUEST_PROGRESS' && activePresentationCue.playerId === me.id && (
                       <span className="mt-1 block max-w-40 text-[9px] leading-tight text-purple-100">{activePresentationCue.label} +{activePresentationCue.value}</span>
                     )}
                   </div>
                 </Inspectable>
               )}

               {me.champion && (
                 <Inspectable className="ko-player-ability ko-ability-explained"
                   content={
                     <ChampionAbilityInspectContent
                       champion={me.champion}
                       available={championActionReady}
                       unavailableReason={interactionStatus ?? championUnavailableReason}
                     />
                   }
                 >
                   <button
                     aria-disabled={!championActionReady}
                     data-busy={(isMyTurn && Boolean(interactionStatus) && canUseChampion) || undefined}
                     onClick={()=>{if(championActionReady)onUseChampionAbility();else explainAt(me.id,interactionStatus ?? championUnavailableReason);}}
                     className={`ko-champion-ability w-full rounded border py-1.5 text-[9px] font-bold uppercase tracking-wider transition-all md:py-2 md:text-[11px] ${
                       championActionReady
                       ? me.champion?.questCompleted ? 'cursor-pointer border-amber-400 bg-amber-900/70 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.4)] hover:bg-amber-800' : 'cursor-pointer border-blue-500 bg-blue-900/50 text-blue-200 shadow-[0_0_10px_rgba(59,130,246,0.3)] hover:bg-blue-800 hover:text-white'
                       : 'cursor-not-allowed border-neutral-800 bg-neutral-900 text-neutral-600'
                     }`}
                   >
                     <span className="ko-ability-label">고유 능력</span> <span className="ko-ability-cost">(비용 {championAbilityCost} 골드)</span>
                   </button>
                   <button type="button" className="ko-ability-info" aria-label="고유 능력 설명" onClick={() => setAbilityDetails(true)}>설명</button>
                 </Inspectable>
               )}
            </div>

            {/* Player Hand */}
             <div ref={playerHandRef} role="region" aria-label="손패" tabIndex={0} data-zoomed={handZoom || undefined}
               onClickCapture={(event) => {
                 if ((event.target as Element).closest('button,[data-hand-navigation]') || handZoom || effectTargeting || me.hand.length === 0 || justLongPressed()) return;
                 if (typeof window === 'undefined' || !window.matchMedia('(max-width: 768px)').matches) return;
                 event.stopPropagation(); event.preventDefault(); setHandZoom(true);
               }}
               className="ko-player-hand relative z-[100] flex h-full min-w-0 flex-1 items-end overflow-x-auto scrollbar-none pt-12 md:pt-16">
                <HandScrollControls scroller={handScrollRef} count={me.hand.length}/>
                <div className="ko-hand-scroll" ref={handScrollRef} tabIndex={0} aria-label="손패 카드 목록">
                <div ref={handSpringRef} className="ko-hand-cards relative z-[100] flex w-max justify-start gap-2 px-4 pb-3 md:mx-0 md:px-0 md:justify-start md:gap-3">
                 {me.hand.length === 0 ? (
                    <span className="py-4 text-xs font-bold text-neutral-600">손패 없음</span>
                 ) : (
                    (handSort==="DRAW"?me.hand:[...me.hand].sort((a,b)=>a.currentCost-b.currentCost)).map((card, i) => {
                      const isSelected = selectedCardId === card.instanceId;
                      const payableCost = card.cardType === 'WRESTLER' ? wrestlerPlayCost(state, me.id, card) : card.currentCost;
                      const canAfford = isMyTurn && playableHandIds.has(card.instanceId) && !interactionStatus && !introActive;
                     const density =
                       me.hand.length >= 7 ? 'small' : me.hand.length >= 5 ? 'medium' : 'regular';
                     return (
                        <HandCard cosmeticOwnerId={me.id}
                          pending={pendingCardInstanceId===card.instanceId}
                          key={`hand-${card.instanceId}`}
                          card={payableCost === card.currentCost ? card : { ...card, currentCost: payableCost }}
                          isSelected={isSelected}
                          useAction={isSelected ? techniqueUseAction : null}
                          canAfford={canAfford}
                          settling={!canAfford && isMyTurn && playableHandIds.has(card.instanceId) && !introActive}
                           targetingActive={!!effectTargeting}
                           presentationActive={activePresentationCardId === card.instanceId}
                           targetable={!!effectTargeting && validEffectTargetIds.has(card.instanceId)}
                          onClick={() => {if(effectTargeting){if(validEffectTargetIds.has(card.instanceId))onEffectTarget(card.instanceId);return;}const reason=handUnavailableReason(state,card,payableCost);if(reason){explainAt(card.instanceId,reason);return;}if(!playableHandIds.has(card.instanceId)){explainAt(card.instanceId,actionUnavailableReason(state,card.cardType==='TECHNIQUE'?{type:'PLAY_TECHNIQUE',playerId:me.id,cardInstanceId:card.instanceId}:{type:'PLAY_WRESTLER',playerId:me.id,cardInstanceId:card.instanceId,boardSlot:0}));return;}if(interactionStatus){explainAt(card.instanceId,interactionStatus);return;}setLocalReason(null);setAttackHint(null);onSelectCard(card.instanceId);}}
                           cardRef={stableCardRef('hand', card.instanceId)}
                           density={density}
                          style={{ zIndex: isSelected ? 50 : i }}
                        />
                      );
                    })
                 )}
               </div>
               </div>
            </div>

         </div>
      </div>
      <MessengerRevelation state={state} />
      {/* 시작 손패 고르기·등장 소개 중에는 카드 위에 겹쳐 보여서, 끝난 뒤에 띄운다 */}{!abilityDetails && !effectDetails && !mulliganOpen && !mulliganExit && !introActive && !tutorialGuide && <InspectHint />}
      <TargetingArrow
        sourceId={abilityDetails || effectDetails ? null : selectedAttackerId ?? (effectTargeting && state.targetingState?.playerId === me.id ? (typeof document !== 'undefined' && document.querySelector(`[data-card-instance-id="${state.targetingState.sourceInstanceId}"]`) ? state.targetingState.sourceInstanceId : 'champion') : null)}
        validIds={selectedAttackerId ? legalAttackTargets : validEffectTargetIds}
        championValid={selectedAttackerId ? legalAttackTargets.has(opp.id) : validEffectTargetIds.has(opp.id)}
        koIds={selectedAttackerId ? koPreviewIds : undefined}
      />
      {playAnimation && (
        <CardPlayAnimation key={presentationIdentity(playAnimation)}
          animation={playAnimation.playerId?playAnimation:{...playAnimation,playerId:me.id}}
          hapticsEnabled={hapticsEnabled}
          onLand={onPlayLanded}
          onBurn={()=>{if(playAnimation)noteBurnt(playAnimation);}}
          onReadable={()=>{if(playAnimation)setReadableSpells(current=>new Set([...current,playAnimation]));}}
          onComplete={onPlayAnimationComplete}
          viewerPlayerId={me.id}
        />
      )}
      {activeGeneratedPlays.map(animation => (
        <CardPlayAnimation
          key={presentationIdentity(animation)}
          animation={animation}
          hapticsEnabled={hapticsEnabled}
          viewerPlayerId={me.id}
          onLand={onPlayLanded}
          onBurn={()=>noteBurnt(animation)}
          onReadable={()=>setReadableSpells(current=>new Set([...current,animation]))}
          onComplete={() => {
            setGeneratedPlayAnimations((current) => current.filter(entry => entry !== animation));
            setReadableSpells(current=>{if(!current.has(animation))return current;const next=new Set(current);next.delete(animation);return next;});
          }}
        />
      ))}
      {cardLeaveAnimations
        // 반격으로 쓰러진 공격자는 공격 연출에서 제자리로 돌아온 다음에 부서진다 (두 장이 겹쳐 보이지 않게)
        .filter((animation) => !(attackAnimation && animation.card && attackAnimation.attacker.instanceId === animation.card.instanceId))
        .map((animation) => (
        <CardLeaveAnimation
          key={animation.id}
          animation={animation}
          // 2026-11-26: 예전엔 맞기 전·카드 내는 연출 중에 아예 숨겨서 카드가 잠깐 사라졌다 다시 나타났다.
          // 이제 차례가 올 때까지 제자리에 가만히 서 있다가(held) 그때 쓰러진다.
          held={Boolean((attackAnimation && !attackImpactTriggered) || playBlocksInput || spellCovers || (generatedBlocksInput && !finisherReleaseRef.current) || signatureHold ||
            (animation.card && presentationQueue.some(cue =>
              cue.cardInstanceId === animation.card!.instanceId && !activePresentationCues.some(active => active.id === cue.id)
              // 공격에 쓰러진 카드는 '리타이어' 글자 차례를 기다리지 않고 맞은 여운(약 0.25초) 뒤 바로 부서진다
              && !(cue.kind === 'RETIRE' && strikeOn(animation.card!.instanceId)))))}
          onComplete={() => {
            setCardLeaveAnimations((current) => current.filter((entry) => entry.id !== animation.id));
          }}
        />
      ))}
      {destroyBursts.map((burst) => <div key={burst.id} aria-hidden="true" className="ko-destroy-burst"
        style={{ left: burst.left, top: burst.top, width: burst.width, height: burst.height }} />)}
      {drawFlights.map((flight,index) => <div key={flight.id} aria-hidden="true" className={`ko-draw-flight ${flight.opponent ? 'ko-draw-flight--opponent' : ''}`}
        style={{ '--draw-from-x': `${flight.fromX}px`, '--draw-from-y': `${flight.fromY}px`,
          '--draw-to-x': `${flight.toX}px`, '--draw-to-y': `${flight.toY}px`, '--draw-mid-x': `${(flight.fromX+flight.toX)/2}px`, '--draw-mid-y': `${(flight.fromY+flight.toY)/2-28}px`, '--draw-scale': flight.width ? (flight.width/52).toFixed(3) : '1', '--draw-delay': `${flight.wait + (index%6)*110}ms` } as React.CSSProperties}><CosmeticBack loadout={flight.owner ? cosmetics[flight.owner] : undefined} /></div>)}
      {attackAnimation && (
        <AttackAnimation key={presentationIdentity(attackAnimation)}
          animation={attackAnimation}
          slowMotion={lethalStrike}
          onImpact={onAttackImpact}
          onImpactSound={onAttackImpactSound}
          hapticsEnabled={hapticsEnabled}
          onComplete={onAttackAnimationComplete}
        />
      )}
      {finalLens && <FinalBlowLens x={finalLens.x} y={finalLens.y} strike={finalLens.strike} flash={!finalLens.strike||attackImpactTriggered||!lethalStrike} fading={defeatPhase==='DONE'} />}
      {(defeatPhase==='PLAYING'||defeatPhase==='DONE') && <ChampionDefeatBurst
        id={state.gameId+':'+state.loserId} anchor={state.loserId===me.id?playerChampionRef:championRef}
        onBurst={() => {
          const lines = koChampionLines(state);
          if (!lines.length) return;
          championCaptions.clear();

          // 이긴 쪽이 먼저, 그 말이 끝나면 진 쪽이 말한다
          let voiceMs = 0;
          for (const line of lines) { const end = speakChampion(line.championId, line.text, voiceMs); if (end) voiceMs = end + 250; }
          setKoSpeech({ gameId: state.gameId, lines, voiceMs });
        }}
        onComplete={()=>setDefeatPhase('DONE')} />}
      {koSpeechActive && <ChampionKoDialogue key={koSpeech.gameId} id={koSpeech.gameId} lines={koSpeech.lines} voiceMs={koSpeech.voiceMs} selfId={me.id}
        selfAnchor={playerChampionRef} opponentAnchor={championRef} onComplete={()=>{hushChampions();setKoSpeech(null);}} />}
      {effectFinisher && !attackAnimation && (
        <div className="effect-finisher" aria-hidden="true"><div className="attack-animation__finisher-slash" /><span>K.O.!</span></div>
      )}
      {legendarySpotlight && wrestlerDialogue}
      {/* 일반 선수 대사: 말한 카드 위 작은 말풍선. 같은 편 챔피언이 말하는 중이면 챔피언 대사 우선 */}
      {bubbleWrestlerSpeech && !visibleCaption(bubbleWrestlerSpeech.playerId) && (
        <FloatingSpeech key={bubbleWrestlerSpeech.id} kind="card" side={bubbleWrestlerSpeech.playerId===me.id?'self':'opponent'} order={['card-top']} protect={false}
          getAnchor={()=>{const element=boardCardRefs.current.get(bubbleWrestlerSpeech.instanceId);if(element?.isConnected){const r=element.getBoundingClientRect();if(r.width>0)return r;}return lastCardPositionsRef.current.get(bubbleWrestlerSpeech.instanceId)??null;}}>
          <WrestlerBubble speech={bubbleWrestlerSpeech} definition={getCardDefinition(bubbleWrestlerSpeech.definitionId)} selfId={me.id}/>
        </FloatingSpeech>
      )}
      {attackSpeech && bubbleWrestlerSpeech?.instanceId!==attackSpeech.instanceId && (
        <FloatingSpeech key={attackSpeech.id} kind="card" side={attackSpeech.playerId===me.id?'self':'opponent'} order={['card-top']} protect={false}
          getAnchor={()=>lastCardPositionsRef.current.get(attackSpeech.instanceId)??null}>
          <WrestlerBubble speech={attackSpeech} definition={getCardDefinition(attackSpeech.definitionId)} selfId={me.id}/>
        </FloatingSpeech>
      )}
      {/* 휴대폰 일반 대사와 교대 대사: 화자의 초상화 옆에서 표시하고 기존 판 배치는 유지한다. */}
      {[opp, me].map((player) => {
        const line = visibleCaption(player.id);
        if (!line || (!compactSpeech && line.kind !== 'SWAP_IN')) return null;
        const self = player.id === me.id;
        return (
          <FloatingSpeech key={line.id} kind="champion" side={self?'self':'opponent'} align={self?'start':'end'}
            order={self?['above','right','below','left','inside']:['below','left','above','right','inside']}
            getAnchor={()=>{const element=document.querySelector<HTMLElement>(`[data-champion-owner="${CSS.escape(player.id)}"]`);const r=element?.getBoundingClientRect();if(r&&r.width>0)return r;return {left:viewportWidth()/2,top:self?viewportHeight()*.7:viewportHeight()*.2,width:1,height:1};}}>
            <ChampionSpeechBubble playerId={player.id} speaker={line.speaker} text={line.text}
              label={line.kind==='QUEST_COMPLETE'?'피니셔 준비 완료':line.kind==='SWAP_IN'?'교대':self?'나':'상대'} quest={line.kind==='QUEST_COMPLETE'}
              onHold={(held)=>championCaptions.hold(player.id,held)} onDismiss={()=>championCaptions.dismiss(player.id)}/>
            <button type="button" className="ko-caption-dismiss" onClick={()=>championCaptions.dismiss(player.id)} aria-label={`${self?'내':'상대'} 챔피언 대사 닫기`}>×</button>
          </FloatingSpeech>
        );
      })}
      {activePresentationCues.map(cue =>
        (cue.kind !== 'QUEST_COMPLETE' || questPresentationAllowed) &&
        !introActive &&
        !state.openingMulligan &&
        !canMulligan(state, me.id) &&
        !playBlocksInput &&
        !spellCovers &&
        !generatedBlocksInput &&
        (!attackAnimation || attackImpactTriggered) && (
        cue.kind === "QUEST_COMPLETE"
          ? <QuestPresentation key={cue.id} cue={cue} state={state} viewerPlayerId={presentationPlayerId ?? me.id} onComplete={() => handlePresentationQueueComplete(cue.id)} />
          : <PresentationFeedback key={cue.id} delay={presentationWave.get(cue.id)??0} lethal={state.status==='FINISHED' && cue.playerId===state.loserId} cue={placedCue(cue)} onStart={handlePresentationCueStart} onComplete={() => handlePresentationQueueComplete(cue.id)} />
      ))}
    </div>
    </AltInspectProvider></CinematicProvider></RenderCardCatalog.Provider></BattleCosmeticsContext.Provider>
  );
}

function HandCard(props:Parameters<typeof HandCardVisual>[0]) {
  const clickRef=React.useRef(props.onClick);clickRef.current=props.onClick;
  const click=React.useCallback(()=>clickRef.current(),[]);
  const style=React.useMemo(()=>props.style,[props.style?.zIndex]);
  return <MemoHandCard {...props} onClick={click} style={style}/>;
}
const MemoHandCard=React.memo(HandCardVisual);
function HandCardVisual({
  settling=false,
  pending=false,
  cosmeticOwnerId,
  card,
  isSelected,
  canAfford,
  targetingActive,
  presentationActive,
  targetable,
  onClick,
  density,
  style,
  useAction,
  cardRef,
}: {
  /** 연출이 도는 동안만 잠긴 카드: 어두워졌다 밝아졌다 깜빡이지 않게 그대로 둔다 */
  settling?:boolean;
  pending?:boolean;
  cosmeticOwnerId?:string;
  card: CardInstance;
  isSelected: boolean;
  canAfford: boolean;
  targetingActive: boolean;
  presentationActive: boolean;
  targetable: boolean;
  onClick: () => void;
  cardRef: (element: HTMLDivElement | null) => void;
  density: 'small' | 'medium' | 'regular';
  style?: React.CSSProperties;
  useAction?: React.ReactNode;
}) {
  const getCardDefinition=React.useContext(RenderCardCatalog);
  const def = getCardDefinition(card.definitionId);

  const sizeClass =
    density === 'small'
      ? 'ko-hand-card--small w-[58px] h-[81px] md:w-[84px] md:h-[118px]'
      : density === 'medium'
        ? 'ko-hand-card--medium w-[66px] h-[92px] md:w-[100px] md:h-[140px]'
        : 'ko-hand-card--regular w-[75px] h-[105px] md:w-[130px] md:h-[182px]';
  let containerClass = `${sizeClass} relative flex flex-col transition-all duration-200 select-none hover:z-40 group overflow-visible origin-bottom `;

  if (isSelected) {
    containerClass += "-translate-y-8 scale-[1.04] md:-translate-y-12 md:scale-[1.04] z-50 cursor-pointer";
  } else if (targetable) {
    containerClass += "cursor-crosshair";
  } else if (targetingActive) {
    containerClass += "ko-hand-card--unavailable cursor-not-allowed";
  } else if (!canAfford) {
    containerClass += settling ? "cursor-not-allowed" : "ko-hand-card--unavailable cursor-not-allowed";
  } else {
    containerClass += "hover:-translate-y-4 hover:scale-[1.04] cursor-pointer";
  }

  return (
    <Inspectable content={<CardInspectContent cosmeticOwnerId={cosmeticOwnerId} card={card} definition={getCardDefinition(card.definitionId)} />} touchInspectTriggerOnly className={`relative shrink-0 ${isSelected ? "z-50" : "z-0"}`}>
    <div data-pending-play={pending} className={`relative ${presentationActive ? "presentation-card-pulse" : ""}`}>
      {pending&&<span role="status" className="absolute inset-x-0 top-1/2 z-50 rounded bg-black/85 p-1 text-center text-[10px] text-amber-200">사용 확인 중…</span>}
      <CardRenderer cardId={card.definitionId} cosmeticOwnerId={cosmeticOwnerId}
      name={def?.name ?? '알 수 없는 카드'}
      cardType={card.cardType}
      cost={card.currentCost}
      attack={card.currentAttack}
      health={card.currentHealth}
       rulesText={getCardRuntimeRulesText(card, def?.rulesText ?? '')}
      imageUrl={def?.imageUrl}
      rarity={def?.rarity}
      size="hand"
       className={`ko-hand-card ${canAfford && !targetingActive ? "ko-hand-card--available " : ""}${isSelected ? "ko-hand-card--selected " : ""}${containerClass}`}
      imageDisplaySettings={def}
       runtimeKeywords={getActiveCardKeywords(card)}
          keywordConfig={{ ...def?.effectConfig, armor: card.grantedText?.armor ?? card.armor }}
       isSilenced={card.isSilenced}
       isStunned={card.isStunned}
       isAbilityDisabled={card.isAbilityDisabled}
       dodgeCharges={card.dodgeCharges ?? (card.dodgeAvailable ? 1 : 0)}
         countdownTurns={card.grantedText?.countdownTurns ?? card.countdownTurns}
         countdownRemaining={card.countdownRemaining}
         countdownResolved={card.countdownResolved}
       isChampionToken={card.isChampionToken}
                      isToken={card.isToken}
                      isSilenceImmune={card.isSilenceImmune}
       highlight={isSelected ? "selected" : targetable ? "target" : undefined}
       statTones={cardStatTones(card, def)}
      onClick={onClick}
      tabIndex={0}
      containerRef={cardRef}
    />
    <button
      type="button"
      data-touch-inspect-trigger
      className="ko-hand-inspect-button hidden"
      style={targetingActive && targetable ? {visibility:'hidden',pointerEvents:'none'}:undefined}
      aria-hidden={targetingActive && targetable ? true:undefined}
      tabIndex={targetingActive && targetable ? -1:undefined}
      aria-label={`${def?.name ?? '카드'} 상세정보`}
      onClick={(event) => event.stopPropagation()}
    >
      ⓘ
    </button>
    </div>
    {useAction && <div className="ko-hand-use-action">{useAction}</div>}
    </Inspectable>
  );
}

function BoardSlot({
  cosmeticOwnerId,
  card,
  isOpponent,
  slotIndex,
  selectable,
  selected,
  attackReady,
  attackSelectionActive,
  attackReason,
  attackPreview,
  playHint,
  targetingActive,
  presentationActive,
  targetable,
  activeReady,
  activeUsable,
  onUseActive,
  onClick,
  slotRef,
  cardRef,
  hit = false,
  hitImpactLevel,
  animating = false,
}: {
  cosmeticOwnerId?:string;
  card: CardInstance | null;
  isOpponent: boolean;
  slotIndex: BoardSlotIndex;
  selectable: boolean;
  selected: boolean;
  attackReady: boolean;
  attackSelectionActive: boolean;
  attackReason?: string;
  attackPreview?: string;
  playHint?: string;
  targetingActive: boolean;
  presentationActive: boolean;
  targetable: boolean;
  activeReady: boolean;
  activeUsable: boolean;
  onUseActive: () => void;
  onClick: (idOrIdx: string | BoardSlotIndex) => void;
  slotRef?: (element: HTMLDivElement | null) => void;
  cardRef?: (element: HTMLDivElement | null) => void;
  hit?: boolean;
  hitImpactLevel?: AttackDamageImpactLevel;
  animating?: boolean;
}) {
  const getCardDefinition=React.useContext(RenderCardCatalog);
  const isEmpty = !card;

  let containerClass = "ko-board-slot w-[70px] h-[98px] md:w-[110px] md:h-[154px] relative flex flex-col transition-transform duration-200 select-none overflow-visible ";

  if (isEmpty) {
    containerClass += "border-2 border-dashed bg-neutral-900/30 items-center justify-center ";
    if (selectable) {
      containerClass += "border-primary/60 hover:border-primary hover:bg-primary/10 cursor-pointer animate-pulse";
    } else {
      containerClass += "border-neutral-800";
    }
  } else {
    containerClass += "group ";
    if (!isOpponent && attackReady && !animating) containerClass += "ko-attack-ready ";
    if (selected) {
      containerClass += "-translate-y-2 md:-translate-y-4 z-20 cursor-pointer";
    } else if (targetable) {
      containerClass += "hover:-translate-y-1 hover:scale-[1.03] cursor-crosshair z-10";
    } else if (targetingActive) {
      containerClass += "opacity-40 grayscale cursor-not-allowed";
    } else if (attackSelectionActive && !attackReady) {
      // 2026-12-09: 막 낸 카드(이번 턴엔 공격 못 함)를 반투명·흑백으로 만들면 검은 칸 위에서 시커먼 덩어리처럼
      // 보였다(대표님 지적). 하스스톤처럼 카드 색은 그대로 두고, 공격 가능한 카드만 초록 테두리로 구분한다.
      containerClass += "ko-card-resting cursor-help";
    } else if (attackReady) {
      containerClass += "hover:-translate-y-1 hover:scale-[1.03] cursor-pointer z-10";
    } else {
      containerClass += isOpponent ? "" : "cursor-pointer";
    }
  }

  if (isEmpty) {
    return (
      <div ref={slotRef} className={containerClass} onClick={selectable ? () => onClick(slotIndex) : undefined}
        role={selectable ? 'button' : undefined} tabIndex={selectable ? 0 : undefined}
        aria-label={selectable ? `${slotIndex + 1}구역에 카드 배치${playHint ? ' · '+playHint : ''}` : undefined}
        title={playHint ? `여기에 소환 · ${playHint}` : undefined}
        data-gamepad-target={selectable ? '' : undefined}
        onKeyDown={selectable ? (event) => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick(slotIndex); }
        } : undefined}>
        {selectable && playHint && <small className="ko-slot-play-hint" aria-hidden="true">여기에 소환</small>}
      </div>
    );
  }

  const def = getCardDefinition(card.definitionId);
  const isDead = card.currentHealth <= 0;

  return (
    <Inspectable content={<CardInspectContent cosmeticOwnerId={cosmeticOwnerId} card={card} definition={getCardDefinition(card.definitionId)} />} touchInspectTriggerOnly className="ko-board-slot-wrapper relative shrink-0">
       <div
         ref={slotRef}
         data-card-instance-id={card?.instanceId}
         title={attackSelectionActive && !attackReady ? attackReason : undefined}
         className={`relative${animating ? " invisible" : ""}`}
       >
      {activeReady && (
        <button
          type="button"
          disabled={!activeUsable}
          title={card.activeUsed || card.activeUsedThisTurn ? "이미 사용했어요. 필드에 있는 동안 총 1회만 사용할 수 있어요." : !activeUsable ? (card.enteredThisTurn ? "다음 자기 턴부터 사용할 수 있어요." : "지금은 액티브를 사용할 수 없어요.") : "액티브 사용 · 필드에 있는 동안 총 1회"}
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onUseActive();
          }}
          data-state={card.activeUsed || card.activeUsedThisTurn ? "used" : activeUsable ? "ready" : "waiting"}
          className="ko-card-active-button touch-manipulation"
        >
          {/* 2026-12-12: 파란 큰 버튼이 카드 그림 한가운데를 가렸다 → 카드 위쪽 테두리에 걸친 블랙·골드 작은 배지(누르는 범위는 44px 유지) */}
          <span>{card.activeUsed || card.activeUsedThisTurn ? "사용함" : "액티브"}</span>
        </button>
      )}
      {positionSideOf(card) && !animating && <PositionStamp side={positionSideOf(card)!} instanceId={card.instanceId} mine={!isOpponent} fresh={card.enteredThisTurn} />}
       <CardRenderer cardId={card.definitionId} cosmeticOwnerId={cosmeticOwnerId}
         name={def?.name ?? '알 수 없는 카드'}
         cardType={card.cardType}
         cost={card.currentCost}
         attack={card.currentAttack}
         health={card.currentHealth}
          rulesText={getCardRuntimeRulesText(card, def?.rulesText ?? '')}
         imageUrl={def?.imageUrl}
         rarity={def?.rarity}
         size="board"
         messenger={messengerKind(card)}
         className={`${containerClass}${animating ? " opacity-0 pointer-events-none" : ""}${presentationActive ? " presentation-card-pulse" : ""}${hit ? ` attack-target-hit--${hitImpactLevel?.toLowerCase() ?? "light"}` : ""}`}
         imageDisplaySettings={def}
           runtimeKeywords={fieldKeywords(card)}
          keywordConfig={{ ...def?.effectConfig, armor: card.grantedText?.armor ?? card.armor }}
          isSilenced={card.isSilenced}
          isStunned={card.isStunned}
          isAbilityDisabled={card.isAbilityDisabled}
          dodgeCharges={card.dodgeCharges ?? (card.dodgeAvailable ? 1 : 0)}
         countdownTurns={card.grantedText?.countdownTurns ?? card.countdownTurns}
         countdownRemaining={card.countdownRemaining}
         countdownResolved={card.countdownResolved}
          isChampionToken={card.isChampionToken}
                      isToken={card.isToken}
                      isSilenceImmune={card.isSilenceImmune}
         highlight={selected ? "selected" : targetable ? "target" : attackReady ? "attack" : undefined}
         statTones={cardStatTones(card, def)}
         triggerMarks={cardTriggerMarks(card)}
          containerRef={cardRef}
         onClick={() => onClick(card.instanceId)}
         tabIndex={0}
         overlay={
           <>
             {targetable && !animating && <span className="pointer-events-none absolute left-1/2 top-[28%] z-30 -translate-x-1/2 whitespace-nowrap rounded border border-amber-300 bg-amber-950/95 px-1 py-0.5 text-[7px] font-black text-amber-100 shadow-lg md:text-[9px]">
               {targetable ? targetingActive ? '효과 대상' : '공격 대상' : '공격 가능'}
             </span>}
             {isDead && (
               <div className="absolute inset-0 flex items-center justify-center bg-red-950/80">
                 <span className="rotate-12 font-display text-2xl font-black text-red-500 drop-shadow-md md:text-3xl">KO</span>
               </div>
             )}
           </>
         }
       />
       {attackPreview && <span className="pointer-events-none absolute bottom-full left-1/2 z-[60] mb-1 w-max max-w-[min(10rem,calc(100vw-24px))] -translate-x-1/2 rounded border border-red-500 bg-red-950/95 px-1.5 py-0.5 text-center text-[8px] font-black leading-tight text-white">{attackPreview}</span>}
       <button
         type="button"
         data-touch-inspect-trigger
         className="ko-board-inspect-button hidden"
         style={targetingActive && targetable ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}
         aria-hidden={targetingActive && targetable ? true : undefined}
         tabIndex={targetingActive && targetable ? -1 : undefined}
         aria-label={`${def?.name ?? '카드'} 상세정보`}
         onClick={(event) => event.stopPropagation()}
       >
         ⓘ
       </button>
    </div>
    </Inspectable>
  );
}

function ZoneStack({
  cosmeticLoadout,
  deckCount,
  graveyardCount,
  isOpponent = false,
  onGraveyardClick,
  className = "",
  deckRef,
  extra,
}: {
  /** 덱·묘지 아래에 붙는 칸(전장 모드 표시) */
  extra?: React.ReactNode;
  cosmeticLoadout?:import("@workspace/cosmetics").CosmeticLoadout;
  deckCount: number;
  graveyardCount: number;
  isOpponent?: boolean;
  onGraveyardClick: () => void;
  className?: string;
  deckRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div className={`ko-zone-stack flex shrink-0 flex-col gap-2 md:gap-3 ${className}`}>
      <div ref={deckRef} data-empty={deckCount===0} data-deck-count={deckCount} data-deck-low={(deckCount>0&&deckCount<=3)||undefined} data-zone-deck={isOpponent?"opponent":"player"} aria-label={`덱 ${deckCount}장`} style={{boxShadow:deckCount>0?`${Math.min(4,Math.ceil(deckCount/8))}px ${Math.min(4,Math.ceil(deckCount/8))}px 0 #796c4b`:"none"}} className="ko-deck-stack relative flex h-12 w-10 flex-col items-center justify-end overflow-hidden rounded border-2 border-neutral-600 bg-neutral-800 shadow md:h-16 md:w-14">
        <CosmeticBack loadout={cosmeticLoadout}/><span className="ko-deck-label hidden">덱</span>
        <div className="absolute inset-1 border border-neutral-700/60" />
        <div className="h-4 w-4 rotate-45 border border-neutral-700/60 md:h-6 md:w-6" />
        <span className="relative z-10 mt-auto w-full bg-black/70 py-0.5 text-center text-[7px] font-bold text-neutral-300 md:text-[9px]">
          {deckCount}
        </span>
      </div>
      <button
        type="button"
        onClick={onGraveyardClick}
         data-zone-grave={isOpponent?"opponent":"player"}
         aria-label={`묘지 열기, ${graveyardCount}장`}
        className={`flex h-12 w-10 flex-col items-center justify-end overflow-hidden rounded border-2 bg-neutral-900 transition-colors hover:bg-neutral-800 md:h-16 md:w-14 ${
          isOpponent ? 'border-red-900' : 'border-blue-900'
        }`}
      >
         <span className="text-[7px] font-bold text-neutral-500 md:text-[9px]">묘지</span>
        <span className="font-display text-sm font-black text-neutral-200 md:text-lg">{graveyardCount}</span>
      </button>
      {extra}
    </div>
  );
}


/** 남은 시간만 다시 그리는 작은 시계 자리 (대전 화면 전체가 매초 다시 그려지지 않게). */
function TurnClockSlot({ source, deadline, offset, pauseUntil }: { source: number | SecondsStore; deadline: React.ComponentProps<typeof BattleTurnClock>['deadline']; offset: React.ComponentProps<typeof BattleTurnClock>['offset'];pauseUntil?:number }) {
  const seconds = useSecondsValue(source);
  return <BattleTurnClock seconds={seconds} deadline={deadline} offset={offset} pauseUntil={pauseUntil} />;
}

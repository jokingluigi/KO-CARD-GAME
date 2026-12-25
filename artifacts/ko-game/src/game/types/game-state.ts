import type {AttackTarget} from "../engine/combat";
import type { CardInstance } from '../cards/types';
import type { CardDefinition } from '../cards/types';
import type { ChampionDefinition, ChampionState } from '../champions/types';
import type { EntryCause, EventAttribution, GameEvent } from '../events/types';
import type { CardEffect, QueuedStructuredEffect, StructuredListener } from '../effects/types';
import type { EffectScript, ScriptStep } from '@workspace/effect-registry';

export type Board = [
  CardInstance | null,
  CardInstance | null,
  CardInstance | null,
  CardInstance | null,
];

export interface PendingCardEffect {
  playerId: string;
  sourceInstanceId: string;
  trigger: 'NEXT_ALLY_WRESTLER_PLAYED' | 'NEXT_TECHNIQUE_PLAYED';
  effect: QueuedStructuredEffect;
  /** Event index at registration; the registering play must not consume itself. */
  registeredEventIndex?: number;
  /** Optional reservation expiry; existing permanent reservations remain unchanged. */
  expiresAtTurn?: number;
}

export interface PendingDelayedEffect {
  id: string;
  playerId: string;
  sourceInstanceId: string;
  /** Serializable source snapshot keeps delayed effects executable after the source leaves play. */
  sourceCard?: CardInstance;
  schedule: 'OWNER_NEXT_TURN_START' | 'OPPONENT_NEXT_TURN_START' | 'END_OF_CURRENT_TURN' | 'NEXT_MATCHING_EVENT' | 'N_MATCHING_EVENTS';
  dueTurn: number;
  remainingMatches?: number;
  eventTrigger?: 'CARD_PLAYED' | 'TECHNIQUE_PLAYED' | 'CARD_RETIRED' | 'DAMAGE_TAKEN';
  effect: QueuedStructuredEffect;
  followUpEffects?: QueuedStructuredEffect[];
}

export interface PendingRuleListener {
  requiresActiveSource?: boolean;
  damageTarget?: 'PLAYER' | 'CARD';
  processedDamageEventIndices?: number[];
  id: string;
  playerId: string;
  sourceInstanceId: string;
  trigger: StructuredListener['trigger'];
  owner?: 'SELF' | 'ENEMY';
  cardType?: 'WRESTLER' | 'TECHNIQUE';
  uses?: number;
  registeredEventIndex: number;
  /** Stable removal event identities prevent a causal listener from resolving the same event twice. */
  processedRemovalEventKeys?: string[];
  effect: QueuedStructuredEffect;
}

export interface PlayerState {
  /** Cumulative actual healing for presentation; not a quest/event or gameplay input. */
  presentationHealing?: { sequence: number; total: number };
  id: string;
  health: number;
  maxHealth: number;
  currentGold: number;
  personalTurn: number;
  mulliganUsed?: boolean;
  nextTurnGoldBonus: number;
  turnGoldBonus?: number;
  deck: CardInstance[];
  hand: CardInstance[];
  board: Board;
  graveyard: CardInstance[];
  removedFromGame: CardInstance[];
  fatigueCount: number;
  /** Champion abilities can be used once during each player's turn. */
  championAbilityUsedThisTurn?: boolean;
  champion: ChampionState | null;
}

export interface GameState {
  /** Synchronous multi-target removal scope; cleared before applyEffect returns. */
  removalBatch?: { entryBuffs: Array<{
    playerId: string;
    sourceCard: CardInstance;
    effect: Extract<CardEffect, {type: 'STRUCTURED'}>;
    entryEventIndex: number;
    triggerContext?: NonNullable<GameState['targetingState']>['triggerContext'];
  }> };
  pendingFinisherCasts?: Array<{playerId:string;card:CardInstance}>;
  consumedNewCardEventKeys?: string[];
  overhealByTurn?: Record<string, number>;
  ownTurnHealing?: Record<string, {champion?: boolean; wrestler?: boolean}>;
  zombieGrowthEventKeys?: string[];
  /** Per-instance growth across both action turns of one displayed match turn. */
  zombieGrowthThisTurn?: {turn: number; matchTurn?: number; counts: Record<string, number>};
  battlefield?: import('../engine/battlefield').BattlefieldState;
  gameId: string;
  /** Seed used by deterministic random effect resolution. */
  randomSeed?: number;
  /** 확률 판정의 순서. 실패한 판정도 소비하며 경기 기록 재검증 시 함께 복원한다. */
  randomEffectSequence?: number;
  /** Complete effect catalog; STANDARD random filters public non-token cards. */
  cardPool?: CardDefinition[];
  /** Match-time public catalog, serialized so replacements survive reconnects. */
  championPool?: ChampionDefinition[];
  /** Complete validated catalog, used only by Minion A; serialized with the match. */
  minionACardPool?: CardDefinition[];
  backgroundId: string | null;
  bgmId: string | null;
  /** The most recent completed champion controls the persistent quest music base. */
  latestQuestCompletedChampionId: string | null;
  turn: number;
  activePlayerId: string | null;
  /** Online matches wait for both players to exchange their opening hands. */
  openingMulligan?: boolean;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'FINISHED';
  /** 보스전일 때만: 보스 페이즈 진행 상태. */
  boss?: import('../boss/boss-mode').BossState;
  winnerId: string | null;
  loserId: string | null;
  players: PlayerState[];
  events: GameEvent[];
  pendingCardEffects: PendingCardEffect[];
  pendingDelayedEffects: PendingDelayedEffect[];
  pendingDuelWagers?: Array<{id:string;playerId:string;sourceCard:CardInstance;registeredEventIndex:number;targets:string[]}>;
  /** 사용한 주문이 소멸한 뒤에도 이번 턴의 수배 리타이어 데미지를 유지한다. */
  pendingWantedRetirementPenalties?: Array<{id:string;playerId:string;sourceCard:CardInstance;turn:number;amount:number;registeredEventIndex:number;processedEventIndices:number[]}>;
  pendingRuleListeners: PendingRuleListener[];
  /** Durable per-player offsets prevent a replayed event suffix from granting quest progress twice. */
  championQuestEventCursorByPlayer?: Record<string, number>;
  /** Stable event identities guard against the same attributed event being appended twice. */
  championQuestProcessedEventIdentitiesByPlayer?: Record<string, string[]>;
  /** Ephemeral, serializable interception markers consumed by the current resolution. */
  preventedDamageTargetIds?: string[];
  preventedRetireTargetIds?: string[];
  consumedRuleKeys?: string[];
  /** Effect resolution is deliberately part of game state, not UI state. */
  /** Accepted attack resumes after a pre-attack combo choice, including reconnect. */
  pendingComboAttack?: {gameId:string;turn:number;playerId:string;attackerInstanceId:string;target:AttackTarget};
  /** Public waiting marker used by sanitized opponent views. */
  waitingForHandDiscardPlayerId?: string;
  waitingForFinisherPlayerId?: string;
  waitingForProgramPlayerId?: string;
  waitingForFinisherCastPlayerId?: string;
  waitingForChampionChoicePlayerId?: string;
  /** Presentation metadata granted by the match authority, never a client claim. */
  presentationDeadlineAt?: number;
  presentationClockMs?: number;
  presentationTurnCreditMs?: number;
  targetingState?: {
    championChoice?: { definitionIds: string[] };
    catalogChoice?: {definitionIds:string[]};
    finisherChoice?: { optionIds: string[] };
    programPaid?: boolean;
    finisherAutoCast?: boolean;
    handAddition?: { playerId: string; cards: import('../engine/hand-addition').HandArrival[]; completion?: import('../engine/hand-addition').HandCompletion };
    /** Display-only identity of this serialized effect processing unit. */
    presentationResolutionId?: string;
    /** Internal synchronous owner: nested reactions may not resume this unfinished effect. */
    effectInProgress?: boolean;
    active: true;
    fusion?: { stage: "CHOOSE" | "SOURCE" | "TARGET" | "VANISH" | "BATCH"; source?: CardInstance; target?: CardInstance; sourcePlayerId?: string; targetPlayerId?: string; remainingSourceIds?: string[]; targetInstanceId?: string };
    championRewardReplacement?: { championId: string; token: CardInstance };
     phase?: 'PRE_COMMIT' | 'POST_COMMIT';
     playRollback?: GameState;
     /** Safe public cancellation hint; never serializes the hidden undo snapshot. */
     cancelRestoresPayment?: boolean;
     pendingAction?: {
       type: 'PLAY_TECHNIQUE' | 'USE_ACTIVE' | 'USE_CHAMPION_ABILITY';
       cardInstanceId?: string;
     };
    playerId: string;
    sourceInstanceId: string;
    /** Snapshot permits champion abilities (which have no board card source). */
    sourceCard?: CardInstance;
    effects: CardEffect[];
    effectIndex: number;
    selectedTargetIds: string[];
    lastTargetIds: string[];
     /** Values produced by a previous structured effect in this resolution frame. */
     lastAggregatedStats?: {
       attack: number;
       health: number;
     };
    /** Prevents one multi-step resolution from retriggering a STAT_CHANGED listener per stat. */
    statChangedCardIds?: string[];
    validTargetIds: string[];
    minTargets: number;
    maxTargets: number;
    mandatory: boolean;
    cancelable: boolean;
    markActiveUsed?: boolean;
    /** Trigger context is carried in state so chained resolutions remain deterministic. */
    triggerContext?: {
      removedTarget?:CardInstance;
      playedFromHand?: boolean;
      baseCost?: number;
      attackerInstanceId?: string;
      fusionTargetInstanceId?: string;
      damagedTargetInstanceId?: string;
      attackDelta?: number;
      healthDelta?: number;
      healthBefore?: number;
      healthAfter?: number;
      sourceContext?: EventAttribution;
      entryCause?: EntryCause;
    };
    /** 같은 복제 경로에서 같은 화자·대상을 다시 복제하는 순환만 차단한다. */
    textCopyChain?:string[];
    /** Parent resolution frame. A child trigger always resolves before this. */
    continuation?: GameState['targetingState'];
    /** Serializable SCRIPT_V1 program counter and registers while PLAYER_CHOICE is pending. */
    scriptContinuation?: {
      /** Resume remaining steps automatically after a child trigger/quest resolves. */
      autoResume?: boolean;
      selectedResultId: string;
      remainingSteps: ScriptStep[];
      registers: Record<string, { ids: string[] } | { slots: number[] } | { value: number }>;
      script: EffectScript;
    };
  };
  /** Resolution-local snapshot used by chained retirement/stat effects. */
  pendingOpening?: {phase:'EFFECTS'|'DRAW';tasks:Array<{playerId:string;instanceId?:string}>;draws:string[]};
  pendingNextTurnStart?: {playerId:string};
  pendingCountdownTurnStart?: {
    turn: number;
    playerId: string;
    steps: Array<{instanceId: string; trigger: 'COUNTDOWN' | 'TURN_START' | 'BATTLEFIELD'}>;
  };
  lastAggregatedStats?: { attack: number; health: number };
}

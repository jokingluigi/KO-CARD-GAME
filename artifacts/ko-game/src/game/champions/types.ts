import type {ChampionUsageType} from '../../../../../lib/game-engine/src/champion-usage';
import type { ChampionQuestCondition } from '../../../../../lib/game-engine/src/champion-quest-conditions';
import type { GameEventType } from '../events/types';
import type { CardEffect } from '../effects/types';
import {singleTargetPandoraAbility} from './pandora-targeting';
import {singleTargetNatomatoAbility} from './natomato-targeting';
import type { ImageDisplayMode } from '../cards/types';

export type ChampionTrackedEvent = GameEventType | 'WRESTLER_RETIRED';
export type ChampionQuestCardType = 'WRESTLER' | 'TECHNIQUE';

export type ChampionEffect =
  | { type: 'GAIN_GOLD'; amount: number }
  | { type: 'HEAL_CHAMPION'; amount: number }
  | Extract<CardEffect, { type: 'STRUCTURED' }>
  | Extract<CardEffect, { type: 'SCRIPT' }>
  | {
      type: 'DIRECT_DEPLOY_CHAMPION_TOKEN';
      cardDefinitionId: string;
    };

export interface ChampionAbility {
  id: string;
  name: string;
  description: string;
  cost?: number;
  effects: ChampionEffect[];
}

export type FinisherDelivery = 'HAND' | 'CAST';
export type FinisherReward = {cardDefinitionId:string;delivery?:FinisherDelivery};

export type ChampionQuestReward =
  | ({type:'FINISHER'} & FinisherReward)
  | {
      type: 'UPGRADE_ABILITY';
       effects?: Array<Extract<ChampionEffect, { type: 'STRUCTURED' | 'SCRIPT' }>>;
    }
  | { type: 'GAIN_GOLD'; amount: number }
  | { type: 'DIRECT_DEPLOY_CHAMPION_TOKEN'; cardDefinitionId: string }
  | {
      type: 'STRUCTURED';
       effects: Array<Extract<ChampionEffect, { type: 'STRUCTURED' | 'SCRIPT' }>>;
    };

export interface FinisherChoice {
  delivery?: FinisherDelivery;
  id: string;
  name: string;
  description: string;
  condition: ChampionQuestCondition;
  cardDefinitionId: string;
}

export interface ChampionQuest {
  finisher?: FinisherReward;
  finisherChoices?: FinisherChoice[];
  awakening?: import('./awakening-types').AwakeningQuestConfig;
  goldSpent?: boolean;
  selfEffectDamage?: boolean;
  strictEventCount?: boolean;
  condition?: ChampionQuestCondition;
  id: string;
  name: string;
  description: string;
  rewardText?: string;
  trackedEvent: ChampionTrackedEvent;
  cardType?: ChampionQuestCardType;
  sourceActionType?: string;
  /** Count any owner-caused event, regardless of the removed card's owner. */
  causedByOwner?: boolean;
  progressPerEvent?: number;
  requiredProgress: number;
  reward: ChampionQuestReward;
}

export interface ChampionDefinition {
  usageType?: ChampionUsageType;
  id: string;
  name: string;
  description?: string;
  imageAssetId?: string | null;
  imageUrl?: string | null;
  imageDisplayMode?: ImageDisplayMode;
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
  questCompletedPortraitEnabled?: boolean;
  questCompletedPortraitAssetId?: string | null;
  questCompletedPortraitUrl?: string | null;
  questCompleteAudioAssetId?: string | null;
  questCompleteAudioUrl?: string | null;
  questCompleteAudioVolume?: number;
  questCompleteAudioEnabled?: boolean;
  introLineOne?: string | null;
  introLineTwo?: string | null;
  presentationLines?: ChampionPresentationLines;
  maxHealth: number;
  abilityCost: number;
  ability: ChampionAbility;
  gameStartAbility?: ChampionAbility | null;
  gameStartAbilityResolved?: boolean;
  quest: ChampionQuest | null;
  upgradedAbility: ChampionAbility | null;
  championTokenDefinitionId?: string | null;
  status?: 'DRAFT' | 'PUBLISHED' | 'DISABLED';
  version?: number;
}

export interface ChampionState {
  usageType?: ChampionUsageType;
  finisherProgress?: Record<string, { counts: Record<string, number>; completed: boolean }>;
  finisherEventCursor?: number;
  finisherEventIdentities?: string[];
  selectedFinisherId?: string;
  abilityAfterEffects?:CardEffect[];
  finisherGoldBonus?:number;
  abilityOverride?: ChampionAbility;
  abilityOverrideExpiresAtTurn?: number;
  awakening?: import('./awakening-types').AwakeningState;
  id: string;
  presentationLines?: ChampionPresentationLines;
  name: string;
  health: number;
  maxHealth: number;
  abilityCost: number;
  ability: ChampionAbility;
  gameStartAbility?: ChampionAbility | null;
  gameStartAbilityResolved?: boolean;
  quest: ChampionQuest | null;
  questProgress: number;
  questConditionCounts?: Record<string, number>;
  questCompleted: boolean;
  imageUrl?: string | null;
  imageDisplayMode?: ImageDisplayMode;
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
  questCompletedPortraitEnabled?: boolean;
  questCompletedPortraitAssetId?: string | null;
  questCompletedPortraitUrl?: string | null;
  questCompleteAudioAssetId?: string | null;
  questCompleteAudioUrl?: string | null;
  questCompleteAudioVolume?: number;
  questCompleteAudioEnabled?: boolean;
  upgradedAbility: ChampionAbility | null;
  championTokenDefinitionId?: string | null;
}
export const CHAMPION_EMOTES = ['HELLO', 'THANKS', 'WELL_PLAYED', 'SORRY', 'OOPS', 'THREATEN'] as const;
export type ChampionEmote = typeof CHAMPION_EMOTES[number];
export const CHAMPION_EMOTE_LABELS: Record<ChampionEmote, string> = {
  HELLO: '인사', THANKS: '감사', WELL_PLAYED: '칭찬',
  SORRY: '사과', OOPS: '이런', THREATEN: '위협',
};
export type ChampionVoiceLines = Partial<Record<ChampionEmote | 'VICTORY' | 'DEFEAT', string>>;
export type ChampionPresentationLines = {
  /** 경기 도중 이 챔피언으로 교대해 들어올 때만 사용하는 대사. */
  SWAP_IN?: string;
  /** 고유 능력을 쓸 때마다 하는 말. 비어 있으면 말하지 않는다. */
  ABILITY?: string;
  BATTLE_SPRITE?: import("@workspace/cosmetics").BattleSprite;
  /** 피니셔를 달성한 순간 한 번 하는 말(피니셔 카드 id → 대사). 2026-12-30 대표님 요청으로 다시 쓴다. */
  FINISHER_LINES?: Record<string, string>;
  /** 피니셔 달성 대사의 예전 공통 칸. FINISHER_LINES 에 정한 것이 없을 때 쓴다. */
  QUEST_COMPLETE?: string;
  /** Optional theme played when this champion is swapped in mid-match. */
  ENTRANCE_MUSIC?: { name: string; assetUrl: string; volume: number };
  BEFORE_QUEST?: ChampionVoiceLines;
  AFTER_QUEST?: ChampionVoiceLines;
  MATCHUPS?: Record<string, {
    BEFORE_QUEST?: Pick<ChampionVoiceLines, 'VICTORY' | 'DEFEAT'>;
    AFTER_QUEST?: Pick<ChampionVoiceLines, 'VICTORY' | 'DEFEAT'>;
  }>;
};
export function championVoiceLine(
  lines: ChampionPresentationLines | undefined,
  questCompleted: boolean,
  kind: ChampionEmote | 'VICTORY' | 'DEFEAT',
  opponentChampionId?: string,
): string | null {
  // 2026-12-09: 피니셔를 준비해도 대사는 바뀌지 않는다(컨셉이 바뀌면 챔피언 자체를 바꾼다).
  // 저장된 '각성 후' 대사는 쓰지 않고, 기본 대사만 쓴다.
  void questCompleted;
  if (opponentChampionId && (kind === 'VICTORY' || kind === 'DEFEAT')) {
    const special = lines?.MATCHUPS?.[opponentChampionId]?.BEFORE_QUEST?.[kind];
    if (special?.trim()) return special.trim();
  }
  return lines?.BEFORE_QUEST?.[kind]?.trim() || null;
}

/** Quest completion grants finishers; explicit card-driven replacements remain valid. */
export function currentChampionAbility(champion: ChampionState | null | undefined): ChampionAbility | null {
 const ability = champion ? champion.abilityOverride ?? champion.ability : null;
 return ability ? singleTargetNatomatoAbility(singleTargetPandoraAbility(ability)) : null;
}

import type {
  Action, DamageSource, DynamicValue, EffectDuration, EffectScript, Keyword, Reference, StatName,
  StructuredTarget, StructuredQueuedEffect, StructuredAggregateStats, StructuredListener, CardDefinitionReference, StructuredEffectValues,
} from "@workspace/effect-registry";
import type { CardDefinition } from '../cards/types';

export type CardKeyword = Keyword;
export type RuntimeAction = Action | 'REMOVE_FROM_GAME' | 'CAPTURE' | 'RELEASE_CAPTURED' | 'REVEAL_CARD';
export type RuntimeTrigger =
   | 'GAME_START' | 'AFTER_MULLIGAN' | 'ENTER_FIELD' | 'LEAVE_FIELD' | 'SELF_RETIRE' | 'POSITION' | 'ACTIVE'
   | 'CARD_DRAWN' | 'HAND_WRESTLER_ADDED' | 'CARD_RETIRED' | 'CARD_SUMMONED' | 'CARD_ENTERED' | 'FIRST_ATTACKED' | 'SELF_ATTACK' | 'OTHER_ALLY_ATTACK' | 'ATTACK_SURVIVED' | 'SELF_DAMAGED' | 'STAT_CHANGED' | 'TECHNIQUE_CAST' | 'EXACT_ZERO_DAMAGE'
   | 'CARD_DESTROYED' | 'SOURCE_RETIRED_TARGET' | 'ANY_BEFORE_RETIRE' | 'BEFORE_ATTACK' | 'SELF_ENTERED' | 'SELF_RETURNED_TO_HAND' | 'SELF_RETURNED_TO_DECK' | 'ON_FUSION' | 'COUNTDOWN' | 'TURN_START' | 'TURN_END' | 'BEFORE_DAMAGE' | 'BEFORE_RETIRE';

export type { StructuredTarget, StructuredQueuedEffect, StructuredListener, CardDefinitionReference };
export type QueuedStructuredEffect = StructuredQueuedEffect;
export type AggregatedStatsResolver = StructuredAggregateStats;

export type CardEffect =
  | {
      type: 'SCRIPT';
      script: EffectScript;
    }
  | {
      type: 'GAIN_GOLD';
      amount: number;
    }
  | {
      type: 'DAMAGE_OPPONENT_CHAMPION';
      amount: number;
      /** 같은 타격의 초과 데미지는 전장 배율을 두 번 적용하지 않는다. 런타임 전용. */
      battlefieldDamageAlreadyApplied?: boolean;
    }
  | {
      type: 'MODIFY_SELF_ATTACK';
      amount: number;
    }
  | {
      type: 'STRUCTURED';
      action: RuntimeAction;
      target?: StructuredTarget;
       values?: Omit<StructuredEffectValues, "leftEffects" | "rightEffects" | "definition" | "listener"> & {
         balance?: import("../engine/balance-effects").BalanceEffectConfig;
         purpleRainEnemyTargets?: boolean;
         programResolutionKey?: string;
         /** Serializable card definition supplied by the runtime card pool. */
         definition?: CardDefinition;
         purpleRainFollowup?: boolean;
         drainAttackFraction?: number;
         drainAttackAmount?: number;
         /** Explicit adjacent source copy; rounded up, never a catalog roll. */
         adjacentCopyFraction?: number;
         armorGain?: number;
         generatedKeywords?: CardKeyword[];
         /** Reviewed creation effects can keep generated cost above zero. */
         generatedMinimumCost?: number;
         /** 체력 감소로 쓰러지지 않는다고 명시된 효과의 현재·최대 체력 하한. */
         healthMinimum?: number;
         buffFromReservedGold?: boolean;
         healToFull?: boolean;
         replacementLowerCostSummon?: boolean;
         replacementFromDeck?: boolean;
         silenceOnly?: boolean;
         summonBoardSlot?: number;
         additionalWrestlerAttack?: number;
         drawSourceFromDeck?: boolean;
         healthUntilOwnerTurnStart?: boolean;
         targetDefinitionIds?: string[];
         /** 검토된 연속 처리에서 고정한 인스턴스. 저장·복구 뒤에도 같은 대상을 처리한다. */
         fixedTargetInstanceId?:string;
         destroyOnLethal?: boolean;
         listener?: StructuredEffectValues["listener"] & {requiresActiveSource?: boolean; damageTarget?: 'PLAYER' | 'CARD'};
         targetAttackBelowSource?: boolean;
         /** Check the physical deck top before applying type filters. */
         topCardOnly?: boolean;
         preserveStats?: boolean;
         destinationOwner?: 'SELF' | 'ENEMY';
         /** Internal continuation of an already validated automatic area target. */
         resolvedAutomaticTarget?: boolean;
         leftEffects?: CardEffect[];
         rightEffects?: CardEffect[];
       };
       leftEffects?: CardEffect[];
       rightEffects?: CardEffect[];
     };

export type CardAbility =
  | {
      trigger: 'ENTER_FIELD';
      incomingDamageAura?:{amount:number;includeChampion:boolean};
      incomingWantedDamageAura?:number;
      effects: CardEffect[];
      oncePerTurn?: boolean;
      condition?: AbilityCondition;
    }
  | {
      trigger: 'LEAVE_FIELD';
      effects: CardEffect[];
      oncePerTurn?: boolean;
      reasons?: Array<'RETIRE' | 'DESTROY' | 'REMOVE_FROM_GAME'>;
      condition?: AbilityCondition;
    }
  | {
       trigger: 'SELF_RETIRE';
       effects: CardEffect[];
      oncePerTurn?: boolean;
       condition?: AbilityCondition;
     }
   | {
      trigger: 'POSITION';
      boardSlots: Array<0 | 1 | 2 | 3>;
      effects: CardEffect[];
      oncePerTurn?: boolean;
      condition?: AbilityCondition;
    }
  | {
      trigger: 'ACTIVE';
      effects: CardEffect[];
      oncePerTurn?: boolean;
      condition?: AbilityCondition;
    }
   | {
          trigger: 'GAME_START' | 'AFTER_MULLIGAN' | 'CARD_DRAWN' | 'HAND_WRESTLER_ADDED' | 'CARD_RETIRED' | 'CARD_SUMMONED' | 'CARD_ENTERED' | 'FIRST_ATTACKED' | 'SELF_ATTACK' | 'OTHER_ALLY_ATTACK' | 'ATTACK_SURVIVED' | 'SELF_DAMAGED' | 'STAT_CHANGED' | 'TECHNIQUE_CAST' | 'EXACT_ZERO_DAMAGE' | 'CARD_DESTROYED' | 'SOURCE_RETIRED_TARGET' | 'ANY_BEFORE_RETIRE' | 'BEFORE_ATTACK' | 'SELF_ENTERED' | 'SELF_RETURNED_TO_HAND' | 'SELF_RETURNED_TO_DECK' | 'ON_FUSION' | 'COUNTDOWN' | 'TURN_START' | 'TURN_END' | 'BEFORE_DAMAGE' | 'BEFORE_RETIRE';
          /** Explicit implementation scope; no text interpretation at dispatch. */
          sourceZones?: Array<'HAND' | 'BOARD' | 'DECK'>;
          eventOwner?: 'SELF' | 'ENEMY';
          /** 기존 주문 반응의 비용 제한을 유지하며, 명시된 반응만 0비용 주문도 처리한다. */
          includeZeroCostTechniques?: boolean;
          incomingDamageLimitPerTurn?: number;
          maximumDamagePerHit?:number;
          waiveUpgradeCost?:boolean;
          silencedSourceDamageReduction?:number;
          incomingDamageAura?:{amount:number;includeChampion:boolean};
          incomingWantedDamageAura?:number;
          invulnerableWhileOtherAllyTag?:string;
          absorbDestroyedTargetStats?:boolean;
          /** 대상을 생략하면 기존처럼 자신을 강화한다. 카드 획득 반응의 강화 대상을 지정할 수 있다. */
          cardGainGrowth?:{attack:number;health:number;generatedOnly?:boolean;target?:StructuredTarget};
          /** 손패가 최대 장수에 도달한 순간 필드의 이 카드에게 적용한다. */
          handFullGrowth?:{attack:number;health:number};
          generatedCardTagBuff?:{tag:string;attack:number;health:number};
          /** 필드에 있는 동안 내가 생성한 카드의 비용 감소(최소값) */
          generatedCostReduction?:{amount:number;minimum:number};
          /** 아군의 실제 회복 한 번마다 회복한 대상에게 부여하는 체력 증가. */
          healedAllyHealthGrowth?:number;
          retirementReplacementScope?: 'SOURCE_CAUSED_ENEMY';
          forbiddenKeywords?: CardKeyword[];
          cannotAttackChampionWhileEnemyBoardOccupied?: boolean;
          persistentFieldGrants?: { armorTag?: string; regenNameContains?: string };
          interceptOpponentTurnBonusGold?: boolean;
          stealOpponentBonusGold?: boolean;
      effects: CardEffect[];
      oncePerTurn?: boolean;
      condition?: AbilityCondition;
    }
  | {
      /** A reusable condition around any normal triggered ability. */
      trigger: 'ENTER_FIELD';
      incomingDamageAura?:{amount:number;includeChampion:boolean};
      incomingWantedDamageAura?:number;
      effects: CardEffect[];
      oncePerTurn?: boolean;
      condition?: AbilityCondition;
    };

export type AbilityCondition =
  | {type:'EVENT_TARGET_TAGS';tagsAny:string[]}
  | {type:'FIELD_ENTRY_CAUSE';causes:import('../events/types').EntryCause[]}
  | {type:'PLAYED_FROM_HAND'}
  | {type:'COMBAT_HIT'}
  | {type:'REMOVED_TARGET_TAG';tag:string}
  | {type:'ATTACK_TARGET_TAG';tag:string}
  | {type:'REMOVED_TARGET_KEYWORD';keyword:CardKeyword}
  | {type:'REMOVAL_SOURCE_DEFINITION';definitionId:string}
  | { type: 'BASE_COST_GTE'; amount: number }
  | { type: 'SOURCE_ON_LEFT_SIDE' }
  | { type: 'SOURCE_ON_RIGHT_SIDE' }
  | { type: 'HAND_COUNT'; compare: 'GTE' | 'LTE' | 'EQ'; amount: number }
  | { type: 'BOARD_COUNT'; compare: 'GTE' | 'LTE' | 'EQ'; amount: number }
  | { type: 'HAS_TAG'; tag: string }
  | { type: 'BOARD_HAS_TAG'; tag: string; present?: boolean }
  | { type: 'SOURCE_IN_HAND' }
  | { type: 'FIRST_ATTACK_GAIN' }
  | { type: 'ATTACK_GAIN' }
  | { type: 'HEALTH_GAIN' }
  | { type: 'ACTUAL_DAMAGE' }
  | { type: 'OWNER_TURN' }
  | { type: 'OPPONENT_TURN' }
  | { type: 'PREVIOUS_OWN_TURN_BOTH_HEALED' }
  | { type: 'PREVIOUS_OWN_TURN_ANY_HEALED' }
  | { type: 'SOURCE_ATTACKED_CHAMPION_THIS_TURN' }
  | { type: 'WRESTLER_DESTROYED_THIS_TURN' };

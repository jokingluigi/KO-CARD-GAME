import {championTokenSilenceImmune} from './silence-immunity';
import {isTokenCard} from './types';
import { validChampionQuestCondition } from '../../../../../lib/game-engine/src/champion-quest-conditions';
import { configuredCountdownTurns } from '@workspace/effect-registry';
import type {
  CardLineage,
  CardDefinition,
  CardInstance,
  CardInstanceId,
} from './types';
import type { RandomScope } from '@workspace/effect-registry';
import type { EventAttribution, EventSubject, GameEvent } from '../events/types';
import { matchesCardTagFilter, type CardTagFilter } from './tags';

export function configuredDodgeCharges(config?: Record<string, unknown>): number {
  const amount = config?.dodgeCharges;
  return typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 1 ? Math.min(999, amount) : 1;
}

export interface GenerateCardOptions {
  instanceId: CardInstanceId;
  /** Existing deck/hand instances are not generated; creation effects opt in. */
  isGenerated?: boolean;
  isToken?: boolean;
  isChampionToken?: boolean;
  statModifiers?: { cost?: number; attack?: number; health?: number; copySourceStats?: { attack: number; health: number } };
}

export interface GenerateCardWithEventOptions extends GenerateCardOptions {
  playerId: string;
  source?: EventSubject;
  reason?: string;
  sourceContext?: EventAttribution;
  sourceDefinitionId?: string;
  creationEventIndex?: number;
}

export interface RandomCardPoolOptions {
  randomScope?: RandomScope;
  cardType?: CardDefinition['cardType'];
  filter?: {
    isGenerated?: boolean;
    minCost?: number;
    maxCost?: number;
    isToken?: boolean;
    isChampionToken?: boolean;
    excludeChampionRarity?: boolean;
  } & CardTagFilter;
}

export function isEligibleForRandomPool(
  card: Pick<CardDefinition, 'rarity' | 'isToken' | 'isChampionToken' | 'status' | 'questExclusive'>,
  randomScope: RandomScope = 'STANDARD',
): boolean {
  // Legacy built-in definitions have no publication metadata and are public.
  // 완전히 무작위는 미공개·전용 토큰도 포함하지만, 비활성은 두 범위 모두 제외한다.
  return card.status !== 'DISABLED' &&
    (randomScope === 'FULL' || ((card.status ?? 'PUBLISHED') === 'PUBLISHED' && !isTokenCard(card)));
}

export function generateCardInstance(
  definition: CardDefinition,
  options: GenerateCardOptions,
): CardInstance {
  const copiedStats = options.statModifiers?.copySourceStats;
  const attack = copiedStats?.attack ?? definition.attack + (options.statModifiers?.attack ?? 0);
  const health = copiedStats?.health ?? definition.health + (options.statModifiers?.health ?? 0);
  return {
    instanceId: options.instanceId,
    definitionId: definition.id,
    ...(definition.questExclusive ? {questExclusive:true} : {}),
    ...(definition.awakeningLegacyPassives === undefined ? {} : {awakeningLegacyPassives:definition.awakeningLegacyPassives}),
    ...(definition.awakeningStage ? {awakeningStage:definition.awakeningStage} : {}),
    ...(definition.status ? { status: definition.status } : {}),
    ...(definition.contentRule ? {contentRule: definition.contentRule} : {}),
    cardType: definition.cardType ?? 'WRESTLER',
    currentCost: Math.max(0, definition.cost + (options.statModifiers?.cost ?? 0)),
    baseCost: definition.cost,
    baseAttack: definition.attack,
    baseHealth: definition.health,
    baseDodgeCharges: definition.keywords.includes('DODGE') ? configuredDodgeCharges(definition.effectConfig) : 0,
    currentAttack: Math.max(0, attack),
    currentHealth: Math.max(1, health),
    maxHealth: Math.max(1, health),
    boardSlot: null,
    enteredThisTurn: false,
    attacksUsedThisTurn: 0,
    isGenerated: options.isGenerated ?? false,
    isToken: options.isToken ?? definition.isToken,
    isChampionToken:
      options.isChampionToken ?? definition.isChampionToken,
    entranceAudioAssetId: definition.entranceAudioAssetId,
    entranceAudioUrl: definition.entranceAudioUrl,
    entranceAudioVolume: definition.entranceAudioVolume,
    entranceAudioEnabled: definition.entranceAudioEnabled,
    keywords: [...definition.keywords],
    armor: typeof definition.effectConfig?.armor === 'number' ? Math.max(0, definition.effectConfig.armor) : 0,
    ...(definition.keywords.includes('COUNTDOWN') ? {countdownTurns:configuredCountdownTurns(definition.effectConfig)} : {}),
    ...(validChampionQuestCondition(definition.effectConfig?.playCondition) ? { playCondition: definition.effectConfig.playCondition } : {}),
    tags: definition.tags ? [...definition.tags] : [],
    abilities: [...definition.abilities],
    isSilenced: false,
    isAbilityDisabled: false,
    isSilenceImmune: championTokenSilenceImmune({isToken:options.isToken??definition.isToken,isChampionToken:options.isChampionToken??definition.isChampionToken},definition),
    dodgeAvailable: definition.keywords.includes('DODGE'),
    dodgeCharges: definition.keywords.includes('DODGE') ? configuredDodgeCharges(definition.effectConfig) : 0,
    isStunned: false,
    activeUsed: false,
    activeUsedThisTurn: false,
    isDirectDeployedChampion: false,
    capturedCards: [],
  };
}

export function generateCard(
  definition: CardDefinition,
  options: GenerateCardWithEventOptions,
): { card: CardInstance; event: GameEvent } {
  const card = generateCardInstance(definition, { ...options, isGenerated: true });
  const lineage: CardLineage = {
    creationPath: options.reason ?? 'CARD_EFFECT',
    ...(options.source?.type === 'CARD' ? { sourceCardInstanceId: options.source.cardInstanceId } : {}),
    ...(options.source?.type === 'CHAMPION' ? { sourceChampionId: options.source.championId } : {}),
    ...(options.sourceDefinitionId ? { sourceDefinitionId: options.sourceDefinitionId } : {}),
    ...(options.sourceContext?.sourceEffectId ? { sourceEffectId: options.sourceContext.sourceEffectId } : {}),
    ...(options.creationEventIndex === undefined ? {} : { creationEventIndex: options.creationEventIndex }),
  };

  return {
    card: { ...card, lineage },
    event: {
      type: 'CARD_GENERATED',
      cardDefinitionId: definition.id,
      playerId: options.playerId,
      cardInstanceId: card.instanceId,
      cardType: card.cardType,
      source: options.source ?? { type: 'SYSTEM' },
      target: { type: 'CARD', cardInstanceId: card.instanceId },
      reason: options.reason ?? 'CARD_EFFECT',
      sourceContext: options.sourceContext,
    },
  };
}

export function getRandomCardGenerationCandidates(
  definitions: readonly CardDefinition[],
  options: RandomCardPoolOptions = {},
): CardDefinition[] {
  const randomScope = options.randomScope ?? 'STANDARD';
  return definitions.filter((definition) => {
    if (options.cardType && definition.cardType !== options.cardType) return false;
    if (options.filter?.minCost !== undefined && definition.cost < options.filter.minCost) return false;
    if (options.filter?.maxCost !== undefined && definition.cost > options.filter.maxCost) return false;
    if (options.filter?.isGenerated !== undefined && options.filter.isGenerated !== false) {
      // Definitions are not instances. Generated is a runtime property, so a
      // generated-only pool cannot be built from card definitions.
      return false;
    }
    if (options.filter?.isToken !== undefined && definition.isToken !== options.filter.isToken) return false;
    if (options.filter?.excludeChampionRarity && definition.rarity === 'CHAMPION') return false;
    if (options.filter?.isChampionToken !== undefined && definition.isChampionToken !== options.filter.isChampionToken) return false;
    if (!matchesCardTagFilter(definition, options.filter)) return false;
    return isEligibleForRandomPool(definition, randomScope);
  });
}

/** Database query order must not change deterministic AI replay outcomes. */
export function canonicalCardCatalog(cards: readonly CardDefinition[]): CardDefinition[] {
  return [...cards].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

import type { CardAbility, CardKeyword } from '../effects/types';
export type { CardKeyword } from '../effects/types';

export type CardDefinitionId = string;
export type CardInstanceId = string;
export type CardRarity = 'NORMAL' | 'EPIC' | 'LEGENDARY' | 'CHAMPION' | 'TOKEN';

/** Legacy TOKEN-grade records may predate the separate token checkbox. */
export function isTokenCard(card: {rarity?: unknown; isToken?: boolean; isChampionToken?: boolean}): boolean {
  return card.rarity === 'TOKEN' || card.isToken === true || card.isChampionToken === true;
}

export const CARD_RARITY_LABELS: Record<CardRarity, string> = {
  NORMAL: '일반',
  EPIC: '에픽',
  LEGENDARY: '레전더리',
  CHAMPION: '챔피언',
  TOKEN: '토큰',
};

export function normalizeCardRarity(value?: unknown): CardRarity {
  return value === 'EPIC' || value === 'LEGENDARY' || value === 'CHAMPION' || value === 'TOKEN' ? value : 'NORMAL';
}

export function allowedCardRarities(cardType: 'WRESTLER' | 'TECHNIQUE'): CardRarity[] {
  return cardType === 'TECHNIQUE'
    ? ['EPIC', 'LEGENDARY', 'CHAMPION', 'TOKEN']
    : ['NORMAL', 'EPIC', 'LEGENDARY', 'CHAMPION', 'TOKEN'];
}

export function normalizeCardRarityForType(
  cardType: 'WRESTLER' | 'TECHNIQUE' | undefined,
  value?: unknown,
  tokenFlags?: { isToken?: boolean; isChampionToken?: boolean },
): CardRarity {
  const rarity = normalizeCardRarity(value);
  if (cardType === 'TECHNIQUE') {
    // An explicitly selected champion grade also applies to generated spells.
    if (rarity === 'CHAMPION') return rarity;
    const token = rarity === 'TOKEN' || tokenFlags?.isToken || tokenFlags?.isChampionToken;
    // 토큰 기술은 레전더리 등급을 그대로 유지한다 (선수 토큰과 동일). 일반 기술은 에픽까지.
    if (rarity === 'LEGENDARY' && (tokenFlags?.isToken || tokenFlags?.isChampionToken)) return rarity;
    return token ? 'TOKEN' : 'EPIC';
  }
  return rarity;
}

export type ImageDisplayMode = 'COVER' | 'CONTAIN' | 'CUSTOM';

export interface ImageDisplaySettings {
  imageDisplayMode: ImageDisplayMode;
  imageScale: number;
  imagePositionX: number;
  imagePositionY: number;
}

export type CardStatHistoryEntry = {
  stat: 'attack' | 'health' | 'maxHealth' | 'currentHealth' | 'cost';
  before: number;
  after: number;
  delta: number;
  sourceDefinitionId?: string;
  sourceInstanceId?: string;
  sourceName?: string;
  sourceEffectId?: string;
  turnNumber?: number;
  duration?: 'THIS_TURN' | 'UNTIL_NEXT_TURN' | 'PERMANENT';
};

export type TemporaryStatModifier = {
  stat: 'cost' | 'attack' | 'health';
  amount: number;
  untilTurn: number;
  untilOwnerTurnStart?: boolean;
};

export const DEFAULT_IMAGE_DISPLAY_SETTINGS: ImageDisplaySettings = {
  imageDisplayMode: 'COVER',
  imageScale: 1,
  imagePositionX: 50,
  imagePositionY: 50,
};

export function normalizeImageDisplaySettings(
  settings?: Partial<ImageDisplaySettings> | null,
  maxScale: 2 | 3 = 2,
): ImageDisplaySettings {
  const mode = settings?.imageDisplayMode;
  const imageScale = settings?.imageScale;
  const imagePositionX = settings?.imagePositionX;
  const imagePositionY = settings?.imagePositionY;
  return {
    imageDisplayMode:
      mode === 'CONTAIN' || mode === 'CUSTOM' ? mode : DEFAULT_IMAGE_DISPLAY_SETTINGS.imageDisplayMode,
    imageScale:
      typeof imageScale === 'number' && Number.isFinite(imageScale)
        ? Math.min(maxScale, Math.max(0.5, imageScale))
        : DEFAULT_IMAGE_DISPLAY_SETTINGS.imageScale,
    imagePositionX:
      typeof imagePositionX === 'number' && Number.isFinite(imagePositionX)
        ? Math.min(100, Math.max(0, imagePositionX))
        : DEFAULT_IMAGE_DISPLAY_SETTINGS.imagePositionX,
    imagePositionY:
      typeof imagePositionY === 'number' && Number.isFinite(imagePositionY)
        ? Math.min(100, Math.max(0, imagePositionY))
        : DEFAULT_IMAGE_DISPLAY_SETTINGS.imagePositionY,
  };
}

export interface CardDefinition {
  questExclusive?: boolean;
  awakeningLegacyPassives?: boolean;
  awakeningStage?: import('../champions/awakening-types').AwakeningStage;
  contentRule?: import("./new-card-effects").NewCardRule;
  id: CardDefinitionId;
  name: string;
  cardType?: 'WRESTLER' | 'TECHNIQUE';
  cost: number;
  attack: number;
  health: number;
  rulesText: string;
  lore?: string;
  rarity?: CardRarity;
  imageAssetId?: string | null;
  imageUrl?: string | null;
  imageDisplayMode?: ImageDisplayMode;
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
  entranceAudioAssetId?: string | null;
  entranceAudioUrl?: string | null;
  entranceAudioVolume?: number;
  entranceAudioEnabled?: boolean;
  summonLine?: string | null;
  retireLine?: string | null;
  destroyLine?: string | null;
  /** 공격 무기(연출 전용). 비어 있으면 자동 */
  attackWeapon?: string | null;
  isToken: boolean;
  isChampionToken: boolean;
  keywords: CardKeyword[];
  abilities: CardAbility[];
  /** Tags are independent of generated status and may be shared by many cards. */
  tags?: string[];
  status?: 'DRAFT' | 'PUBLISHED' | 'DISABLED';
  version?: number;
  effectId?: string | null;
  effectConfig?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface CardInstance {
  battlefieldKeywords?: CardKeyword[];
  championDodgeGranted?:boolean;
  ignoreTauntToChampion?: boolean;
  questExclusive?: boolean;
  awakeningLegacyPassives?: boolean;
  awakeningStage?: import('../champions/awakening-types').AwakeningStage;
  awakening?: import('../champions/awakening-types').AwakeningCardState;
  /** Original definition publication state, preserved across game zones. */
  status?: CardDefinition['status'];
  draftMutation?: import("./draft-mutation").DraftMutation;
  draftCatalogBase?: { cost: number; attack: number; health: number; keywords: CardKeyword[]; armor: number };
  /** Tags granted by an effect; printed catalog tags are never rewritten. */
  grantedTags?: string[];
  contentRule?: import("./new-card-effects").NewCardRule;
  armor?: number;
  countdownTurns?: number;
  countdownRemaining?: number;
  countdownResolved?: boolean;
  countdownLastTickTurn?: number;
  playCondition?: import('../../../../../lib/game-engine/src/champion-quest-conditions').ChampionQuestCondition;
  instanceId: CardInstanceId;
  definitionId: CardDefinitionId;
  cardType?: 'WRESTLER' | 'TECHNIQUE';
  currentCost: number;
  temporaryCostUntilTurn?: number;
  temporaryStatModifiers?: TemporaryStatModifier[];
  temporaryKeywordGrants?: Array<{ keyword: CardKeyword; untilTurn: number }>;
  /** Immutable values copied from the definition, retained for runtime checks. */
  baseCost?: number;
  baseAttack?: number;
  baseHealth?: number;
  baseDodgeCharges?: number;
  currentAttack: number;
  currentHealth: number;
  maxHealth: number;
  boardSlot: 0 | 1 | 2 | 3 | null;
  enteredThisTurn: boolean;
  enteredOnTurn?: number;
  entryDefenseActive?: boolean;
  attacksUsedThisTurn: number;
  extraWrestlerAttacksThisTurn?: number;
  isGenerated: boolean;
  isToken: boolean;
  isChampionToken: boolean;
  /** Only used by the local administrator training match. */
  isTrainingDummy?: boolean;
  entranceAudioAssetId?: string | null;
  entranceAudioUrl?: string | null;
  entranceAudioVolume?: number;
  entranceAudioEnabled?: boolean;
  keywords: CardKeyword[];
  abilities: CardAbility[];
  isSilenced: boolean;
  /** A non-silence ability lock used by one-shot defensive abilities. */
  isAbilityDisabled?: boolean;
  isSilenceImmune: boolean;
  dodgeAvailable: boolean;
  /** Counted dodge is backward compatible with the original boolean flag. */
  dodgeCharges?: number;
  isStunned: boolean;
  /** One activation for this uninterrupted stay on the battlefield. */
  activeUsed?: boolean;
  /** Legacy turn marker; retained for existing serialized matches. */
  activeUsedThisTurn: boolean;
  isDirectDeployedChampion: boolean;
  /** Creation provenance for development diagnostics and event correlation. */
  lineage?: CardLineage;
  tags?: string[];
  /** Serializable base copies held by this card's CAPTURE action. */
  capturedCards?: CapturedCard[];
  fusionCount?: number;
  fusionSourceIds?: string[];
  statHistory?: CardStatHistoryEntry[];
  /** Display-only provenance, excluded from executable FIRST_ATTACK_GAIN bookkeeping. */
  visualStatHistory?: CardStatHistoryEntry[];
  /** Snapshot retained only for chained effects that consume the last retirement. */
  lastRetiredStats?: { attack: number; health: number };
  /** Executable text copied from a published match CardDefinition. */
  grantedText?: {
    contentRule?: import("./new-card-effects").NewCardRule;
    contentRules?:import('./new-card-effects').NewCardRule[];
    armor?: number;
    countdownTurns?: number;
    dodgeCharges?: number;
    playCondition?: import('../../../../../lib/game-engine/src/champion-quest-conditions').ChampionQuestCondition;
    donorDefinitionId: string;
    rulesText: string;
    keywords: CardKeyword[];
    abilities: CardAbility[];
  };
}

export interface CardLineage {
  creationPath: string;
  sourceCardInstanceId?: string;
  sourceDefinitionId?: string;
  sourceChampionId?: string;
  sourceEffectId?: string;
  creationEventIndex?: number;
}

export interface CapturedCard {
  definitionId: CardDefinitionId;
  baseSnapshot: Pick<CardInstance, 'definitionId' | 'cardType' | 'currentCost' | 'currentAttack' | 'currentHealth' | 'maxHealth' | 'isGenerated' | 'isToken' | 'isChampionToken' | 'keywords' | 'abilities' | 'tags' | 'dodgeCharges' | 'grantedText' | 'armor' | 'playCondition' | 'countdownTurns'>;
}

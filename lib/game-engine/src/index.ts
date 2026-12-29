export {parseMatchMode,type MatchMode} from './match-mode';
export {enableBattlefield,battlefieldRevealed} from '../../../artifacts/ko-game/src/game/engine/battlefield';
export {finisherReadyLine, linkedFinisherIds, validChampionLine, validFinisherLines} from './champion-presentation-lines';
export * from './champion-usage';
export {hasPendingProgram,hasPendingFinisherCast} from '../../../artifacts/ko-game/src/game/engine/program';
export { actionUnavailableReason } from '../../../artifacts/ko-game/src/game/actions/action-availability';
export { forcedPresentationMs,withPresentationWindow,MAX_FORCED_PRESENTATION_MS } from './presentation-window';
export {normalizePandoraTargeting} from '../../../artifacts/ko-game/src/game/champions/pandora-targeting';
/**
 * Server-safe adapter for the existing KO rules engine.
 *
 * The implementation remains in the KO game source tree so the browser AI
 * match and Online Match cannot drift into separate rules engines. This
 * package deliberately exports only the DOM-free engine surface needed by the
 * API server.
 */
export {
  executeAction,
  getLegalActions,
} from "../../../artifacts/ko-game/src/game/actions/engine-actions";
export {
  DEFAULT_AI_DIFFICULTY,
  chooseBestAction,
  evaluateAction,
  evaluateState,
  estimateCardValue,
  rankActions,
} from "../../../artifacts/ko-game/src/game/actions/ai-evaluator";
export { situationalAiEmote } from "../../../artifacts/ko-game/src/game/actions/ai-turn-scheduler";
export type {
  ActionErrorCode,
  ActionResult,
  GameAction,
} from "../../../artifacts/ko-game/src/game/actions/types";
export {
  createInitialGameState,
} from "../../../artifacts/ko-game/src/game/engine/create-initial-game-state";
export {
  validateCardDefinitionReferences,
} from "../../../artifacts/ko-game/src/game/engine/card-definition-validation";
export {
  normalizeHiddenZoneCards,
} from "../../../artifacts/ko-game/src/game/cards/zone-state";
export {
  startGame,
  endTurn,
} from "../../../artifacts/ko-game/src/game/engine/turn-system";
export { surrender } from "../../../artifacts/ko-game/src/game/engine/surrender";
export {
  createDeterministicRandom,
  type RandomSource,
} from "../../../artifacts/ko-game/src/game/random/random";
export type {
  Board,
  GameState,
  PendingCardEffect,
  PlayerState,
} from "../../../artifacts/ko-game/src/game/types/game-state";
export type {
  CardDefinition,
  CardInstance,
  CardRarity,
} from "../../../artifacts/ko-game/src/game/cards/types";
export {
  canonicalCardTags,
  hasCardTag,
  matchesCardTagFilter,
  sharesCardTag,
} from "../../../artifacts/ko-game/src/game/cards/tags";
export type { BoardSlot } from "../../../artifacts/ko-game/src/game/engine/board-position";
export type { AttackTarget } from "../../../artifacts/ko-game/src/game/engine/combat";
export {
  cardRecordToDefinition,
  resolveCardRecord,
  type CardResolution,
  abilitiesFor,
  type PublishedCardRecord,
} from "../../../artifacts/ko-game/src/game/cards/published-cards";
export { CARD_TEXT_REVISION_SET } from "../../../artifacts/ko-game/src/game/cards/card-text-revisions-20261217";
export { generateCardInstance, canonicalCardCatalog } from "../../../artifacts/ko-game/src/game/cards/generation";
export { normalizeCardRarityForType, allowedCardRarities, isTokenCard } from "../../../artifacts/ko-game/src/game/cards/types";
export { enterField } from "../../../artifacts/ko-game/src/game/engine/enter-field";
export type {
  ChampionDefinition,
  ChampionState,
} from "../../../artifacts/ko-game/src/game/champions/types";
export {
  DECK_SIZE,
  MAX_LEGENDARY_CARDS,
  MAX_COPIES_BY_RARITY, maxCardCopies, cardCopyLimitMessage,
  validateDeckCounts,
} from "./rules";
export {
  championRecordToDefinition,
  type PublishedChampionRecord,
} from "../../../artifacts/ko-game/src/game/champions/published-champions";
export type {
  GameEvent,
  GameEventType,
} from "../../../artifacts/ko-game/src/game/events/types";
export {
  QUEST_CONDITION_SCHEMA_VERSION,
  questEventRegistry,
  validateQuestCondition,
  questConditionMatches,
  questEventIncrement,
  type QuestConditionV2,
  type QuestConditionNode,
} from "./quest-conditions";
export type { GameMediaCatalog } from "../../../artifacts/ko-game/src/game/media";
export {
  isOnlineActionPayload,
  type OnlineActionPayload,
} from "./online-action-payload";

export { MINION_A_ID, minionACatalog, completeMinionACatalog } from '../../../artifacts/ko-game/src/game/champions/minion-a';


export { validChampionQuestCondition, evaluateChampionQuestCondition } from './champion-quest-conditions';
export type { ChampionQuestCondition } from './champion-quest-conditions';


export { ZOMBIE_RULES } from '../../../artifacts/ko-game/src/game/engine/zombie-token';
export * from './draft/domain';
export * from './match-recap';

export * from './draft/mutations';
export * from '../../../artifacts/ko-game/src/game/cards/draft-mutation';
export * from '../../../artifacts/ko-game/src/game/champions/awakening-types';
export * from '../../../artifacts/ko-game/src/game/champions/awakening-definitions';
export { hasAwakeningInvulnerability } from '../../../artifacts/ko-game/src/game/champions/awakening';


export {selectAIOpponentDeck} from './ai-deck-selection';

export { LESSONS, tutorialCatalog, lessonUnavailable, createTutorialLesson, tutorialGoal, tutorialActionAllowed, TUTORIAL_CATALOG, TUTORIAL_CARDS, TUTORIAL_CHAMPION, TUTORIAL_SPARRING } from "./tutorial";
export type { LessonId, TutorialCatalog, TutorialGoal } from "./tutorial";

export {hasPendingHandAddition} from '../../../artifacts/ko-game/src/game/engine/hand-addition';

export {normalizeHelperHealing} from '../../../artifacts/ko-game/src/game/cards/helper-healing';

export { validFinisherChoices, validFinisherReward } from '../../../artifacts/ko-game/src/game/champions/finisher-config';
export { applyBossStart, currentBossPhase } from "../../../artifacts/ko-game/src/game/boss/boss-mode";
export type { BossDialogueLine, BossPhase, BossState } from "../../../artifacts/ko-game/src/game/boss/boss-mode";
export * from './battlefield-catalog';

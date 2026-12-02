import type { GameState, PlayerState } from '../types/game-state';
import type { CardDefinition } from '../cards/types';
import { createDeckFromDefinitionIds, createTestDeck } from '../cards/test-cards';
import { TEST_CHAMPIONS, createChampionState } from '../champions/test-champions';
import { MINION_A_ID, completeMinionACatalog } from '../champions/minion-a';
import type { ChampionDefinition } from '../champions/types';

function hasChampionChange(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if ('action' in value && value.action === 'CHANGE_CHAMPION') return true;
  return Object.values(value).some(hasChampionChange);
}

function createEmptyPlayer(
  id: string,
  championId: string,
  cardDefinitions?: readonly CardDefinition[],
  championDefinitions?: readonly ChampionDefinition[],
  deckDefinitionIds?: readonly string[],
): PlayerState {
  const deckDefinitions = cardDefinitions?.filter(
    (definition) => !definition.isToken && !definition.isChampionToken,
  );
  const champion = createChampionState(championId, championDefinitions);
  return {
    id,
    health: champion.maxHealth,
    maxHealth: champion.maxHealth,
    currentGold: 0,
    personalTurn: 0,
    nextTurnGoldBonus: 0,
    deck: deckDefinitionIds
      ? createDeckFromDefinitionIds(id, deckDefinitionIds, deckDefinitions ?? [])
      : createTestDeck(id, deckDefinitions),
    hand: [],
    board: [null, null, null, null],
    graveyard: [],
    removedFromGame: [],
    fatigueCount: 0,
    championAbilityUsedThisTurn: false,
    champion,
  };
}

export function createInitialGameState(
  championIds: [string, string] = [
    'test-champion-quest',
    'test-champion-no-quest',
  ],
  cardDefinitions?: readonly CardDefinition[],
  championDefinitions?: readonly ChampionDefinition[],
  deckDefinitionIds?: readonly [readonly string[], readonly string[]],
  options?: { gameId?: string; randomSeed?: number; /** Complete effect catalog; retained name for saved-match compatibility. */ minionACardPool?: readonly CardDefinition[] },
): GameState {
  const replacementAvailable = hasChampionChange(cardDefinitions?.map(c => c.abilities)) || hasChampionChange(championDefinitions?.map(c => c.quest));
  const randomSeed = options?.randomSeed ?? ((championIds.includes(MINION_A_ID) || replacementAvailable) ? crypto.getRandomValues(new Uint32Array(1))[0] : undefined);
  return {
    gameId: options?.gameId ?? 'local-prototype',
    ...(randomSeed === undefined ? {} : { randomSeed }),
    // The complete catalog is for effects only; initial decks still use the
    // separately authorized cardDefinitions/deckDefinitionIds below.
    cardPool: cardDefinitions || options?.minionACardPool
      ? [...new Map([...(options?.minionACardPool ?? []), ...(cardDefinitions ?? [])].map(card => [card.id, card])).values()]
      : undefined,
    ...((championIds.includes(MINION_A_ID) || replacementAvailable) ? { minionACardPool: [...(options?.minionACardPool ?? completeMinionACatalog((cardDefinitions ?? []).map(d => ({ ...d, text: d.rulesText, effectConfig: d.effectConfig ?? {} }))))] } : {}),
    championPool: structuredClone((championDefinitions ?? TEST_CHAMPIONS).filter(c => c.status !== 'DISABLED' && c.id !== 'champion-tower-vanilla')),
    backgroundId: null,
    bgmId: null,
    latestQuestCompletedChampionId: null,
    turn: 0,
    activePlayerId: null,
    status: 'NOT_STARTED',
    winnerId: null,
    loserId: null,
    players: [
      createEmptyPlayer('player-1', championIds[0], cardDefinitions, championDefinitions, deckDefinitionIds?.[0]),
      createEmptyPlayer('player-2', championIds[1], cardDefinitions, championDefinitions, deckDefinitionIds?.[1]),
    ],
    events: [],
    pendingCardEffects: [],
    pendingDelayedEffects: [],
    pendingRuleListeners: [],
  };
}

export const initialGameState = createInitialGameState();

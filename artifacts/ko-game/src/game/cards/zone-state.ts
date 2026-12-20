import {championTokenSilenceImmune} from './silence-immunity';
import { draftBaseline } from './draft-mutation';
import { configuredCountdownTurns } from '@workspace/effect-registry';
import { configuredDodgeCharges } from './generation';
import type { CardInstance, CardDefinition } from './types';
import type { GameState } from '../types/game-state';
import { getCardDefinition } from './test-cards';

export type CardZone = 'HAND' | 'DECK' | 'BOARD' | 'GRAVEYARD' | 'REMOVED';

/**
 * Hidden-zone WRESTLER cards cannot have less than one current health.
 * Board cards intentionally remain unclamped so lethal damage can retire them.
 */
export function normalizeCardForZone(card: CardInstance, zone: CardZone): CardInstance {
  if(zone !== 'BOARD' && card.battlefieldKeywords) card={...card,battlefieldKeywords:undefined};
  if (card.currentAttack < 0) card = { ...card, currentAttack: 0 };
  if (card.cardType !== 'WRESTLER' || (zone !== 'HAND' && zone !== 'DECK')) return card;
  const currentHealth = Math.max(1, card.currentHealth);
  const maxHealth = Math.max(currentHealth, card.maxHealth);
  if (currentHealth === card.currentHealth && maxHealth === card.maxHealth) return card;
  return { ...card, currentHealth, maxHealth };
}

export function normalizeHiddenZoneCards(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      hand: player.hand.map((card) => normalizeCardForZone(card, 'HAND')),
      deck: player.deck.map((card) => normalizeCardForZone(card, 'DECK')),
    })),
  };
}

/**
 * A card entering the graveyard starts its next lifecycle from its definition
 * values. Runtime damage, stat/cost modifiers, and consumed one-shot state do
 * not become part of the graveyard copy.
 */
export function resetCardForGraveyard(card: CardInstance): CardInstance {
  return {
    ...resetCardAfterLeavingBoard(card),
    lastRetiredStats: { attack: card.currentAttack, health: card.currentHealth },
  };
}

/** A field return keeps its numerical progression, but starts a clean hidden-zone lifecycle.
 * Retained temporary changes are consolidated so old expiry timers cannot subtract twice.
 */
export function returnCardFromBoard(card: CardInstance, definition?: CardDefinition): CardInstance {
  const reset = resetCardAfterLeavingBoard(card, definition);
  if (card.cardType !== 'WRESTLER') return reset;
  return { ...reset, currentCost: card.currentCost, currentAttack: card.currentAttack,
    maxHealth: Math.max(1, card.maxHealth), currentHealth: Math.max(1, card.maxHealth) };
}

/** Graveyard and non-field lifecycle reset retain their existing printed-stat rules. */
export function resetCardAfterLeavingBoard(card: CardInstance, printedDefinition?: CardDefinition): CardInstance {
  const definition = printedDefinition ?? getCardDefinition(card.definitionId);
  const draft = card.draftMutation ? draftBaseline(card, definition) : undefined;
  const baseHealth = card.awakening?.baseHealth ?? draft?.health ?? definition?.health ?? card.baseHealth ?? card.maxHealth;
  const hasDodge = (definition?.keywords ?? card.keywords).includes('DODGE');

  return {
    ...card,
    battlefieldKeywords: undefined,
    lastRetiredStats: undefined,
    contentRule: definition ? definition.contentRule : card.contentRule,
    currentCost: draft?.cost ?? definition?.cost ?? card.baseCost ?? card.currentCost,
    temporaryCostUntilTurn: undefined,
    temporaryStatModifiers: [],
    temporaryKeywordGrants: [],
    currentAttack: card.awakening?.baseAttack ?? draft?.attack ?? definition?.attack ?? card.baseAttack ?? card.currentAttack,
    currentHealth: baseHealth,
    maxHealth: baseHealth,
    boardSlot: null,
    enteredThisTurn: false,
    enteredOnTurn: undefined,
    entryDefenseActive: false,
    countdownTurns: definition ? (definition.keywords.includes('COUNTDOWN') ? configuredCountdownTurns(definition.effectConfig) : undefined) : card.countdownTurns,
    countdownRemaining: undefined,
    countdownResolved: undefined,
    countdownLastTickTurn: undefined,
    attacksUsedThisTurn: 0,
    extraWrestlerAttacksThisTurn:0,
    dodgeAvailable: hasDodge,
    dodgeCharges: hasDodge ? (definition ? configuredDodgeCharges(definition.effectConfig) : card.baseDodgeCharges ?? 1) : 0,
    isStunned: false,
    isSilenced: false,
    isAbilityDisabled: false,
    isSilenceImmune: championTokenSilenceImmune(card,definition),
    armor: draft?.armor ?? (definition ? Math.max(0, Number(definition.effectConfig?.armor ?? 0)) : card.armor),
    playCondition: definition ? definition.effectConfig?.playCondition as CardInstance['playCondition'] : card.playCondition,
    grantedText: undefined,
    grantedTags: undefined,
    ignoreTauntToChampion: undefined,
    keywords: draft?.keywords ?? (definition ? [...definition.keywords] : card.countdownTurns !== undefined && !card.keywords.includes('COUNTDOWN')
      ? [...card.keywords, 'COUNTDOWN'] : card.keywords),
    abilities: definition ? structuredClone(definition.abilities) : card.abilities,
    activeUsed: false,
    activeUsedThisTurn: false,
    statHistory: [],
    visualStatHistory: [],
  };
}

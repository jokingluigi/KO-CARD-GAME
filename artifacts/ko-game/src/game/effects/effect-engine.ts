import {battlefieldRetired,battlefieldDestroyed,battlefieldCardPlayed} from '../engine/battlefield-effects';
import {battlefieldDamage,battlefieldGraveyardCards,battlefieldCard} from '../engine/battlefield';
import {resolveDuelWagers,resolveWantedRetirementPenalties} from '../engine/december16-effects';
import {isVariableTargetSelection} from './target-selection';
import {activeBattlefieldEffect} from '../engine/battlefield';
import {hasVacantBoardSlot, firstVacantBoardSlot} from '../engine/board-capacity';
import { effectCanPinfall } from '../engine/pinfall';
import { UPGRADE_GOLD_COST } from "@workspace/effect-registry";
import {validProgramValues} from '@workspace/effect-registry';
import {beginChampionChange, selectChampionChange} from '../engine/champion-change';
import {fieldInvulnerable,applyBalanceEffect,upgradeGoldCost,exactZeroDamage,applyGeneratedTagAuras,reviewedUpgradeValues,balanceUpgradeEligible} from '../engine/balance-effects';
import {hasPendingProgram,hasPendingFinisherCast} from '../engine/program';
import { validAbilityReplacement } from '@workspace/effect-registry';
import { addCardsToHand, resumeHandAddition, selectHandDiscard } from '../engine/hand-addition';
import {championTokenSilenceImmune} from '../cards/silence-immunity';
import { matchTurnNumber } from '@workspace/game-engine/rules';
import type {GameEvent} from "../events/types";
import {isCounterattackRetirement,isCounterattackDamage} from '../events/retirement-rules';
import { refreshPersistentFieldGrants } from '../engine/reviewed-field-rules';
import { fusionTargets, queueForcedFusion, commitFusion, resumeFusion, vanishCard, hasCommittedFusion } from '../engine/fusion';
import { startCountdown, clearCountdown } from '../cards/countdown';
import { queueWantedReward, wantedRemovalActor } from '../engine/wanted';
import { awaitChampionRewardSpace, selectChampionRewardReplacement } from '../engine/champion-reward-replacement';
import { resumeCountdownTurnStart } from '../engine/countdown';
import { newCardTargetAllowed } from '../cards/new-card-effects';
import { hasNewCardRule, healNewCardAware, silenceDamageReduction, madokawaIncomingBonus, healingTurn } from '../engine/new-card-rules';
import { fallbackZombieToken } from '../engine/zombie-token';
import { existingZombies, withZombieStatFeedback, isZombieToken, ZOMBIE_RETIREMENT_GROWTH_LIMIT, mergeZombie, normalizeZombieDefinition } from '../engine/zombie-token';
import { keywordDamage, hasEntryDefense, isEntryDefenseTargetProtected } from '../engine/keyword-rules';
import type { CardDefinition, CardInstance, CardStatHistoryEntry } from '../cards/types';
import { matchesCardTagFilter } from '../cards/tags';
import type { CardAbility, CardEffect, CardKeyword, QueuedStructuredEffect } from './types';
import {
  ACTION_SCHEMAS,
  RUNTIME_HANDLER_ACTIONS,
  type Action,
  type EffectDuration,
  type EffectScript,
  type ScriptStep,
  type ScriptHistoryQuery,
  type ScriptTarget,
  type ScriptValue,
  SCRIPT_MAX_SELECTOR_RESULTS,
  type TargetZone,
} from "@workspace/effect-registry";

// The executor supports exactly the action IDs advertised by the shared library.
// Adding an advertised action requires this assertion (and the executor) to be updated.
const RUNTIME_STRUCTURED_ACTIONS = RUNTIME_HANDLER_ACTIONS satisfies readonly Action[];
type UnimplementedStructuredAction = Exclude<Action, typeof RUNTIME_STRUCTURED_ACTIONS[number]>;
const runtimeStructuredActionsAreExhaustive: UnimplementedStructuredAction extends never ? true : never = true;
void runtimeStructuredActionsAreExhaustive;
import type { GameState, PendingRuleListener } from '../types/game-state';
import type { EventAttribution, LeaveReason, EntryCause } from '../events/types';
import { createDeterministicRandom, shuffle } from '../random/random';
import { destroyCard } from '../engine/destroy-card';
import { drawCard } from '../engine/draw-card';
import { silenceCard, silenceKeepingAttack, isCardSilenceImmune } from '../engine/card-status';
import { enterField } from '../engine/enter-field';
import { MAX_HAND_SIZE } from '../rules/constants';
import { MINION_A_ID, isMinionAAbility } from '../champions/minion-a';
import { generateCard, generateCardInstance, getRandomCardGenerationCandidates, isEligibleForRandomPool } from '../cards/generation';
import { getAdjacentSlots } from '../engine/board-position';
import { deployLinkedChampionToken } from '../engine/champion-token';
import { isChampionProtectedByToken } from '../engine/direct-champion';
import { checkpointAwakening, hasAwakeningInvulnerability, hasAwakeningPassive, reconcileAwakeningSequences } from '../champions/awakening';
import { normalizeCardForZone, returnCardFromBoard, resetCardAfterLeavingBoard, resetCardForGraveyard } from '../cards/zone-state';
import {
  getActiveCardAbilities,
  getActiveCardKeywords,
  grantCardText,
  isVanillaCard,
  removeGrantedCardText,
} from '../cards/granted-text';

/** The single authoritative target resolver.  UI must only display these ids. */
export function getValidTargets(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  effect: CardEffect,
): string[] {
  if (effect.type !== 'STRUCTURED' || !effect.target) return [];
  if (effect.action === 'FUSION' && !effect.values?.fusionIntoSource) return fusionTargets(state, playerId, sourceCard.instanceId);
  const target = effect.target;
  const statAction = ['BUFF', 'MODIFY_STAT', 'MODIFY_MAX_HEALTH', 'SET_STAT', 'SET_STATS', 'SWAP_STATS', 'HEAL', 'REDUCE_COST', 'INCREASE_COST', 'WEAKEN_TO_STUN_SILENCE'].includes(effect.action);
  const zones = (target.zones ?? (target.zone ? [target.zone] : [])).filter(zone => !statAction || zone !== 'GRAVEYARD');
  if (zones.length === 1 && zones[0] === 'PLAYER') {
    if (target.owner === 'ALL') return [];
    const owner = target.owner === 'SELF' ? playerId : state.players.find((p) => p.id !== playerId)?.id;
    return owner && (effect.action === 'HEAL' || (effect.action === 'BUFF' && target.owner === 'SELF' && (effect.values?.health ?? 0) > 0) || !isChampionProtectedByToken(state, owner)) ? [owner] : [];
  }
  const owners = target.owner === 'ALL'
    ? state.players.map((player) => player.id)
    : [target.owner === 'SELF' ? playerId : state.players.find((p) => p.id !== playerId)?.id].filter((id): id is string => Boolean(id));
  const canTargetPlayer = zones.length === 1 && zones[0] === 'CHARACTER' &&
    !target.cardType &&
    (effect.action === 'DAMAGE' || (effect.action === 'HEAL' && target.owner !== 'ENEMY'));
  return owners.flatMap((owner) => {
    const player = state.players.find((candidate) => candidate.id === owner);
    if (!player) return [];
    const cards = cardsInZones(player, zones);
    const filteredCards = cards.filter((card) => {
      if (effect.values?.targetDefinitionIds && !effect.values.targetDefinitionIds.includes(card.definitionId)) return false;
      if (effect.values?.targetAttackBelowSource && card.currentAttack >= sourceCard.currentAttack) return false;
      if (effect.values?.balance?.operation === 'GRANT_DODGE_ONCE' && card.championDodgeGranted) return false;
      if (!newCardTargetAllowed(sourceCard, card, effect.action)) return false;
      if (!effect.values?.resolvedAutomaticTarget && target.selection === 'PLAYER_CHOICE' && isEntryDefenseTargetProtected(state, card)) return false;
      if (!effect.values?.resolvedAutomaticTarget && effect.action !== 'FUSION' && (effect.action !== 'MOVE_TO_DECK' || !zones.every(zone => zone === 'GRAVEYARD')) && ['PLAYER_CHOICE', 'RANDOM', 'SAME_TARGET'].includes(target.selection ?? '') && getActiveCardKeywords(card).includes('IMMUNE')) return false;
      if (zones.length === 1 && zones[0] === 'CHARACTER' && card.cardType !== 'WRESTLER') return false;
      if (target.cardType && card.cardType !== target.cardType) return false;
      if (target.filter?.isGenerated !== undefined && card.isGenerated !== target.filter.isGenerated) return false;
      if (target.filter?.minBaseCost !== undefined && (card.baseCost ?? card.currentCost) < target.filter.minBaseCost) return false;
      if (target.filter?.minCost !== undefined && card.currentCost < target.filter.minCost) return false;
      if (target.filter?.maxCost !== undefined && card.currentCost > target.filter.maxCost) return false;
      if (target.filter?.isToken !== undefined && card.isToken !== target.filter.isToken) return false;
      if (target.filter?.isChampionToken !== undefined && card.isChampionToken !== target.filter.isChampionToken) return false;
      if (target.filter?.excludeChampionRarity && (card.isDirectDeployedChampion || (state.cardPool?.find(definition => definition.id === card.definitionId) ?? state.minionACardPool?.find(definition => definition.id === card.definitionId))?.rarity === 'CHAMPION')) return false;
      if (target.filter?.excludeSource && card.instanceId === sourceCard.instanceId) return false;
      if (target.filter?.isVanilla && !isVanillaCard(card)) return false;
      if (target.filter?.definitionRef && !matchesDefinitionRef(state, card, target.filter.definitionRef)) return false;
      if (target.filter?.keyword !== undefined && !getActiveCardKeywords(card).includes(target.filter.keyword)) return false;
      if (target.filter?.cost && !scriptCompare(card.currentCost, target.filter.cost.compare, target.filter.cost.value)) return false;
      if (target.filter?.attack && !scriptCompare(card.currentAttack, target.filter.attack.compare, target.filter.attack.value)) return false;
      if (target.filter?.health && !scriptCompare(card.currentHealth, target.filter.health.compare, target.filter.health.value)) return false;
      if (!matchesStateCardTagFilter(state, card, target.filter)) return false;
      if (target.selection === 'SELF' && card.instanceId !== sourceCard.instanceId) return false;
      if (target.selection === 'FUSION_TARGET' && card.instanceId !== state.targetingState?.triggerContext?.fusionTargetInstanceId) return false;
      if (target.selection === 'LAST_ATTACKER' && card.instanceId !== state.targetingState?.triggerContext?.attackerInstanceId) return false;
      if (target.selection === 'PLAYER_CHOICE' && card.instanceId === sourceCard.instanceId) return false;
      // Directly deployed champion tokens remain damageable, but not silence,
      // destroy, or remove-from-game targets.
      if ((card.isTrainingDummy) && (
        effect.action === 'SILENCE' ||
        effect.action === 'DESTROY' ||
        effect.action === 'RETIRE' ||
        effect.action === 'REMOVE_FROM_GAME'
      )) return false;
      // '무적': no damage, and cannot be destroyed or retired.
      if ((effect.action === 'DESTROY' || effect.action === 'RETIRE') && !card.isAbilityDisabled && fieldInvulnerable(state, card)) return false;
      return true;
    });
    const sourceBoardSlot = sourceCard.boardSlot;
    const adjacentCards = target.selection === 'ADJACENT' && sourceBoardSlot !== null
      ? filteredCards.filter((card) =>
        card.boardSlot !== null && getAdjacentSlots(sourceBoardSlot).includes(card.boardSlot),
      )
      : filteredCards;
    const orderedCards = sortAndTakeTargetCards(adjacentCards, target);
    const cardIds = orderedCards.map((card) => card.instanceId);
    return canTargetPlayer && (effect.action === 'HEAL' || !isChampionProtectedByToken(state, owner)) ? [owner, ...cardIds] : cardIds;
  });
}

function cardsInZones(
  player: GameState['players'][number],
  zones: readonly TargetZone[],
): CardInstance[] {
  const cards = zones.flatMap((zone) => {
    if (zone === 'DECK') return player.deck;
    if (zone === 'HAND') return player.hand;
    if (zone === 'GRAVEYARD') return player.graveyard;
    if (zone === 'BOARD' || zone === 'CHARACTER') {
      return player.board.filter((card): card is CardInstance => card !== null);
    }
    return [];
  });
  return [...new Map(cards.map((card) => [card.instanceId, card])).values()];
}

/**
 * Tags are definition metadata, not mutable instance state. Instances retain
 * copied tags for display/event compatibility, but target resolution must use
 * the authoritative published definition and reject missing metadata.
 */
function matchesStateCardTagFilter(
  state: GameState,
  card: CardInstance,
  filter: Parameters<typeof matchesCardTagFilter>[1] | null | undefined,
): boolean {
  if (!filter || (!filter.tagsAny && !filter.tagsAll && !filter.tagsNone)) return true;
  const definition = (state.cardPool?.find((candidate) => candidate.id === card.definitionId) ?? state.minionACardPool?.find(candidate => candidate.id === card.definitionId));
  if (!definition) return false;
  return matchesCardTagFilter({ tags: [...(definition.tags ?? []), ...(card.grantedTags ?? [])] }, filter);
}

function matchesDefinitionRef(
  state: GameState,
  card: CardInstance,
  reference: { id?: string; name?: string },
): boolean {
  if (reference.id && card.definitionId !== reference.id) return false;
  if (reference.name) {
    const definition = (state.cardPool?.find((candidate) => candidate.id === card.definitionId) ?? state.minionACardPool?.find(candidate => candidate.id === card.definitionId));
    if (!definition || definition.name !== reference.name) return false;
  }
  return Boolean(reference.id || reference.name);
}

function sortAndTakeTargetCards<T extends CardInstance>(
  cards: readonly T[],
  target: { sort?: { stat: 'COST' | 'ATTACK' | 'HEALTH'; direction: 'ASC' | 'DESC' }; take?: number },
): T[] {
  const sorted = target.sort
    ? [...cards].sort((left, right) => {
      const leftValue = target.sort!.stat === 'COST'
        ? left.currentCost
        : target.sort!.stat === 'HEALTH' ? left.currentHealth : left.currentAttack;
      const rightValue = target.sort!.stat === 'COST'
        ? right.currentCost
        : target.sort!.stat === 'HEALTH' ? right.currentHealth : right.currentAttack;
      const delta = leftValue - rightValue;
      return (target.sort!.direction === 'ASC' ? delta : -delta) ||
        left.instanceId.localeCompare(right.instanceId);
    })
    : [...cards];
  return target.take === undefined ? sorted : sorted.slice(0, target.take);
}

type ScriptRegister = ({ ids: string[] } | { slots: number[] } | { value: number }) & { otherAllyCount?: number };
type ScriptRegisters = Map<string, ScriptRegister>;

function scriptZones(target: ScriptTarget): TargetZone[] {
  return target.zones ?? (target.zone ? [target.zone] : ['BOARD']);
}

function scriptTargetCards(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  target: ScriptTarget,
  registers?: ScriptRegisters,
): CardInstance[] {
  const owners = target.owner === 'ALL'
    ? state.players
    : [state.players.find((player) => player.id === (target.owner === 'ENEMY'
      ? state.players.find((candidate) => candidate.id !== playerId)?.id
      : playerId))].filter((player): player is GameState['players'][number] => Boolean(player));
  const zones = scriptZones(target);
  const candidates = owners.flatMap((owner) => cardsInZones(owner, zones)).filter((card) => {
    if (hasNewCardRule(sourceCard, '태그 체인지')) {
      const owner = state.players.find(player => player.id === playerId);
      if (zones.includes('BOARD') && !owner?.hand.some(hand => hand.cardType === 'WRESTLER' && hand.currentCost <= card.currentCost && !getActiveCardKeywords(hand).includes('IMMUNE'))) return false;
      if (zones.includes('HAND')) {
        const selected = registers?.get('swapField');
        const field = owner?.board.filter((entry): entry is CardInstance => Boolean(entry)).filter(entry => selected && 'ids' in selected && selected.ids.includes(entry.instanceId));
        if (!field?.some(entry => card.currentCost <= entry.currentCost)) return false;
      }
    }
    if (!zones.every(zone => zone === 'GRAVEYARD') && ['PLAYER_CHOICE', 'RANDOM', 'SAME_TARGET'].includes(target.selection ?? '') && getActiveCardKeywords(card).includes('IMMUNE')) return false;
    if (target.selection === 'PLAYER_CHOICE' && isEntryDefenseTargetProtected(state, card)) return false;
    const result = target.resultId ? registers?.get(target.resultId) : undefined;
    if (target.resultId && (!result || !('ids' in result) || !result.ids.includes(card.instanceId))) return false;
    if (target.cardType && card.cardType !== target.cardType) return false;
    const filter = target.filter;
    if (filter?.isGenerated !== undefined && card.isGenerated !== filter.isGenerated) return false;
    if (filter?.minBaseCost !== undefined && (card.baseCost ?? card.currentCost) < filter.minBaseCost) return false;
    if (filter?.minCost !== undefined && card.currentCost < filter.minCost) return false;
    if (filter?.maxCost !== undefined && card.currentCost > filter.maxCost) return false;
    if (filter?.definitionRef && !matchesDefinitionRef(state, card, filter.definitionRef)) return false;
    if (filter?.isToken !== undefined && card.isToken !== filter.isToken) return false;
    if (filter?.isChampionToken !== undefined && card.isChampionToken !== filter.isChampionToken) return false;
    if (filter?.excludeChampionRarity && (card.isDirectDeployedChampion || (state.cardPool?.find(definition => definition.id === card.definitionId) ?? state.minionACardPool?.find(definition => definition.id === card.definitionId))?.rarity === 'CHAMPION')) return false;
    if (filter?.excludeSource && card.instanceId === sourceCard.instanceId) return false;
    if (filter?.isVanilla && !isVanillaCard(card)) return false;
    if (filter?.keyword !== undefined && !getActiveCardKeywords(card).includes(filter.keyword)) return false;
    const compare = (value: number, condition?: { compare: string; value: number }) =>
      !condition || scriptCompare(value, condition.compare, condition.value);
    if (!compare(card.currentCost, filter?.cost) ||
      !compare(card.currentAttack, filter?.attack) ||
      !compare(card.currentHealth, filter?.health)) return false;
    return matchesStateCardTagFilter(state, card, filter);
  });
  const selection = target.selection ?? 'ALL';
  const sorted = target.sort
    ? [...candidates].sort((left, right) => {
      const leftValue = target.sort!.stat === 'COST' ? left.currentCost : target.sort!.stat === 'HEALTH' ? left.currentHealth : left.currentAttack;
      const rightValue = target.sort!.stat === 'COST' ? right.currentCost : target.sort!.stat === 'HEALTH' ? right.currentHealth : right.currentAttack;
      const delta = leftValue - rightValue;
      return (target.sort!.direction === 'ASC' ? delta : -delta) || left.instanceId.localeCompare(right.instanceId);
    })
    : candidates;
  const taken = sorted.slice(0, target.take ?? sorted.length);
  if (selection === 'SELF') return taken.filter((card) => card.instanceId === sourceCard.instanceId);
  if (selection === 'TOP') return taken.slice(0, target.count ?? 1);
  if (selection === 'ALL') return taken;
  if (selection === 'ADJACENT') {
    return taken.filter((card) =>
      sourceCard.boardSlot !== null &&
      card.boardSlot !== null &&
      getAdjacentSlots(sourceCard.boardSlot).includes(card.boardSlot),
    ).slice(0, target.count ?? SCRIPT_MAX_SELECTOR_RESULTS);
  }
  if (selection === 'RANDOM') {
    return shuffle(
      taken,
      createDeterministicRandom(JSON.stringify({
        seed: state.randomSeed ?? 0,
        events: state.events.length,
        source: sourceCard.instanceId,
        scriptTarget: target,
      })),
    ).slice(0, target.count ?? 1);
  }
  return taken.slice(0, target.count ?? 1);
}

function scriptValue(registers: ScriptRegisters, value: ScriptValue): number {
  if (value.kind === 'CONSTANT') return value.value;
  if (value.kind === 'ADD' || value.kind === 'SUBTRACT' || value.kind === 'MULTIPLY' || value.kind === 'MIN' || value.kind === 'MAX') {
    const left = scriptValue(registers, value.left);
    const right = scriptValue(registers, value.right);
    const result = value.kind === 'ADD' ? left + right
      : value.kind === 'SUBTRACT' ? left - right
        : value.kind === 'MULTIPLY' ? left * right
          : value.kind === 'MIN' ? Math.min(left, right) : Math.max(left, right);
    return Math.max(-999, Math.min(999, result));
  }
  if (!('resultId' in value)) return 0;
  const register = registers.get(value.resultId);
  const offset = value.offset ?? 0;
  if (!register || !('value' in register)) {
    return (register && 'ids' in register ? register.ids.length : register?.slots.length ?? 0) + offset;
  }
  return register.value + offset;
}

function historyValue(
  state: GameState,
  playerId: string,
  query: ScriptHistoryQuery,
): number {
  const turnStart = [...state.events].map((event, index) => ({ event, index }))
    .filter(({ event }) => event.type === 'TURN_STARTED' && event.playerId === playerId)
    .at(-1)?.index ?? 0;
  const start = query.scope === 'CURRENT_MATCH'
    ? 0
    : query.scope === 'CURRENT_TURN'
      ? turnStart + 1
      : Math.max(0, state.events.length - (query.scope === 'CURRENT_ACTION' ? 32 : 64));
  const enemyId = state.players.find((player) => player.id !== playerId)?.id;
  const events = state.events.slice(start).filter((event) => {
    if (event.type !== query.eventType) return false;
    if (query.cardType !== undefined && event.cardType !== query.cardType) return false;
    if (query.owner === 'SELF' && event.playerId !== playerId) return false;
    if (query.owner === 'ENEMY' && event.playerId !== enemyId) return false;
    if (query.tag !== undefined && !(event.tags ?? []).includes(query.tag)) return false;
    return true;
  });
  if (query.operation === 'COUNT') return Math.min(events.length, 64);
  const values = events.map((event) => event.amount ?? 1);
  if (query.operation === 'SUM') return Math.min(values.reduce((sum, value) => sum + value, 0), 999);
  if (!values.length) return 0;
  return query.operation === 'MIN' ? Math.min(...values) : Math.max(...values);
}

function isPresenceComparison(compare: string, threshold: number): boolean {
  return threshold === 0 && ['GT','LTE','EQ','NE'].includes(compare) || threshold === 1 && ['GTE','LT'].includes(compare);
}

function scriptCompare(left: number, operator: string, right: number): boolean {
  if (operator === 'EQ') return left === right;
  if (operator === 'NE') return left !== right;
  if (operator === 'LT') return left < right;
  if (operator === 'LTE') return left <= right;
  if (operator === 'GT') return left > right;
  return left >= right;
}

function scriptEffectTarget(
  target: ScriptTarget | undefined,
  registers: ScriptRegisters,
): { target?: Extract<CardEffect, { type: 'STRUCTURED' }>['target']; selectedIds?: string[] } {
  if (!target) return {};
  const register = target.resultId ? registers.get(target.resultId) : undefined;
  if (target.resultId && register && 'slots' in register) {
    return {
      target: {
        zone: 'BOARD',
        owner: target.owner ?? 'SELF',
        selection: 'ADJACENT_EMPTY_SLOTS',
        count: register.slots.length,
      },
    };
  }
  const selectedIds = target.resultId && 'ids' in (registers.get(target.resultId) ?? {})
    ? (registers.get(target.resultId) as { ids: string[] }).ids
    : undefined;
  if (target.resultId) {
    return {
      target: {
        zone: target.zone ?? 'BOARD',
        zones: target.zones,
        owner: target.owner ?? 'SELF',
        cardType: target.cardType,
        filter: target.filter,
        selection: 'SAME_TARGET',
        count: selectedIds?.length ?? target.count ?? 1,
        randomScope: target.randomScope,
      },
      selectedIds,
    };
  }
  return {
    target: {
      zone: target.zone,
      zones: target.zones,
      owner: target.owner ?? 'SELF',
      cardType: target.cardType,
      filter: target.filter,
      selection: target.selection ?? 'ALL',
      count: target.count ?? 1,
      randomScope: target.randomScope,
    },
  };
}

function scriptEffectValues(
  values: Record<string, unknown> | undefined,
  registers: ScriptRegisters,
): Extract<CardEffect, { type: 'STRUCTURED' }>['values'] {
  if (!values) return undefined;
  const resolved = { ...values } as Record<string, unknown>;
  for (const [key, expressionKey] of [
    ['amount', 'amountExpression'],
    ['attack', 'attackExpression'],
    ['health', 'healthExpression'],
    ['maxHealth', 'maxHealthExpression'],
    ['count', 'countExpression'],
  ] as const) {
    const expression = resolved[expressionKey];
    if (expression && typeof expression === 'object') resolved[key] = scriptValue(registers, expression as ScriptValue);
    delete resolved[expressionKey];
  }
  return resolved as Extract<CardEffect, { type: 'STRUCTURED' }>['values'];
}

function applyScriptSteps(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  steps: ScriptStep[],
  registers: ScriptRegisters,
  depth = 0,
  script?: EffectScript,
  parentContinuation?: NonNullable<GameState['targetingState']>,
): GameState {
  if (depth > 6 || steps.length > 32) throw new Error('SCRIPT_V1 execution budget exceeded.');
  let next = state;
  for (let stepIndex = 0; stepIndex < steps.length; stepIndex += 1) {
    if (next.status === 'FINISHED') return next;
    const step = steps[stepIndex];
    if (step.type === 'SELECT') {
      if (step.target.selection === 'ADJACENT_EMPTY_SLOTS') {
        const slots = sourceCard.boardSlot === null
          ? []
          : getAdjacentSlots(sourceCard.boardSlot).filter((slot) =>
            state.players.find((player) => player.id === playerId)?.board[slot] === null,
          );
        registers.set(step.id, { slots });
        continue;
      }
      if (step.target.selection === 'PLAYER_CHOICE') {
        const validTargetIds = scriptTargetCards(next, playerId, sourceCard, {
          ...step.target,
          selection: 'ALL',
        }, registers).filter((card) => !isEntryDefenseTargetProtected(next, card) && (scriptZones(step.target).every(zone => zone === 'GRAVEYARD') || !getActiveCardKeywords(card).includes('IMMUNE'))).map((card) => card.instanceId).filter((id) => step.target.allowSource === true || id !== sourceCard.instanceId);
        const minimum = step.target.count ?? 1;
        if (validTargetIds.length < minimum) continue;
        const registerObject = Object.fromEntries(registers.entries());
        return {
          ...next,
          targetingState: {
            active: true,
            playerId,
            sourceInstanceId: sourceCard.instanceId,
            sourceCard,
            effects: [],
            effectIndex: 0,
            selectedTargetIds: [],
            lastTargetIds: [],
            validTargetIds,
            minTargets: minimum,
            maxTargets: step.target.count ?? minimum,
            mandatory: true,
            cancelable: false,
            continuation: parentContinuation,
            scriptContinuation: {
              selectedResultId: step.id,
              remainingSteps: steps.slice(stepIndex + 1),
              registers: registerObject,
              script: script!,
            },
          },
        };
      }
      const selectedCards = scriptTargetCards(next, playerId, sourceCard, step.target, registers);
      const alliedPresenceQuery = (step.target.owner ?? 'SELF') === 'SELF' && scriptZones(step.target).every(zone => zone === 'BOARD') &&
        (!step.target.selection || step.target.selection === 'ALL') && !step.target.resultId;
      registers.set(step.id, { ids: selectedCards.map(card => card.instanceId),
        ...(alliedPresenceQuery ? {otherAllyCount:scriptTargetCards(next,playerId,sourceCard,{...step.target,
          filter:{...step.target.filter,excludeSource:true},count:64,take:undefined},registers).length} : {}) });
      continue;
    }
    if (step.type === 'AGGREGATE') {
      const selected = registers.get(step.selectionId);
      const ids = selected && 'ids' in selected ? selected.ids : [];
      const cards = ids.map((id) => sourceInState(next, id)).filter((card): card is CardInstance => Boolean(card));
      if (step.operation === 'COUNT') {
        registers.set(step.id, { value: cards.length, otherAllyCount:selected?.otherAllyCount });
        continue;
      }
      const values = cards.map((card) =>
        step.stat === 'COST' ? card.currentCost : step.stat === 'HEALTH' ? card.currentHealth : step.stat === 'MAX_HEALTH' ? card.maxHealth : card.currentAttack,
      );
      const value = step.operation === 'SUM'
        ? values.reduce((sum, item) => sum + item, 0)
        : step.operation === 'MIN'
          ? (values.length ? Math.min(...values) : 0)
          : (values.length ? Math.max(...values) : 0);
      registers.set(step.id, { value });
      continue;
    }
    if (step.type === 'HISTORY') {
      registers.set(step.id, { value: historyValue(next, playerId, step.query) });
      continue;
    }
    if (step.type === 'IF') {
      // Only boolean field-presence tests exclude the source. Totals and effect targets stay unchanged.
      const {left,right,compare} = step.condition;
      const presenceTest = right.kind === 'CONSTANT' &&
        isPresenceComparison(compare,right.value) &&
        (left.kind === 'RESULT_COUNT' || left.kind === 'RESULT_VALUE') && !left.offset;
      const otherCount = presenceTest ? registers.get(left.resultId)?.otherAllyCount : undefined;
      const branch = scriptCompare(
        otherCount ?? scriptValue(registers, step.condition.left),
        step.condition.compare,
        scriptValue(registers, step.condition.right),
      ) ? step.then : (step.else ?? []);
      return applyScriptSteps(
        next,
        playerId,
        sourceCard,
        [...branch, ...steps.slice(stepIndex + 1)],
        registers,
        depth + 1,
        script,
        parentContinuation,
      );
    }
    if (step.type === 'REPEAT') {
      const count = Math.min(999, Math.max(0, Math.trunc(scriptValue(registers, step.count))));
      // Keep the unexecuted iterations in the serializable program counter.
      // Damage can open another player's quest/reward choice midway through a loop.
      const remaining: ScriptStep[] = count > 1
        ? [{ ...step, count: { kind: 'CONSTANT', value: count - 1 } }]
        : [];
      steps = [...steps.slice(0, stepIndex), ...(count ? step.steps : []), ...remaining, ...steps.slice(stepIndex + 1)];
      stepIndex -= 1;
      continue;
    }
    const { target, selectedIds } = scriptEffectTarget(step.effect.target, registers);
    if (hasNewCardRule(sourceCard, '태그 체인지') && step.effect.action === 'SUMMON_FROM_HAND') {
      const field = registers.get('swapField'), hand = registers.get('swapHand');
      if (field && 'ids' in field && hand && 'ids' in hand) next = applyTagChange(next, playerId, sourceCard, field.ids[0]!, hand.ids[0]!);
      continue;
    }
    const values = scriptEffectValues(step.effect.values, registers);
    if (values && ACTION_SCHEMAS[step.effect.action].amount && !ACTION_SCHEMAS[step.effect.action].signedAmount &&
      typeof values.amount === 'number') values.amount = Math.max(0, values.amount);
    const effect: CardEffect = {
      type: 'STRUCTURED',
      action: step.effect.action,
      target,
      values,
    };
    const priorTargeting = next.targetingState;
    next = applyEffect(next, playerId, sourceCard, effect, selectedIds);
    if (step.id) {
      const resultIds = next.targetingState?.lastTargetIds ?? [];
      registers.set(step.id, { ids: [...resultIds] });
    }
    const sameFrame = (frame: NonNullable<GameState['targetingState']>): boolean => Boolean(priorTargeting &&
      frame.playerId === priorTargeting.playerId && frame.sourceInstanceId === priorTargeting.sourceInstanceId &&
      (priorTargeting.scriptContinuation
        ? frame.scriptContinuation === priorTargeting.scriptContinuation
        : frame.effects === priorTargeting.effects));
    if (next.targetingState?.active && !sameFrame(next.targetingState)) {
      const resume: NonNullable<GameState['targetingState']> = {
        active: true, playerId, sourceCard, sourceInstanceId: sourceCard.instanceId,
        effects: [], effectIndex: 0, selectedTargetIds: [], lastTargetIds: [], validTargetIds: [],
        minTargets: 0, maxTargets: 0, mandatory: true, cancelable: false,
        continuation: parentContinuation,
        scriptContinuation: { autoResume: true, selectedResultId: '__resume', remainingSteps: steps.slice(stepIndex + 1), registers: Object.fromEntries(registers), script: script! },
      };
      const attach = (frame: NonNullable<GameState['targetingState']>): NonNullable<GameState['targetingState']> =>
        sameFrame(frame) ? resume : { ...frame, continuation: frame.continuation ? attach(frame.continuation) : resume };
      return { ...next, targetingState: attach(next.targetingState) };
    }
  }
  return next;
}

function applyScript(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  script: EffectScript,
): GameState {
  const parentContinuation = state.targetingState?.active
    ? {
      ...state.targetingState,
      // The caller already advanced past the script before invoking applyEffect.
      effectIndex: state.targetingState.effectIndex,
      selectedTargetIds: [],
      validTargetIds: [],
      minTargets: 0,
      maxTargets: 0,
    }
    : undefined;
  return applyScriptSteps(state, playerId, sourceCard, script.steps, new Map(), 0, script, parentContinuation);
}

export function getDamageModifierBonus(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
): number {
  const owner = state.players.find((player) => player.id === playerId);
  if (!owner) return 0;

  return owner.board.reduce((bonus, card) => {
    if (!card || card.isSilenced) return bonus;
    if ((card.contentRule === '마도카와' || card.grantedText?.contentRule === '마도카와') && (!hasNewCardRule(card,'마도카와') || sourceCard.cardType !== 'WRESTLER')) return bonus;
    const aura = getActiveCardAbilities(card)
      .flatMap((ability) => ability.effects)
      .filter((effect): effect is Extract<CardEffect, { type: 'STRUCTURED' }> =>
        effect.type === 'STRUCTURED' && effect.action === 'ADD_DAMAGE_MODIFIER',
      )
      .filter((effect) => effect.values?.damageSource === 'ALL' ||
        (effect.values?.damageSource === 'GENERATED' && sourceCard.isGenerated))
      .reduce((sum, effect) => sum + (effect.values?.amount ?? 0), 0);
    return bonus + aura;
  }, 0);
}

export function validateEffectTargets(
  state: GameState, playerId: string, sourceCard: CardInstance, effect: CardEffect, ids: string[],
): boolean {
  if (effect.type !== 'STRUCTURED' || !effect.target) return ids.length === 0;
  const min = effect.target.minTargets ?? effect.target.count;
  const max = effect.target.maxTargets ?? effect.target.count;
  return ids.length >= min && ids.length <= max && new Set(ids).size === ids.length &&
    ids.every((id) => getValidTargets(state, playerId, sourceCard, effect).includes(id));
}

function sourceInState(state: GameState, id: string): CardInstance | undefined {
  return state.players.flatMap((player) => [...player.deck, ...player.hand, ...player.board.filter((c): c is CardInstance => c !== null), ...player.graveyard])
    .find((card) => card.instanceId === id);
}

/** 소멸한 주문도 진행 중인 효과의 출처로는 남는다. 대상 선택 후보에는 넣지 않는다. */
function techniqueInResolution(state: GameState, id: string): { playerId: string; card: CardInstance } | undefined {
  for (let frame = state.targetingState; frame; frame = frame.continuation) {
    if (frame.sourceCard?.instanceId === id && frame.sourceCard.cardType === 'TECHNIQUE') {
      return { playerId: frame.playerId, card: frame.sourceCard };
    }
  }
  return undefined;
}

function queuedEffectCardEffect(effect: QueuedStructuredEffect): Extract<CardEffect, { type: 'STRUCTURED' }> {
  return {
    type: 'STRUCTURED',
    action: effect.action,
    target: effect.target,
    values: effect.values,
  };
}

function applyQueuedRuleEffect(
  state: GameState,
  playerId: string,
  source: CardInstance,
  effect: QueuedStructuredEffect,
  lastTargetIds: string[] = [],
  triggerContext?: TriggerContext,
): { state: GameState; lastTargetIds: string[] } {
  const chosen = effect.target?.selection === 'SAME_TARGET' ? lastTargetIds : undefined;
  const reviveOwnerId = effect.action === 'REVIVE'
    ? (effect.target?.owner === 'SELF'
      ? playerId
      : state.players.find((player) => player.id !== playerId)?.id)
    : undefined;
  const graveyardIdsBeforeRevive = reviveOwnerId
    ? new Set(state.players.find((player) => player.id === reviveOwnerId)?.graveyard.map((card) => card.instanceId))
    : undefined;
  const next = applyEffect(
    state,
    playerId,
    source,
    queuedEffectCardEffect(effect),
    chosen,
    triggerContext,
  );
  const resolved = next.targetingState?.active && next.targetingState !== state.targetingState
    ? resolvePendingEffects(next)
    : next;
  if (graveyardIdsBeforeRevive && reviveOwnerId) {
    const ownerAfterRevive = resolved.players.find((player) => player.id === reviveOwnerId);
    const stillInGraveyard = new Set(ownerAfterRevive?.graveyard.map((card) => card.instanceId));
    const revivedIds = ownerAfterRevive?.board
      .filter((card): card is CardInstance => card !== null && graveyardIdsBeforeRevive.has(card.instanceId))
      .map((card) => card.instanceId)
      .filter((instanceId) => !stillInGraveyard.has(instanceId)) ?? [];
    if (revivedIds.length) return { state: resolved, lastTargetIds: revivedIds };
  }
  return {
    state: resolved,
    lastTargetIds: resolved.targetingState?.lastTargetIds ?? lastTargetIds,
  };
}

function applyQueuedRuleSequence(
  state: GameState,
  pending: {
    playerId: string;
    sourceInstanceId: string;
    sourceCard?: CardInstance;
    effect: QueuedStructuredEffect;
    followUpEffects?: QueuedStructuredEffect[];
  },
): GameState {
  const source = sourceInState(state, pending.sourceInstanceId) ?? pending.sourceCard;
  if (!source) return state;
  let next = applyQueuedRuleEffect(state, pending.playerId, source, pending.effect);
  for (const effect of pending.followUpEffects ?? []) {
    next = applyQueuedRuleEffect(next.state, pending.playerId, source, effect, next.lastTargetIds);
  }
  return next.state;
}

export function resolveRegisteredRuleListeners(
  state: GameState,
  trigger: PendingRuleListener['trigger'],
  eventPlayerId: string,
  eventCardInstanceId?: string,
  eventCardType?: 'WRESTLER' | 'TECHNIQUE',
  eventIndexOverride?: number,
): GameState {
  const damageEventIndex = trigger === 'DAMAGE_TAKEN' ? state.events.reduce((last,event,index) =>
    event.type === 'DAMAGE_DEALT' && (eventCardInstanceId
      ? event.target?.type === 'CARD' && event.target.cardInstanceId === eventCardInstanceId
      : event.target?.type === 'PLAYER' && event.target.playerId === eventPlayerId) ? index : last, -1) : -1;
  const eventIndex = eventIndexOverride ?? (damageEventIndex >= 0 ? damageEventIndex : Math.max(0, state.events.length - 1));
  const triggeringEvent = state.events[eventIndex];
  const isCausalRemoval = trigger === 'SOURCE_CAUSED_TARGET_REMOVAL';
  if(isCausalRemoval && isCounterattackRetirement(state,eventIndex))return state;
  const removalTargetId = triggeringEvent?.target?.type === 'CARD'
    ? triggeringEvent.target.cardInstanceId
    : triggeringEvent?.cardInstanceId;
  const removalSourceId = triggeringEvent?.source?.type === 'CARD'
    ? triggeringEvent.source.cardInstanceId
    : undefined;
  const eventKey = isCausalRemoval && triggeringEvent
    ? JSON.stringify([
        triggeringEvent.sourceContext?.rootSourceEventId ?? null,
        triggeringEvent.sourceContext?.causationId ?? null,
        triggeringEvent.type,
        removalSourceId ?? null,
        removalTargetId ?? null,
        ...(triggeringEvent.sourceContext?.rootSourceEventId ||
            triggeringEvent.sourceContext?.causationId
          ? []
          : [eventIndex]),
      ])
    : undefined;
  const validCausalRemoval = Boolean(
    isCausalRemoval &&
    triggeringEvent &&
    (triggeringEvent.type === 'CARD_RETIRED' || triggeringEvent.type === 'CARD_DESTROYED') &&
    (triggeringEvent.cardType ?? triggeringEvent.targetSnapshot?.cardType) === 'WRESTLER' &&
    triggeringEvent.targetSnapshot?.currentAttack !== undefined &&
    removalSourceId &&
    removalTargetId,
  );
  let next = state;
  const dueDelayed = (next.pendingDelayedEffects ?? []).filter((pending) =>
    (pending.schedule === 'NEXT_MATCHING_EVENT' || pending.schedule === 'N_MATCHING_EVENTS') &&
    pending.eventTrigger === trigger &&
    eventIndex >= 0,
  );
  if (dueDelayed.length) {
    next = {
      ...next,
      pendingDelayedEffects: (next.pendingDelayedEffects ?? []).filter((pending) => !dueDelayed.includes(pending)),
    };
    for (const pending of dueDelayed.slice(0, 32)) {
      next = applyQueuedRuleSequence(next, pending);
      if (pending.schedule === 'N_MATCHING_EVENTS' && (pending.remainingMatches ?? 1) > 1) {
        next = {
          ...next,
          pendingDelayedEffects: [
            ...(next.pendingDelayedEffects ?? []),
            { ...pending, remainingMatches: (pending.remainingMatches ?? 1) - 1 },
          ],
        };
      }
    }
  }

  const activeListeners = (next.pendingRuleListeners ?? []).filter((listener) =>
    next.players.some((player) => player.board.some((card) => card?.instanceId === listener.sourceInstanceId)),
  );
  next = { ...next, pendingRuleListeners: activeListeners };
  const listeners = activeListeners.filter((listener) =>
    listener.trigger === trigger &&
    (!(trigger === 'DAMAGE_TAKEN' && listener.requiresActiveSource) || (triggeringEvent?.type === 'DAMAGE_DEALT' && Number(triggeringEvent.amount)>0 && !listener.processedDamageEventIndices?.includes(eventIndex))) &&
    (!listener.damageTarget || triggeringEvent?.target?.type === listener.damageTarget || (listener.damageTarget === 'PLAYER' && eventCardInstanceId && sourceInState(next,eventCardInstanceId)?.isDirectDeployedChampion)) &&
    (!listener.requiresActiveSource || next.players.some(player=>player.board.some(card=>card?.instanceId===listener.sourceInstanceId && card.currentHealth>0 && !card.isSilenced && !card.isAbilityDisabled))) &&
    eventIndex > listener.registeredEventIndex &&
    (!isCausalRemoval ||
      (validCausalRemoval &&
        removalSourceId === listener.sourceInstanceId &&
        !listener.processedRemovalEventKeys?.includes(eventKey!))) &&
    (listener.owner === undefined ||
      (listener.owner === 'SELF' ? listener.playerId === eventPlayerId : listener.playerId !== eventPlayerId)) &&
    (listener.cardType === undefined || listener.cardType === eventCardType),
  );
  if (!listeners.length) return next;
  const listenerIds = new Set(listeners.map((listener) => listener.id));
  next = {
    ...next,
    pendingRuleListeners: (next.pendingRuleListeners ?? []).flatMap((listener) => {
      if (!listenerIds.has(listener.id)) return [listener];
      if (listener.uses === 1) return [];
      if (trigger === 'DAMAGE_TAKEN' && listener.requiresActiveSource) return [{...listener,processedDamageEventIndices:[...(listener.processedDamageEventIndices??[]),eventIndex]}];
      return isCausalRemoval && eventKey
        ? [{
            ...listener,
            processedRemovalEventKeys: [
              ...new Set([...(listener.processedRemovalEventKeys ?? []), eventKey]),
            ],
          }]
        : [listener];
    }),
  };
  for (const listener of listeners.slice(0, 32)) {
    const source = sourceInState(next, listener.sourceInstanceId);
    const eventCard = eventCardInstanceId ? sourceInState(next, eventCardInstanceId) : undefined;
    if (!source && !eventCard) continue;
    const effectSource = isCausalRemoval || listener.requiresActiveSource ? source! : eventCard ?? source!;
    if (isCausalRemoval && triggeringEvent?.targetSnapshot?.currentAttack !== undefined) {
      next = withLastAggregatedStats(next, {
        attack: triggeringEvent.targetSnapshot.currentAttack,
        health: triggeringEvent.targetSnapshot.currentHealth ?? 0,
      });
    }
    next = applyQueuedRuleEffect(
      next,
      listener.playerId,
      effectSource,
      listener.effect,
      [],
      isCausalRemoval && triggeringEvent?.sourceContext
        ? { sourceContext: triggeringEvent.sourceContext }
        : undefined,
    ).state;
  }
  return next;
}

export function resolveDueDelayedEffects(
  state: GameState,
  trigger: 'TURN_START' | 'TURN_END',
  playerId: string,
): GameState {
  const pendingDelayedEffects = state.pendingDelayedEffects ?? [];
  const due = pendingDelayedEffects.filter((pending) => {
    if (pending.schedule === 'END_OF_CURRENT_TURN') return trigger === 'TURN_END' && pending.dueTurn <= state.turn;
    if (trigger !== 'TURN_START' || pending.dueTurn > state.turn) return false;
    if (pending.schedule === 'OWNER_NEXT_TURN_START') return pending.playerId === playerId;
    if (pending.schedule === 'OPPONENT_NEXT_TURN_START') return pending.playerId !== playerId;
    return false;
  });
  if (!due.length) return state;
  let next = {
    ...state,
    pendingDelayedEffects: pendingDelayedEffects.filter((pending) => !due.includes(pending)),
  };
  for (const pending of due.slice(0, 32)) next = applyQueuedRuleSequence(next, pending);
  return next;
}

function withLastAggregatedStats(
  state: GameState,
  stats: { attack: number; health: number },
): GameState {
  return {
    ...state,
    lastAggregatedStats: stats,
    ...(state.targetingState
      ? { targetingState: { ...state.targetingState, lastAggregatedStats: stats } }
      : {}),
  };
}

function clearLastAggregatedStats(state: GameState): GameState {
  const next = { ...state, lastAggregatedStats: undefined };
  if (!state.targetingState?.lastAggregatedStats) return next;
  const { lastAggregatedStats: _unused, ...targetingState } = state.targetingState;
  return { ...next, targetingState };
}

function lastRetiredSnapshot(state: GameState): { attack: number; health: number } | undefined {
  const event = [...state.events].reverse().find((entry) => entry.type === 'CARD_RETIRED');
  if (event?.targetSnapshot?.currentAttack !== undefined && event.targetSnapshot.currentHealth !== undefined) {
    return { attack: event.targetSnapshot.currentAttack, health: event.targetSnapshot.currentHealth };
  }
  const cardInstanceId = event?.target?.type === 'CARD' ? event.target.cardInstanceId : undefined;
  if (cardInstanceId) {
    const snapshot = state.players
      .flatMap((player) => player.graveyard)
      .find((card) => card.instanceId === cardInstanceId)
      ?.lastRetiredStats;
    if (snapshot) return snapshot;
  }
  return state.players.flatMap((player) => player.graveyard)
    .map((card) => card.lastRetiredStats)
    .filter((snapshot): snapshot is { attack: number; health: number } => Boolean(snapshot))
    .at(-1);
}

function resolveCardDefinition(
  state: GameState,
  definition: CardDefinition | undefined,
  reference: { id?: string; name?: string } | undefined,
  allowName = false,
): CardDefinition | undefined {
  if (definition) return definition;
  if (reference?.id) return state.cardPool?.find((candidate) => candidate.id === reference.id) ?? state.minionACardPool?.find(candidate => candidate.id === reference.id);
  const name = reference?.name?.trim();
  if (!allowName || !name) return undefined;
  if (name === '좀비') {
    // A unique prefix match could otherwise summon "좀비 플래티넘구슬 마스터".
    return normalizeZombieDefinition(state.cardPool?.find((candidate) => candidate.name === name && candidate.isToken)
      ?? fallbackZombieToken);
  }
  // Older saved effects carry only the quoted part of a card name (for example
  // "늑대인간" for "늑대인간 판도라"). Prefer an exact name; accept a longer
  // name only when it identifies exactly one card in the match's allowed pool.
  const exact = [...new Map([...(state.cardPool ?? []), ...(state.minionACardPool ?? [])].map(d => [d.id,d])).values()].filter(candidate => candidate.name === name);
  if (exact.length === 1) return exact[0];
  if (exact.length) return undefined;
  const matches = state.cardPool?.filter((candidate) => candidate.name.startsWith(`${name} `)) ?? [];
  return matches.length === 1 ? matches[0] : undefined;
}



type TriggerContext = NonNullable<GameState['targetingState']>['triggerContext'];

function damageCausedTargetRetire(
  state: GameState,
  sourceCard: CardInstance,
): boolean {
  for (let index = state.events.length - 1; index >= 0; index -= 1) {
    const event = state.events[index];
    if (event?.type !== 'DAMAGE_DEALT' ||
        event.reason !== 'CARD_EFFECT' ||
        event.amount === undefined ||
        event.amount <= 0 ||
        event.source?.type !== 'CARD' ||
        event.source.cardInstanceId !== sourceCard.instanceId ||
        event.target?.type !== 'CARD') {
      continue;
    }
    const damageTargetId = event.target.cardInstanceId;
    return state.events.slice(index + 1).some((candidate) =>
      candidate.type === 'CARD_RETIRED' &&
      candidate.source?.type === 'CARD' &&
      candidate.source.cardInstanceId === sourceCard.instanceId &&
      candidate.target?.type === 'CARD' &&
      candidate.target.cardInstanceId === damageTargetId,
    );
  }
  return false;
}

function sourceContextFor(
  playerId: string,
  sourceCard: CardInstance,
  triggerContext?: TriggerContext,
  eventIndex?: number,
): EventAttribution {
  const existing = triggerContext?.sourceContext;
  const stableId = eventIndex === undefined
    ? undefined
    : `card-effect:${playerId}:${sourceCard.instanceId}:${eventIndex}`;
  if (existing) {
    return stableId
      ? {
          ...existing,
          rootSourceEventId: existing.rootSourceEventId ?? stableId,
          causationId: stableId,
        }
      : existing;
  }
  return {
    sourcePlayerId: playerId,
    sourceActionType: 'CARD_EFFECT',
    sourceEffectId: sourceCard.definitionId,
    ...(stableId
      ? { rootSourceEventId: stableId, causationId: stableId }
      : {}),
  };
}

function recordStatChanges(
  before: CardInstance,
  after: CardInstance,
  state: GameState,
  sourceCard: CardInstance,
  triggerContext?: TriggerContext,
  duration?: EffectDuration,
): CardInstance {
  const fields: Array<[keyof CardInstance, CardStatHistoryEntry['stat']]> = [
    ['currentCost', 'cost'],
    ['currentAttack', 'attack'],
    ['currentHealth', 'currentHealth'],
    ['maxHealth', 'maxHealth'],
  ];
  const changes = fields.flatMap(([field, stat]) => {
    const previous = before[field];
    const next = after[field];
    if (typeof previous !== 'number' || typeof next !== 'number' || previous === next) return [];
    return [{
      stat,
      before: previous,
      after: next,
      delta: next - previous,
      sourceDefinitionId: sourceCard.definitionId,
      sourceInstanceId: sourceCard.instanceId,
      sourceName: state.cardPool?.find((definition) => definition.id === sourceCard.definitionId)?.name ?? sourceCard.definitionId,
      sourceEffectId: triggerContext?.sourceContext?.sourceEffectId,
      turnNumber: state.turn,
      ...(duration ? { duration } : {}),
    }];
  });
  return changes.length
    ? { ...after, statHistory: [...(before.statHistory ?? []), ...changes] }
    : after;
}

function statChangeEvents(
  beforeState: GameState,
  afterState: GameState,
  sourceCard: CardInstance,
  sourceContext: EventAttribution,
  duration?: EffectDuration,
): GameState['events'] {
  const beforeCards = new Map(allCardsWithOwners(beforeState).map(({ card }) => [card.instanceId, card]));
  const recordedGrowth = new Map<string, number>();
  for (const event of afterState.events.slice(beforeState.events.length)) {
    if (event.reason !== 'HEALING_ALLY_GROWTH' || event.target?.type !== 'CARD') continue;
    const key = `${event.target.cardInstanceId}:${event.stat}`;
    recordedGrowth.set(key, (recordedGrowth.get(key) ?? 0) + (event.delta ?? 0));
  }
  return allCardsWithOwners(afterState).flatMap(({ ownerId, card }) => {
    const before = beforeCards.get(card.instanceId);
    if (!before) return [];
    const fields: Array<[keyof CardInstance, CardStatHistoryEntry['stat']]> = [
      ['currentCost', 'cost'],
      ['currentAttack', 'attack'],
      ['maxHealth', 'maxHealth'],
      ['currentHealth', 'currentHealth'],
    ];
    return fields.flatMap(([field, stat]) => {
      const previous = before[field];
      let next = card[field];
      // 회복 후 별도 카드가 부여한 체력 증가는 이미 그 카드의 출처로 기록했다.
      const separatelyRecorded = recordedGrowth.get(`${card.instanceId}:${stat}`) ?? 0;
      if(typeof next==='number')next-=separatelyRecorded;
      if (typeof previous !== 'number' || typeof next !== 'number' || previous === next) return [];
      return [{
        type: 'STAT_CHANGED' as const,
        playerId: ownerId,
        cardInstanceId: card.instanceId,
        source: { type: 'CARD' as const, cardInstanceId: sourceCard.instanceId },
        target: { type: 'CARD' as const, cardInstanceId: card.instanceId },
        reason: 'STAT_CHANGED',
        stat,
        before: previous,
        after: next,
        delta: next - previous,
        duration,
        sourceContext,
      }];
    });
  });
}

function allCardsWithOwners(state: GameState): Array<{ ownerId: string; card: CardInstance }> {
  return state.players.flatMap((player) => [
    ...player.deck,
    ...player.hand,
    ...player.board.filter((card): card is CardInstance => card !== null),
    ...player.graveyard,
  ].map((card) => ({ ownerId: player.id, card })));
}

function statListenerCards(state: GameState): Array<{ ownerId: string; card: CardInstance }> {
  return state.players.flatMap((player) => [
    ...player.deck,
    ...player.hand,
    ...player.board.filter((card): card is CardInstance => card !== null),
  ].map((card) => ({ ownerId: player.id, card })));
}

export function resolveStatChangeListeners(
  beforeState: GameState,
  afterState: GameState,
  sourceContext?: EventAttribution,
): GameState {
  if (sourceContext?.sourceActionType === 'INTERNAL_STAT_LISTENER') return afterState;
  const beforeCards = new Map(statListenerCards(beforeState).map(({ card }) => [card.instanceId, card]));
  const alreadyTriggered = new Set(beforeState.targetingState?.statChangedCardIds ?? []);
  const changed = statListenerCards(afterState).flatMap(({ ownerId, card }) => {
    if (alreadyTriggered.has(card.instanceId)) return [];
    const before = beforeCards.get(card.instanceId);
    const attackDelta = before ? card.currentAttack - before.currentAttack : 0;
    const healthDelta = before ? card.currentHealth - before.currentHealth : 0;
    const maxHealthDelta = before ? card.maxHealth - before.maxHealth : 0;
    return attackDelta > 0 || healthDelta > 0 || maxHealthDelta > 0
      ? [{ ownerId, card, attackDelta, healthDelta: Math.max(healthDelta, maxHealthDelta) }]
      : [];
  });
  const resolved = changed.reduce((next, changedCard) => {
    return statListenerCards(next)
      .filter(({ card }) => card.instanceId === changedCard.card.instanceId)
      .filter(({ card }) => getActiveCardAbilities(card).some((ability) => ability.trigger === 'STAT_CHANGED'))
      .reduce((listenerState, { ownerId, card }) => {
        const listenerFrame = listenerState.targetingState;
        const hasChoice = getActiveCardAbilities(card)
          .filter((ability) => ability.trigger === 'STAT_CHANGED')
          .some((ability) => ability.effects.some((effect) =>
            effect.type === 'STRUCTURED' && effect.target?.selection === 'PLAYER_CHOICE',
          ));
        const listenerInput = listenerFrame && !hasChoice
          ? { ...listenerState, targetingState: undefined }
          : listenerState;
        const resolved = resolveTriggeredAbilities(
          listenerInput,
          ownerId,
          card,
          'STAT_CHANGED',
          {
            attackDelta: changedCard.attackDelta,
            sourceContext: {
              ...(sourceContext ?? {
                sourcePlayerId: changedCard.ownerId,
                sourceActionType: 'CARD_EFFECT',
              }),
              sourceActionType: 'INTERNAL_STAT_LISTENER',
            },
            healthDelta: changedCard.healthDelta,
          },
        );
        return listenerFrame && !hasChoice
          ? { ...resolved, targetingState: listenerFrame }
          : resolved;
      }, next);
  }, afterState);
  return resolved.targetingState && changed.length
    ? {
        ...resolved,
        targetingState: {
          ...resolved.targetingState,
          statChangedCardIds: [...new Set([...(resolved.targetingState.statChangedCardIds ?? []), ...changed.map((entry) => entry.card.instanceId)])],
        },
      }
    : resolved;
}

function withTemporaryStatDeltas(
  before: CardInstance,
  after: CardInstance,
  stateTurn: number,
  duration?: EffectDuration,
): CardInstance {
  if (!duration || duration === 'PERMANENT') return after;
  const untilTurn = duration === 'THIS_TURN' ? stateTurn : stateTurn + 1;
  const deltas: CardInstance['temporaryStatModifiers'] = [
    { stat: 'cost' as const, amount: after.currentCost - before.currentCost, untilTurn },
    { stat: 'attack' as const, amount: after.currentAttack - before.currentAttack, untilTurn },
    { stat: 'health' as const, amount: after.maxHealth - before.maxHealth, untilTurn },
  ].filter((modifier) => modifier.amount !== 0);
  return deltas.length
    ? { ...after, temporaryStatModifiers: [...(after.temporaryStatModifiers ?? []), ...deltas] }
    : after;
}

function dynamicValue(
  state: GameState,
  playerId: string,
  reference: NonNullable<Extract<CardEffect, { type: 'STRUCTURED' }>['values']>['amountReference'],
  triggerContext?: TriggerContext,
  source?: CardInstance,
): number {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (reference === 'LAST_CAPTURED_ATTACK') return state.targetingState?.lastAggregatedStats?.attack ?? 0;
  if (reference === 'SOURCE_DAMAGE_HIT_COUNT' && source) return state.events.slice(source.lineage?.creationEventIndex ?? 0).filter(event=>event.type==='DAMAGE_DEALT' && Number(event.amount)>0 && event.target?.type==='CARD' && event.target.cardInstanceId===source.instanceId).length;
  if (reference === 'SOURCE_MAX_HEALTH') return sourceInState(state, source?.instanceId ?? state.targetingState?.sourceCard?.instanceId ?? state.targetingState?.sourceInstanceId ?? '')?.maxHealth ?? 0;
  if (!player || !reference) return 0;
  if (reference === 'ALLIED_REMOVED_WRESTLER_COUNT') return state.events.filter(event => ['CARD_RETIRED','CARD_DESTROYED'].includes(event.type) && event.playerId === playerId && event.cardType === 'WRESTLER').length;
  if (reference === 'BOARD_WANTED_COUNT') return player.board.filter(card=>card && getActiveCardKeywords(card).includes('WANTED')).length;
  if (reference === 'TURN_GOLD_BONUS') return player.turnGoldBonus ?? 0;
  if (reference === 'HAND_COUNT') return player.hand.length;
  if (reference === 'GRAVEYARD_WRESTLER_COUNT') return player.graveyard.filter((card) => card.cardType === 'WRESTLER').length;
  if (reference === 'BOARD_WRESTLER_COUNT') return player.board.filter((card) => card?.cardType === 'WRESTLER').length;
  if (reference === 'LAST_ATTACK_DELTA') return triggerContext?.attackDelta ?? 0;
  if (reference === 'CURRENT_TURN_RETIRED_WRESTLER_COUNT') {
    const turnStart = [...state.events].map((event, index) => ({ event, index }))
      .filter(({ event }) => event.type === 'TURN_STARTED' && event.playerId === playerId)
      .at(-1)?.index ?? 0;
    return state.events.slice(turnStart + 1).filter((event) =>
      event.type === 'CARD_RETIRED' && event.cardType === 'WRESTLER' && event.playerId === playerId,
    ).length;
  }
  if (reference === 'CURRENT_TURN_DAMAGE_TAKEN') {
    const turnStart = [...state.events].map((event, index) => ({ event, index }))
      .filter(({ event }) => event.type === 'TURN_STARTED' && event.playerId === playerId)
      .at(-1)?.index ?? 0;
    return state.events.slice(turnStart + 1)
      .filter((event) => event.type === 'DAMAGE_DEALT' && event.target?.type === 'PLAYER' && event.target.playerId === playerId)
      .reduce((total, event) => total + (event.amount ?? 0), 0);
  }
  return player.currentGold;
}

function referenceStatValue(
  state: GameState,
  context: TriggerContext | undefined,
  source: CardInstance,
  reference: NonNullable<Extract<CardEffect, { type: 'STRUCTURED' }>['values']>['reference'],
  stat: NonNullable<Extract<CardEffect, { type: 'STRUCTURED' }>['values']>['referenceStat'],
): number {
  const captured = state.targetingState?.lastAggregatedStats ?? state.lastAggregatedStats;
  if (reference === 'LAST_TARGET' && captured) {
    return stat === 'CURRENT_HEALTH'
      ? captured.health
      : captured.attack;
  }
  const referencedId = reference === 'SOURCE' ? source.instanceId : reference === 'LAST_ATTACKER' ? context?.attackerInstanceId : undefined;
  if (!referencedId) return 0;
  const referencedCard = sourceInState(state, referencedId);
  if (!referencedCard) return 0;
  return stat === 'CURRENT_HEALTH' ? referencedCard.currentHealth : referencedCard.currentAttack;
}

function randomForEffect(
  state: GameState,
  sourceCard: CardInstance,
  effect: CardEffect,
): ReturnType<typeof createDeterministicRandom> {
  return createDeterministicRandom(JSON.stringify({
    seed: state.randomSeed ?? 0,
    events: state.events.length,
    source: sourceCard.instanceId,
    action: effect.type === 'STRUCTURED' ? effect.action : effect.type,
    target: effect.type === 'STRUCTURED' ? effect.target : undefined,
  }));
}

function definitionsFromState(state: GameState): CardDefinition[] {
  const byDefinition = new Map<string, CardDefinition>();
  for (const card of state.players.flatMap((player) => [
    ...player.deck,
    ...player.hand,
    ...player.board.filter((item): item is CardInstance => item !== null),
    ...player.graveyard,
    ...player.removedFromGame,
  ])) {
    if (byDefinition.has(card.definitionId)) continue;
    byDefinition.set(card.definitionId, {
      id: card.definitionId,
      name: card.definitionId,
      cardType: card.cardType,
      cost: card.baseCost ?? card.currentCost,
      attack: card.baseAttack ?? card.currentAttack,
      health: card.baseHealth ?? card.maxHealth,
      rulesText: '',
      isToken: card.isToken,
      isChampionToken: card.isChampionToken,
      status: card.status,
      keywords: [...card.keywords],
      abilities: [...card.abilities],
      tags: card.tags ? [...card.tags] : [],
    });
  }
  return [...byDefinition.values()];
}

function selectRandomDefinitions(
  definitions: readonly CardDefinition[],
  count: number,
  random: ReturnType<typeof createDeterministicRandom>,
): CardDefinition[] {
  if (!definitions.length || count <= 0) return [];
  return Array.from({ length: count }, () => definitions[Math.floor(random() * definitions.length)]!);
}

function containsGrantAction(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(containsGrantAction);
  const record = value as Record<string, unknown>;
  if (record.action === 'GRANT_RANDOM_CARD_TEXT') return true;
  return Object.values(record).some(containsGrantAction);
}

function randomTextDonorCandidates(state: GameState, scope: import('@workspace/effect-registry').RandomScope = 'STANDARD'): CardDefinition[] {
  return (state.cardPool ?? [])
    .filter((definition) =>
      definition.cardType === 'WRESTLER' &&
      isEligibleForRandomPool(definition, scope) &&
      (definition.keywords.length > 0 || definition.abilities.length > 0) &&
      !containsGrantAction(definition.abilities),
    )
    .sort((left, right) => left.id.localeCompare(right.id));
}

function grantRandomCardText(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  targets: readonly CardInstance[],
  effect: Extract<CardEffect, { type: 'STRUCTURED' }>,
): GameState {
  const donors = effect.values?.definition ? [effect.values.definition] : randomTextDonorCandidates(state, effect.target?.randomScope);
  if (!donors.length) return state;
  const random = createDeterministicRandom(JSON.stringify({
    seed: state.randomSeed ?? 0,
    events: state.events.length,
    source: sourceCard.instanceId,
    action: effect.action,
    targets: targets.map((card) => card.instanceId),
  }));
  let next = state;
  for (const target of targets) {
    const donor = donors[Math.floor(random() * donors.length)]!;
    if(effect.values?.definition && target.grantedText?.donorDefinitionId===donor.id)continue;
    const owner = next.players.find((player) =>
      player.board.some((card) => card?.instanceId === target.instanceId) ||
      player.hand.some((card) => card.instanceId === target.instanceId) ||
      player.deck.some((card) => card.instanceId === target.instanceId) ||
      player.graveyard.some((card) => card.instanceId === target.instanceId),
    );
    if (!owner) continue;
    const granted = grantCardText(target, donor, state.turn);
    const updated = effect.values?.definition && target.grantedText && granted.grantedText
      ? {...granted,
          ...(target.grantedText.keywords.includes('COUNTDOWN') && !granted.grantedText.keywords.includes('COUNTDOWN') ? {countdownRemaining:target.countdownRemaining,countdownResolved:target.countdownResolved,countdownLastTickTurn:target.countdownLastTickTurn} : {}),
          grantedText:{...target.grantedText,...granted.grantedText,
            dodgeCharges:granted.grantedText.keywords.includes('DODGE')?granted.grantedText.dodgeCharges:target.grantedText.dodgeCharges,
            abilities:[...target.grantedText.abilities,...granted.grantedText.abilities],keywords:[...new Set([...target.grantedText.keywords,...granted.grantedText.keywords])],rulesText:target.grantedText.rulesText+'\n'+granted.grantedText.rulesText}} : granted;
    const isOnBoard = target.boardSlot !== null;
    next = {
      ...next,
      players: next.players.map((player) => player.id !== owner.id ? player : {
        ...player,
        hand: player.hand.map((card) => card.instanceId === target.instanceId ? normalizeCardForZone(updated, 'HAND') : card),
        deck: player.deck.map((card) => card.instanceId === target.instanceId ? normalizeCardForZone(updated, 'DECK') : card),
        graveyard: player.graveyard.map((card) => card.instanceId === target.instanceId ? updated : card),
        board: player.board.map((card) => card?.instanceId === target.instanceId ? updated : card) as typeof player.board,
      }),
      events: [...next.events, {
        type: 'CARD_TEXT_GRANTED',
        playerId,
        cardInstanceId: target.instanceId,
        cardType: target.cardType,
        source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
        target: { type: 'CARD', cardInstanceId: target.instanceId },
        reason: 'GRANT_RANDOM_CARD_TEXT',
        grantedFromDefinitionId: donor.id,
      }],
    };
    if (isOnBoard) {
      const grantedOnly = { ...updated, abilities: [], keywords: [] };
      const enterEffects = getActiveCardAbilities(grantedOnly)
        .filter((ability) => ability.trigger === 'ENTER_FIELD')
        .flatMap((ability) => ability.effects);
      if (enterEffects.length) {
        next = resolveTriggeredAbilities(next, owner.id, grantedOnly, 'ENTER_FIELD');
      }
    }
  }
  return next;
}

function setLastTargetIds(state: GameState, ids: string[]): GameState {
  return state.targetingState
    ? { ...state, targetingState: { ...state.targetingState, lastTargetIds: ids } }
    : state;
}

/** Board grants react only to successful draws or newly generated hand arrivals. */
export function resolveCardGainGrowth(state:GameState,playerId:string,kind:'DRAW'|'GENERATE'='DRAW'):GameState {
 let next=state;
 const ids=state.players.find(p=>p.id===playerId)?.board.flatMap(c=>c?[c.instanceId]:[])??[];
 for(const id of ids){
  const live=next.players.find(p=>p.id===playerId)?.board.find(c=>c?.instanceId===id);
  if(!live||live.isAbilityDisabled||live.currentHealth<=0)continue;
  for(const ability of getActiveCardAbilities(live))if('cardGainGrowth' in ability&&ability.cardGainGrowth&&(!ability.cardGainGrowth.generatedOnly||kind==='GENERATE')){
   const {target={zone:'BOARD',owner:'SELF',selection:'SELF',count:1},generatedOnly:_generatedOnly,...values}=ability.cardGainGrowth;
   next=applyEffect(next,playerId,live,{type:'STRUCTURED',action:'BUFF',target,values});
  }
 }
 return next;
}
/** 드로우·생성·반환의 실제 6→7장 전이를 공통 처리한다. 초과 드로우 시도에는 반응하지 않는다. */
export function resolveHandFullGrowth(state:GameState,playerId:string,previousCount:number):GameState {
 const owner=state.players.find(p=>p.id===playerId);
 if(!owner || previousCount>=MAX_HAND_SIZE || owner.hand.length<MAX_HAND_SIZE)return state;
 let next=state;
 const ids=owner.board.flatMap(c=>c?[c.instanceId]:[]);
 for(const id of ids){
  const live=next.players.find(p=>p.id===playerId)?.board.find(c=>c?.instanceId===id);
  if(!live || live.currentHealth<=0 || live.isAbilityDisabled)continue;
  for(const ability of getActiveCardAbilities(live))if('handFullGrowth' in ability&&ability.handFullGrowth){
   next=applyEffect(next,playerId,live,{type:'STRUCTURED',action:'BUFF',target:{zone:'BOARD',owner:'SELF',selection:'SELF',count:1},values:ability.handFullGrowth});
  }
 }
 return next;
}
/** Distinguish a new creation from an old generated card returning to hand. */
function isNewGenerationArrival(state:GameState,id:string):boolean{
 let arrival=-1;
 for(let i=state.events.length-1;i>=0;i--)if(state.events[i].type==='CARD_ADDED_TO_HAND'&&state.events[i].cardInstanceId===id){arrival=i;break;}
 for(let i=arrival-1;i>=0;i--){const e=state.events[i];if(e.cardInstanceId!==id)continue;if(e.type==='CARD_GENERATED')return true;if(['CARD_ADDED_TO_HAND','CARD_DRAWN'].includes(e.type))return false;}
 return false;
}
/** Existing wrestler-addition listeners also receive non-generated returns. */
export function resolveHandAdditionListeners(state:GameState,playerId:string,cards:CardInstance[]):GameState {
 let next=state;
 for(const arriving of cards){
  const generated=isNewGenerationArrival(next,arriving.instanceId);
  if(generated)next=resolveCardGainGrowth(next,playerId,'GENERATE');
  if(arriving.cardType!=='WRESTLER'){
   // 손패에 새로 생성되는 즉시 발동하는 기술 카드 (예: 대망의 라스트 스테이지)
   const self=next.players.find(p=>p.id===playerId)?.hand.find(c=>c.instanceId===arriving.instanceId);
   if(generated&&self&&getActiveCardAbilities(self).some(a=>a.trigger==='HAND_WRESTLER_ADDED'&&'sourceZones' in a&&a.sourceZones?.includes('HAND')))next=resolveTriggeredAbilities(next,playerId,self,'HAND_WRESTLER_ADDED');
   continue;
  }
  const sources=next.players.find(player=>player.id===playerId)?.board.filter((card):card is CardInstance=>card!==null) ?? [];
  for(const source of sources){
   const live=next.players.find(player=>player.id===playerId)?.board.find(card=>card?.instanceId===source.instanceId);
   if(live && live.currentHealth>0 && !live.isAbilityDisabled){
     for(const ability of getActiveCardAbilities(live).filter(ability=>ability.trigger==='HAND_WRESTLER_ADDED'))
       for(const effect of ability.effects)next=applyEffect(next,playerId,live,effect);
   }
  }
  const live=next.players.find(p=>p.id===playerId)?.hand.find(c=>c.instanceId===arriving.instanceId);
  if(generated&&live&&getActiveCardAbilities(live).some(a=>a.trigger==='HAND_WRESTLER_ADDED'&&'sourceZones' in a&&a.sourceZones?.includes('HAND')))next=resolveTriggeredAbilities(next,playerId,live,'HAND_WRESTLER_ADDED');
 }
 return next;
}

function applyRandomCardCreation(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  effect: Extract<CardEffect, { type: 'STRUCTURED' }>,
): GameState {

  const target = effect.target;
  if (!target || target.selection !== 'RANDOM') return state;
  const isMinionA = effect.action === 'GENERATE' && sourceCard.definitionId === `champion-${MINION_A_ID}` && isMinionAAbility(state,{type:'USE_CHAMPION_ABILITY',playerId});
  const definitions = getRandomCardGenerationCandidates(
    isMinionA ? state.minionACardPool ?? [] : state.cardPool ?? definitionsFromState(state),
    {
      randomScope: target.randomScope,
      cardType: target.cardType,
      filter: target.filter,
    },
  ).filter(definition => !target.filter?.excludeSource || definition.id !== sourceCard.definitionId);
  const selected = shuffle(
    definitions,
    randomForEffect(state, sourceCard, effect),
  ).slice(0, Math.max(0, target.count));
  const summonedIds: string[] = [];

  const result = selected.reduce((nextState, definition) => {
    const generated = generateCard(definition, {
      instanceId: `${sourceCard.instanceId}:${effect.action}:${nextState.events.length}`,
      playerId,
      source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
      reason: effect.action,
      sourceDefinitionId: sourceCard.definitionId,
      creationEventIndex: nextState.events.length,
      statModifiers: effect.values?.generatedModifiers
        ? {
            cost: effect.values.generatedModifiers.cost,
            attack: effect.values.generatedModifiers.attack,
            health: effect.values.generatedModifiers.health,
            ...(effect.values.generatedModifiers.copySourceStats
              ? { copySourceStats: { attack: sourceCard.currentAttack, health: sourceCard.currentHealth } }
              : {}),
          }
        : undefined,
    });
    if (effect.values?.generatedMinimumCost !== undefined) generated.card = {...generated.card, currentCost:Math.max(effect.values.generatedMinimumCost,generated.card.currentCost)};
    if (sourceCard.definitionId === '8a09fec1-16d8-452b-85c3-a38c7a3a03f6') {
      generated.card = { ...generated.card, currentCost: Math.max(1, generated.card.currentCost),
        currentAttack: Math.max(1, generated.card.currentAttack), currentHealth: Math.max(1, generated.card.currentHealth), maxHealth: Math.max(1, generated.card.maxHealth) };
    }
    if (effect.action === 'GENERATE') {
      const generatedCard = normalizeCardForZone(
        generated.card,
        effect.values?.destination === 'DECK' ? 'DECK' : 'HAND',
      );
      const created: GameState = { ...nextState, events: [...nextState.events, generated.event] };
      if (effect.values?.destination === 'DECK') return { ...created, players: created.players.map(player => player.id !== playerId ? player : {
        ...player, deck: effect.values?.deckPosition === 'TOP' ? [generatedCard,...player.deck] : [...player.deck,generatedCard],
      }) };
      return addCardsToHand(created,playerId,[{card:{...generatedCard, keywords:[...new Set([...generatedCard.keywords,...(effect.values?.generatedKeywords??[])])]}}]);
    }
    const owner = nextState.players.find((player) => player.id === playerId);
    const slot = firstVacantBoardSlot(nextState, playerId);
    if (slot < 0) return nextState;
    const entered = enterField(
      { ...nextState, events: [...nextState.events, generated.event] },
      playerId,
      generated.card,
      slot as 0 | 1 | 2 | 3,
      {
        type: 'CARD',
        cardInstanceId: sourceCard.instanceId,
      },
      undefined,
      'SUMMON',
    );
    summonedIds.push(generated.card.instanceId);
    return entered;
  }, setLastTargetIds(state, []));
  return effect.action === 'SUMMON' ? setLastTargetIds(result, summonedIds) : result;
}

function applyAdjacentRandomCardCreation(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  effect: Extract<CardEffect, { type: 'STRUCTURED' }>,
): GameState {

  const target = effect.target;
  const owner = state.players.find((player) => player.id === playerId);
  if (!target || target.selection !== 'ADJACENT_EMPTY_SLOTS' || !owner || sourceCard.boardSlot === null) return state;
  const slots = getAdjacentSlots(sourceCard.boardSlot)
    .filter((slot) => owner.board[slot] === null)
    .slice(0, Math.max(0, target.count));
  const definitions = getRandomCardGenerationCandidates(state.cardPool ?? definitionsFromState(state), {
    randomScope: target.randomScope,
    cardType: target.cardType,
    filter: target.filter,
  });
  const selected = selectRandomDefinitions(
    definitions,
    slots.length,
    randomForEffect(state, sourceCard, effect),
  );

  const summonedIds: string[] = [];
  const nextState = selected.reduce((currentState, definition, index) => {
    if (!hasVacantBoardSlot(currentState, playerId)) return currentState;
    const generated = generateCard(definition, {
      instanceId: `${sourceCard.instanceId}:${effect.action}:${currentState.events.length}`,
      playerId,
      source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
      reason: effect.action,
      sourceDefinitionId: sourceCard.definitionId,
      creationEventIndex: currentState.events.length,
    });
    const entered = enterField(
      { ...currentState, events: [...currentState.events, generated.event] },
      playerId,
      generated.card,
      slots[index]!,
      { type: 'CARD', cardInstanceId: sourceCard.instanceId },
      undefined,
      'SUMMON',
    );
    if (entered.players.find((player) => player.id === playerId)?.board[slots[index]!]?.instanceId === generated.card.instanceId) {
      summonedIds.push(generated.card.instanceId);
    }
    return entered;
  }, state);
  return setLastTargetIds(nextState, summonedIds);
}

function applyRandomTargetSummon(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  effect: Extract<CardEffect, { type: 'STRUCTURED' }>,
): GameState {

  const target = effect.target;
  const definition = resolveCardDefinition(state, effect.values?.definition, effect.values?.definitionRef,
    true);
  if (!target || !definition || target.selection !== 'RANDOM') return state;
  const zones = target.zones ?? (target.zone ? [target.zone] : []);
  const validTargetIds = new Set(getValidTargets(state, playerId, sourceCard, effect));
  const candidates = state.players
    .flatMap((owner) => cardsInZones(owner, zones))
    .filter((card) => validTargetIds.has(card.instanceId));
  const selected = shuffle(candidates, randomForEffect(state, sourceCard, effect))
    .slice(0, Math.max(0, target.count));
  let nextState = setLastTargetIds(definition.id === fallbackZombieToken.id &&
    !state.cardPool?.some((card) => card.id === definition.id)
    ? { ...state, cardPool: [...(state.cardPool ?? []), definition] }
    : state, []);
  const summonedIds: string[] = [];
  for (const selectedCard of selected) {
    const currentOwner = nextState.players.find((player) => player.id === playerId);
    const slot = firstVacantBoardSlot(nextState, playerId);
    if (slot < 0) break;
    const generated = generateCard(definition, {
      instanceId: `${sourceCard.instanceId}:${effect.action}:${nextState.events.length}`,
      playerId,
      source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
      reason: effect.action,
      sourceDefinitionId: sourceCard.definitionId,
      creationEventIndex: nextState.events.length,
      isGenerated: true,
      statModifiers: {
        ...(effect.values?.generatedModifiers?.cost !== undefined ? { cost: effect.values.generatedModifiers.cost } : {}),
        ...(effect.values?.generatedModifiers?.attack !== undefined ? { attack: effect.values.generatedModifiers.attack } : {}),
        ...(effect.values?.generatedModifiers?.health !== undefined ? { health: effect.values.generatedModifiers.health } : {}),
        ...(effect.values?.generatedModifiers?.copyTargetStats
          ? { copySourceStats: { attack: selectedCard.currentAttack, health: selectedCard.currentHealth } }
          : {}),
      },
    });
    nextState = enterField(
      { ...nextState, events: [...nextState.events, generated.event] },
      playerId,
      generated.card,
      slot as 0 | 1 | 2 | 3,
      { type: 'CARD', cardInstanceId: sourceCard.instanceId },
      undefined,
      'SUMMON',
    );
    summonedIds.push(generated.card.instanceId);
  }
  return setLastTargetIds(nextState, summonedIds);
}

function presentationResolutionId(state: GameState, playerId: string): string {
  let depth=0;
  for(let frame=state.targetingState;frame;frame=frame.continuation) depth++;
  return `resolution:${playerId}:${state.events.length}:${depth}`;
}

function beginResolution(state: GameState, frame: NonNullable<GameState['targetingState']>): GameState {
  return resolvePendingEffects({
    ...state,
    targetingState: {
      ...frame,
      presentationResolutionId: frame.presentationResolutionId ?? presentationResolutionId(state,frame.playerId),
      // Both target selection and the automatic-effect loop advance the parent
      // before invoking applyEffect. Advancing again here skips the next effect
      // when a retirement/revival trigger temporarily takes over the chain.
      continuation: state.targetingState?.active
        ? state.targetingState
        : frame.continuation,
    },
  });
}

/** Append work after the current unresolved chain (rather than treating it as
 * a child trigger). Used for POSITION, which follows ENTER_FIELD. */
export function appendEffectContinuation(
  state: GameState,
  frame: NonNullable<GameState['targetingState']>,
): GameState {
  frame = {...frame,presentationResolutionId:frame.presentationResolutionId ?? presentationResolutionId(state,frame.playerId)};
  const append = (current: NonNullable<GameState['targetingState']>): NonNullable<GameState['targetingState']> => ({
    ...current,
    continuation: current.continuation ? append(current.continuation) : frame,
  });
  return state.targetingState ? { ...state, targetingState: append(state.targetingState) } : beginResolution(state, frame);
}

/** Preserve an already-earned combat pinfall before a reaction removes its dying source. */
function resolveDyingCombatPinfalls(state: GameState): GameState {
  // Most damage has no dying pinfall source: avoid history scans on that hot path.
  if (!state.players.some(player => player.board.some(card => card && card.currentHealth <= 0 &&
      getActiveCardAbilities(card).some(ability => ability.trigger === 'EXACT_ZERO_DAMAGE')))) return state;
  let preparedState = state;
  // A damage reaction can run death checks before combat returns to its normal
  // pinfall dispatch. Save a dying physical killer's eligible reward first;
  // otherwise both cards leave the board and the killer can no longer react.
  const exactVictims = state.players.flatMap(player => player.board.filter(
    (card): card is CardInstance => Boolean(card && card.currentHealth === 0 && !card.isTrainingDummy),
  ));
  for (const snapshot of exactVictims) {
    const victim = preparedState.players.flatMap(player => player.board).find(card => card?.instanceId === snapshot.instanceId);
    if (!victim || !exactZeroDamage(preparedState, victim)) continue;
    const hit = [...preparedState.events].reverse().find(event => event.type === 'DAMAGE_DEALT' &&
      (event.amount ?? 0) > 0 && event.target?.type === 'CARD' && event.target.cardInstanceId === victim.instanceId);
    if (hit?.reason !== 'COMBAT' || hit.source?.type !== 'CARD') continue;
    const sourceId = hit.source.cardInstanceId;
    const owner = preparedState.players.find(player => player.board.some(card => card?.instanceId === sourceId));
    const source = owner?.board.find(card => card?.instanceId === sourceId);
    if (!owner || !source || source.currentHealth > 0 ||
        !getActiveCardAbilities(source).some(ability => ability.trigger === 'EXACT_ZERO_DAMAGE')) continue;
    const key = `early-pinfall:${victim.instanceId}:${hit.sourceContext?.rootSourceEventId}`;
    if (preparedState.consumedNewCardEventKeys?.includes(key)) continue;
    preparedState = resolveTriggeredAbilities({ ...preparedState,
      consumedNewCardEventKeys: [...(preparedState.consumedNewCardEventKeys ?? []), key],
    }, owner.id, source, 'EXACT_ZERO_DAMAGE', {
      sourceContext: hit.sourceContext, damagedTargetInstanceId: victim.instanceId, removedTarget: victim,
    });
  }
  return preparedState;
}

/** Applies the generic state-based death rule after effect/stat resolution. */
export function resolveStateBasedDeaths(
  state: GameState,
  sourceContext?: EventAttribution,
  causeEventStartIndex?: number,
  removingPlayerId?: string,
): GameState {
  // Resolve all BEFORE_RETIRE replacements against the live board before
  // taking the lethal snapshot. This keeps state-based lethal damage
  // consistent with combat damage and structured DAMAGE.
  let preparedState = resolveDyingCombatPinfalls(state);
  // 동시에 쓰러질 때: 턴 주인 쪽 먼저, 같은 편은 왼쪽 칸부터 (2026-11-26 대표 결정 B2)
  const deathOrder = (players: GameState['players']) => {
    const active = state.activePlayerId;
    return [...players].sort((a, b) => (a.id === active ? 0 : 1) - (b.id === active ? 0 : 1));
  };
  const candidateIds = deathOrder(state.players).flatMap((player) =>
    player.board
      .filter((card): card is CardInstance => card !== null && !card.isTrainingDummy && card.currentHealth <= 0)
      .map((card) => ({ playerId: player.id, cardInstanceId: card.instanceId })),
  );
  if (!candidateIds.length) return state;
  for (const candidate of candidateIds) {
    const player = preparedState.players.find((entry) => entry.id === candidate.playerId);
    const card = player?.board.find((entry) => entry?.instanceId === candidate.cardInstanceId);
    if (!card || card.currentHealth > 0) continue;
    const causalDamage=(causeEventStartIndex!==undefined ? preparedState.events.slice(causeEventStartIndex)
      : sourceContext?.rootSourceEventId ? preparedState.events.filter(event=>event.sourceContext?.rootSourceEventId===sourceContext.rootSourceEventId) : [])
      .filter(event=>event.type==='DAMAGE_DEALT' && (event.amount??0)>0 && event.target?.type==='CARD' && event.target.cardInstanceId===card.instanceId).at(-1);
    const beforeRetire = resolveTriggeredAbilities(
      preparedState,
      candidate.playerId,
      card,
      'BEFORE_RETIRE',
      { sourceContext:causalDamage?.sourceContext??sourceContext,causalSourceInstanceId:causalDamage?.source?.type==='CARD'?causalDamage.source.cardInstanceId:undefined },
    );
    preparedState = beforeRetire !== preparedState && beforeRetire.targetingState?.active
      ? resolvePendingEffects(beforeRetire)
      : beforeRetire;
  }

  // Nested damage triggers may settle a lethal target before the parent DAMAGE
  // executor resumes. Its root event identifies this chain without reusing old hits.
  const causeEvents = causeEventStartIndex === undefined
    ? sourceContext?.rootSourceEventId
      ? preparedState.events.filter(event => event.sourceContext?.rootSourceEventId === sourceContext.rootSourceEventId)
      : []
    : preparedState.events.slice(causeEventStartIndex);
  const recentDamageCauses = causeEvents.filter(event => event.type === 'DAMAGE_DEALT' && (event.amount ?? 0) > 0);
  const causeByTarget = new Map<string, {
    sourceInstanceId: string;
    sourceContext?: EventAttribution;
  }>();
  for (const event of recentDamageCauses) {
    if (event.target?.type !== 'CARD' || event.source?.type !== 'CARD') continue;
    causeByTarget.set(event.target.cardInstanceId, {
      sourceInstanceId: event.source.cardInstanceId,
      sourceContext: event.sourceContext,
    });
  }
  const retired: Array<{
    playerId: string;
    card: CardInstance;
    slot: 0 | 1 | 2 | 3;
    sourceInstanceId?: string;
    sourceContext?: EventAttribution;
  }> = [];
  const players = preparedState.players.map((player) => {
    const board = [...player.board];
    const graveyard = [...player.graveyard];
    board.forEach((card, index) => {
      if (!card || card.currentHealth > 0 || preparedState.preventedRetireTargetIds?.includes(card.instanceId)) return;
      const slot = index as 0 | 1 | 2 | 3;
      const cause = causeByTarget.get(card.instanceId);
      retired.push({
        playerId: player.id,
        card,
        slot,
        sourceInstanceId: cause?.sourceInstanceId,
        sourceContext: cause?.sourceContext ?? sourceContext,
      });
      board[index] = null;
      graveyard.push(...battlefieldGraveyardCards(preparedState,resetCardForGraveyard(card)));
    });
    return { ...player, board: board as typeof player.board, graveyard };
  });
  const clearedInterceptions = {
    ...preparedState,
    preventedRetireTargetIds: undefined,
  };
  if (!retired.length) return clearedInterceptions;
  const activeFirst = new Map(deathOrder(preparedState.players).map((player, index) => [player.id, index]));
  retired.sort((a, b) => (activeFirst.get(a.playerId) ?? 0) - (activeFirst.get(b.playerId) ?? 0) || a.slot - b.slot);

  let next: GameState = {
    ...clearedInterceptions,
    players,
    events: [
      ...preparedState.events,
      ...retired.map(({ playerId, card, slot, sourceInstanceId, sourceContext: retirementContext }) => ({
        type: 'CARD_RETIRED' as const,
        cardDefinitionId: card.definitionId,
        playerId,
        cardInstanceId: card.instanceId,
        cardType: card.cardType ?? 'WRESTLER',
        boardSlot: slot,
        source: sourceInstanceId
          ? { type: 'CARD' as const, cardInstanceId: sourceInstanceId }
          : { type: 'SYSTEM' as const },
        target: { type: 'CARD' as const, cardInstanceId: card.instanceId },
        reason: 'RETIRE' as const,
        exactZero:exactZeroDamage(preparedState,card),
        targetSnapshot: {
          playerId,
          cardInstanceId: card.instanceId,
          cardType: card.cardType ?? 'WRESTLER',
          boardSlot: slot,
          currentAttack: card.currentAttack,
          currentHealth: card.currentHealth,
        },
        ...(retirementContext ? { sourceContext: retirementContext } : {}),
      })),
    ],
  };
  for (const entry of retired) {
    next = queueWantedReward(next, entry.card, entry.playerId, wantedRemovalActor(preparedState, entry.card,
      removingPlayerId ?? entry.sourceContext?.sourcePlayerId, causeEventStartIndex));
    const retirementContext = entry.sourceContext ?? sourceContext;
    const beforeSelfRetire = next;
    next = resolveTriggeredAbilities(next, entry.playerId, entry.card, 'SELF_RETIRE', {
      leaveReason: 'RETIRE',
      sourceContext: retirementContext,
    });
    next = next !== beforeSelfRetire && next.targetingState?.active
      ? resolvePendingEffects(next)
      : next;
    next = resolveTriggeredAbilities(next, entry.playerId, entry.card, 'LEAVE_FIELD', {
      leaveReason: 'RETIRE',
      sourceContext: retirementContext,
    });
    next = resolveCardRetiredListeners(next, entry.playerId, entry.card, retirementContext);
  }
  return reconcileAwakeningSequences(next);
}

export function resolvePendingEffects(state: GameState): GameState {
  const pending = state.targetingState;
  if (!pending || pending.effectInProgress) return state;
  if (pending.handAddition) { const resumed=resumeHandAddition(state); return resumed.targetingState?.handAddition ? resumed : resolvePendingEffects(resumed); }
  if (pending.fusion) return resumeFusion(state);
  if (pending.scriptContinuation?.autoResume) {
    const source = pending.sourceCard ?? sourceInState(state, pending.sourceInstanceId);
    if (!source) return state;
    const registers = new Map(Object.entries(pending.scriptContinuation.registers) as Array<[string, ScriptRegister]>);
    const resumed = applyScriptSteps({ ...state, targetingState: pending.continuation }, pending.playerId, source,
      pending.scriptContinuation.remainingSteps, registers, 0, pending.scriptContinuation.script, pending.continuation);
    return resolvePendingEffects(resumed);
  }
  // A script SELECT is already suspended; only selectEffectTarget may resume its program.
  if (pending.championChoice || pending.catalogChoice || pending.scriptContinuation || pending.championRewardReplacement) return state;
  // Keep this frame visible while automatic effects execute: a lethal/destroy
  // trigger can then install itself as a child continuation.
  let next: GameState = { ...state, targetingState: pending };
  let last = pending.lastTargetIds;
  let lastAggregatedStats = pending.lastAggregatedStats ?? state.lastAggregatedStats;
  for (let index = pending.effectIndex; index < pending.effects.length; index += 1) {
    const effect = pending.effects[index];
    const source = pending.sourceCard ?? sourceInState(next, pending.sourceInstanceId);
    if (!source) return next;
    if (effect.type === 'STRUCTURED' && effect.action === 'PROGRAM') {
      const values = effect.values;
      const key =
        values?.programResolutionKey ??
        `program:${pending.playerId}:${source.instanceId}:${next.events.length - 1 - [...next.events].reverse().findIndex((e) => e.type === 'ENTER_FIELD' && e.cardInstanceId === source.instanceId)}:${index}`;
      const consumed = next.consumedNewCardEventKeys ?? [];
      if (consumed.includes(key) || !(validProgramValues(values)||reviewedUpgradeValues(values)))
        return resolvePendingEffects({
          ...next,
          targetingState: { ...pending, effectIndex: index + 1 },
        });
      const effects: CardEffect[] = values!.programEffects!.map((child) => ({
        type: 'STRUCTURED',
        ...child,
        target:
          child.target?.selection === 'PLAYER_CHOICE'
            ? { ...child.target, optionalTarget: false }
            : child.target,
      }));
      const eligible = effects.every(
        (child) =>
          child.type !== 'STRUCTURED' ||
          (child.values?.balance?balanceUpgradeEligible(next,pending.playerId,source,child.values.balance):child.action === 'SUMMON'
            ? hasVacantBoardSlot(next, pending.playerId) &&
              Boolean(
                resolveCardDefinition(
                  next,
                  child.values?.definition,
                  child.values?.definitionRef,
                  true,
                ),
              )
            : !child.target ||
              child.target.selection === 'SAME_TARGET' ||
              getValidTargets(next, pending.playerId, source, child).length >=
                Math.max(
                  1,
                  child.target.minTargets ??
                    (child.target.selection === 'PLAYER_CHOICE'
                      ? (child.target.count ?? 1)
                      : 1),
                )),
      );
      const owner = next.players.find((p) => p.id === pending.playerId);
      const attempted = { ...next, consumedNewCardEventKeys: [...consumed, key] };
      const upgradeCost=upgradeGoldCost(next,pending.playerId);
      if (!eligible || !owner || owner.currentGold < upgradeCost)
        return resolvePendingEffects({
          ...attempted,
          targetingState: { ...pending, effectIndex: index + 1 },
        });
      return resolvePendingEffects({
        ...attempted,
        players: attempted.players.map((p) =>
          p.id === owner.id
            ? { ...p, currentGold: p.currentGold - upgradeCost }
            : p,
        ),
        events: [
          ...attempted.events,
          {
            type: 'GOLD_CHANGED',
            playerId: owner.id,
            source: { type: 'CARD', cardInstanceId: source.instanceId },
            target: { type: 'PLAYER', playerId: owner.id },
            reason: 'CARD_EFFECT_COST',
            amount: -upgradeCost,
          },
          {
            type: 'PROGRAM_ACTIVATED',
            playerId: owner.id,
            cardInstanceId: source.instanceId,
            cardDefinitionId: source.definitionId,
            source: { type: 'CARD', cardInstanceId: source.instanceId },
            target: { type: 'CARD', cardInstanceId: source.instanceId },
            reason: 'PROGRAM',
            amount: upgradeCost,
          },
        ],
        targetingState: {
          ...pending,
          programPaid: true,
          effects,
          effectIndex: 0,
          continuation: { ...pending, effectIndex: index + 1 },
        },
      });
    }
    if (effect.type === 'STRUCTURED' && effect.target?.selection === 'PLAYER_CHOICE') {
      const validTargetIds = getValidTargets(next, pending.playerId, source, effect);
      const minTargets = effect.target.minTargets ?? effect.target.count;
      const maxTargets = effect.target.maxTargets ?? effect.target.count;
      // A triggered effect can lose all of its candidates after the trigger
      // starts (for example, another nested effect may retire the last card).
      // Do not leave the match in an impossible targeting state.
      if (validTargetIds.length === 0 || validTargetIds.length < minTargets) {
        return resolvePendingEffects({
          ...next,
          targetingState: {
            ...pending,
            effectIndex: index + 1,
            selectedTargetIds: [],
            validTargetIds: [],
            minTargets: 0,
            maxTargets: 0,
          },
        });
      }
      return { ...next, targetingState: { ...pending, effectIndex: index, selectedTargetIds: [], lastTargetIds: last, validTargetIds, minTargets, maxTargets, mandatory: !effect.target.optionalTarget, cancelable: Boolean(effect.target.optionalTarget) } };
    }
    const ids = effect.type==='STRUCTURED'&&effect.values?.fixedTargetInstanceId?[effect.values.fixedTargetInstanceId]:effect.type === 'STRUCTURED' && effect.target?.selection === 'SAME_TARGET' ? last : undefined;
    // Automatic effects do not pass through selectEffectTarget, so advance the
    // active frame before applying them. Otherwise a nested damage trigger sees
    // the same unresolved effect and re-enters resolvePendingEffects forever.
    const frameAfterCurrentEffect: NonNullable<GameState['targetingState']> = {
      ...pending,
      effectInProgress: true,
      effectIndex: index + 1,
      selectedTargetIds: [],
      validTargetIds: [],
      minTargets: 0,
      maxTargets: 0,
      lastTargetIds: last,
      lastAggregatedStats,
      statChangedCardIds: next.targetingState?.statChangedCardIds ?? pending.statChangedCardIds,
    };
    next = applyEffect(
      { ...next, targetingState: frameAfterCurrentEffect },
      pending.playerId,
      source,
      effect,
      ids,
      pending.triggerContext,
    );
    // A child reaction can resolve itself, but must stop at the parent's busy
    // cursor. Release that cursor everywhere in a suspended continuation chain
    // before handing a choice back to the player (no busy flag crosses a save).
    const release = (frame: NonNullable<GameState['targetingState']>): NonNullable<GameState['targetingState']> => {
      const current = frame.effectInProgress && frame.sourceInstanceId === pending.sourceInstanceId &&
        frame.effects === pending.effects && frame.presentationResolutionId === pending.presentationResolutionId &&
        frame.effectIndex === index + 1;
      const continuation = frame.continuation ? release(frame.continuation) : undefined;
      return current || continuation !== frame.continuation
        ? { ...frame, ...(current ? { effectInProgress: undefined } : {}), continuation }
        : frame;
    };
    if (next.targetingState) next = { ...next, targetingState: release(next.targetingState) };
    // A nested damage/retirement reaction may have already resumed this frame.
    // Its returned cursor is authoritative; never replay the captured loop tail.
    const resumedFrame = next.targetingState;
    if (!resumedFrame) return next;
    const sameResolution = resumedFrame.sourceInstanceId === pending.sourceInstanceId &&
      resumedFrame.effects === pending.effects &&
      resumedFrame.presentationResolutionId === pending.presentationResolutionId;
    if (!sameResolution) return next;
    if (resumedFrame.effectIndex > index + 1) index = resumedFrame.effectIndex - 1;
    // Forced fusion owns its serialized continuation until every material finishes.
    if (next.targetingState?.handAddition) return next;
    if (effect.type === 'STRUCTURED' && effect.action === 'FUSION' && effect.values?.fusionIntoSource && next.targetingState?.fusion) return next;
    lastAggregatedStats = next.lastAggregatedStats ?? next.targetingState?.lastAggregatedStats ?? lastAggregatedStats;
    if (ids?.length) last = ids;
     if (next.targetingState?.sourceInstanceId === pending.sourceInstanceId) {
       last = next.targetingState.lastTargetIds;
      lastAggregatedStats = next.targetingState.lastAggregatedStats ?? next.lastAggregatedStats ?? lastAggregatedStats;
     }
  }
  if (pending.markActiveUsed) {
    next = {
      ...next,
      players: next.players.map((player) => ({
        ...player,
        board: player.board.map((card) => card?.instanceId === pending.sourceInstanceId
          ? { ...card, activeUsed: true, activeUsedThisTurn: true }
          : card) as typeof player.board,
      })),
    };
  }
  const settled = pending.continuation
    ? resolvePendingEffects({ ...next, targetingState: pending.continuation })
    : { ...next, targetingState: undefined };
  return resumeCountdownTurnStart(resolveStateBasedDeaths(settled, pending.triggerContext?.sourceContext, undefined, pending.playerId));
}

/** The disabled legacy spell remains disabled; its admin test uses the same legal swap. */
function applyTagChange(state: GameState, playerId: string, source: CardInstance, fieldId: string, handId: string): GameState {
  const owner = state.players.find(player => player.id === playerId);
  const field = owner?.board.find(card => card?.instanceId === fieldId);
  const hand = owner?.hand.find(card => card.instanceId === handId);
  if (!owner || !field || !hand || field.boardSlot === null || hand.cardType !== 'WRESTLER' || hand.currentCost > field.currentCost || isEntryDefenseTargetProtected(state, field) || getActiveCardKeywords(field).includes('IMMUNE') || getActiveCardKeywords(hand).includes('IMMUNE')) return state;
  const slot = field.boardSlot;
  let next: GameState = { ...state, players: state.players.map(player => player.id !== playerId ? player : {
    ...player,
    hand: player.hand.filter(card => card.instanceId !== handId),
  }), events: [...state.events,
    {type:'CARD_PLAYED',playerId,cardInstanceId:handId,cardType:'WRESTLER',source:{type:'PLAYER',playerId},target:{type:'CARD',cardInstanceId:handId},reason:'PLAY_FROM_HAND',tags:hand.tags??[]}] };
  next = battlefieldCardPlayed(next,playerId);
  next = applyEffect(next, playerId, source, {type:'STRUCTURED',action:'MOVE_TO_HAND',target:{zone:'BOARD',owner:'SELF',selection:'SAME_TARGET',count:1}}, [fieldId]);
  next = enterField(next, playerId, hand, slot, {type:'CARD',cardInstanceId:source.instanceId}, undefined, 'PLAY_FROM_HAND');
  next = resolveQueuedEffectsForPlayedWrestler(next, playerId, handId);
  next = resolveRegisteredRuleListeners(next, 'CARD_PLAYED', playerId, handId, 'WRESTLER');
  for (const [zone, id] of [['HAND',fieldId],['BOARD',handId]] as const) next = applyEffect(next, playerId, source,
    {type:'STRUCTURED',action:'BUFF',target:{zone,owner:'SELF',cardType:'WRESTLER',selection:'SAME_TARGET',count:1},values:{attack:1,health:0}}, [id]);
  return next;
}

export function selectEffectTarget(state: GameState, targetId: string): GameState {
  const pending = state.targetingState;
  if (!pending) return state;
  if (pending.championChoice) {
    const next = selectChampionChange(state, targetId);
    return next === state ? state : resolvePendingEffects(next);
  }
  if(pending.catalogChoice){
    const id=targetId.startsWith('catalog:')?targetId.slice(8):'';
    if(!pending.validTargetIds.includes(targetId)||!pending.catalogChoice.definitionIds.includes(id))return state;
    const definition=state.cardPool?.find(d=>d.id===id)??state.minionACardPool?.find(d=>d.id===id);if(!definition)return state;
    const generated=generateCard(definition,{instanceId:`${pending.sourceInstanceId}:discover:${state.events.length}`,playerId:pending.playerId,source:{type:'CARD',cardInstanceId:pending.sourceInstanceId},reason:'GENERATE',isGenerated:true});
    return resolvePendingEffects(addCardsToHand({...state,targetingState:pending.continuation,events:[...state.events,generated.event]},pending.playerId,[{card:generated.card}]));
  }
  if (pending.handAddition) { const selected=selectHandDiscard(state,targetId); return selected===state ? state : resolvePendingEffects(selected); }
  if (pending.fusion?.stage === "CHOOSE") {
    if (!fusionTargets(state, pending.playerId, pending.sourceInstanceId).includes(targetId)) return state;
    return commitFusion(state, pending.playerId, pending.sourceInstanceId, targetId, pending.continuation);
  }
  if (pending.championRewardReplacement) {
    const selected = selectChampionRewardReplacement(state, targetId);
    return selected === state ? state : resolvePendingEffects(selected);
  }
  if (pending.scriptContinuation) {
    const liveTarget = state.players.flatMap(player => player.board).find(card => card?.instanceId === targetId);
    if (liveTarget && isEntryDefenseTargetProtected(state, liveTarget)) return state;
    if (!pending.validTargetIds.includes(targetId) || pending.selectedTargetIds.includes(targetId)) return state;
    const selected = [...pending.selectedTargetIds, targetId];
    if (selected.length < pending.minTargets) {
      return { ...state, targetingState: { ...pending, selectedTargetIds: selected } };
    }
    const registers = new Map<string, ScriptRegister>(
      Object.entries(pending.scriptContinuation.registers) as Array<[string, ScriptRegister]>,
    );
    registers.set(pending.scriptContinuation.selectedResultId, { ids: selected });
    const source = pending.sourceCard ?? sourceInState(state, pending.sourceInstanceId);
    if (!source) return state;
    let resumed = applyScriptSteps(
      { ...state, targetingState: pending },
      pending.playerId,
      source,
      pending.scriptContinuation.remainingSteps,
      registers,
      0,
      pending.scriptContinuation.script,
      pending.continuation,
    );
    if (resumed.targetingState?.active && resumed.targetingState !== pending &&
      (resumed.targetingState.scriptContinuation !== pending.scriptContinuation || resumed.targetingState.championRewardReplacement)) return resumed;
    if (resumed.targetingState) {
      const { scriptContinuation: _completedScript, ...completedFrame } = resumed.targetingState;
      resumed = { ...resumed, targetingState: completedFrame };
    }
    if (pending.continuation) return resolvePendingEffects({ ...resumed, targetingState: pending.continuation });
    return resumeCountdownTurnStart({ ...resumed, targetingState: undefined });
  }
  const effect = pending.effects[pending.effectIndex];
  const source = pending.sourceCard ?? sourceInState(state, pending.sourceInstanceId);
  const variable=(isVariableTargetSelection(pending));
  const confirming=variable&&targetId==='effect:confirm';
  if(!source||!effect||(!confirming&&!pending.validTargetIds.includes(targetId)))return state;
  if(variable&&!confirming){const selected=pending.selectedTargetIds.includes(targetId)?pending.selectedTargetIds.filter(id=>id!==targetId):[...pending.selectedTargetIds,targetId];if(selected.length>pending.maxTargets)return state;return {...state,targetingState:{...pending,selectedTargetIds:selected}};}
  if(!confirming&&pending.selectedTargetIds.includes(targetId))return state;
  const selected=confirming?pending.selectedTargetIds:[...pending.selectedTargetIds,targetId];
  if (selected.length < pending.minTargets) return confirming?state:{ ...state, targetingState: { ...pending, selectedTargetIds: selected } };

  const parentAfter: NonNullable<GameState['targetingState']> = {
    ...pending, effectIndex: pending.effectIndex + 1, selectedTargetIds: [],
    lastTargetIds: selected, validTargetIds: [], minTargets: 0, maxTargets: 0,
  };
  let next: GameState = { ...state, targetingState: parentAfter };
  if (!validateEffectTargets(state, pending.playerId, source, effect, selected)) return state;
   next = applyEffect(next, pending.playerId, source, effect, selected, pending.triggerContext);
   if (next.targetingState?.continuation === parentAfter && next.targetingState.active) return next;
  return resolvePendingEffects(next);
}

/** Cancel the active target choice without rolling back committed game state. */
export function cancelEffectTargeting(state: GameState): GameState {
  const pending = state.targetingState;
  if (!pending) return state;
  if (pending.championChoice || pending.catalogChoice || (isVariableTargetSelection(pending)) || hasPendingProgram(state) || (hasPendingFinisherCast(state) && !pending.cancelable) || pending.handAddition || pending.championRewardReplacement || (pending.fusion && pending.fusion.stage !== 'CHOOSE')) return state;
  if (hasCommittedFusion(pending) && !pending.cancelable) return state;
  if (pending.playRollback) return pending.playRollback;
  if (pending.phase === 'PRE_COMMIT') return { ...state, targetingState: undefined };
  // Optional structured effects retain their normal continuation semantics.
  if (pending.cancelable) {
    if (pending.selectedTargetIds.length > 0) return state;
    return resolvePendingEffects({
      ...state,
      targetingState: {
        ...pending,
        effectIndex: pending.effectIndex + 1,
        selectedTargetIds: [],
        validTargetIds: [],
      },
    });
  }
  // Mandatory choices can be abandoned, but nothing already committed is
  // undone. Dropping the authoritative frame clears the input lock and any
  // nested/script continuation without restoring a prior snapshot.
  return { ...state, targetingState: undefined };
}

export function hasMandatoryPlayerChoice(state: GameState, playerId: string, source: CardInstance, effects: CardEffect[]): boolean {
  if (hasNewCardRule(source, '태그 체인지')) {
    const owner = state.players.find(player => player.id === playerId);
    return !owner?.board.some(field => field && !isEntryDefenseTargetProtected(state, field) && !getActiveCardKeywords(field).includes('IMMUNE') && owner.hand.some(hand => hand.cardType === 'WRESTLER' && !getActiveCardKeywords(hand).includes('IMMUNE') && hand.currentCost <= field.currentCost));
  }
  return effects.some((effect) => {
    if (effect.type === 'STRUCTURED') return effect.target?.selection === 'PLAYER_CHOICE' &&
      !effect.target.optionalTarget && getValidTargets(state, playerId, source, effect).length < (effect.target.minTargets ?? effect.target.count);
    if (effect.type !== 'SCRIPT' || source.cardType !== 'TECHNIQUE') return false;
    // Only leading selectors can be validated before execution; later choices may
    // depend on changes made by earlier effects. Preserve those continuations.
    const registers: ScriptRegisters = new Map();
    for (const step of effect.script.steps) {
      if (step.type !== 'SELECT') break;
      if (step.target.selection === 'PLAYER_CHOICE') {
        const candidates = scriptTargetCards(state, playerId, source, { ...step.target, selection: 'ALL' }, registers)
          .filter(card => card.instanceId !== source.instanceId && !isEntryDefenseTargetProtected(state, card) && (scriptZones(step.target).every(zone => zone === 'GRAVEYARD') || !getActiveCardKeywords(card).includes('IMMUNE')));
        if (candidates.length < (step.target.count ?? 1)) return true;
        registers.set(step.id, { ids: candidates.map(card => card.instanceId) });
      } else registers.set(step.id, { ids: scriptTargetCards(state, playerId, source, step.target, registers).map(card => card.instanceId) });
    }
    return false;
  });
}

export function hasKeyword(
  card: CardInstance,
  keyword: CardKeyword,
): boolean {
  return getActiveCardKeywords(card).includes(keyword);
}

export function getActiveAbility(
  card: CardInstance,
): Extract<CardAbility, { trigger: 'ACTIVE' }> | undefined {
  return card.isAbilityDisabled
    ? undefined
    : getActiveCardAbilities(card).find(
        (ability): ability is Extract<CardAbility, { trigger: 'ACTIVE' }> =>
          ability.trigger === 'ACTIVE',
      );
}

/** Annotate real summon results with the existing invocation's deterministic event offset.
 * No game event is added and no trigger/source attribution is changed. Nested
 * effect invocations retain their own identity. */
export function applyEffect(
  state: GameState, playerId: string, sourceCard: CardInstance, effect: CardEffect,
  chosenTargetInstanceIds?: string[], triggerContext?: TriggerContext,
): GameState {
  // Area removals currently visit targets in board order. Entry buffs that
  // count those removals must wait for the complete hit, not observe a prefix.
  if (state.removalBatch && effect.type === 'STRUCTURED' && effect.action === 'BUFF' &&
      effect.target?.zone === 'BOARD' && effect.target.selection === 'SELF' &&
      effect.values?.attack === undefined && effect.values?.attackReference === 'ALLIED_REMOVED_WRESTLER_COUNT') {
    const entryEventIndex = state.events.reduce((last, event, index) => event.type === 'ENTER_FIELD' && event.cardInstanceId === sourceCard.instanceId ? index : last, -1);
    return {...state, removalBatch: {entryBuffs: [...state.removalBatch.entryBuffs,
      {playerId, sourceCard, effect, entryEventIndex, triggerContext}]}};
  }
  const opensRemovalBatch = !state.removalBatch && effect.type === 'STRUCTURED' &&
    ['DAMAGE', 'RETIRE', 'DESTROY'].includes(effect.action) &&
    (effect.target?.selection === 'ALL' || (effect.target?.count ?? 1) > 1);
  const input = opensRemovalBatch ? {...state, removalBatch: {entryBuffs: []}} : state;
  let result = applyEffectWithPresentation(input, playerId, sourceCard, effect, chosenTargetInstanceIds, triggerContext);
  if (opensRemovalBatch && result === input) return state;
  if (opensRemovalBatch) {
    const pending = result.removalBatch?.entryBuffs ?? [];
    const {removalBatch: _batch, ...cleared} = result;
    result = cleared;
    // Freeze the completed batch's count before any resulting stat listeners.
    const buffs = pending.map(entry => {
      const divisor = Number.isSafeInteger(entry.effect.values?.referenceDivisor) && (entry.effect.values?.referenceDivisor ?? 0) > 0
        ? entry.effect.values!.referenceDivisor! : 1;
      return {...entry, attack: Math.floor(dynamicValue(result, entry.playerId, 'ALLIED_REMOVED_WRESTLER_COUNT') / divisor)};
    });
    for (const entry of buffs) {
      const live = result.players.find(player => player.id === entry.playerId)?.board.find(card => card?.instanceId === entry.sourceCard.instanceId);
      const latestEntry = result.events.reduce((last, event, index) => event.type === 'ENTER_FIELD' && event.cardInstanceId === entry.sourceCard.instanceId ? index : last, -1);
      if (!live || latestEntry !== entry.entryEventIndex) continue;
      result = applyEffect(result, entry.playerId, entry.sourceCard,
        {...entry.effect, values: {...entry.effect.values, attack: entry.attack}}, undefined, entry.triggerContext);
    }
  }
  const id = (state.targetingState?.sourceInstanceId === sourceCard.instanceId
    ? state.targetingState.presentationResolutionId : undefined) ?? `effect:${playerId}:${state.events.length}`;
  const fresh = result.events.slice(state.events.length);
  const hasPresentation = (e: GameEvent) => ['ENTER_FIELD','CARD_RETIRED','CARD_DESTROYED','CARD_VANISHED','CARD_REMOVED'].includes(e.type);
  if (!fresh.some(e => hasPresentation(e) && !e.presentationResolutionId)) return result;
  return { ...result, events: result.events.map((e, i) => i >= state.events.length &&
    hasPresentation(e) && !e.presentationResolutionId ? {...e, presentationResolutionId:id} : e) };
}

function applyEffectWithPresentation(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  effect: CardEffect,
  chosenTargetInstanceIds?: string[],
  triggerContext?: TriggerContext,
): GameState {
  state = refreshPersistentFieldGrants(state);
  if (effect.type === 'STRUCTURED' && effect.action === 'BUFF' && effect.values?.buffFromReservedGold) {
    const bonus = state.players.find(player => player.id === playerId)?.nextTurnGoldBonus ?? 0;
    effect = {...effect,values:{...effect.values,attack:bonus,health:bonus}};
  }
  if(effect.type === 'STRUCTURED' && effect.action === 'DAMAGE' && effect.values?.amount === undefined && effect.values?.amountReference){
    effect={...effect,values:{...effect.values,amount:dynamicValue(state,playerId,effect.values.amountReference,triggerContext,sourceCard)}};
  }
  if(effect.type === 'STRUCTURED' && effect.action === 'DAMAGE' && effect.values?.spillExcessToEnemyChampion && effect.target?.owner !== 'ALL'){
    const start=state.events.length;
    const applied=refreshPersistentFieldGrants(checkpointAwakening(state,applyEffectInternal(state,playerId,sourceCard,effect,chosenTargetInstanceIds,triggerContext)));
    const excess=applied.events.slice(start).filter(e=>e.type==='DAMAGE_DEALT' && e.source?.type==='CARD' && e.source.cardInstanceId===sourceCard.instanceId).reduce((n,e)=>n+(e.excessDamage??0),0);
    return excess>0 ? applyEffect(applied,playerId,sourceCard,{type:'DAMAGE_OPPONENT_CHAMPION',amount:excess,battlefieldDamageAlreadyApplied:activeBattlefieldEffect(state)?.type==='DOUBLE_DAMAGE'},undefined,triggerContext):applied;
  }
  const resolved=refreshPersistentFieldGrants(checkpointAwakening(state, applyEffectInternal(state, playerId, sourceCard, effect, chosenTargetInstanceIds, triggerContext)));
  return applyGeneratedTagAuras(resolved,state.events.length,(next,actor,child,ids,context)=>applyEffect(next,playerId,actor,child,ids,context));
}

function applyEffectInternal(
  state: GameState,
  playerId: string,
  sourceCard: CardInstance,
  effect: CardEffect,
  chosenTargetInstanceIds?: string[],
  triggerContext?: TriggerContext,
): GameState {
  if (effect.type === 'SCRIPT') {
    return applyScript(state, playerId, sourceCard, effect.script);
  }
  if (effect.type === 'STRUCTURED') {
    if(effect.values?.balance){const resolved=applyBalanceEffect(state,playerId,sourceCard,effect,chosenTargetInstanceIds,triggerContext,
      (s,actor,e,ids,context)=>applyEffect(s,playerId,actor,e,ids,context),
      (s,owner,card,slot,cause)=>enterField(s,owner,card,slot,{type:'CARD',cardInstanceId:sourceCard.instanceId},undefined,cause,effect.values?.balance?.triggerEnter===true),
      (s,card,trigger,context)=>{const parent=s.targetingState;const child=resolveTriggeredAbilities({...s,targetingState:undefined},playerId,card,trigger,context);return child.targetingState?.active&&parent?appendEffectContinuation(child,parent):{...child,targetingState:child.targetingState??parent};});if(resolved)return resolved;}
    if(effect.action==='PROGRAM')return resolvePendingEffects({...state,targetingState:{active:true,playerId,sourceInstanceId:sourceCard.instanceId,sourceCard,effects:[effect],effectIndex:0,selectedTargetIds:[],lastTargetIds:[],validTargetIds:[],minTargets:0,maxTargets:0,mandatory:true,cancelable:false,continuation:state.targetingState}});
    if (effect.action === 'CHANGE_CHAMPION') return beginChampionChange(state, playerId, sourceCard, effect.values);
    if (effect.action === 'REPLACE_CHAMPION_ABILITY') {
      const config=effect.values?.abilityReplacement,owner=state.players.find(p=>p.id===playerId);
      if(!owner?.champion || !validAbilityReplacement(config))return state;
      const replacement='variant' in config ? (config.variant==='UPGRADED'?null:owner.champion.ability) : {
        ...config.ability, effects:config.ability.effects.map(e=>({type:'STRUCTURED' as const,action:e.action,target:e.target,values:e.values,conditions:e.conditions} as Extract<CardEffect,{type:'STRUCTURED'}>)),
      };
      if(!replacement)return state;
      return {...state,players:state.players.map(p=>p.id!==playerId?p:{...p,champion:{...p.champion!,
        abilityOverride:structuredClone(replacement),
        abilityOverrideExpiresAtTurn:effect.values?.duration==='THIS_TURN'?state.turn:effect.values?.duration==='UNTIL_NEXT_TURN'?state.turn+1:undefined,
      }}),events:[...state.events,{type:'CHAMPION_ABILITY_CHANGED',playerId,championId:owner.champion.id,source:{type:'CARD',cardInstanceId:sourceCard.instanceId},target:{type:'CHAMPION',championId:owner.champion.id},reason:replacement.name,amount:replacement.cost??owner.champion.abilityCost}]};
    }
    // A single choice branches on the selected character; reuse normal damage
    // resolution so armor, defense, deaths and damage attribution stay shared.
    if (effect.action === 'DAMAGE' && effect.values?.purpleRainFollowup && chosenTargetInstanceIds?.length === 1) {
      const targetId = chosenTargetInstanceIds[0];
      if (!getValidTargets(state, playerId, sourceCard, effect).includes(targetId)) return state;
      const amount = effect.values.amount ?? 1;
      const { purpleRainFollowup: _branch, ...values } = effect.values;
      let next = applyEffect(state, playerId, sourceCard, { ...effect, values }, chosenTargetInstanceIds, triggerContext);
      if (next.status === 'FINISHED') return next;
      if (targetId === playerId) {
        const drawnId = next.players.find(p => p.id === playerId)?.deck[0]?.instanceId;
        next = drawCard(next, playerId);
        return { ...next, players: next.players.map(p => p.id !== playerId ? p : {
          ...p, hand: p.hand.map(card => card.instanceId === drawnId
            ? { ...card, currentCost: Math.max(0, card.currentCost - amount) } : card),
        }) };
      }
      if(effect.values.purpleRainEnemyTargets){
        const enemy=next.players.find(p=>p.id!==playerId);
        if(targetId===enemy?.id){const candidates=enemy.hand;if(!candidates.length)return next;const selected=candidates[Math.floor(randomForEffect(next,sourceCard,effect)()*candidates.length)];return {...next,players:next.players.map(p=>p.id!==enemy.id?p:{...p,hand:p.hand.map(c=>c.instanceId!==selected.instanceId?c:{...c,currentCost:Math.max(c.currentCost,Math.min(6,c.currentCost+1))})})};}
        if(enemy?.board.some(c=>c?.instanceId===targetId))return applyEffect(next,playerId,sourceCard,{type:'STRUCTURED',action:'BUFF',target:{zone:'BOARD',owner:'ENEMY',selection:'SAME_TARGET',count:1},values:{attack:-1}},chosenTargetInstanceIds,triggerContext);
      }
      return applyEffect(next, playerId, sourceCard, {
        type: 'STRUCTURED', action: 'BUFF',
        target: { zone: 'BOARD', owner: 'SELF', selection: 'SAME_TARGET', count: 1 },
        values: { attack: amount },
      }, chosenTargetInstanceIds, triggerContext);
    }

    if (effect.action === 'REPEAT_TURN_END') return state;
    if (effect.action === 'DEPLOY_CHAMPION_TOKEN') {
      return deployLinkedChampionToken(state, playerId, sourceCard.tags?.includes('CHAMPION_QUEST_REWARD_SOURCE') ? 'CHAMPION_QUEST_REWARD' : 'CHAMPION_TOKEN_DEPLOY');
    }
    if (effect.action === 'TRANSFORM_SOURCE') {
      if (effect.values?.causal === 'DAMAGE_CAUSED_TARGET_RETIRE' &&
          !damageCausedTargetRetire(state, sourceCard)) {
        return state;
      }
      const definition = resolveCardDefinition(state, effect.values?.definition, effect.values?.definitionRef, true)
        ?? (state.cardPool?.find(card => card.id === sourceCard.definitionId)?.name === '하녀 판도라'
          ? resolveCardDefinition(state, undefined, { name: '늑대인간 판도라' }, true) : undefined);
      if (!definition) return state;
      const transformAttackBonus=dynamicValue(state,playerId,effect.values?.attackReference,triggerContext,sourceCard);
      const transformed = generateCard(definition, {
        instanceId: sourceCard.instanceId,
        playerId,
        source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
        reason: 'TRANSFORM_SOURCE',
        sourceDefinitionId: sourceCard.definitionId,
        creationEventIndex: state.events.length,
      }).card;
      const replacement = {
        ...battlefieldCard(state,startCountdown(transformed, state.turn)),
        currentAttack: transformed.currentAttack + transformAttackBonus,
        instanceId: sourceCard.instanceId,
        boardSlot: sourceCard.boardSlot,
        enteredThisTurn: sourceCard.enteredThisTurn,
        activeUsed: Boolean(sourceInState(state, sourceCard.instanceId)?.activeUsed || sourceInState(state, sourceCard.instanceId)?.activeUsedThisTurn),
        activeUsedThisTurn: Boolean(sourceInState(state, sourceCard.instanceId)?.activeUsedThisTurn),
      };
      return {
        ...state,
        players: state.players.map((player) => ({
          ...player,
          deck: player.deck.map((card) => card.instanceId === sourceCard.instanceId ? normalizeCardForZone(replacement, 'DECK') : card),
          hand: player.hand.map((card) => card.instanceId === sourceCard.instanceId ? normalizeCardForZone(replacement, 'HAND') : card),
          board: player.board.map((card) => card?.instanceId === sourceCard.instanceId ? replacement : card) as typeof player.board,
        })),
      };
    }
    if (effect.action === 'SUMMON' && effect.values?.adjacentCopyFraction !== undefined) {
      const owner = state.players.find(player => player.id === playerId);
      const definition = state.cardPool?.find(card => card.id === sourceCard.definitionId);
      if (!owner || !definition || sourceCard.boardSlot === null || !hasVacantBoardSlot(state, playerId)) return state;
      const slots = getAdjacentSlots(sourceCard.boardSlot).filter(slot => owner.board[slot] === null);
      const slot = shuffle(slots, randomForEffect(state, sourceCard, effect))[0];
      if (slot === undefined) return state;
      const fraction = effect.values.adjacentCopyFraction;
      const generated = generateCard(definition, {
        instanceId: `${sourceCard.instanceId}:adjacent-copy:${state.events.length}`,
        playerId, source: {type: 'CARD', cardInstanceId: sourceCard.instanceId}, reason: 'SUMMON',
        sourceDefinitionId: sourceCard.definitionId, creationEventIndex: state.events.length,
        statModifiers: {copySourceStats: {
          attack: Math.ceil(sourceCard.currentAttack * fraction),
          health: Math.ceil(sourceCard.currentHealth * fraction),
        }},
      });
      const next = enterField({...state, events: [...state.events, generated.event]}, playerId,
        generated.card, slot, {type: 'CARD', cardInstanceId: sourceCard.instanceId}, undefined, 'SUMMON');
      return setLastTargetIds(next, [generated.card.instanceId]);
    }
    if (effect.action === 'SUMMON' && effect.target?.selection === 'ADJACENT_EMPTY_SLOTS') {
      return applyAdjacentRandomCardCreation(state, playerId, sourceCard, effect);
    }
    if (
      effect.action === 'SUMMON' &&
      effect.target?.selection === 'RANDOM' &&
      effect.values?.generatedModifiers?.copyTargetStats
    ) {
      return applyRandomTargetSummon(state, playerId, sourceCard, effect);
    }
    if ((effect.action === 'SUMMON' || effect.action === 'GENERATE') && effect.target?.selection === 'RANDOM') {
      return applyRandomCardCreation(state, playerId, sourceCard, effect);
    }
    const amount = effect.values?.amount ??
      dynamicValue(state, playerId, effect.values?.amountReference, triggerContext, sourceCard);
    const referenceAmount = effect.action === 'BUFF' && effect.values?.reference && effect.values.referenceStat
      ? referenceStatValue(state, triggerContext, sourceCard, effect.values.reference, effect.values.referenceStat)
      : 0;
    let damageAmount = effect.action === 'DAMAGE'
      ? amount + getDamageModifierBonus(state, playerId, sourceCard)
      : amount;
    const definition = resolveCardDefinition(state, effect.values?.definition, effect.values?.definitionRef,
      effect.values?.resolveByName === true || effect.values?.definitionRef?.name?.trim() === '\uC880\uBE44');
    const validDefinition = definition &&
      typeof definition.id === 'string' && typeof definition.cost === 'number' &&
      typeof definition.attack === 'number' && typeof definition.health === 'number' &&
      Array.isArray(definition.keywords) && Array.isArray(definition.abilities);
    if (effect.action === 'SUMMON_FROM_HAND') {
      const destinationPlayerId = effect.target?.owner === 'ENEMY'
        ? state.players.find(player => player.id !== playerId)?.id : playerId;
      const owner = state.players.find(player => player.id === destinationPlayerId);
      const candidates = owner?.hand.filter(card => !effect.target?.cardType || card.cardType === effect.target.cardType) ?? [];
      const handCard = effect.target?.selection === 'RANDOM'
        ? shuffle(candidates, randomForEffect(state, sourceCard, effect))[0]
        : owner?.hand.find((card) =>
        !effect.values?.definitionRef
          ? card.instanceId === sourceCard.instanceId
          : effect.values?.definitionRef?.id
          ? card.definitionId === effect.values.definitionRef.id
          : effect.values?.definitionRef?.name
            ? (state.cardPool?.find((definition) => definition.id === card.definitionId) ?? state.minionACardPool?.find(definition => definition.id === card.definitionId))?.name === effect.values.definitionRef.name
            : false,
      );
      const slot = firstVacantBoardSlot(state, destinationPlayerId!);
      if (!owner || !handCard) return state;
      const merged = mergeZombie(state, destinationPlayerId!, handCard);
      if (merged) return setLastTargetIds(merged,existingZombies(merged,destinationPlayerId!).map(card=>card.instanceId));
      if (slot < 0) return state;
      const withoutHand = {
        ...state,
        players: state.players.map((player) => player.id === destinationPlayerId
          ? { ...player, hand: player.hand.filter((card) => card.instanceId !== handCard.instanceId) }
          : player),
      };
      return enterField(withoutHand, destinationPlayerId!, handCard, slot as 0 | 1 | 2 | 3, {
        type: 'CARD',
        cardInstanceId: sourceCard.instanceId,
      }, undefined, 'SUMMON');
    }
    if (effect.action === 'SUMMON' || effect.action === 'GENERATE') {
      const nextAwakeningStage=sourceCard.awakeningStage==='TANK'?'HEALER':sourceCard.awakeningStage==='HEALER'?'DEALER':undefined;
      const questOwner=state.players.find(p=>p.id===playerId);
      const questRewardSummon=sourceCard.tags?.includes('CHAMPION_QUEST_REWARD_SOURCE') && questOwner?.champion?.questCompleted && definition?.awakeningStage==='TANK';
      if (definition?.questExclusive && !(sourceCard.cardType==='TECHNIQUE'&&sourceCard.isChampionToken) && !questRewardSummon && !(sourceCard.questExclusive && nextAwakeningStage && definition.awakeningStage===nextAwakeningStage)) return state;
      // These actions require a data-only definition; an absent/malformed
      // reference is a rejected effect, never an advertised silent no-op.
      if (!validDefinition) throw new Error(`${effect.action} requires a serializable card definition.`);
      if (definition.id === fallbackZombieToken.id && !state.cardPool?.some((card) => card.id === definition.id)) {
        state = { ...state, cardPool: [...(state.cardPool ?? []), definition] };
      }
      const owner = state.players.find((player) => player.id === playerId);
      if (!owner) return state;
      const aggregate = effect.action === 'SUMMON' && effect.values?.aggregateStats?.source === 'LAST_DESTROYED_TARGETS'
        ? state.targetingState?.lastAggregatedStats
        : undefined;
      if (effect.action === 'SUMMON' && (effect.values?.count ?? 1) === 1 && definition.isChampionToken && sourceCard.tags?.includes('CHAMPION_QUEST_REWARD_SOURCE') && firstVacantBoardSlot(state, playerId) < 0 && owner.champion) {
        const generated = generateCard(definition, { instanceId: sourceCard.instanceId + ':reward:' + state.events.length,
          playerId, source: { type: 'CHAMPION', championId: owner.champion.id }, reason: 'CHAMPION_QUEST_REWARD',
          statModifiers: effect.values?.generatedModifiers ? { cost: effect.values.generatedModifiers.cost,
            attack: effect.values.generatedModifiers.attack, health: effect.values.generatedModifiers.health,
            ...(effect.values.generatedModifiers.copySourceStats ? { copySourceStats: { attack: sourceCard.currentAttack, health: sourceCard.currentHealth } } : {}) } : undefined, creationEventIndex: state.events.length });
        return awaitChampionRewardSpace({ ...state, events: [...state.events, generated.event] }, playerId, owner.champion.id, generated.card);
      }
      const generationCount = Math.max(1, Math.min(20, effect.values?.count ?? 1));
      const generatedCards = Array.from({ length: generationCount }, (_, index) => {
         const generated = generateCard(definition, {
          instanceId: `${sourceCard.instanceId}:${effect.action}:${state.events.length}:${index}`,
           playerId,
           source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
           reason: effect.action,
           sourceContext: sourceContextFor(playerId, sourceCard, triggerContext),
            sourceDefinitionId: sourceCard.definitionId,
            creationEventIndex: state.events.length,
            isGenerated: true,
          statModifiers: effect.values?.generatedModifiers
            ? {
                cost: effect.values.generatedModifiers.cost,
                attack: effect.values.generatedModifiers.attack,
                health: effect.values.generatedModifiers.health,
                ...(effect.values.generatedModifiers.copySourceStats
                  ? { copySourceStats: { attack: sourceCard.currentAttack, health: sourceCard.currentHealth } }
                  : {}),
              }
            : undefined,
        });
         if (effect.values?.generatedMinimumCost !== undefined) generated.card={...generated.card,currentCost:Math.max(effect.values.generatedMinimumCost,generated.card.currentCost)};
         const card = aggregate
          ? {
               ...generated.card,
              currentAttack: aggregate.attack,
              currentHealth: aggregate.health,
              maxHealth: aggregate.health,
            }
           : generated.card;
          return {
            card: effect.action === 'GENERATE'
              ? normalizeCardForZone({...card,keywords:[...new Set([...card.keywords,...(effect.values?.generatedKeywords??[])])]}, effect.values?.destination === 'DECK' ? 'DECK' : 'HAND')
              : card,
            event: generated.event,
          };
      });
      if (effect.action === 'GENERATE') {
        const created=setLastTargetIds({
          ...state,
          players: state.players.map((player) => player.id === playerId
            ? effect.values?.destination === 'DECK'
              ? effect.values?.deckPosition === 'TOP'
                ? { ...player, deck: [...generatedCards.map(({ card }) => card), ...player.deck] }
                : { ...player, deck: [...player.deck, ...generatedCards.map(({ card }) => card)] }
              : player
            : player),
          events: [...state.events, ...generatedCards.map(({ event }) => event)],
        }, generatedCards.map(({ card }) => card.instanceId));
        return effect.values?.destination==='DECK' ? created : addCardsToHand(created,playerId,generatedCards.map(({card})=>({card})));
      }
       let summonState = setLastTargetIds(clearLastAggregatedStats(state), []);
       const summonedIds: string[] = [];
      for (const generated of generatedCards) {
        const currentOwner = summonState.players.find((player) => player.id === playerId);
        const merged = mergeZombie(summonState, playerId, generated.card);
        if (merged) {
          summonState = merged;
          summonedIds.push(...existingZombies(merged,playerId).map(card=>card.instanceId));
          continue;
        }
        const slot = effect.values?.summonBoardSlot !== undefined ? (currentOwner?.board[effect.values.summonBoardSlot]===null ? effect.values.summonBoardSlot : -1) : firstVacantBoardSlot(summonState, playerId);
        if (slot < 0) break;
         summonState = {
           ...summonState,
           events: [...summonState.events, generated.event],
         };
         summonState = enterField(summonState, playerId, generated.card, slot as 0 | 1 | 2 | 3,
           { type: 'CARD', cardInstanceId: sourceCard.instanceId }, undefined,
           sourceCard.tags?.includes('CHAMPION_QUEST_REWARD_SOURCE') &&
             /챔피언\s*퀘스트\s*보상[^.!?]*소환[^.!?]*등장\s*효과/u.test(definition!.rulesText)
             ? 'CHAMPION_DEPLOY' : 'SUMMON');
         summonedIds.push(generated.card.instanceId);
      }
       return setLastTargetIds(summonState, [...new Set(summonedIds)]);
    }
    if (effect.action === 'SWITCH_EFFECT_BRANCH') {
      const branch = sourceCard.boardSlot !== null && sourceCard.boardSlot <= 1
        ? effect.values?.leftEffects : effect.values?.rightEffects;
      if (!branch || !Array.isArray(branch)) throw new Error('SWITCH_EFFECT_BRANCH requires leftEffects and rightEffects.');
       return branch.reduce((next, child) => applyEffect(next, playerId, sourceCard, child, undefined, triggerContext), state);
    }
    if (effect.action === 'SPEND_GOLD_BUFF_SELF') {
      const player = state.players.find((candidate) => candidate.id === playerId);
      const spend = player?.currentGold ?? 0;
      if (!spend) return state;
      return applyEffect(
        { ...state, players: state.players.map((candidate) => candidate.id === playerId ? { ...candidate, currentGold: 0 } : candidate), events: [...state.events, { type: 'GOLD_CHANGED', playerId, amount: -spend, reason: 'CARD_EFFECT_COST', sourceContext: sourceContextFor(playerId, sourceCard, triggerContext) }] },
        playerId,
        sourceCard,
        { type: 'STRUCTURED', action: 'BUFF', target: { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 }, values: { attack: spend * (effect.values?.attack ?? 2), health: spend * (effect.values?.health ?? 2) } },
        undefined,
        triggerContext,
      );
    }
    if (effect.action === 'ADD_GOLD') {
      return applyEffect(state, playerId, sourceCard, { type: 'GAIN_GOLD', amount }, undefined, triggerContext);
    }
    if (effect.action === 'ADD_NEXT_TURN_GOLD') {
      return { ...state, players: state.players.map((player) => (effect.target?.owner==='ALL'||effect.target?.owner==='ENEMY'?effect.target.owner==='ALL'||player.id!==playerId:player.id===playerId) ? { ...player, nextTurnGoldBonus: player.nextTurnGoldBonus + amount } : player) };
    }
    if (effect.action === 'QUEUE_EFFECT') {
      const queuedEffect = effect.values?.queuedEffect;
      if (
        effect.values?.queuedTrigger !== 'NEXT_ALLY_WRESTLER_PLAYED' &&
        effect.values?.queuedTrigger !== 'NEXT_TECHNIQUE_PLAYED'
      || !queuedEffect) {
        throw new Error('QUEUE_EFFECT requires a supported queue trigger and queued effect.');
      }
      return {
        ...state,
        pendingCardEffects: [
          ...(state.pendingCardEffects ?? []),
          {
            playerId,
            sourceInstanceId: sourceCard.instanceId,
            trigger: effect.values.queuedTrigger,
            effect: queuedEffect,
            registeredEventIndex: state.events.length - 1,
            expiresAtTurn: effect.values.duration === 'THIS_TURN' ? state.turn : undefined,
          },
        ],
      };
    }
    if (effect.action === 'REGISTER_DELAYED') {
      const delayed = effect.values?.delayed;
      if (!delayed) throw new Error('REGISTER_DELAYED requires a delayed schedule.');
      const ownerIsActivePlayer = state.activePlayerId === playerId;
      const dueTurn = delayed.kind === 'OWNER_NEXT_TURN_START'
        ? state.turn + (ownerIsActivePlayer ? state.players.length : 1)
        : delayed.kind === 'OPPONENT_NEXT_TURN_START'
          ? state.turn + (ownerIsActivePlayer ? 1 : state.players.length)
          : state.turn;
      return {
        ...state,
        pendingDelayedEffects: [
          ...(state.pendingDelayedEffects ?? []),
          {
            id: `${sourceCard.instanceId}:delayed:${state.events.length}:${(state.pendingDelayedEffects ?? []).length}`,
            playerId,
            sourceInstanceId: sourceCard.instanceId,
            sourceCard,
            schedule: delayed.kind,
            dueTurn,
            ...(delayed.count ? { remainingMatches: delayed.count } : {}),
            ...(delayed.eventTrigger ? { eventTrigger: delayed.eventTrigger } : {}),
            effect: delayed.effect,
            ...(delayed.followUpEffects ? { followUpEffects: delayed.followUpEffects } : {}),
          },
        ],
      };
    }
    if (effect.action === 'REGISTER_LISTENER') {
      const listener = effect.values?.listener;
      if (!listener) throw new Error('REGISTER_LISTENER requires a listener definition.');
      // 손패로 돌아갔다가 같은 인스턴스로 다시 나온 경우 이전 필드 체류의 반응은 끝난다.
      // 같은 등장 중 여러 반응을 등록하는 것은 그대로 허용한다.
      const entryIndex=state.events.reduce((last,event,index)=>event.type==='ENTER_FIELD'&&event.cardInstanceId===sourceCard.instanceId?index:last,-1);
      const currentListeners=(state.pendingRuleListeners??[]).filter(registered=>registered.sourceInstanceId!==sourceCard.instanceId||registered.registeredEventIndex>=entryIndex);
      return {
        ...state,
        pendingRuleListeners: [
          ...currentListeners,
          {
            id: `${sourceCard.instanceId}:listener:${state.events.length}:${(state.pendingRuleListeners ?? []).length}`,
            playerId,
            sourceInstanceId: sourceCard.instanceId,
            trigger: listener.trigger,
            ...(listener.requiresActiveSource ? {requiresActiveSource:true} : {}),
            ...(listener.damageTarget ? {damageTarget:listener.damageTarget} : {}),
            ...(listener.owner ? { owner: listener.owner } : {}),
            ...(listener.cardType ? { cardType: listener.cardType } : {}),
            ...(listener.uses ? { uses: listener.uses } : {}),
            registeredEventIndex: state.events.length - 1,
            effect: listener.effect,
          },
        ],
      };
    }
    if (effect.action === 'PREVENT_DAMAGE') {
      const key = `${sourceCard.instanceId}:BEFORE_DAMAGE`;
      return {
        ...state,
        preventedDamageTargetIds: [...new Set([...(state.preventedDamageTargetIds ?? []), sourceCard.instanceId])],
        consumedRuleKeys: [...new Set([...(state.consumedRuleKeys ?? []), key])],
      };
    }
    if (effect.action === 'PREVENT_RETIRE') {
      const health = effect.values?.prevention?.setHealth ?? 1;
      const key = `${sourceCard.instanceId}:BEFORE_RETIRE`;
      return {
        ...state,
        players: state.players.map((player) => ({
          ...player,
          board: player.board.map((card) => card?.instanceId === sourceCard.instanceId
            ? { ...card, currentHealth: Math.max(1, health), maxHealth: Math.max(card.maxHealth, health) }
            : card) as typeof player.board,
        })),
        preventedRetireTargetIds: [...new Set([...(state.preventedRetireTargetIds ?? []), sourceCard.instanceId])],
        consumedRuleKeys: [...new Set([...(state.consumedRuleKeys ?? []), key])],
      };
    }
    if (effect.action === 'ADD_AGGREGATED_ATTACK') {
      const retiredId = state.targetingState?.lastTargetIds?.[0];
      const retiredSnapshot = retiredId
        ? state.players.flatMap((player) => player.graveyard).find((card) => card.instanceId === retiredId)?.lastRetiredStats
        : undefined;
      const aggregate = state.lastAggregatedStats ?? state.targetingState?.lastAggregatedStats ?? retiredSnapshot ?? lastRetiredSnapshot(state);
      if (!aggregate || !effect.target) return clearLastAggregatedStats(state);
    }
    if (effect.action === 'DRAW' && effect.values?.drawSourceFromDeck) {
      const owner=state.players.find(player=>player.id===playerId);
      const card=owner?.deck.find(card=>card.instanceId===sourceCard.instanceId);
      if(!owner || !card)return state;
      return drawCard({...state,players:state.players.map(player=>player.id!==playerId?player:{...player,deck:[card,...player.deck.filter(other=>other.instanceId!==card.instanceId)]})},playerId);
    }
    if (effect.action === 'DRAW') {
      let next=state;
      for(let i=0;i<amount;i++){
        if(next.status==='FINISHED')break;
        const parent=next.targetingState;
        next=drawCard(next,playerId);
        if(next.targetingState?.active && next.targetingState!==parent && next.targetingState.validTargetIds.length){
          if(i+1<amount){
            const resume:NonNullable<GameState['targetingState']>={active:true,playerId,sourceCard,sourceInstanceId:sourceCard.instanceId,effects:[{type:'STRUCTURED',action:'DRAW',values:{amount:amount-i-1}}],effectIndex:0,selectedTargetIds:[],lastTargetIds:[],validTargetIds:[],minTargets:0,maxTargets:0,mandatory:true,cancelable:false,continuation:parent};
            const attach=(frame:NonNullable<GameState['targetingState']>):NonNullable<GameState['targetingState']> => parent && frame.sourceInstanceId===parent.sourceInstanceId && frame.effects===parent.effects ? resume : {...frame,continuation:frame.continuation?attach(frame.continuation):resume};
            next={...next,targetingState:attach(next.targetingState)};
          }
          return next;
        }
      }
      return next;
    }
    if (effect.action === 'RELEASE_CAPTURED') {
      const owner = state.players.find((player) => player.id === playerId);
      const captured = sourceCard.capturedCards?.[0];
      const slot = firstVacantBoardSlot(state, playerId);
      if (!owner || !captured || slot < 0) return state;
      const released: CardInstance = {
        ...captured.baseSnapshot,
        instanceId: `${sourceCard.instanceId}:captured:${state.events.length}`,
        boardSlot: null, enteredThisTurn: false, attacksUsedThisTurn: 0,
        isSilenced: false, isSilenceImmune: championTokenSilenceImmune(captured.baseSnapshot,state.cardPool?.find(d=>d.id===captured.baseSnapshot.definitionId)??state.minionACardPool?.find(d=>d.id===captured.baseSnapshot.definitionId)), dodgeAvailable: (captured.baseSnapshot.dodgeCharges ?? 0) > 0,
        dodgeCharges: captured.baseSnapshot.dodgeCharges ?? (getActiveCardKeywords(captured.baseSnapshot as CardInstance).includes('DODGE') ? 1 : 0),
        isStunned: false, activeUsed: false, activeUsedThisTurn: false, isDirectDeployedChampion: false, capturedCards: [],
      };
      const withoutCaptured = {
        ...state,
        players: state.players.map((player) => player.id !== playerId ? player : {
          ...player,
          board: player.board.map((card) => card?.instanceId === sourceCard.instanceId
            ? { ...card, capturedCards: card.capturedCards?.slice(1) ?? [] } : card) as typeof player.board,
        }),
      };
      return enterField(withoutCaptured, playerId, released, slot as 0 | 1 | 2 | 3, { type: 'CARD', cardInstanceId: sourceCard.instanceId }, undefined, 'SUMMON');
    }
    if (!effect.target) return state;

  const target = effect.target;
    // Costs belong to cards in hand, never to a character (which can include a
    // champion/player id). Keep malformed legacy payloads from changing board
    // cards through this broader target zone.
    const zones = target.zones ?? (target.zone ? [target.zone] : []);
    if (zones.length === 1 && zones[0] === 'CHARACTER' &&
      (effect.action === 'REDUCE_COST' || effect.action === 'INCREASE_COST')) return state;
    // `ALL` is a real target scope, not an alias for ENEMY. A PLAYER_CHOICE
    // effect can select a card on either side, so resolve each selected id
    // against its actual owner before entering the normal owner-specific path.
    // This keeps damage/retire/move semantics identical for SELF and ENEMY.
    if (effect.action === 'FUSION' && effect.values?.fusionIntoSource) return queueForcedFusion(state, playerId, sourceCard, getValidTargets(state, playerId, sourceCard, effect));
    if (target.owner === 'ALL') {
      if (
        target.selection === 'SELF' ||
        target.selection === 'PLAYER_CHOICE' ||
        target.selection === 'SAME_TARGET' ||
        target.selection === 'ADJACENT'
      ) {
        const selectedIds = target.selection === 'SELF' ? [sourceCard.instanceId] : chosenTargetInstanceIds ?? [];
        return selectedIds.reduce((nextState, selectedId) => {
          const owner = nextState.players.find((player) =>
            player.id === selectedId || cardsInZones(player,zones).some(card=>card.instanceId===selectedId),
          );
          if (!owner) return nextState;
          return applyEffect(
            nextState,
            playerId,
            sourceCard,
            {
              ...effect,
              target: {
                ...target,
                owner: owner.id === playerId ? 'SELF' : 'ENEMY',
              },
            },
            [selectedId],
            triggerContext,
          );
        }, state);
      }
      if (target.selection === 'ALL') {
        if (zones.length === 1 && zones[0] === 'CHARACTER') {
          const selectedIds = getValidTargets(state, playerId, sourceCard, effect);
          return selectedIds.reduce((nextState, selectedId) => {
            const owner = nextState.players.find((player) =>
              player.id === selectedId || player.board.some((card) => card?.instanceId === selectedId),
            );
            if (!owner) return nextState;
            const isPlayerTarget = owner.id === selectedId;
            return applyEffect(
              nextState,
              playerId,
              sourceCard,
              {
                ...effect,
                target: isPlayerTarget
                  ? {
                      ...target,
                      zone: 'PLAYER',
                      zones: undefined,
                      owner: owner.id === playerId ? 'SELF' : 'ENEMY',
                      selection: 'SELF',
                      count: 1,
                    }
                  : {
                      ...target,
                      zone: 'BOARD',
                      zones: undefined,
                      owner: owner.id === playerId ? 'SELF' : 'ENEMY',
                      selection: 'PLAYER_CHOICE',
                      count: 1,
                    },
              },
              isPlayerTarget ? undefined : [selectedId],
              triggerContext,
            );
          }, state);
        }
        return state.players.reduce(
          (nextState, owner) =>
            applyEffect(
              nextState,
              playerId,
              sourceCard,
              {
                ...effect,
                target: {
                  ...target,
                  owner: owner.id === playerId ? 'SELF' : 'ENEMY',
                },
              },
              undefined,
              triggerContext,
            ),
          state,
        );
      }
    }
    const fusionHostOwner = target.selection === 'FUSION_TARGET' ? state.players.find(p => p.board.some(c => c?.instanceId === triggerContext?.fusionTargetInstanceId))?.id : undefined;
    const targetOwner = fusionHostOwner ?? (target.owner === 'SELF' ? playerId : state.players.find((player) => player.id !== playerId)?.id);
    if (!targetOwner) return state;
    const candidatePlayer = state.players.find((player) => player.id === targetOwner);
    if (!candidatePlayer) return state;
    if (zones.length === 1 && zones[0] === 'CHARACTER') {
      const validIds = getValidTargets(state, playerId, sourceCard, effect);
      const selectedIds = target.selection === 'ALL'
        ? validIds
        : target.selection === 'RANDOM'
          ? shuffle(validIds,randomForEffect(state,sourceCard,effect)).slice(0,target.count)
          : chosenTargetInstanceIds?.filter((id) => validIds.includes(id)) ?? [];
      const playerIds = selectedIds.filter((id) => state.players.some((player) => player.id === id));
      const cardIds = selectedIds.filter((id) => !playerIds.includes(id));
      const afterPlayers = playerIds.reduce((nextState, owner) =>
        applyEffect(nextState, playerId, sourceCard, {
          ...effect,
          target: { ...target, zone: 'PLAYER', zones: undefined, owner: owner === playerId ? 'SELF' : 'ENEMY', selection: 'SELF', count: 1 },
        }, undefined, triggerContext), state);
      return cardIds.reduce((nextState, cardId) => {
        const owner = nextState.players.find((player) =>
          player.board.some((card) => card?.instanceId === cardId))?.id;
        if (!owner) return nextState;
        // A deployed champion is represented by its player id as well as a board
        // token; resolving both must not damage or heal it twice.
        const current = nextState.players.find((player) => player.id === owner)?.board
          .find((card) => card?.instanceId === cardId);
        if (current?.isDirectDeployedChampion && playerIds.includes(owner)) return nextState;
        return applyEffect(nextState, playerId, sourceCard, {
          ...effect,
          target: { ...target, zone: 'BOARD', zones: undefined, owner: owner === playerId ? 'SELF' : 'ENEMY', cardType: 'WRESTLER', selection: 'PLAYER_CHOICE', count: 1 },
          values: {...effect.values,resolvedAutomaticTarget:target.selection==='ALL'},
        }, [cardId], triggerContext);
      }, afterPlayers);
    }
    if (zones.length === 1 && zones[0] === 'PLAYER' && effect.action === 'HEAL') {
      return healNewCardAware(state, targetOwner, amount);
    }
    if (zones.length === 1 && zones[0] === 'PLAYER') {
      if(effect.action==='DAMAGE' && target.owner==='SELF' && damageAmount>0)damageAmount+=madokawaIncomingBonus(state,targetOwner);
      if (effect.action === 'BUFF' && target.owner === 'SELF' && (effect.values?.health ?? 0) > 0) {
        const healthGain = effect.values!.health!;
        return { ...state,
          players: state.players.map(player => player.id !== targetOwner ? player : {
            ...player, health: player.health + healthGain, maxHealth: player.maxHealth + healthGain,
            champion: player.champion ? { ...player.champion,
              health: player.health + healthGain, maxHealth: player.maxHealth + healthGain } : null,
          }),
          events: [...state.events, ...(['maxHealth', 'currentHealth'] as const).map(stat => ({
            type: 'STAT_CHANGED' as const, playerId: targetOwner,
            source: { type: 'CARD' as const, cardInstanceId: sourceCard.instanceId },
            target: { type: 'PLAYER' as const, playerId: targetOwner }, reason: 'STAT_CHANGED', stat,
            before: stat === 'maxHealth' ? candidatePlayer.maxHealth : candidatePlayer.health,
            after: (stat === 'maxHealth' ? candidatePlayer.maxHealth : candidatePlayer.health) + healthGain,
            delta: healthGain, sourceContext: sourceContextFor(playerId, sourceCard, triggerContext),
          }))],
        };
      }
      if (effect.action === 'DAMAGE' && hasAwakeningInvulnerability(state, targetOwner)) return state;
      if (isChampionProtectedByToken(state, targetOwner)) return state;
      if (target.owner === 'SELF' && effect.action === 'HEAL') return state;
      if (target.owner === 'SELF' && effect.action === 'DAMAGE') {
        damageAmount=battlefieldDamage(state,damageAmount);
        const directChampion = candidatePlayer.board.find((card) => card?.isDirectDeployedChampion);
        const health = directChampion
          ? directChampion.currentHealth - damageAmount
          : candidatePlayer.health - damageAmount;
        const defeated = health <= 0;
        const winner = state.players.find((player) => player.id !== targetOwner);
        const damaged: GameState = {
          ...state,
          status: defeated ? 'FINISHED' : state.status,
          activePlayerId: defeated ? null : state.activePlayerId,
          winnerId: defeated ? winner?.id ?? null : state.winnerId,
          loserId: defeated ? targetOwner : state.loserId,
          events: [...state.events, { type: 'DAMAGE_DEALT', playerId, source: { type: 'CARD', cardInstanceId: sourceCard.instanceId }, target: { type: 'PLAYER', playerId: targetOwner }, amount: Math.max(0, damageAmount), reason: 'CARD_EFFECT', sourceContext: sourceContextFor(playerId, sourceCard, triggerContext) }],
          players: state.players.map((player) => player.id !== targetOwner ? player : directChampion
            ? {
                ...player,
                board: player.board.map((card) => card?.instanceId === directChampion.instanceId
                  ? defeated ? null : { ...card, currentHealth: health }
                  : card) as typeof player.board,
                graveyard: defeated ? [...player.graveyard, ...battlefieldGraveyardCards(state,resetCardForGraveyard(directChampion))] : player.graveyard,
              }
            : {
                ...player,
                health,
                champion: player.champion ? { ...player.champion, health } : null,
              }),
        };
        return resolveRegisteredRuleListeners(damaged,'DAMAGE_TAKEN',targetOwner,undefined,undefined,state.events.length);
      }
      return target.owner === 'ENEMY'
        ? applyEffect(state, playerId, sourceCard, { type: 'DAMAGE_OPPONENT_CHAMPION', amount: damageAmount }, undefined, triggerContext)
        : state;
    }
    const candidates = effect.values?.topCardOnly && target.selection === 'TOP' && zones.length === 1 && zones[0] === 'DECK'
      ? candidatePlayer.deck.slice(0, 1)
      : cardsInZones(candidatePlayer, zones);
    const eligibleCandidates = candidates.filter((card) => {
      if (effect.values?.targetDefinitionIds && !effect.values.targetDefinitionIds.includes(card.definitionId)) return false;
      if (effect.values?.targetAttackBelowSource && card.currentAttack >= sourceCard.currentAttack) return false;
      if (effect.values?.balance?.operation === 'GRANT_DODGE_ONCE' && card.championDodgeGranted) return false;
      if (!newCardTargetAllowed(sourceCard, card, effect.action)) return false;
      if (!effect.values?.resolvedAutomaticTarget && target.selection === 'PLAYER_CHOICE' && isEntryDefenseTargetProtected(state, card)) return false;
      if (!effect.values?.resolvedAutomaticTarget && effect.action !== 'FUSION' && (effect.action !== 'MOVE_TO_DECK' || !zones.every(zone => zone === 'GRAVEYARD')) && ['PLAYER_CHOICE', 'RANDOM', 'SAME_TARGET'].includes(target.selection ?? '') && getActiveCardKeywords(card).includes('IMMUNE')) return false;
      if ((card.isTrainingDummy) && (
        effect.action === 'SILENCE' ||
        effect.action === 'DESTROY' ||
        effect.action === 'RETIRE' ||
        effect.action === 'REMOVE_FROM_GAME'
      )) return false;
      if (target.cardType && card.cardType !== target.cardType) return false;
      if (target.filter?.isGenerated !== undefined && card.isGenerated !== target.filter.isGenerated) return false;
      if (target.filter?.minBaseCost !== undefined && (card.baseCost ?? card.currentCost) < target.filter.minBaseCost) return false;
      if (target.filter?.minCost !== undefined && card.currentCost < target.filter.minCost) return false;
      if (target.filter?.maxCost !== undefined && card.currentCost > target.filter.maxCost) return false;
      if (target.filter?.isToken !== undefined && card.isToken !== target.filter.isToken) return false;
      if (target.filter?.isChampionToken !== undefined && card.isChampionToken !== target.filter.isChampionToken) return false;
      if (target.filter?.excludeChampionRarity && (card.isDirectDeployedChampion || (state.cardPool?.find(definition => definition.id === card.definitionId) ?? state.minionACardPool?.find(definition => definition.id === card.definitionId))?.rarity === 'CHAMPION')) return false;
      if (target.filter?.excludeSource && card.instanceId === sourceCard.instanceId) return false;
      if (target.filter?.isVanilla && !isVanillaCard(card)) return false;
      if (target.filter?.keyword !== undefined && !getActiveCardKeywords(card).includes(target.filter.keyword)) return false;
      if (target.filter?.cost && !scriptCompare(card.currentCost, target.filter.cost.compare, target.filter.cost.value)) return false;
      if (target.filter?.attack && !scriptCompare(card.currentAttack, target.filter.attack.compare, target.filter.attack.value)) return false;
      if (target.filter?.health && !scriptCompare(card.currentHealth, target.filter.health.compare, target.filter.health.value)) return false;
       if (!matchesStateCardTagFilter(state, card, target.filter)) return false;
      return true;
    });
    const scopedCandidates = sortAndTakeTargetCards(eligibleCandidates, target);
    const randomCandidates = scopedCandidates;
    const contextTargetId = target.selection === 'FUSION_TARGET' ? triggerContext?.fusionTargetInstanceId : target.selection === 'LAST_ATTACKER' ? triggerContext?.attackerInstanceId : undefined;
    const selectedTargets = ['FUSION_TARGET', 'LAST_ATTACKER'].includes(target.selection ?? '')
      ? scopedCandidates.filter(card => card.instanceId === contextTargetId).slice(0, 1)
      : target.selection === 'SELF'
      ? scopedCandidates.filter((card) => card.instanceId === sourceCard.instanceId)
      : target.selection === 'PLAYER_CHOICE'
        ? scopedCandidates.filter((card) => chosenTargetInstanceIds?.includes(card.instanceId)).slice(0, Math.max(0, target.count))
        : target.selection === 'SAME_TARGET'
          ? scopedCandidates.filter((card) => chosenTargetInstanceIds?.includes(card.instanceId)).slice(0, Math.max(0, target.count))
        : target.selection === 'ADJACENT'
          ? scopedCandidates.filter((card) =>
            sourceCard.boardSlot !== null &&
            card.boardSlot !== null &&
            getAdjacentSlots(sourceCard.boardSlot).includes(card.boardSlot),
          ).slice(0, Math.max(0, target.count))
        : target.selection === 'TOP'
          ? scopedCandidates.slice(0, Math.max(0, target.count))
        : target.selection === 'ALL'
          ? scopedCandidates
          : shuffle(
              randomCandidates,
              randomForEffect(state, sourceCard, effect),
            ).slice(0, Math.max(0, target.count));
    // Defense prevents removal even when no player chose the target. Resolve
    // random choices first: a protected hit fizzles instead of rerolling.
    const targets = ['DESTROY', 'RETIRE', 'REMOVE_FROM_GAME', 'VANISH'].includes(effect.action)
      ? selectedTargets.filter(card => !isEntryDefenseTargetProtected(state, card))
      : selectedTargets;
    if (effect.action === 'GRANT_RANDOM_CARD_TEXT') {
      return grantRandomCardText(state, playerId, sourceCard, targets, effect);
    }
    if (effect.action === 'MODIFY_STAT' && (effect.values?.drainAttackFraction !== undefined || effect.values?.drainAttackAmount !== undefined)) {
      const fraction=Math.min(1,Math.max(0,effect.values.drainAttackFraction ?? 0));
      return targets.reduce((next,victim)=>{
        const live=sourceInState(next,victim.instanceId);
        if(!live)return next;
        const taken=effect.values?.drainAttackAmount !== undefined
          ? Math.max(0,Math.min(live.currentAttack,effect.values.drainAttackAmount))
          : Math.max(0,live.currentAttack-Math.floor(live.currentAttack*(1-fraction)));
        if(!taken)return next;
        const reduced=applyEffect(next,playerId,sourceCard,{type:'STRUCTURED',action:'MODIFY_STAT',target:{zone:'BOARD',owner:target.owner,selection:'PLAYER_CHOICE',count:1},values:{stat:'ATTACK',amount:-taken}},[live.instanceId],triggerContext);
        return applyEffect(reduced,playerId,sourceCard,{type:'STRUCTURED',action:'BUFF',target:{zone:'BOARD',owner:'SELF',selection:'SELF',count:1},values:{attack:taken,health:0}},undefined,triggerContext);
      },state);
    }
    if (effect.action === 'COPY_BEST_STATS') {
      const best = [...targets].sort((left, right) =>
        (right.currentAttack + right.currentHealth) - (left.currentAttack + left.currentHealth) ||
        left.instanceId.localeCompare(right.instanceId),
      )[0];
      if (!best && effect.values?.definitionRef) {
        const owner = state.players.find((player) => player.id === playerId);
        const slot = firstVacantBoardSlot(state, playerId);
        // The general name resolver accepts unique prefixes. A reference to
        // "좀비" must never resolve to "좀비 플래티넘구슬 마스터" itself.
        const zombieDefinition = resolveCardDefinition(state, undefined, effect.values.definitionRef, true);
        if (!owner || slot < 0 || !zombieDefinition || zombieDefinition.cardType !== 'WRESTLER') return state;
        const generated = generateCard(zombieDefinition, {
          instanceId: `${sourceCard.instanceId}:fallback:${state.events.length}`,
          playerId, source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
          reason: 'SUMMON', isGenerated: true,
          sourceDefinitionId: sourceCard.definitionId, creationEventIndex: state.events.length,
        });
        const attack = effect.values.attack ?? generated.card.currentAttack;
        const health = effect.values.health ?? generated.card.currentHealth;
        const summoned = enterField({ ...state,
          cardPool: state.cardPool?.some((candidate) => candidate.id === zombieDefinition.id)
            ? state.cardPool : [...(state.cardPool ?? []), zombieDefinition],
          events: [...state.events, generated.event] }, playerId,
          { ...generated.card, currentAttack: attack, currentHealth: health, maxHealth: health },
          slot as 0 | 1 | 2 | 3, { type: 'CARD', cardInstanceId: sourceCard.instanceId }, undefined, 'SUMMON');
        return applyEffect(summoned, playerId, sourceCard, {
          type: 'STRUCTURED', action: 'BUFF', target: { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 },
          values: { attack, health },
        }, undefined, triggerContext);
      }
      return best
        ? applyEffect(state, playerId, sourceCard, {
            type: 'STRUCTURED',
            action: 'BUFF',
            target: { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 },
            values: { attack: best.currentAttack, health: best.currentHealth },
          }, undefined, triggerContext)
        : state;
    }
    if (effect.action === 'FUSION') return targets.length === 1 ? commitFusion(state, playerId, sourceCard.instanceId, targets[0].instanceId, state.targetingState) : state;
    if (effect.action === 'VANISH') return targets.reduce((next, card) => vanishCard(next, card.instanceId), state);
    if (!targets.length) {
      return effect.action === 'DESTROY'
        ? withLastAggregatedStats(state, { attack: 0, health: 0 })
        : effect.action === 'ADD_AGGREGATED_ATTACK'
          ? clearLastAggregatedStats(state)
          : state;
    }
    const ids = new Set(targets.map((card) => card.instanceId));
    if (effect.action === 'HEAL' && zones.includes('BOARD')) {
      const healed=targets.reduce((next,card)=>healNewCardAware(next,targetOwner,effect.values?.healToFull?Math.max(0,card.maxHealth-card.currentHealth):amount,card.instanceId),state);
      const context=sourceContextFor(playerId,sourceCard,triggerContext);
      const changes=statChangeEvents(state,healed,sourceCard,context,effect.values?.duration);
      return resolveStatChangeListeners(state,{...healed,events:[...healed.events,...changes]},context);
    }
    if (effect.action === 'TRANSFORM_TARGET') {
      const targetDefinition = resolveCardDefinition(state, effect.values?.definition, effect.values?.definitionRef, true);
      if (!targetDefinition || targetDefinition.cardType === 'TECHNIQUE') return state;
      return targets.reduce((nextState, selected) => {
        const owner = nextState.players.find((player) => player.id === targetOwner);
        const current = owner?.board.find((card) => card?.instanceId === selected.instanceId);
        if (!current || current.isTrainingDummy) return nextState;
        const replacement = generateCard(targetDefinition, {
          instanceId: current.instanceId,
          playerId: targetOwner,
          source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
          reason: 'TRANSFORM_TARGET',
          sourceDefinitionId: current.definitionId,
          creationEventIndex: nextState.events.length,
        }).card;
        return {
          ...nextState,
          players: nextState.players.map((player) => player.id !== targetOwner ? player : {
            ...player,
            board: player.board.map((card) => card?.instanceId === current.instanceId ? {
              ...battlefieldCard(nextState,startCountdown(replacement, nextState.turn)),
              instanceId: current.instanceId,
              boardSlot: current.boardSlot,
              enteredThisTurn: current.enteredThisTurn,
              activeUsed: Boolean(current.activeUsed || current.activeUsedThisTurn),
              activeUsedThisTurn: current.activeUsedThisTurn,
              attacksUsedThisTurn: current.attacksUsedThisTurn,
              currentAttack: current.currentAttack,
              currentHealth: current.currentHealth,
              maxHealth: Math.max(replacement.maxHealth, current.currentHealth),
              isGenerated: current.isGenerated,
            } : card) as typeof player.board,
          }),
          events: [...nextState.events, {
            type: 'CARD_TRANSFORMED' as const,
            playerId: targetOwner,
            cardInstanceId: current.instanceId,
            source: { type: 'CARD' as const, cardInstanceId: sourceCard.instanceId },
            target: { type: 'CARD' as const, cardInstanceId: current.instanceId },
            reason: targetDefinition.id,
            tags: [`FROM:${current.definitionId}`],
          }],
        };
      }, state);
    }
    if (effect.action === 'REVEAL_CARD') {
      const events=targets.flatMap(card=>{
        const definition=state.cardPool?.find(definition=>definition.id===card.definitionId);
        return definition ? [{type:'CARD_REVEALED' as const,playerId:targetOwner,source:{type:'CARD' as const,cardInstanceId:sourceCard.instanceId},reason:'DECK_TOP_REVEAL',revealedCard:{definitionId:definition.id,name:definition.name,cost:card.currentCost,attack:card.currentAttack,health:card.currentHealth,rulesText:definition.rulesText,imageUrl:definition.imageUrl}}] : [];
      });
      return {...state,events:[...state.events,...events]};
    }
    if (effect.action === 'REVIVE') {
      const revivedState = targets.reduce((nextState, targetCard) => {
        const owner = nextState.players.find((player) => player.id === targetOwner);
        const current = owner?.graveyard.find((card) => card.instanceId === targetCard.instanceId);
        const slot = firstVacantBoardSlot(nextState, targetOwner);
        if (!owner || !current || slot < 0) return nextState;

        const revived: CardInstance = {
          ...resetCardForGraveyard(current),
          currentHealth: Math.max(1, current.baseHealth ?? current.maxHealth),
          maxHealth: Math.max(1, current.baseHealth ?? current.maxHealth),
          boardSlot: null,
          enteredThisTurn: false,
          attacksUsedThisTurn: 0,
          isStunned: false,
          activeUsedThisTurn: false,
        };
        const removedFromGraveyard: GameState = {
          ...nextState,
          players: nextState.players.map((player) => player.id !== targetOwner
            ? player
            : { ...player, graveyard: player.graveyard.filter((card) => card.instanceId !== current.instanceId) }),
        };
        return enterField(
          removedFromGraveyard,
          targetOwner,
          revived,
          slot as 0 | 1 | 2 | 3,
          { type: 'CARD', cardInstanceId: sourceCard.instanceId },
          undefined,
          'REVIVE',
        );
      }, state);
      const ownerAfterRevive = revivedState.players.find((player) => player.id === targetOwner);
      const revivedIds = targets
        .map((targetCard) => targetCard.instanceId)
        .filter((instanceId) =>
          ownerAfterRevive?.board.some((card) => card?.instanceId === instanceId) &&
          !ownerAfterRevive.graveyard.some((card) => card.instanceId === instanceId),
        );
      return setLastTargetIds(revivedState, revivedIds);
    }
    if (effect.action === 'MILL') {
      const removed = effect.values?.destroyInstead
        ? candidatePlayer.deck.filter((card) => ids.has(card.instanceId))
        : [];
      return {
        ...state,
        players: state.players.map((player) => player.id !== targetOwner ? player : {
          ...player,
          deck: player.deck.filter((card) => !ids.has(card.instanceId)),
           graveyard: effect.values?.destroyInstead ? player.graveyard
             : [...player.graveyard, ...player.deck.filter((card) => ids.has(card.instanceId)).flatMap(card=>battlefieldGraveyardCards(state,resetCardForGraveyard(card)))],
        }),
        events: [...state.events, ...removed.map((card) => ({
          type: 'CARD_REMOVED' as const, playerId: targetOwner, cardInstanceId: card.instanceId,
          source: { type: 'CARD' as const, cardInstanceId: sourceCard.instanceId },
          target: { type: 'CARD' as const, cardInstanceId: card.instanceId }, reason: 'DECK_DESTROY',
        }))],
      };
    }
    if (effect.action === 'MOVE_TO_HAND') {
      const moved = zones.includes('BOARD')
        ? candidatePlayer.board.filter((card): card is CardInstance => card !== null && ids.has(card.instanceId))
        : zones.includes('DECK')
          ? candidatePlayer.deck.filter((card) => ids.has(card.instanceId))
          : candidatePlayer.graveyard.filter((card) => ids.has(card.instanceId));
      if (!moved.length) return state;
      const temporaryCost = effect.values?.temporaryCost
        ? { currentCost: Math.max(effect.values.minimum ?? 0, (moved[0].baseCost ?? moved[0].currentCost) - (effect.values?.amount ?? 1)), temporaryCostUntilTurn: state.turn }
        : {};
      const returned: GameState = {
        ...state,
        players: state.players.map((player) => player.id !== targetOwner ? player : {
          ...player,
          board: zones.includes('BOARD')
            ? player.board.map((card) => card && ids.has(card.instanceId) ? null : card) as typeof player.board
            : player.board,
          deck: zones.includes('DECK') ? player.deck.filter((card) => !ids.has(card.instanceId)) : player.deck,
          graveyard: zones.includes('GRAVEYARD') ? player.graveyard.filter((card) => !ids.has(card.instanceId)) : player.graveyard,
          hand: player.hand,
        }),
      };
      return addCardsToHand(returned,targetOwner,moved.map(card=>({card:normalizeCardForZone({
        ...(zones.includes('BOARD') ? returnCardFromBoard : resetCardAfterLeavingBoard)(card,state.cardPool?.find(d=>d.id===card.definitionId)),...temporaryCost,
      },'HAND'), returnedFromBoard:zones.includes('BOARD'),notifyListeners:!zones.includes('DECK')})));
    }
    if (effect.action === 'MOVE_TO_DECK') {
      const moved = [
        ...(zones.includes('BOARD')
          ? candidatePlayer.board.flatMap((card) => card && ids.has(card.instanceId) ? [{ card, zone: 'BOARD' as const }] : [])
          : []),
        ...(zones.includes('HAND')
          ? candidatePlayer.hand.filter((card) => ids.has(card.instanceId)).map((card) => ({ card, zone: 'HAND' as const }))
          : []),
        ...(zones.includes('DECK')
          ? candidatePlayer.deck.filter((card) => ids.has(card.instanceId)).map((card) => ({ card, zone: 'DECK' as const }))
          : []),
        ...(zones.includes('GRAVEYARD')
          ? candidatePlayer.graveyard.filter((card) => ids.has(card.instanceId)).map((card) => ({ card, zone: 'GRAVEYARD' as const }))
          : []),
      ];
      if (!moved.length) return state;
      const normalized = moved.map(({ card, zone }) => normalizeCardForZone(
        zone === 'BOARD' ? returnCardFromBoard(card, state.cardPool?.find(definition => definition.id === card.definitionId)) : effect.values?.preserveStats ? card : resetCardAfterLeavingBoard(card, state.cardPool?.find(definition => definition.id === card.definitionId)),
        'DECK',
      ));
      const destinationOwner=effect.values?.destinationOwner === 'SELF' ? playerId : effect.values?.destinationOwner === 'ENEMY' ? state.players.find(p=>p.id!==playerId)!.id : targetOwner;
      let returned:GameState={...state,players:state.players.map(player=>{
        const origin=player.id===targetOwner,destination=player.id===destinationOwner;
        return {...player,
          board:origin&&zones.includes('BOARD')?player.board.map(card=>card&&ids.has(card.instanceId)?null:card) as typeof player.board:player.board,
          hand:origin&&zones.includes('HAND')?player.hand.filter(card=>!ids.has(card.instanceId)):player.hand,
          graveyard:origin&&zones.includes('GRAVEYARD')?player.graveyard.filter(card=>!ids.has(card.instanceId)):player.graveyard,
          deck:[...(destination&&effect.values?.deckPosition==='TOP'?normalized:[]),...(origin&&zones.includes('DECK')?player.deck.filter(card=>!ids.has(card.instanceId)):player.deck),...(destination&&effect.values?.deckPosition!=='TOP'?normalized:[])],
        };
      })};
      for (const entry of moved) {
        if (entry.zone !== 'BOARD') continue;
        const inDeck = returned.players.find(player => player.id === destinationOwner)?.deck.find(card => card.instanceId === entry.card.instanceId);
        if (inDeck) returned = resolveTriggeredAbilities(returned, destinationOwner, inDeck, 'SELF_RETURNED_TO_DECK');
      }
      if(!effect.values?.replacementLowerCostSummon)return returned;
      const selected=moved[0]!;
      if(selected.zone!=='BOARD'||selected.card.boardSlot===null)return returned;
      if(effect.values?.replacementFromDeck){
        const owner=returned.players.find(p=>p.id===playerId)!;
        const candidate=shuffle(owner.deck.filter(c=>c.instanceId!==selected.card.instanceId && c.cardType==='WRESTLER' && c.currentCost<selected.card.currentCost),randomForEffect(state,sourceCard,effect))[0];
        if(!candidate)return returned;
        const prepared={...returned,players:returned.players.map(p=>p.id===playerId?{...p,deck:p.deck.filter(c=>c.instanceId!==candidate.instanceId)}:p)};
        return enterField(prepared,playerId,candidate,selected.card.boardSlot,{type:'CARD',cardInstanceId:sourceCard.instanceId},undefined,'SUMMON');
      }
      const definitions=getRandomCardGenerationCandidates(state.cardPool??definitionsFromState(state),{randomScope:'STANDARD',cardType:'WRESTLER'}).filter(definition=>definition.cost<selected.card.currentCost);
      const definition=shuffle(definitions,randomForEffect(state,sourceCard,effect))[0];
      return definition ? applyEffect(returned,playerId,sourceCard,{type:'STRUCTURED',action:'SUMMON',values:{definitionRef:{id:definition.id},count:1,summonBoardSlot:selected.card.boardSlot}},undefined,triggerContext) : returned;

    }
    if (effect.action === 'STEAL') {
      const sourcePlayer = state.players.find((player) => player.id === targetOwner);
      const destinationPlayer = state.players.find((player) => player.id === playerId);
      if (!sourcePlayer || !destinationPlayer) return state;
       const stolen = cardsInZones(sourcePlayer, zones).filter((card) => ids.has(card.instanceId));
      if (!stolen.length) return state;
      const taken:GameState={
        ...state,
        players: state.players.map((player) => player.id === targetOwner
           ? {
             ...player,
             deck: zones.includes('DECK') ? player.deck.filter((card) => !ids.has(card.instanceId)) : player.deck,
             hand: zones.includes('HAND') ? player.hand.filter((card) => !ids.has(card.instanceId)) : player.hand,
             graveyard: zones.includes('GRAVEYARD') ? player.graveyard.filter((card) => !ids.has(card.instanceId)) : player.graveyard,
             board: zones.includes('BOARD')
               ? player.board.map((card) => card && ids.has(card.instanceId) ? null : card) as typeof player.board
               : player.board,
           }
          : player),
      };
      return addCardsToHand(taken,playerId,stolen.map(card=>({card:normalizeCardForZone((zones.includes('BOARD') ? returnCardFromBoard : resetCardAfterLeavingBoard)(card,state.cardPool?.find(d=>d.id===card.definitionId)),'HAND')})));
    }
    if (effect.action === 'RETIRE') {
      return targets.reduce((nextState, targetCard) => {
        const owner = nextState.players.find((player) => player.id === targetOwner);
        const current = owner?.board.find((card) => card?.instanceId === targetCard.instanceId) ?? (zones.includes('HAND')?owner?.hand.find(card=>card.instanceId===targetCard.instanceId):undefined);
        if (!owner || !current || current.isTrainingDummy) return nextState;
        const replaced=replaceRetirement(nextState,targetOwner,current,sourceContextFor(playerId,sourceCard,triggerContext,nextState.events.length),sourceCard.instanceId);
        if(replaced!==nextState)return effect.values?.captureStats ? withLastAggregatedStats(replaced,{attack:current.currentAttack,health:Math.max(0,current.currentHealth)}) : replaced;
        const attribution = sourceContextFor(
          playerId,
          sourceCard,
          triggerContext,
          nextState.events.length,
        );
        const retiredState: GameState = {
          ...nextState,
          players: nextState.players.map((player) => player.id !== targetOwner ? player : {
            ...player,
            board: player.board.map((card) => card?.instanceId === current.instanceId ? null : card) as typeof player.board,
            hand:player.hand.filter(card=>card.instanceId!==current.instanceId),
             graveyard: [...player.graveyard, ...battlefieldGraveyardCards(nextState,resetCardForGraveyard(current))],
          }),
          events: [...nextState.events, {
            type: 'CARD_RETIRED' as const, cardDefinitionId: current.definitionId, playerId: targetOwner, cardInstanceId: current.instanceId, cardType: current.cardType ?? 'WRESTLER',
            boardSlot: current.boardSlot??undefined, source: { type: 'CARD' as const, cardInstanceId: sourceCard.instanceId },
            target: { type: 'CARD' as const, cardInstanceId: current.instanceId }, reason: 'RETIRE' as const,
            targetSnapshot: {
              playerId: targetOwner,
              cardInstanceId: current.instanceId,
              cardType: current.cardType ?? 'WRESTLER',
              boardSlot: current.boardSlot!,
              currentAttack: current.currentAttack,
              currentHealth: current.currentHealth,
            },
             sourceContext: attribution,
          }],
        };
        const withSnapshot = effect.values?.captureStats
          ? withLastAggregatedStats(retiredState, {
            attack: current.currentAttack,
            health: current.currentHealth,
          })
          : retiredState;
        const rewardedState = queueWantedReward(withSnapshot, current, targetOwner, playerId);
        const selfRetired = resolveTriggeredAbilities(rewardedState, targetOwner, current, 'SELF_RETIRE', {
          leaveReason: 'RETIRE',
          sourceContext: attribution,
        });
        const legacyLeave = resolveTriggeredAbilities(
          selfRetired !== rewardedState && selfRetired.targetingState?.active
            ? resolvePendingEffects(selfRetired)
            : selfRetired,
          targetOwner,
          current,
          'LEAVE_FIELD',
          {
            leaveReason: 'RETIRE',
            sourceContext: attribution,
          },
        );
        const retiredListenersState = resolveCardRetiredListeners(
          legacyLeave,
          targetOwner,
          current,
          attribution,
        );
        return effect.values?.captureStats
          ? withLastAggregatedStats(retiredListenersState, {
            attack: current.currentAttack,
            health: Math.max(0, current.currentHealth),
          })
          : retiredListenersState;
      }, state);
    }
    if (effect.action === 'DESTROY') {
      const aggregatedStats = targets.reduce(
        (stats, target) => ({
          attack: stats.attack + target.currentAttack,
          health: stats.health + target.currentHealth,
        }),
        { attack: 0, health: 0 },
      );
      const destroyedState = targets.reduce((nextState, target) => {
        const attribution = sourceContextFor(
          playerId,
          sourceCard,
          triggerContext,
          nextState.events.length,
        );
        const handCard = zones.includes('HAND') && nextState.players.find(player => player.id === targetOwner)?.hand.find(card => card.instanceId === target.instanceId);
        if (handCard) {
          const removed: GameState = {...nextState,
            players:nextState.players.map(player => player.id !== targetOwner ? player : {...player,hand:player.hand.filter(card => card.instanceId !== target.instanceId)}),
            events:[...nextState.events,{type:'CARD_DESTROYED',cardDefinitionId:target.definitionId,playerId:targetOwner,cardInstanceId:target.instanceId,cardType:target.cardType,source:{type:'CARD',cardInstanceId:sourceCard.instanceId},target:{type:'CARD',cardInstanceId:target.instanceId},reason:'HAND_DESTROY',sourceContext:attribution}],
          };
          return resolveCardDestroyedListeners(queueWantedReward(removed,handCard,targetOwner,playerId),targetOwner,handCard);
        }
        const deckCard=zones.includes('DECK') && nextState.players.find(player=>player.id===targetOwner)?.deck.find(card=>card.instanceId===target.instanceId);
        if(deckCard){
          const removed:GameState={...nextState,players:nextState.players.map(player=>player.id!==targetOwner?player:{...player,deck:player.deck.filter(card=>card.instanceId!==target.instanceId)}),events:[...nextState.events,{type:'CARD_DESTROYED',cardDefinitionId:target.definitionId,playerId:targetOwner,cardInstanceId:target.instanceId,cardType:target.cardType,source:{type:'CARD',cardInstanceId:sourceCard.instanceId},target:{type:'CARD',cardInstanceId:target.instanceId},reason:'DECK_DESTROY',sourceContext:attribution}]};
          return resolveCardDestroyedListeners(removed,targetOwner,target);
        }
        const graveyardCard = zones.includes('GRAVEYARD') && nextState.players.find(p => p.id === targetOwner)?.graveyard.find(c => c.instanceId === target.instanceId);
        if (graveyardCard) {
          const removed: GameState = { ...nextState,
            players: nextState.players.map(p => p.id !== targetOwner ? p : { ...p, graveyard: p.graveyard.filter(c => c.instanceId !== target.instanceId) }),
            events: [...nextState.events, { type: 'CARD_DESTROYED', playerId: targetOwner, cardInstanceId: target.instanceId,
              cardType: target.cardType, source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
              target: { type: 'CARD', cardInstanceId: target.instanceId }, reason: 'GRAVEYARD_DESTROY', sourceContext: attribution }],
          };
          return resolveCardDestroyedListeners(removed, targetOwner, target);
        }
        const result = destroyCard(nextState, targetOwner, target.instanceId, {
          sourcePlayerId: playerId,
          sourceInstanceId: sourceCard.instanceId,
          sourceContext: attribution,
        });
        return result.success
          ? resolveCardDestroyedListeners(
              result.state,
              targetOwner,
              target,
            )
          : nextState;
      }, state);
      return withLastAggregatedStats(destroyedState, aggregatedStats);
    }
    if (effect.action === 'REMOVE_FROM_GAME') {
      return targets.reduce((nextState, target) => {
        const owner = nextState.players.find((player) => player.id === targetOwner);
        const current = owner?.board.find((card) => card?.instanceId === target.instanceId)
          ?? owner?.hand.find((card) => card.instanceId === target.instanceId);
        if (!owner || !current) return nextState;
        return {
          ...nextState,
          players: nextState.players.map((player) => player.id !== targetOwner ? player : {
            ...player,
            board: player.board.map((card) => card?.instanceId === current.instanceId ? null : card) as typeof player.board,
            // 손패에서 스스로 발동하고 사라지는 카드도 같은 방식으로 게임에서 제거한다.
            hand: player.hand.filter((card) => card.instanceId !== current.instanceId),
            removedFromGame: [...player.removedFromGame, { ...current, boardSlot: null }],
          }),
          events: [...nextState.events, {
            type: 'CARD_REMOVED', playerId: targetOwner, cardInstanceId: current.instanceId,
            source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
            target: { type: 'CARD', cardInstanceId: current.instanceId }, reason: 'REMOVE_FROM_GAME',
          }],
        };
      }, state);
    }
    if (effect.action === 'CAPTURE') {
      return targets.reduce((nextState, target) => {
        const owner = nextState.players.find((player) => player.id === targetOwner);
        const current = owner?.board.find((card) => card?.instanceId === target.instanceId);
        if (!owner || !current) return nextState;
        const snapshot = {
          definitionId: current.definitionId, cardType: current.cardType,
          armor: current.armor, playCondition: current.playCondition, countdownTurns: current.countdownTurns,
          currentCost: current.baseCost ?? current.currentCost,
          currentAttack: current.baseAttack ?? current.currentAttack,
          currentHealth: current.baseHealth ?? current.maxHealth,
          maxHealth: current.baseHealth ?? current.maxHealth,
          isGenerated: current.isGenerated, isToken: current.isToken, isChampionToken: current.isChampionToken,
           keywords: [...current.keywords], abilities: [...current.abilities], tags: current.tags ? [...current.tags] : [],
           grantedText: current.grantedText ? structuredClone(current.grantedText) : undefined,
        };
        return {
          ...nextState,
          players: nextState.players.map((player) => {
            if (player.id === targetOwner) return { ...player, board: player.board.map((card) => card?.instanceId === current.instanceId ? null : card) as typeof player.board };
            if (player.id === playerId) return { ...player, board: player.board.map((card) => card?.instanceId === sourceCard.instanceId ? { ...card, capturedCards: [...(card.capturedCards ?? []), { definitionId: current.definitionId, baseSnapshot: snapshot }] } : card) as typeof player.board };
            return player;
          }),
        };
      }, state);
    }
    if (effect.action === 'DAMAGE') {
      // 2026-11-26 대표 결정 C2: 여러 대상이면 ① 모두 먼저 맞고 ② 왼쪽부터 반응·쓰러짐 처리.
      // 대상이 1명이면 예전과 똑같이 동작한다.
      type DamageHit = { state: GameState; finish?: (now: GameState) => GameState };
      const hitOne = (nextState: GameState, target: (typeof targets)[number]): DamageHit => {
        const owner = nextState.players.find((player) => player.id === targetOwner);
        const current = owner?.board.find((card) => card?.instanceId === target.instanceId);
        if (!owner || !current) return { state: nextState };
        const beforeDamage = resolveTriggeredAbilities(nextState, targetOwner, current, 'BEFORE_DAMAGE');
        let preparedState = beforeDamage !== nextState && beforeDamage.targetingState?.active
          ? resolvePendingEffects(beforeDamage)
          : beforeDamage;
        const preparedCurrent = preparedState.players
          .find((player) => player.id === targetOwner)
          ?.board.find((card) => card?.instanceId === target.instanceId);
        // BEFORE_DAMAGE may remove the target (for example a temporary HP buff expires).
        // Never reuse the departed snapshot or retire the same instance a second time.
        if (!preparedCurrent) return { state: preparedState };
        const damageAttribution = sourceContextFor(
          playerId,
          sourceCard,
          triggerContext,
          preparedState.events.length,
        );
        const attribution: EventAttribution = effect.values?.destroyOnLethal
          ? {...damageAttribution, retireAsDestroyTargetId: current.instanceId} : damageAttribution;
        const pinfallEligible = effectCanPinfall(sourceCard, attribution);
        const preventedDamage = (preparedState.preventedDamageTargetIds?.includes(current.instanceId) ?? false) || (hasEntryDefense(preparedCurrent, preparedState.turn));
        const clearDamageMarker = (stateWithMarker: GameState): GameState => ({
          ...stateWithMarker,
          preventedDamageTargetIds: stateWithMarker.preventedDamageTargetIds?.filter((id) => id !== current.instanceId),
        });
        if (preventedDamage) {
          return { state: resolveRegisteredRuleListeners({
            ...clearDamageMarker(preparedState),
            events: [
              ...preparedState.events,
              { type: 'DAMAGE_DEALT', playerId, cardInstanceId: sourceCard.instanceId, source: { type: 'CARD', cardInstanceId: sourceCard.instanceId }, target: { type: 'CARD', cardInstanceId: current.instanceId }, reason: 'CARD_EFFECT', amount: 0, tags: ['BLOCKED'], sourceContext: attribution },
            ],
          }, 'DAMAGE_TAKEN', targetOwner, current.instanceId, current.cardType) };
        }
        // Legacy snapshots may carry dodgeAvailable=true with a missing or
        // zero-initialized charge count. The boolean remains authoritative for
        // that compatibility case; newly created cards keep both fields aligned.
        const dodgeCharges = Math.max(
          preparedCurrent.dodgeCharges ?? 0,
          preparedCurrent.dodgeAvailable ? 1 : 0,
        );
        const dodged = damageAmount > 0 && dodgeCharges > 0 && hasKeyword(preparedCurrent, 'DODGE');
        if (dodged) {
          return { state: resolveRegisteredRuleListeners({
            ...clearDamageMarker(preparedState),
            players: preparedState.players.map((player) => player.id === targetOwner
              ? { ...player, board: player.board.map((card) => card?.instanceId === current.instanceId ? { ...card, dodgeAvailable: dodgeCharges > 1, dodgeCharges: dodgeCharges - 1 } : card) as typeof player.board }
              : player),
            events: [...preparedState.events, { type: 'DAMAGE_DEALT', playerId, cardInstanceId: sourceCard.instanceId, source: { type: 'CARD', cardInstanceId: sourceCard.instanceId }, target: { type: 'CARD', cardInstanceId: current.instanceId }, reason: 'CARD_EFFECT', amount: 0, tags: ['DODGE'], sourceContext: attribution }],
          }, 'DAMAGE_TAKEN', targetOwner, current.instanceId, current.cardType) };
        }
        let effectiveDamage = keywordDamage(preparedCurrent, Math.max(0, damageAmount + (damageAmount > 0 ? madokawaIncomingBonus(preparedState, targetOwner, preparedCurrent) : 0) - silenceDamageReduction(preparedCurrent, sourceCard)), preparedState.turn, 'EFFECT', preparedState);
        const health = preparedCurrent.isTrainingDummy ? 1 : preparedCurrent.currentHealth - effectiveDamage;
        if (health > 0) {
          const damagedState: GameState = {
            ...clearDamageMarker(preparedState),
            players: preparedState.players.map((player) => player.id === targetOwner
              ? { ...player, board: player.board.map((card) => card?.instanceId === current.instanceId ? { ...card, currentHealth: health } : card) as typeof player.board }
              : player),
            events: [...preparedState.events, { type: 'DAMAGE_DEALT', playerId, cardInstanceId: sourceCard.instanceId, source: { type: 'CARD', cardInstanceId: sourceCard.instanceId }, target: { type: 'CARD', cardInstanceId: current.instanceId }, reason: 'CARD_EFFECT', amount: effectiveDamage, before:preparedCurrent.currentHealth,after:health, pinfallEligible, ...(effect.values?.spillExcessToEnemyChampion ? {excessDamage: Math.max(0,effectiveDamage-Math.max(0,preparedCurrent.currentHealth))} : {}), sourceContext: attribution }],
          };
          return { state: damagedState, finish: (now: GameState) => {
          const damagedCard = now.players.find((player) => player.id === targetOwner)?.board
            .find((card) => card?.instanceId === current.instanceId);
          // 앞선 대상의 반응으로 이미 필드를 떠났으면 반응할 주인이 없다
          if (!damagedCard) return now;
          const selfDamaged = resolveTriggeredAbilities(
            now,
            targetOwner,
            damagedCard,
            'SELF_DAMAGED',
            { healthBefore: preparedCurrent.currentHealth, healthAfter: health, sourceContext: attribution },
          );
          const withDamageListeners = resolveRegisteredRuleListeners(
            selfDamaged !== now && selfDamaged.targetingState?.active
              ? resolvePendingEffects(selfDamaged)
              : selfDamaged,
            'DAMAGE_TAKEN',
            targetOwner,
            current.instanceId,
            current.cardType,
          );
          const conditional = effect.values?.conditionalBuff;
          return conditional && health === conditional.healthEquals
            ? applyEffect(withDamageListeners, playerId, sourceCard, {
              type: 'STRUCTURED',
              action: 'BUFF',
              target: { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 },
              values: { attack: conditional.attack, health: conditional.health },
            }, undefined, triggerContext)
            : withDamageListeners;
          } };
        }
        const lethalDamagedState: GameState = {
          ...clearDamageMarker(preparedState),
          players: preparedState.players.map((player) => player.id === targetOwner
            ? { ...player, board: player.board.map((card) => card?.instanceId === current.instanceId ? { ...card, currentHealth: health } : card) as typeof player.board }
            : player),
          // Make damage causality available before SELF_DAMAGED can summon and settle deaths.
          events: [...preparedState.events, { type: 'DAMAGE_DEALT', playerId, cardInstanceId: sourceCard.instanceId,
            source: { type: 'CARD', cardInstanceId: sourceCard.instanceId }, target: { type: 'CARD', cardInstanceId: current.instanceId },
            reason: 'CARD_EFFECT', amount: effectiveDamage, before:preparedCurrent.currentHealth,after:health, pinfallEligible, ...(effect.values?.spillExcessToEnemyChampion ? {excessDamage: Math.max(0,effectiveDamage-Math.max(0,preparedCurrent.currentHealth))} : {}), sourceContext: attribution }],
        };
        return { state: lethalDamagedState, finish: (now: GameState) => {
        now = resolveDyingCombatPinfalls(now);
        // 앞선 대상의 반응으로 회복되어 살아났으면 쓰러뜨리지 않는다
        const stillHere = now.players.find((player) => player.id === targetOwner)?.board.find((card) => card?.instanceId === current.instanceId);
        if (!stillHere || stillHere.currentHealth > 0) {
          return resolveRegisteredRuleListeners(clearDamageMarker(now), 'DAMAGE_TAKEN', targetOwner, current.instanceId, current.cardType, preparedState.events.length);
        }
        const selfDamaged = resolveTriggeredAbilities(
          now,
          targetOwner,
          { ...preparedCurrent, currentHealth: health },
          'SELF_DAMAGED',
          { healthBefore: preparedCurrent.currentHealth, healthAfter: health, sourceContext: attribution },
        );
        const afterSelfDamaged = selfDamaged !== now && selfDamaged.targetingState?.active
          ? resolvePendingEffects(selfDamaged)
          : selfDamaged;
        const liveCurrent = afterSelfDamaged.players.find((player) => player.id === targetOwner)?.board
          .find((card) => card?.instanceId === current.instanceId);
        // Damage-trigger resolution may already settle lethal health and its leave effects.
        if (!liveCurrent) {
          return resolveRegisteredRuleListeners(
            clearDamageMarker(afterSelfDamaged), 'DAMAGE_TAKEN', targetOwner,
            current.instanceId, current.cardType, preparedState.events.length,
          );
        }
        const beforeRetire = resolveTriggeredAbilities(afterSelfDamaged, targetOwner, liveCurrent, 'BEFORE_RETIRE', {sourceContext: attribution,causalSourceInstanceId:sourceCard.instanceId});
        const protectedState = beforeRetire !== afterSelfDamaged && beforeRetire.targetingState?.active
          ? resolvePendingEffects(beforeRetire)
          : beforeRetire;
        if (!protectedState.players.find(p => p.id === targetOwner)?.board.some(card => card?.instanceId === current.instanceId)) {
          return resolveRegisteredRuleListeners(
            clearDamageMarker(protectedState), 'DAMAGE_TAKEN', targetOwner,
            current.instanceId, current.cardType, preparedState.events.length,
          );
        }
        if (protectedState.preventedRetireTargetIds?.includes(current.instanceId)) {
          return resolveRegisteredRuleListeners({
            ...protectedState,
            preventedRetireTargetIds: protectedState.preventedRetireTargetIds.filter((id) => id !== current.instanceId),
            events: protectedState.events.map((event, index) => index === preparedState.events.length ? { ...event, amount: 0, tags: ['BLOCKED'] } : event),
          }, 'DAMAGE_TAKEN', targetOwner, current.instanceId, current.cardType);
        }
         const retired: CardInstance = resetCardForGraveyard({
           ...preparedCurrent,
           currentHealth: health,
           boardSlot: null,
         });
        const retiredState: GameState = {
          ...clearDamageMarker(protectedState),
          players: protectedState.players.map((player) => player.id === targetOwner
             ? { ...player, board: player.board.map((card) => card?.instanceId === current.instanceId ? null : card) as typeof player.board, graveyard: [...player.graveyard, ...battlefieldGraveyardCards(protectedState,retired)] }
            : player),
          events: [...protectedState.events,
            { type: 'CARD_RETIRED', cardDefinitionId: current.definitionId, playerId: targetOwner, cardInstanceId: current.instanceId, cardType: current.cardType ?? 'WRESTLER', boardSlot: current.boardSlot!, source: { type: 'CARD', cardInstanceId: sourceCard.instanceId }, target: { type: 'CARD', cardInstanceId: current.instanceId }, targetSnapshot: { playerId: targetOwner, cardInstanceId: current.instanceId, cardType: current.cardType ?? 'WRESTLER', boardSlot: current.boardSlot!, currentAttack: current.currentAttack, currentHealth: current.currentHealth }, reason: 'RETIRE', exactZero:health===0&&effectiveDamage>0&&pinfallEligible&&(!protectedState.activePlayerId||playerId===protectedState.activePlayerId), sourceContext: attribution },
          ],
        };
        const removedWanted = protectedState.players.find(player => player.id === targetOwner)?.board.find(card => card?.instanceId === current.instanceId);
        const rewardedState = removedWanted ? queueWantedReward(retiredState, removedWanted, targetOwner, playerId) : retiredState;
        const retiredWithAggregate = withLastAggregatedStats(rewardedState, {
          attack: current.currentAttack,
          health: Math.max(0, current.currentHealth),
        });
        const exactZeroState = retiredWithAggregate;
        const selfRetired = resolveTriggeredAbilities(exactZeroState, targetOwner, current, 'SELF_RETIRE', {
          leaveReason: 'RETIRE',
          sourceContext: attribution,
        });
        const legacyLeave = selfRetired !== exactZeroState && selfRetired.targetingState?.active
          ? resolvePendingEffects(selfRetired)
          : selfRetired;
        const retiredListenersState = resolveCardRetiredListeners(
          resolveTriggeredAbilities(legacyLeave, targetOwner, current, 'LEAVE_FIELD', {
            leaveReason: 'RETIRE',
            sourceContext: attribution,
          }),
          targetOwner,
          current,
          attribution,
        );
        const resumed = withLastAggregatedStats(retiredListenersState, {
          attack: current.currentAttack,
          health: Math.max(0, current.currentHealth),
        });
        // Lethal damage is still damage: retirement must not skip global observers.
        // Pin the original event, since leave effects may deal additional damage.
        const observed = resolveRegisteredRuleListeners(
          resumed, 'DAMAGE_TAKEN', targetOwner,
          current.instanceId, current.cardType, preparedState.events.length,
        );
        const continuation = observed.targetingState;
        return continuation ? resolvePendingEffects({ ...observed, targetingState: continuation }) : observed;
        } };
      };
      let damaged = state;
      const finishes: Array<(now: GameState) => GameState> = [];
      for (const target of targets) {
        const hit = hitOne(damaged, target);
        damaged = hit.state;
        if (hit.finish) finishes.push(hit.finish);
      }
      for (const finish of finishes) damaged = finish(damaged);
      return damaged;
    }
    if (effect.action === 'SILENCE') {
      return [...ids].reduce((nextState, id) => silenceCard(nextState, id,zones), state);
    }
    if (effect.action === 'ADD_AGGREGATED_ATTACK') {
      const aggregate = state.lastAggregatedStats ?? state.targetingState?.lastAggregatedStats ?? lastRetiredSnapshot(state);
      if (!aggregate) return clearLastAggregatedStats(state);
      const withoutAggregate = clearLastAggregatedStats(state);
      const aggregateTargets = ids.size ? ids : new Set([sourceCard.instanceId]);
      return {
        ...withoutAggregate,
        players: withoutAggregate.players.map((player) => player.id !== targetOwner
          ? player
          : {
              ...player,
              board: player.board.map((card) => card && aggregateTargets.has(card.instanceId)
                ? { ...card, currentAttack: card.currentAttack + aggregate.attack }
                : card) as typeof player.board,
            }),
      };
    }
    const updatedState: GameState = {
      ...state,
      players: state.players.map((player) => {
            const update = (card: CardInstance, zone: 'HAND' | 'DECK' | 'BOARD' | 'GRAVEYARD'): CardInstance => {
          if (!ids.has(card.instanceId)) return card;
          if (zone === 'GRAVEYARD' && ['BUFF', 'MODIFY_STAT', 'MODIFY_MAX_HEALTH', 'SET_STAT', 'SET_STATS', 'SWAP_STATS', 'HEAL', 'REDUCE_COST', 'INCREASE_COST', 'WEAKEN_TO_STUN_SILENCE'].includes(effect.action)) return card;
              const finish = (next: CardInstance, duration = effect.values?.duration) =>
                recordStatChanges(
                  card,
                  normalizeCardForZone(
                    withTemporaryStatDeltas(card, { ...next, currentAttack: Math.max(0, next.currentAttack) }, state.turn, duration),
                    zone,
                  ),
                  state,
                  sourceCard,
                  triggerContext,
                  duration,
                );
           if (effect.action === 'SILENCE') return card; // resolved centrally below
             if (effect.action === 'ADD_KEYWORD' && effect.values?.keyword) {
               const keyword = effect.values.keyword;
               if(getActiveCardAbilities(card).some(ability=>'forbiddenKeywords' in ability && ability.forbiddenKeywords?.includes(keyword)))return card;
               const active = getActiveCardKeywords(card).includes(keyword);
               const duration = effect.values.duration;
               const grants = card.temporaryKeywordGrants ?? [];
               const existing = grants.find(grant => grant.keyword === keyword);
               const temporary = duration && duration !== 'PERMANENT';
               const untilTurn = state.turn + (duration === 'THIS_TURN' ? 0 : 1);
               // A temporary regrant extends expiry; a permanent regrant clears it.
               // Printed/permanent keywords never acquire an expiry from a temporary grant.
               const temporaryKeywordGrants = grants.filter(grant => grant.keyword !== keyword);
               if (temporary && (!active || existing)) temporaryKeywordGrants.push({ keyword, untilTurn: Math.max(untilTurn, existing?.untilTurn ?? untilTurn) });
               const updated = { ...card, temporaryKeywordGrants,
                 keywords: active ? card.keywords : [...card.keywords, keyword],
                 dodgeAvailable: keyword === 'DODGE' ? true : card.dodgeAvailable,
                 dodgeCharges: keyword === 'DODGE' ? Math.max(0, card.dodgeCharges ?? (card.dodgeAvailable ? 1 : 0)) + 1 : card.dodgeCharges };
               return keyword === 'COUNTDOWN' && !active ? startCountdown(updated, state.turn) : updated;
             }
            if (effect.action === 'REMOVE_KEYWORD' && effect.values?.keyword === 'COUNTDOWN') return clearCountdown({...card,keywords:card.keywords.filter(k=>k!=='COUNTDOWN'),grantedText:card.grantedText ? {...card.grantedText,keywords:card.grantedText.keywords.filter(k=>k!=='COUNTDOWN')} : undefined});
            if (effect.action === 'REMOVE_KEYWORD' && effect.values?.keyword) return { ...card, temporaryKeywordGrants: card.temporaryKeywordGrants?.filter(g => g.keyword !== effect.values?.keyword), grantedText: card.grantedText ? { ...card.grantedText, keywords: card.grantedText.keywords.filter(k => k !== effect.values?.keyword) } : undefined, keywords: card.keywords.filter((keyword) => keyword !== effect.values?.keyword), dodgeAvailable: effect.values.keyword === 'DODGE' ? false : card.dodgeAvailable, dodgeCharges: effect.values.keyword === 'DODGE' ? 0 : card.dodgeCharges };
           if (effect.action === 'STUN') return { ...card, isStunned: true };
             if (effect.action === 'REDUCE_COST') return finish({ ...card, currentCost: Math.max(effect.values?.minimum ?? 0, card.currentCost - amount) });
            if (effect.action === 'INCREASE_COST') return finish({ ...card, currentCost: card.currentCost + amount });
             if (effect.action === 'MODIFY_STAT' && effect.values?.stat) {
               const signedAmount = effect.values.amount ?? 0;
               if (effect.values.stat === 'COST') {
                 return finish({ ...card, currentCost: Math.max(effect.values.minimum ?? 0, card.currentCost + signedAmount) });
               }
               if (effect.values.stat === 'ATTACK') {
                 return finish({ ...card, currentAttack: card.currentAttack + signedAmount });
               }
               return finish({
                 ...card,
                 currentHealth: card.currentHealth + signedAmount,
                 maxHealth: Math.max(1, card.maxHealth + signedAmount),
               });
             }
             if (effect.action === 'MODIFY_MAX_HEALTH') {
               const signedAmount = effect.values?.amount ?? 0;
               return finish({
                 ...card,
                 maxHealth: Math.max(1, card.maxHealth + signedAmount),
               });
             }
             if (effect.action === 'SET_STAT' && effect.values?.stat && effect.values.amount !== undefined) {
               if (effect.values.stat === 'COST') return finish({ ...card, currentCost: Math.max(0, effect.values.amount) });
               if (effect.values.stat === 'ATTACK') return finish({ ...card, currentAttack: effect.values.amount });
               if (effect.values.maxHealth !== undefined) return finish({ ...card, currentHealth: effect.values.amount, maxHealth: Math.max(1, effect.values.maxHealth) });
               if (effect.values.currentHealthOnly) return finish({ ...card, currentHealth: Math.min(card.maxHealth, effect.values.amount) });
               return finish({
                 ...card,
                 currentHealth: effect.values.amount,
                 maxHealth: Math.max(1, effect.values.amount),
               });
             }
            if (effect.action === 'HEAL') return finish({ ...card, currentHealth: Math.min(card.maxHealth, card.currentHealth + amount) });
            if (effect.action === 'DISABLE_ABILITY') return { ...card, isAbilityDisabled: true };
            if (effect.action === 'WEAKEN_TO_STUN_SILENCE') {
              const attack = Math.max(0, card.currentAttack - amount);
              // 침묵 표시만 켜면 키워드·회피 등이 남아 '침묵됐는데 효과가 발동'하는 문제가 있었다 → 아래에서 진짜 침묵을 건다 (2026-12-09)
              return finish(attack === 0 ? { ...card, currentAttack: attack, isStunned: effect.values?.silenceOnly ? card.isStunned : true } : { ...card, currentAttack: attack });
            }
             if (effect.action === 'BUFF') {
               if (effect.values?.healthUntilOwnerTurnStart && card.temporaryStatModifiers?.some(modifier=>modifier.untilOwnerTurnStart)) return card;
               const legacyDynamic = dynamicValue(
                 state,
                 playerId,
                 effect.values?.amountReference,
                 triggerContext,
               );
               const attackDynamic = effect.values?.attackReference === undefined
                 ? 0
                 : dynamicValue(state, playerId, effect.values.attackReference, triggerContext, sourceCard);
               const healthDynamic = effect.values?.healthReference === undefined
                 ? 0
                 : dynamicValue(state, playerId, effect.values.healthReference, triggerContext, sourceCard);
               const referenceDivisor = Number.isSafeInteger(effect.values?.referenceDivisor) && (effect.values?.referenceDivisor ?? 0) > 0
                 ? effect.values!.referenceDivisor! : 1;
               const attackMultiplier = effect.values?.attackMultiplier ?? 1;
               const healthMultiplier = effect.values?.healthMultiplier ?? 1;
               const attackDelta = effect.values?.attack ??
                 (effect.values?.attackReference !== undefined
                   ? Math.floor(attackDynamic / referenceDivisor)
                   : effect.values?.amountReference !== undefined ? Math.floor(legacyDynamic / referenceDivisor) : 0);
               const healthDelta = effect.values?.health ??
                 (effect.values?.healthReference !== undefined
                   ? Math.floor(healthDynamic / referenceDivisor)
                   : effect.values?.amountReference !== undefined ? Math.floor(legacyDynamic / referenceDivisor) : 0);
               const armorGain = effect.values?.armorGain ?? 0;
               const gainedArmor = (getActiveCardKeywords(card).includes('ARMOR') ? card.grantedText?.armor ?? card.armor ?? 0 : 0) + armorGain;
               const armorUpdate = armorGain ? {armor:gainedArmor,keywords:[...new Set([...card.keywords,'ARMOR' as const])],
                 ...(card.grantedText ? {grantedText:{...card.grantedText,armor:gainedArmor,keywords:[...new Set([...card.grantedText.keywords,'ARMOR' as const])]}} : {})} : {};
               return finish({
                 ...card,
                 ...armorUpdate,
                 ...(effect.values?.additionalWrestlerAttack ? {extraWrestlerAttacksThisTurn:(card.extraWrestlerAttacksThisTurn??0)+effect.values.additionalWrestlerAttack} : {}),
                 ...(effect.values?.healthUntilOwnerTurnStart ? {temporaryStatModifiers:[...(card.temporaryStatModifiers??[]),{stat:'health' as const,amount:healthDelta,untilTurn:-1,untilOwnerTurnStart:true}]} : {}),
                 ...(hasNewCardRule(sourceCard, '마개조') ? { grantedTags: [...new Set([...(card.grantedTags ?? []), '실험체'])] } : {}),
                 ...(effect.values?.ignoreTauntToChampion === true ? {ignoreTauntToChampion:true} : {}),
                 currentAttack: card.currentAttack * attackMultiplier + attackDelta +
                   (effect.values?.referenceStat === 'CURRENT_ATTACK' ? referenceAmount : 0),
                 maxHealth: Math.max(effect.values?.healthMinimum ?? -Infinity, card.maxHealth * healthMultiplier + healthDelta +
                   (effect.values?.referenceStat === 'CURRENT_HEALTH' ? referenceAmount : 0)),
                 currentHealth: Math.max(effect.values?.healthMinimum ?? -Infinity, card.currentHealth * healthMultiplier + healthDelta +
                   (effect.values?.referenceStat === 'CURRENT_HEALTH' ? referenceAmount : 0)),
               }, effect.values?.duration);
             }
           if (effect.action === 'SET_STATS') {
              return finish({
               ...card,
               ...(effect.values?.attack !== undefined ? { currentAttack: effect.values.attack } : {}),
               ...(effect.values?.health !== undefined ? {
                 currentHealth: effect.values.health,
                 maxHealth: Math.max(card.maxHealth, effect.values.health),
               } : {}),
               }, effect.values?.duration);
           }
           if (effect.action === 'SWAP_STATS') {
              return finish({
               ...card,
               currentAttack: card.currentHealth,
               currentHealth: card.currentAttack,
               maxHealth: Math.max(card.maxHealth, card.currentAttack, 1),
              });
           }
          return card;
        };
        if (player.id !== targetOwner) return player;
          const updatedDeck = zones.includes('DECK') ? player.deck.map((card) => update(card, 'DECK')) : player.deck;
          const updatedHand = zones.includes('HAND') ? player.hand.map((card) => update(card, 'HAND')) : player.hand;
         const updatedBoard = zones.includes('BOARD')
            ? player.board.map((card) => card ? update(card, 'BOARD') : null) as typeof player.board
           : player.board;
         const updatedGraveyard = zones.includes('GRAVEYARD') ? player.graveyard.map((card) => update(card, 'GRAVEYARD')) : player.graveyard;
         return { ...player, deck: updatedDeck, hand: updatedHand, board: updatedBoard, graveyard: updatedGraveyard };
      }),
    };
    const finalUpdatedState = effect.action === 'WEAKEN_TO_STUN_SILENCE'
      ? [...ids].reduce((next, id) => {
          const card = next.players.flatMap((p) => p.board).find((c) => c?.instanceId === id);
          return card && card.currentAttack <= 0 && !card.isSilenced && !isCardSilenceImmune(next, card) ? silenceKeepingAttack(next, id) : next;
        }, updatedState)
      : updatedState;
    const sourceContext = sourceContextFor(playerId, sourceCard, triggerContext);
    const changes = statChangeEvents(state, finalUpdatedState, sourceCard, sourceContext, effect.values?.duration);
    return resolveStatChangeListeners(
      state,
      {
        ...finalUpdatedState,
        events: changes.length ? [...finalUpdatedState.events, ...changes] : finalUpdatedState.events,
      },
      sourceContext,
    );
  }
  if (effect.type === 'GAIN_GOLD') {
     const intercepted=interceptImmediateBonusGold(state,playerId,effect.amount);if(intercepted)return intercepted;
     const updatedState: GameState = {
      ...state,
      players: state.players.map((player) =>
        player.id === playerId
          ? { ...player, currentGold: player.currentGold + effect.amount }
          : player,
      ),
      events: [
        ...state.events,
        {
          type: 'GOLD_CHANGED',
          playerId,
          cardInstanceId: sourceCard.instanceId,
          source: {
            type: 'CARD',
            cardInstanceId: sourceCard.instanceId,
          },
          target: { type: 'PLAYER', playerId },
          reason: 'CARD_EFFECT',
          amount: effect.amount,
        },
      ],
     };
     return resolveStatChangeListeners(state, updatedState, sourceContextFor(playerId, sourceCard, triggerContext));
  }

  if (effect.type === 'DAMAGE_OPPONENT_CHAMPION') {
    const opponent = state.players.find((player) => player.id !== playerId);
    if (!opponent) return state;
    if (hasAwakeningInvulnerability(state, opponent.id)) return state;
    if (isChampionProtectedByToken(state, opponent.id)) {
      return {
        ...state,
        events: [
          ...state.events,
          {
            type: 'DAMAGE_DEALT',
            playerId,
            cardInstanceId: sourceCard.instanceId,
            source: { type: 'CARD', cardInstanceId: sourceCard.instanceId },
            target: { type: 'PLAYER', playerId: opponent.id },
            reason: 'CARD_EFFECT',
            amount: 0,
            sourceContext: sourceContextFor(playerId, sourceCard, triggerContext),
          },
        ],
      };
    }

    const directChampion =
      opponent.board.find((card) => card?.isDirectDeployedChampion) ?? null;
    const incomingBonus=effect.amount>0 ? madokawaIncomingBonus(state,opponent.id):0;
    const incomingAmount=(effect.battlefieldDamageAlreadyApplied?effect.amount:battlefieldDamage(state,effect.amount))+battlefieldDamage(state,incomingBonus);
    const remainingHealth = directChampion
      ? directChampion.currentHealth - incomingAmount
      : opponent.health - incomingAmount;
    const defeated = remainingHealth <= 0;

    const damagedState: GameState = {
      ...state,
      status: defeated && !directChampion ? 'FINISHED' : state.status,
      activePlayerId: defeated && !directChampion ? null : state.activePlayerId,
      winnerId: defeated && !directChampion ? playerId : state.winnerId,
      loserId: defeated && !directChampion ? opponent.id : state.loserId,
      players: state.players.map((player) => {
        if (player.id !== opponent.id) return player;

        if (directChampion) {
          const damagedChampion = {
            ...directChampion,
            currentHealth: remainingHealth,
            boardSlot: defeated ? null : directChampion.boardSlot,
          };
          return {
            ...player,
            board: player.board.map((card) =>
              card?.instanceId === directChampion.instanceId
                ? defeated
                  ? null
                  : damagedChampion
                : card,
            ) as typeof player.board,
            graveyard: defeated
               ? [...player.graveyard, ...battlefieldGraveyardCards(state,resetCardForGraveyard(damagedChampion))]
              : player.graveyard,
          };
        }

        return {
          ...player,
          health: remainingHealth,
          champion: player.champion
            ? { ...player.champion, health: remainingHealth }
            : null,
        };
      }),
      events: [
        ...state.events,
        {
          type: 'DAMAGE_DEALT',
          playerId,
          cardInstanceId: sourceCard.instanceId,
          source: {
            type: 'CARD',
            cardInstanceId: sourceCard.instanceId,
          },
          target: directChampion
            ? { type: 'CARD', cardInstanceId: directChampion.instanceId }
            : { type: 'PLAYER', playerId: opponent.id },
          reason: 'CARD_EFFECT',
          amount: incomingAmount,
          sourceContext: sourceContextFor(playerId, sourceCard, triggerContext),
        },
        ...(defeated && directChampion
          ? [
              {
                type: 'CARD_RETIRED' as const,
                cardDefinitionId: directChampion.definitionId,
                playerId: opponent.id,
                cardInstanceId: directChampion.instanceId,
                cardType: directChampion.cardType,
                boardSlot: directChampion.boardSlot!,
                source: {
                  type: 'CARD' as const,
                  cardInstanceId: sourceCard.instanceId,
                },
                target: {
                  type: 'CARD' as const,
                  cardInstanceId: directChampion.instanceId,
                },
                reason: 'RETIRE',
                sourceContext: sourceContextFor(playerId, sourceCard, triggerContext),
              },
            ]
          : []),
      ],
    };
    if (defeated && directChampion) {
      const attribution = sourceContextFor(playerId, sourceCard, triggerContext);
      return resolveCardRetiredListeners(
        resolveTriggeredAbilities(damagedState, opponent.id, directChampion, 'LEAVE_FIELD', {
          leaveReason: 'RETIRE',
          sourceContext: attribution,
        }),
        opponent.id,
        directChampion,
        attribution,
      );
    }
    return resolveRegisteredRuleListeners(damagedState,'DAMAGE_TAKEN',opponent.id,directChampion?.instanceId,directChampion?.cardType,state.events.length);
  }

  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      board: player.board.map((card) =>
        card?.instanceId === sourceCard.instanceId
          ? {
              ...card,
              currentAttack: Math.max(0, card.currentAttack + effect.amount),
            }
          : card,
      ) as typeof player.board,
    })),
  };
}

export function resolveQueuedEffectsForPlayedWrestler(
  state: GameState,
  playerId: string,
  cardInstanceId: string,
): GameState {
  const queued = (state.pendingCardEffects ?? []).filter(
    (pending) => pending.playerId === playerId && pending.trigger === 'NEXT_ALLY_WRESTLER_PLAYED' &&
      pending.sourceInstanceId !== cardInstanceId &&
      (pending.registeredEventIndex === undefined || pending.registeredEventIndex < state.events.length - 1),
  );
  if (!queued.length) return state;

  const consumed = new Set(queued);
  let next = {
    ...state,
    pendingCardEffects: (state.pendingCardEffects ?? []).filter(
      (pending) => !consumed.has(pending),
    ),
  };
  for (const pending of queued) {
    const sourceCard = sourceInState(next, cardInstanceId);
    if (!sourceCard) continue;
    next = applyEffect(
      next,
      playerId,
      sourceCard,
      {
        type: 'STRUCTURED',
        action: pending.effect.action,
        target: pending.effect.target ?? { zone: 'BOARD', owner: 'SELF', cardType: 'WRESTLER', selection: 'SELF', count: 1 },
        values: pending.effect.values,
      },
    );
  }
  return next;
}

export function resolveQueuedEffectsForPlayedTechnique(
  state: GameState,
  playerId: string,
  cardInstanceId: string,
): GameState {
  const queued = (state.pendingCardEffects ?? []).filter(
    (pending) => pending.playerId === playerId && pending.trigger === 'NEXT_TECHNIQUE_PLAYED' &&
      pending.sourceInstanceId !== cardInstanceId &&
      (pending.registeredEventIndex === undefined || pending.registeredEventIndex < state.events.length - 1),
  );
  if (!queued.length) return state;
  const consumed = new Set(queued);
  let next = {
    ...state,
    pendingCardEffects: (state.pendingCardEffects ?? []).filter(
      (pending) => !consumed.has(pending),
    ),
  };
  const sourceCard = sourceInState(next, cardInstanceId) ?? techniqueInResolution(next, cardInstanceId)?.card;
  if (!sourceCard) return next;
  for (const pending of queued) {
    next = applyEffect(next, playerId, sourceCard, {
      type: 'STRUCTURED',
      action: pending.effect.action,
      target: pending.effect.target ?? { zone: 'HAND', owner: 'SELF', selection: 'SELF', count: 1 },
      values: pending.effect.values,
    });
  }
  return next;
}

/**
 * 포지션(구 스위치): 카드가 지금 놓인 칸이 왼쪽 두 칸(0·1)이면 (L) 효과, 오른쪽 두 칸(2·3)이면 (R) 효과.
 * 발동 순간 분기를 골라 그 효과들을 일반 효과처럼 순서대로 처리한다 — 그래서 '대상 하나를 골라'
 * 같은 선택형 효과도 평소의 대상 선택 흐름을 그대로 탄다. 필드에 없으면 아무 분기도 고르지 않는다.
 */
function expandPositionBranches(card: CardInstance, effects: CardEffect[]): CardEffect[] {
  if (!effects.some((effect) => effect.type === 'STRUCTURED' && effect.action === 'SWITCH_EFFECT_BRANCH')) return effects;
  return effects.flatMap((effect) => {
    if (effect.type !== 'STRUCTURED' || effect.action !== 'SWITCH_EFFECT_BRANCH') return [effect];
    if (card.boardSlot === null || card.boardSlot === undefined) return [];
    const branch = card.boardSlot <= 1 ? effect.values?.leftEffects : effect.values?.rightEffects;
    if (!Array.isArray(branch)) return [];
    return branch.flatMap((child: any): CardEffect[] => {
      if (!child || typeof child !== 'object') return [];
      if (child.type) return [child as CardEffect];
      return [{ type: 'STRUCTURED', action: child.action, target: child.target, values: child.values } as CardEffect];
    });
  });
}

export function resolveTriggeredAbilities(
  state: GameState,
  playerId: string,
  card: CardInstance,
  trigger: 'GAME_START' | 'AFTER_MULLIGAN' | 'ENTER_FIELD' | 'LEAVE_FIELD' | 'SELF_RETIRE' | 'POSITION' | 'ACTIVE' | 'CARD_DRAWN' | 'HAND_WRESTLER_ADDED' | 'CARD_RETIRED' | 'CARD_SUMMONED' | 'CARD_ENTERED' | 'FIRST_ATTACKED' | 'SELF_ATTACK' | 'OTHER_ALLY_ATTACK' | 'ATTACK_SURVIVED' | 'SELF_DAMAGED' | 'STAT_CHANGED' | 'TECHNIQUE_CAST' | 'EXACT_ZERO_DAMAGE' | 'CARD_DESTROYED' | 'SOURCE_RETIRED_TARGET' | 'ANY_BEFORE_RETIRE' | 'BEFORE_ATTACK' | 'SELF_ENTERED' | 'SELF_RETURNED_TO_HAND' | 'SELF_RETURNED_TO_DECK' | 'ON_FUSION' | 'COUNTDOWN' | 'TURN_START' | 'TURN_END' | 'BEFORE_DAMAGE' | 'BEFORE_RETIRE',
  options: {
    removedTarget?:CardInstance;
    boardSlot?: 0 | 1 | 2 | 3;
    leaveReason?: LeaveReason;
    chosenTargetInstanceIds?: string[];
    playedFromHand?: boolean;
    entryCause?:EntryCause;
    causalSourceInstanceId?: string;
    eventPlayerId?: string;
    baseCost?: number;
    attackerInstanceId?: string;
    fusionTargetInstanceId?: string;
    damagedTargetInstanceId?: string;
    attackDelta?: number;
    healthDelta?: number;
    playedCardGenerated?: boolean;
    playedCardType?: CardInstance['cardType'];
    healthBefore?: number;
    healthAfter?: number;
    sourceContext?: EventAttribution;
  } = {},
): GameState {
  if (activeBattlefieldEffect(state)?.type==='SUPPRESS_ENTER' && trigger==='ENTER_FIELD') return state;
  if (activeBattlefieldEffect(state)?.type==='SUPPRESS_RETIRE' && (trigger==='SELF_RETIRE'||trigger==='LEAVE_FIELD' && options.leaveReason==='RETIRE')) return state;
  if (trigger === 'BEFORE_RETIRE') {
    const replacement = replaceRetirement(state,playerId,card,options.sourceContext,options.causalSourceInstanceId);
    if(replacement !== state)return replacement;
  }
  if (card.isAbilityDisabled || (card.isSilenced && !card.grantedText)) return state;

  const run = (next:GameState, effect:CardEffect) => applyEffect(next,playerId,card,effect,undefined,options);
  if (trigger === 'TURN_END' && hasAwakeningPassive(card, 'HEALER') && state.players.find(p => p.id === playerId)?.board.some(c => c?.instanceId === card.instanceId)) {
    return run(state, { type: 'STRUCTURED', action: 'HEAL', target: { zone: 'CHARACTER', owner: 'SELF', selection: 'ALL', count: 20 }, values: { amount: 3 } });
  }
  const selfTarget = {zone:'BOARD' as const,owner:'SELF' as const,selection:'SELF' as const,count:1};
  if (trigger === 'TURN_END' && state.players.find(p=>p.id===playerId)?.hand.some(c=>c.instanceId===card.instanceId)) {
    if (hasNewCardRule(card,'DEATH')) return {...state,status:'FINISHED',activePlayerId:null,winnerId:state.players.find(p=>p.id!==playerId)?.id??null,loserId:playerId};
    if (hasNewCardRule(card,'지뢰닷!!!')) {
      const damaged=run(state,{type:'STRUCTURED',action:'DAMAGE',target:{zone:'PLAYER',owner:'SELF',selection:'SELF',count:1},values:{amount:5}});
      return {...damaged,players:damaged.players.map(p=>p.id!==playerId?p:{...p,hand:p.hand.filter(c=>c.instanceId!==card.instanceId),removedFromGame:[...p.removedFromGame,card]}),events:[...damaged.events,{type:'CARD_REMOVED',playerId,cardInstanceId:card.instanceId,reason:'REMOVE_FROM_GAME'}]};
    }
  }
  if (trigger==='ENTER_FIELD' && hasNewCardRule(card,'뱀파이어 왕자 MPG')) {
    const start=state.events.length;
    const next=run(state,{type:'STRUCTURED',action:'DAMAGE',target:{zone:'BOARD',owner:'ENEMY',cardType:'WRESTLER',selection:'ALL',count:4},values:{amount:1}});
    const damage=next.events.slice(start).filter(e=>e.type==='DAMAGE_DEALT' && e.source?.type==='CARD' && e.source.cardInstanceId===card.instanceId).reduce((sum,e)=>sum+(e.amount??0),0);
    return run(next,{type:'STRUCTURED',action:'BUFF',target:selfTarget,values:{attack:damage,health:0}});
  }
  if (trigger==='TURN_START' && hasNewCardRule(card,'헬퍼')) {
    // Global turns alternate players; find the owner's last completed turn.
    let previousTurn = state.turn - 1;
    let eventTurn = state.turn;
    for (let i = state.events.length - 1; i >= 0; i--) {
      const event = state.events[i]!;
      if (event.type !== 'TURN_ENDED') continue;
      eventTurn--;
      if (event.playerId === playerId) { previousTurn = eventTurn; break; }
    }
    const overflow = state.overhealByTurn?.[`${previousTurn}:${playerId}`] ?? 0;
    const threshold = Number((card.grantedText?.rulesText ?? state.cardPool?.find(d=>d.id===card.definitionId)?.rulesText ?? '').match(/총합이\s*(\d+)/u)?.[1] ?? 5);
    if (overflow <= threshold) return state;
    const token=state.cardPool?.find(d=>d.name==='냥냥 펀치' && d.isToken && d.cardType==='TECHNIQUE');
    if(!token)return state;
    return run(state,{type:'STRUCTURED',action:'GENERATE',values:{definitionRef:{id:token.id},destination:'HAND',count:1}});
  }
  if (trigger==='SELF_DAMAGED' && hasNewCardRule(card,'블랙 아웃') && (options.healthBefore??0)<=(options.healthAfter??0)) return state;
  // 이미 쓰러진(체력 0 이하) 카드는 정리되기 전 잠깐 필드에 남아 있어도 다시 맞았다고 반응하지 않는다.
  // (예: 벨로나 두 장이 서로를 끝없이 때려 게임이 멈추던 문제)
  if (trigger==='SELF_DAMAGED' && options.healthBefore !== undefined && options.healthBefore <= 0) return state;

  const compare = (actual: number, condition: 'GTE' | 'LTE' | 'EQ', expected: number) =>
    condition === 'GTE' ? actual >= expected : condition === 'LTE' ? actual <= expected : actual === expected;
  const activeAbilities = getActiveCardAbilities(card);
  const abilities = activeAbilities.filter((ability) => {
    if (ability.trigger !== trigger) return false;
    if (trigger === 'TECHNIQUE_CAST' && options.baseCost !== undefined && options.baseCost < 1 &&
        !('includeZeroCostTechniques' in ability && ability.includeZeroCostTechniques)) return false;
    if ((trigger === 'CARD_ENTERED'||trigger==='CARD_RETIRED') && options.eventPlayerId) {
      const eventOwner = 'eventOwner' in ability ? ability.eventOwner ?? 'SELF' : 'SELF';
      if ((eventOwner === 'SELF') !== (options.eventPlayerId === playerId)) return false;
    }
    if(ability.oncePerTurn && state.consumedNewCardEventKeys?.includes(`trigger-used:${state.turn}:${card.instanceId}:${trigger}`))return false;
    if (trigger !== 'GAME_START' && trigger !== 'CARD_DRAWN' && trigger !== 'STAT_CHANGED' &&
      state.players.some((player) => player.hand.some((entry) => entry.instanceId === card.instanceId)) &&
      ability.condition?.type !== 'SOURCE_IN_HAND' &&
      !('sourceZones' in ability && ability.sourceZones?.includes('HAND'))) return false;
    if ((trigger === 'BEFORE_DAMAGE' || trigger === 'BEFORE_RETIRE') &&
      state.consumedRuleKeys?.includes(`${card.instanceId}:${trigger}`)) return false;
    const condition = 'condition' in ability ? ability.condition : undefined;
    if (condition) {
      const owner = state.players.find((player) => player.id === playerId);
      if (!owner) return false;
      const turnStart=state.events.map((event,index)=>({event,index})).filter(entry=>entry.event.type==='TURN_STARTED').at(-1)?.index ?? -1;
      if(condition.type==='SOURCE_ATTACKED_CHAMPION_THIS_TURN' && !state.events.slice(turnStart+1).some(event=>event.type==='DAMAGE_DEALT'&&(event.amount??0)>0&&event.source?.type==='CARD'&&event.source.cardInstanceId===card.instanceId&&event.target?.type==='PLAYER'&&event.reason==='BASIC_ATTACK'))return false;
      if(condition.type==='WRESTLER_DESTROYED_THIS_TURN' && !state.events.slice(turnStart+1).some(event=>event.type==='CARD_DESTROYED'&&(event.cardType??event.targetSnapshot?.cardType)==='WRESTLER'))return false;
      if (condition.type === 'HAND_COUNT' && !compare(owner.hand.length, condition.compare, condition.amount)) return false;
      if (condition.type === 'FIELD_ENTRY_CAUSE' && (!options.entryCause||!condition.causes.includes(options.entryCause)))return false;
      if (condition.type === 'PLAYED_FROM_HAND' && !options.playedFromHand) return false;
      if (condition.type === 'BOARD_COUNT' && !compare(owner.board.filter(entry=>entry && (!isPresenceComparison(condition.compare,condition.amount) || entry.instanceId!==card.instanceId)).length, condition.compare, condition.amount)) return false;
      // A field-presence prerequisite requires another instance, including another copy of the same definition.
      if (condition.type === 'BOARD_HAS_TAG' && owner.board.some(entry => entry && entry.instanceId !== card.instanceId && matchesStateCardTagFilter(state, entry, {tagsAny:[condition.tag]})) !== (condition.present ?? true)) return false;
      if (condition.type === 'HAS_TAG' && !owner.hand.some((entry) => entry.tags?.includes(condition.tag))) return false;
      if (condition.type === 'SOURCE_IN_HAND' && !owner.hand.some((entry) => entry.instanceId === card.instanceId)) return false;
      if (condition.type === 'SOURCE_ON_LEFT_SIDE' && (card.boardSlot === null || card.boardSlot > 1)) return false;
      if (condition.type === 'SOURCE_ON_RIGHT_SIDE' && (card.boardSlot === null || card.boardSlot < 2)) return false;
      if (condition.type === 'COMBAT_HIT' && !options.attackerInstanceId)return false;
      if (condition.type === 'ATTACK_TARGET_TAG' && !state.players.some(p=>p.board.some(c=>c && options.chosenTargetInstanceIds?.includes(c.instanceId) && matchesStateCardTagFilter(state,c,{tagsAny:[condition.tag]}))))return false;
      if (condition.type === 'EVENT_TARGET_TAGS' && !owner.board.some(entry => entry &&
          options.chosenTargetInstanceIds?.includes(entry.instanceId) && matchesStateCardTagFilter(state,entry,{tagsAny:condition.tagsAny}))) return false;
      if (condition.type === 'REMOVED_TARGET_TAG' && (!options.removedTarget || !matchesStateCardTagFilter(state,options.removedTarget,{tagsAny:[condition.tag]})))return false;
      if (condition.type === 'REMOVAL_SOURCE_DEFINITION') {
        const index=options.removedTarget?removalEventIndex(state,'CARD_RETIRED',options.removedTarget.instanceId):-1;
        const event=index>=0?state.events[index]:undefined;
        const sourceId=event?.source?.type==='CARD'?event.source.cardInstanceId:undefined;
        const owner=state.players.find(p=>p.id===playerId);
        const resolving = sourceId ? techniqueInResolution(state, sourceId) : undefined;
        const cause=owner&&([...owner.board,...owner.hand,...owner.deck,...owner.graveyard,...owner.removedFromGame].find(c=>c?.instanceId===sourceId)
          ?? (resolving?.playerId===playerId ? resolving.card : undefined));
        // 핀폴 보상까지 끝나 진행 프레임이 닫혀도 사용 기록은 실제 주문의 정체를 유지한다.
        // 부모 효과의 sourceContext를 쓰면 다른 카드의 데미지를 사냥으로 오인할 수 있다.
        let played: GameEvent | undefined;
        if (sourceId && !cause) for (let i = index - 1; i >= 0; i--) {
          const e = state.events[i]!;
          if (e.type==='CARD_PLAYED' && e.cardType==='TECHNIQUE' && e.cardInstanceId===sourceId && e.playerId===playerId) { played=e; break; }
        }
        if((cause?.definitionId??played?.cardDefinitionId)!==condition.definitionId)return false;
      }
      if (condition.type === 'REMOVED_TARGET_KEYWORD' && (!options.removedTarget || !getActiveCardKeywords(options.removedTarget).includes(condition.keyword)))return false;
      if (condition.type === 'BASE_COST_GTE' && (options.baseCost ?? 0) < condition.amount) return false;
      if (condition.type === 'ATTACK_GAIN' && (options.attackDelta ?? 0) <= 0) return false;
      if (condition.type === 'PREVIOUS_OWN_TURN_ANY_HEALED' && !(state.ownTurnHealing?.[`${state.turn-2}:${playerId}`]?.champion || state.ownTurnHealing?.[`${state.turn-2}:${playerId}`]?.wrestler)) return false;
      if (condition.type === 'PREVIOUS_OWN_TURN_BOTH_HEALED' && !(state.ownTurnHealing?.[`${state.turn-2}:${playerId}`]?.champion && state.ownTurnHealing?.[`${state.turn-2}:${playerId}`]?.wrestler)) return false;
      if (condition.type === 'OPPONENT_TURN' && state.activePlayerId === playerId) return false;
      if (condition.type === 'OWNER_TURN' && state.activePlayerId !== playerId) return false;
      if (condition.type === 'ACTUAL_DAMAGE' && (options.healthBefore ?? 0) <= (options.healthAfter ?? 0)) return false;
      if (condition.type === 'HEALTH_GAIN' && (options.healthDelta ?? 0) <= 0) return false;
       if (condition.type === 'FIRST_ATTACK_GAIN' &&
         ((options.attackDelta ?? 0) <= 0 || (card.statHistory ?? []).filter((entry) => entry.stat === 'attack' && entry.delta > 0).length !== 1)) return false;
    }
    if (
      ability.trigger === 'POSITION' &&
      (options.boardSlot === undefined ||
        !ability.boardSlots.includes(options.boardSlot))
    ) {
      return false;
    }
    if (
      ability.trigger === 'LEAVE_FIELD' &&
      ability.reasons &&
      (!options.leaveReason ||
        !ability.reasons.includes(options.leaveReason))
    ) {
      return false;
    }
    return true;
  });

  const triggerIndex = trigger==='ENTER_FIELD'
    ? (state.events.length-1-[...state.events].reverse().findIndex(event=>event.type==='ENTER_FIELD'&&event.cardInstanceId===card.instanceId))
    : state.events.length;
  const effects = abilities.flatMap((ability) => expandPositionBranches(card, ability.effects).map((effect,effectIndex)=>effect.type==='STRUCTURED'&&effect.action==='PROGRAM'
    ? {...effect,values:{...effect.values,programResolutionKey:`program:${playerId}:${card.instanceId}:${trigger}:${triggerIndex}:${activeAbilities.indexOf(ability)}:${effectIndex}`}} : effect)).filter(effect => {
    if(trigger !== 'LEAVE_FIELD' || !card.awakening || effect.type !== 'STRUCTURED' || effect.action !== 'SUMMON')return true;
    const sequence=state.players.find(p=>p.id===playerId)?.champion;
    const ids=sequence?.quest?.awakening?.stageCardIds;
    const nextStage=card.awakening.stage==='TANK'?'HEALER':card.awakening.stage==='HEALER'?'DEALER':undefined;
    const definition=resolveCardDefinition(state,effect.values?.definition,effect.values?.definitionRef,true);
    return !nextStage || !ids || definition?.id !== ids[nextStage];
  });
  // Stat-growth passives follow their own instance into hand/deck. Historical
  // definitions encode SELF as BOARD (or HAND+BOARD); resolve only that self
  // target in its actual zone, leaving other targets and triggers unchanged.
  if (trigger === 'STAT_CHANGED') {
    const owner = state.players.find(player => player.id === playerId);
    const zone = owner?.deck.some(entry => entry.instanceId === card.instanceId) ? 'DECK'
      : owner?.hand.some(entry => entry.instanceId === card.instanceId) ? 'HAND'
      : owner?.board.some(entry => entry?.instanceId === card.instanceId) ? 'BOARD' : undefined;
    if (zone) {
      for (let index = 0; index < effects.length; index += 1) {
        const effect = effects[index]!;
        if (effect.type !== 'STRUCTURED' || effect.target?.selection !== 'SELF' || effect.target.owner !== 'SELF') continue;
        const zones = effect.target.zones ?? (effect.target.zone ? [effect.target.zone] : []);
        if (!zones.some(candidate => ['BOARD', 'HAND', 'DECK'].includes(candidate))) continue;
        effects[index] = { ...effect, target: { ...effect.target, zone, zones: [zone] } };
      }
    }
  }
  if (!effects.length) return state;
  if(abilities.some(ability=>ability.oncePerTurn)) {
    if(!effects.some(effect=>effect.type!=='STRUCTURED'||!effect.target||getValidTargets(state,playerId,card,effect).length>0))return state;
    state={...state,consumedNewCardEventKeys:[...(state.consumedNewCardEventKeys??[]),`trigger-used:${state.turn}:${card.instanceId}:${trigger}`]};
  }
  const parent = state.targetingState;
  // These automatic buffs are part of the event currently being dispatched.
  // Finish them without advancing or replacing the outer summon/damage frame.
  // Destruction growth can fire midway through a board clear: resuming its
  // parent here would execute the following summon before the clear returns.
  const inlineBuffs = parent?.active && ['CARD_ENTERED', 'CARD_DESTROYED', 'EXACT_ZERO_DAMAGE'].includes(trigger) && effects.every(effect => effect.type === 'STRUCTURED' && ['BUFF','ADD_KEYWORD'].includes(effect.action) && effect.target?.selection !== 'PLAYER_CHOICE');
  const resolved = beginResolution(inlineBuffs ? {...state,targetingState:undefined} : state, {
    active: true, playerId, sourceInstanceId: card.instanceId, sourceCard: card, effects,
     effectIndex: 0, selectedTargetIds: [], lastTargetIds: options.chosenTargetInstanceIds ?? (trigger === 'FIRST_ATTACKED' && options.attackerInstanceId ? [options.attackerInstanceId] : []),
    validTargetIds: [], minTargets: 0, maxTargets: 0, mandatory: true, cancelable: false,
      triggerContext: { removedTarget:options.removedTarget, playedFromHand: options.playedFromHand, baseCost: options.baseCost, attackerInstanceId: options.attackerInstanceId, fusionTargetInstanceId: options.fusionTargetInstanceId, damagedTargetInstanceId: options.damagedTargetInstanceId, attackDelta: options.attackDelta, healthDelta: options.healthDelta, healthBefore: options.healthBefore, healthAfter: options.healthAfter, sourceContext: options.sourceContext },
     lastAggregatedStats: state.targetingState?.lastAggregatedStats,
  });
  if (!inlineBuffs) return resolved;
  return resolved.targetingState?.active ? appendEffectContinuation(resolved, parent!) : {...resolved,targetingState:parent};
}

/** Dispatches retirement listeners to cards that are still in hand. */
function removalEventIndex(
  state: GameState,
  type: 'CARD_RETIRED' | 'CARD_DESTROYED',
  cardInstanceId: string,
): number {
  for (let index = state.events.length - 1; index >= 0; index -= 1) {
    const event = state.events[index];
    if (
      event.type === type &&
      (event.target?.type === 'CARD'
        ? event.target.cardInstanceId
        : event.cardInstanceId) === cardInstanceId
    ) return index;
  }
  return -1;
}

export function resolveCardRetiredListeners(
  state: GameState,
  playerId: string,
  retiredCard: CardInstance,
  sourceContext?: EventAttribution,
): GameState {
  const snapshotIndex = removalEventIndex(state, 'CARD_RETIRED', retiredCard.instanceId);
  if (snapshotIndex >= 0 && !state.events[snapshotIndex]!.targetSnapshot?.keywords) {
    const event = state.events[snapshotIndex]!;
    state = {...state, events:state.events.map((e,index) => index !== snapshotIndex ? e : {...e,targetSnapshot:{
      playerId,cardInstanceId:retiredCard.instanceId,cardType:retiredCard.cardType ?? 'WRESTLER',boardSlot:retiredCard.boardSlot,
      ...event.targetSnapshot,keywords:[...getActiveCardKeywords(retiredCard)],
    }})};
  }
  state=battlefieldRetired(state,playerId,retiredCard);
  state=resolveWantedRetirementPenalties(state,playerId,retiredCard,applyEffect);
  state=resolveDuelWagers(state,applyEffect);
  const retirementIndex = removalEventIndex(state, 'CARD_RETIRED', retiredCard.instanceId);
  const growthKey = `zombie-growth:${retirementIndex}:${retiredCard.instanceId}`;
  if (retirementIndex >= 0 && retiredCard.cardType === 'WRESTLER' && !state.zombieGrowthEventKeys?.includes(growthKey)) {
    const matchTurn = matchTurnNumber(state.turn);
    const previousGrowth = state.zombieGrowthThisTurn;
    // A displayed turn contains both players' action turns. Legacy snapshots
    // stored the action-turn number; derive its displayed turn on first reuse.
    const sameMatchTurn = previousGrowth &&
      (previousGrowth.matchTurn ?? matchTurnNumber(previousGrowth.turn)) === matchTurn;
    const growth = {turn:state.turn,matchTurn,
      counts:sameMatchTurn ? {...previousGrowth.counts} : {} as Record<string,number>};
    let recordedGrowth = false;
    state = { ...state, zombieGrowthEventKeys: [...(state.zombieGrowthEventKeys ?? []), growthKey],
      players: state.players.map(p => ({ ...p, board: p.board.map(card => {
        if(p.id !== playerId || !card || card.instanceId === retiredCard.instanceId || card.currentHealth <= 0 || card.isSilenced || card.isAbilityDisabled || !isZombieToken(state,card) ||
           state.events.slice(retirementIndex + 1).some(e=>e.type==='ENTER_FIELD' && e.cardInstanceId===card.instanceId))return card;
        const used=growth.counts[card.instanceId] ?? 0;
        if(used >= ZOMBIE_RETIREMENT_GROWTH_LIMIT)return card;
        growth.counts[card.instanceId]=used+1;recordedGrowth=true;
        return withZombieStatFeedback(card,1,1,state.turn,retiredCard,`아군 리타이어 강화 · ${used+1}/${ZOMBIE_RETIREMENT_GROWTH_LIMIT}회`);
      }) as typeof p.board })) };
    if(recordedGrowth)state={...state,zombieGrowthThisTurn:growth};
  }
  if (retirementIndex >= 0 && !isCounterattackRetirement(state,retirementIndex)) {
    const event=state.events[retirementIndex]!;
    const sourceId=event.source?.type==='CARD'?event.source.cardInstanceId:undefined;
    const owner=state.players.find(p=>p.id!==playerId && p.board.some(c=>c?.instanceId===sourceId && hasNewCardRule(c,'힐빌')));
    const key=`hillbil:${retirementIndex}:${retiredCard.instanceId}`;
    if(owner && retiredCard.cardType==='WRESTLER' && !state.consumedNewCardEventKeys?.includes(key)) {
      state=healNewCardAware({...state,consumedNewCardEventKeys:[...(state.consumedNewCardEventKeys??[]),key]},owner.id,2,sourceId);
    }
  }
  if(retirementIndex>=0 && !isCounterattackRetirement(state,retirementIndex)){
    const event=state.events[retirementIndex]!;
    const sourceId=event.source?.type==='CARD'?event.source.cardInstanceId:undefined;
    // 사용한 주문은 소멸하므로 직렬화된 진행 프레임에서 출처를 찾는다.
    // 이전 버전에서 저장한 진행 중 경기는 묘지 출처도 계속 읽는다.
    const resolving = sourceId ? techniqueInResolution(state, sourceId) : undefined;
    const sourceCards = (p: GameState['players'][number]) => [...p.board, ...p.graveyard.filter(c => c.cardType === 'TECHNIQUE')];
    const killerOwner=state.players.find(p=>p.id!==playerId && (sourceCards(p).some(c=>c?.instanceId===sourceId) || resolving?.playerId===p.id));
    const killer=killerOwner && (sourceCards(killerOwner).find(c=>c?.instanceId===sourceId) ?? resolving?.card);
    const key=`causal-retire:${retirementIndex}:${sourceId}`;
    if(killerOwner&&killer && !state.consumedNewCardEventKeys?.includes(key)){
      state={...state,consumedNewCardEventKeys:[...(state.consumedNewCardEventKeys??[]),key]};
      // 전투에서 이미 먼저 발동한 핀폴(공격자가 같이 쓰러질 뻔한 경우)은 두 번 발동하지 않는다
      const earlyPinfall=`early-pinfall:${retiredCard.instanceId}:${event.sourceContext?.rootSourceEventId}`;
      if(event.exactZero&&!state.consumedNewCardEventKeys?.includes(earlyPinfall))state=resolveTriggeredAbilities(state,killerOwner.id,killer,'EXACT_ZERO_DAMAGE',{sourceContext,damagedTargetInstanceId:retiredCard.instanceId,removedTarget:retiredCard});
      state=resolveTriggeredAbilities(state,killerOwner.id,killer,'SOURCE_RETIRED_TARGET',{sourceContext,removedTarget:retiredCard});
    }
  }
  for(const p of state.players){
    for(const candidate of p.board){
      if(!candidate||!candidate.abilities.some(a=>a.trigger==='CARD_RETIRED'&&'sourceZones'in a&&a.sourceZones?.includes('BOARD')))continue;
      if(state.events.slice(retirementIndex+1).some(e=>e.type==='ENTER_FIELD'&&e.cardInstanceId===candidate.instanceId))continue;
      state=resolveTriggeredAbilities(state,p.id,candidate,'CARD_RETIRED',{eventPlayerId:playerId,removedTarget:retiredCard,sourceContext});
    }
  }
  const hand = state.players.find((player) => player.id === playerId)?.hand ?? [];
  const withCardAbilities = hand
    .filter((card) => card.cardType === 'WRESTLER')
    .reduce(
      (next, card) => resolveTriggeredAbilities(next, playerId, card, 'CARD_RETIRED', {
        chosenTargetInstanceIds: [retiredCard.instanceId],
        sourceContext,
      }),
      state,
    );
  const eventIndex = removalEventIndex(
    withCardAbilities,
    'CARD_RETIRED',
    retiredCard.instanceId,
  );
  if (eventIndex < 0) return withCardAbilities;
  const event = withCardAbilities.events[eventIndex];
  const registered = resolveRegisteredRuleListeners(
    withCardAbilities,
    'CARD_RETIRED',
    event.playerId ?? playerId,
    retiredCard.instanceId,
    event.cardType ?? event.targetSnapshot?.cardType ?? retiredCard.cardType,
    eventIndex,
  );
  return resolveRegisteredRuleListeners(
    registered,
    'SOURCE_CAUSED_TARGET_REMOVAL',
    event.playerId ?? playerId,
    retiredCard.instanceId,
    event.cardType ?? event.targetSnapshot?.cardType ?? retiredCard.cardType,
    eventIndex,
  );
}

function resolveCardDestroyedListeners(
  state: GameState,
  playerId: string,
  destroyedCard: CardInstance,
): GameState {
  state=resolveDuelWagers(state,applyEffect);
  const eventIndex = removalEventIndex(
    state,
    'CARD_DESTROYED',
    destroyedCard.instanceId,
  );
  if (eventIndex < 0) return state;
  const event = state.events[eventIndex];
  const sourceId=event.source?.type==='CARD'?event.source.cardInstanceId:undefined;
  const killer=sourceId?sourceInState(state,sourceId):undefined;
  const killerOwner=sourceId?state.players.find(p=>p.id!==playerId&&p.board.some(c=>c?.instanceId===sourceId)):undefined;
  if(killer&&killerOwner&&getActiveCardAbilities(killer).some(a=>'absorbDestroyedTargetStats'in a&&a.absorbDestroyedTargetStats)){
    state=applyEffect(state,killerOwner.id,killer,{type:'STRUCTURED',action:'BUFF',target:{zone:'BOARD',owner:'SELF',selection:'SELF',count:1},values:{attack:Math.floor(destroyedCard.currentAttack/2),health:Math.floor(destroyedCard.maxHealth/2)}});
  }
  return resolveRegisteredRuleListeners(
    state,
    'SOURCE_CAUSED_TARGET_REMOVAL',
    event.playerId ?? playerId,
    destroyedCard.instanceId,
    event.cardType ?? event.targetSnapshot?.cardType ?? destroyedCard.cardType,
    eventIndex,
  );
}

/** Dispatches the generic summon aura trigger to the summoning player's board. */
export function resolveSummonListeners(
  state: GameState,
  playerId: string,
  summonedCard: CardInstance,
  sourceContext?: EventAttribution,
): GameState {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return state;
  return player.board
    .filter((card): card is CardInstance => Boolean(card))
    .filter((card) => card.instanceId !== summonedCard.instanceId)
    .reduce(
      (next, card) => resolveTriggeredAbilities(next, playerId, card, 'CARD_SUMMONED', {
        chosenTargetInstanceIds: [summonedCard.instanceId],
        sourceContext,
      }),
      state,
    );
}

/** Dispatches generic ally-entry listeners for any normal field entry cause. */
export function resolveCardEntryListeners(
  state: GameState,
  playerId: string,
  enteredCard: CardInstance,
  sourceContext?: EventAttribution,
  entryCause?: EntryCause,
): GameState {
  const sources=state.players.flatMap(player=>player.board
    .filter((card):card is CardInstance=>card!==null && card.instanceId!==enteredCard.instanceId)
    .map(card=>({playerId:player.id,instanceId:card.instanceId})));
  return sources.reduce((next,source)=>{
    const live=next.players.find(player=>player.id===source.playerId)?.board.find(card=>card?.instanceId===source.instanceId);
    if(!live || live.currentHealth<=0)return next;
    return resolveTriggeredAbilities(next,source.playerId,live,'CARD_ENTERED',{
      chosenTargetInstanceIds:[enteredCard.instanceId],eventPlayerId:playerId,sourceContext,entryCause,playedFromHand:entryCause==='PLAY_FROM_HAND',
    });
  },state);
}

export function resolveActiveAbility(
  state: GameState,
  playerId: string,
  card: CardInstance,
): GameState {
  const active = getActiveAbility(card);
  if (!active) return state;

  return beginResolution(state, {
    active: true, playerId, sourceInstanceId: card.instanceId, effects: active.effects, effectIndex: 0,
    selectedTargetIds: [], lastTargetIds: [], validTargetIds: [], minTargets: 0, maxTargets: 0, mandatory: true, cancelable: false, markActiveUsed: true,
    lastAggregatedStats: state.targetingState?.lastAggregatedStats,
     triggerContext: {
       sourceContext: {
         sourcePlayerId: playerId,
         sourceActionType: 'USE_ACTIVE',
         sourceEffectId: card.definitionId,
       },
     },
  });
}

/** Dispatch a board-wide listener event without making card-specific branches. */
export function resolveBoardListeners(
  state: GameState,
  playerId: string,
  trigger: 'OTHER_ALLY_ATTACK',
  options: Parameters<typeof resolveTriggeredAbilities>[4] = {},
): GameState {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return state;
  return player.board.filter((card): card is CardInstance => Boolean(card))
    .filter((card) => card.instanceId !== options.attackerInstanceId)
    .reduce((next, card) => {const live=next.players.find(player=>player.id===playerId)?.board.find(candidate=>candidate?.instanceId===card.instanceId);return live&&live.currentHealth>0&&next.status==='IN_PROGRESS'?resolveTriggeredAbilities(next,playerId,live,trigger,options):next;}, state);
}

/** Replacement before any retirement path; no RETIRE event or graveyard insertion. */
function replaceRetirement(state:GameState,ownerId:string,victim:CardInstance,sourceContext?:EventAttribution,causalSourceInstanceId?:string):GameState {
 if (sourceContext?.retireAsDestroyTargetId === victim.instanceId && victim.currentHealth <= 0 && !victim.isTrainingDummy) {
   const result=destroyCard(state,ownerId,victim.instanceId,{sourcePlayerId:sourceContext.sourcePlayerId,sourceContext});
   return result.success?result.state:state;
 }
 if(victim.isTrainingDummy)return state;
 for(const sourceOwner of state.players){
  for(const source of sourceOwner.board){
   if(!source||source.isAbilityDisabled)continue;
   const replacement=getActiveCardAbilities(source).find(ability=>ability.trigger==='ANY_BEFORE_RETIRE' &&
     (!('retirementReplacementScope' in ability) || ability.retirementReplacementScope!=='SOURCE_CAUSED_ENEMY' ||
      (causalSourceInstanceId===source.instanceId && sourceOwner.id!==ownerId &&
       !isCounterattackDamage(state,victim.instanceId,causalSourceInstanceId,sourceContext))));
   if(!replacement)continue;
   const attribution:EventAttribution={...sourceContext,sourcePlayerId:sourceOwner.id,sourceActionType:'CARD_EFFECT',sourceEffectId:source.definitionId};
   const result=destroyCard(state,ownerId,victim.instanceId,{sourcePlayerId:sourceOwner.id,sourceInstanceId:source.instanceId,sourceContext:attribution});
   return result.success?result.state:state;
  }
 }
 return state;
}
/** Actual board destructions only, stable event key survives serialization and retries. */
export function resolveBoardDestructionListeners(state:GameState,eventIndex:number):GameState {
 const event=state.events[eventIndex];
 if(!event||event.type!=='CARD_DESTROYED'||(event.cardType??event.targetSnapshot?.cardType)!=='WRESTLER')return state;
 const key=`destroy-dispatch:${eventIndex}:${event.cardInstanceId}`;
 if(state.consumedNewCardEventKeys?.includes(key))return state;
 let next:GameState=battlefieldDestroyed({...state,consumedNewCardEventKeys:[...(state.consumedNewCardEventKeys??[]),key]},eventIndex);
 const sources=state.players.flatMap(p=>p.board.filter((c):c is CardInstance=>!!c).map(card=>({playerId:p.id,instanceId:card.instanceId})));
 for(const source of sources){
   const live=next.players.find(p=>p.id===source.playerId)?.board.find(c=>c?.instanceId===source.instanceId);
   if(live&&live.currentHealth>0)next=resolveTriggeredAbilities(next,source.playerId,live,'CARD_DESTROYED',{sourceContext:event.sourceContext});
 }
 return next;
}
import {interceptImmediateBonusGold} from '../engine/reviewed-field-rules';

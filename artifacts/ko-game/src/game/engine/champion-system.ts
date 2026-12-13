import { isMinionAAbility } from '../champions/minion-a';
import { isEligibleForRandomPool } from '../cards/generation';
import { currentChampionAbility } from '../champions/types';
import {presentationHealingAfter} from "./presentation-health";
import { MINION_A_ID } from '../champions/minion-a';
import type { ActionResult } from '../actions/types';
import { actionFailure, actionSuccess } from '../actions/types';
import type {
  ChampionAbility,
  ChampionEffect,
} from '../champions/types';
import type { GameState } from '../types/game-state';
import { processChampionQuestEvents } from '../champions/quests';
import { validateCurrentPlayer } from './turn-system';
import { findDirectDeployedChampion } from './direct-champion';
import type { CardInstance } from '../cards/types';
import { applyEffect, hasMandatoryPlayerChoice, resolvePendingEffects } from '../effects/effect-engine';
import { directDeployChampionToken, validateLinkedChampionToken } from './champion-token';
import type { EventAttribution } from '../events/types';

function applyChampionEffect(
  state: GameState,
  playerId: string,
  championId: string,
  effect: ChampionEffect,
  sourceContext?: EventAttribution,
  sourceCard?: CardInstance,
): GameState {
  if (effect.type === 'SCRIPT') {
    return sourceCard ? applyEffect(state, playerId, sourceCard, effect) : state;
  }
  if (effect.type === 'STRUCTURED') return state;
  if (effect.type === 'DIRECT_DEPLOY_CHAMPION_TOKEN') {
    return directDeployChampionToken(
      state,
      playerId,
      championId,
      effect.cardDefinitionId,
    );
  }
  if (effect.type === 'GAIN_GOLD') {
    const intercepted=interceptImmediateBonusGold(state,playerId,effect.amount);if(intercepted)return intercepted;
    return {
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
          championId,
          source: { type: 'CHAMPION', championId },
          target: { type: 'PLAYER', playerId },
          reason: 'CHAMPION_ABILITY',
          amount: effect.amount,
          sourceContext,
        },
      ],
    };
  }

  return {
    ...state,
    players: state.players.map((player) => {
      if (player.id !== playerId || !player.champion) return player;
      const health = Math.min(
        player.maxHealth,
        player.health + effect.amount,
      );
      return {
        ...player,
        presentationHealing:presentationHealingAfter(player,player.health,health),
        health,
        champion: { ...player.champion, health },
      };
    }),
  };
}

function currentAbility(
  state: GameState,
  playerId: string,
): ChampionAbility | null {
  const champion = state.players.find(
    (player) => player.id === playerId,
  )?.champion;
  if (!champion) return null;
  return currentChampionAbility(champion);
}

function currentAbilityCost(state: GameState, playerId: string): number | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  const ability = currentAbility(state, playerId);
  if (!player?.champion || !ability) return null;
  return ability.cost ?? player.champion.abilityCost;
}

function hasFullGenerationCandidates(state:GameState):boolean {
  return state.minionACardPool?.some(card=>isEligibleForRandomPool(card,'FULL')) ?? false;
}

export function canUseChampionAbility(
  state: GameState,
  playerId: string,
): boolean {
  const player = state.players.find((candidate) => candidate.id === playerId);
  const cost = currentAbilityCost(state, playerId);
  return Boolean(
    state.status === 'IN_PROGRESS' &&
      state.activePlayerId === playerId &&
      player?.champion &&
      (!isMinionAAbility(state,{type:'USE_CHAMPION_ABILITY',playerId}) || hasFullGenerationCandidates(state)) &&
      !player.championAbilityUsedThisTurn &&
      cost !== null &&
      player.currentGold >= cost,
  );
}

export function useChampionAbility(
  state: GameState,
  playerId: string,
): ActionResult {
  if (state.targetingState?.active) {
    return actionFailure(state, 'TARGET_SELECTION_PENDING', '먼저 대상을 선택하세요.');
  }
  const turnFailure = validateCurrentPlayer(state, playerId);
  if (turnFailure) return turnFailure;
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player?.champion) {
    return actionFailure(
      state,
      'CHAMPION_NOT_SELECTED',
      '선택된 챔피언이 없습니다.',
    );
  }
  const ability = currentAbility(state, playerId);
  if (!ability) {
    return actionFailure(
      state,
      'CHAMPION_ABILITY_UNAVAILABLE',
      '사용할 수 있는 챔피언 능력이 없습니다.',
    );
  }
  if (isMinionAAbility(state,{type:'USE_CHAMPION_ABILITY',playerId}) && !hasFullGenerationCandidates(state)) return actionFailure(state, 'CHAMPION_ABILITY_UNAVAILABLE', '생성할 수 있는 카드 후보가 없습니다.');
  const abilityCost = ability.cost ?? player.champion.abilityCost;
  if (player.championAbilityUsedThisTurn) {
    return actionFailure(
      state,
      'CHAMPION_ABILITY_ALREADY_USED',
      '챔피언 능력은 턴당 한 번만 사용할 수 있습니다.',
    );
  }
  if (player.currentGold < abilityCost) {
    return actionFailure(state, 'NOT_ENOUGH_GOLD', '골드가 부족합니다.');
  }
  const effectSource: CardInstance = {
    instanceId: `champion-${player.champion.id}`,
    definitionId: `champion-${player.champion.id}`,
    cardType: 'WRESTLER', currentCost: 0, currentAttack: 0, currentHealth: 1,
    maxHealth: 1, keywords: [], abilities: [], boardSlot: null, enteredThisTurn: false,
    attacksUsedThisTurn: 0, activeUsedThisTurn: false, isSilenced: false,
    isStunned: false, dodgeAvailable: false, isChampionToken: false,
    isDirectDeployedChampion: false, isSilenceImmune: false, isGenerated: true, isToken: false,
  };
  const sourceContext: EventAttribution = {
    sourcePlayerId: playerId,
    sourceActionType: 'USE_CHAMPION_ABILITY',
    sourceChampionDefinitionId: player.champion.id,
    sourceChampionInstanceId: effectSource.instanceId,
    sourceAbilityId: ability.id,
    rootSourceEventId: `champion-ability:${playerId}:${state.events.length}`,
    causationId: `champion-ability:${playerId}:${state.events.length}`,
  };
  const structuredEffects = ability.effects.filter(
    (effect): effect is Extract<ChampionEffect, { type: 'STRUCTURED' }> => effect.type === 'STRUCTURED',
  );
  if (hasMandatoryPlayerChoice(state, playerId, effectSource, structuredEffects)) {
    return actionFailure(state, 'NO_VALID_TARGET', '선택 가능한 대상이 없습니다.');
  }
  const directDeployEffect = ability.effects.find(
    (effect) => effect.type === 'DIRECT_DEPLOY_CHAMPION_TOKEN',
  );
  const linkedDeployEffect = ability.effects.find(
    (effect) => effect.type === 'STRUCTURED' && effect.action === 'DEPLOY_CHAMPION_TOKEN',
  );
  if (linkedDeployEffect) {
    const tokenValidation = validateLinkedChampionToken(state, playerId);
    if (!tokenValidation.ok) {
      return actionFailure(state, tokenValidation.errorCode, tokenValidation.message);
    }
  }
  if (directDeployEffect) {
    if (findDirectDeployedChampion(state, playerId)) {
      return actionFailure(
        state,
        'DIRECT_CHAMPION_ALREADY_DEPLOYED',
        '챔피언이 이미 직접 출전했습니다.',
      );
    }
    if (player.board.every((card) => card !== null)) {
      return actionFailure(state, 'BOARD_FULL', '필드에 빈 자리가 없습니다.');
    }
  }

  const paidState: GameState = {
    ...state,
    players: state.players.map((candidate) =>
      candidate.id === playerId
        ? {
            ...candidate,
            currentGold:
              candidate.currentGold - abilityCost,
            championAbilityUsedThisTurn: true,
          }
        : candidate,
    ),
    events: [
      ...state.events,
      {
        type: 'GOLD_CHANGED',
        playerId,
        championId: player.champion.id,
        source: { type: 'PLAYER', playerId },
        target: { type: 'CHAMPION', championId: player.champion.id },
        reason: 'CHAMPION_ABILITY_COST',
          amount: -abilityCost,
          sourceContext,
      },
      {
        type: 'CHAMPION_ABILITY_USED',
        playerId,
        championId: player.champion.id,
        source: { type: 'CHAMPION', championId: player.champion.id },
        target: { type: 'PLAYER', playerId },
        reason: ability.id,
          sourceContext,
      },
    ],
  };

  const resolved = ability.effects.reduce(
    (nextState, effect) =>
      applyChampionEffect(
        nextState,
        playerId,
        player.champion!.id,
        effect,
          sourceContext,
          effectSource,
      ),
    paidState,
  );
  const afterEffects=[...structuredEffects,...(player.champion.abilityAfterEffects??[])];
  const afterNonStructured = afterEffects.length
    ? resolvePendingEffects({ ...resolved, targetingState: {
      active: true, playerId, sourceInstanceId: effectSource.instanceId, sourceCard: effectSource,
      effects: afterEffects, effectIndex: 0, selectedTargetIds: [], lastTargetIds: [],
      validTargetIds: [], minTargets: 0, maxTargets: 0, mandatory: true, cancelable: false,
      triggerContext: {
        sourceContext,
      },
    } })
    : resolved;
  return actionSuccess(processChampionQuestEvents(state, afterNonStructured));
}

/** Authoritative, serialized once-only start effect, shared by every match mode. */
export function resolveChampionGameStartAbility(state: GameState, playerId: string): GameState {
  const player = state.players.find(p => p.id === playerId);
  const champion = player?.champion, ability = champion?.gameStartAbility;
  if (!player || !champion || !ability || champion.gameStartAbilityResolved) return state;
  const effectSource: CardInstance = {
    instanceId: `champion-${player.champion!.id}`,
    definitionId: `champion-${player.champion!.id}`,
    cardType: 'WRESTLER', currentCost: 0, currentAttack: 0, currentHealth: 1,
    maxHealth: 1, keywords: [], abilities: [], boardSlot: null, enteredThisTurn: false,
    attacksUsedThisTurn: 0, activeUsedThisTurn: false, isSilenced: false,
    isStunned: false, dodgeAvailable: false, isChampionToken: false,
    isDirectDeployedChampion: false, isSilenceImmune: false, isGenerated: true, isToken: false,
  };
  const sourceContext: EventAttribution = { sourcePlayerId: playerId, sourceActionType: 'CHAMPION_GAME_START',
    sourceChampionDefinitionId: champion.id, sourceAbilityId: ability.id,
    rootSourceEventId: 'champion-start:' + playerId + ':' + champion.id };
  const marked: GameState = { ...state, players: state.players.map(p => p.id === playerId && p.champion
    ? { ...p, champion: { ...p.champion, gameStartAbilityResolved: true } } : p),
    events: [...state.events, { type: 'CHAMPION_GAME_START_ABILITY', playerId, championId: champion.id,
      source: { type: 'CHAMPION', championId: champion.id }, reason: ability.id, sourceContext }],
  };
  const resolved = ability.effects.reduce((next, effect) => applyChampionEffect(next, playerId, champion.id, effect, sourceContext, effectSource), marked);
  const structured = ability.effects.filter((e): e is Extract<ChampionEffect, { type: 'STRUCTURED' }> => e.type === 'STRUCTURED');
  return structured.length ? resolvePendingEffects({ ...resolved, targetingState: {
    active: true, playerId, sourceInstanceId: effectSource.instanceId, sourceCard: effectSource,
    effects: structured, effectIndex: 0, selectedTargetIds: [], lastTargetIds: [], validTargetIds: [], minTargets: 0,
    maxTargets: 0, mandatory: true, cancelable: false, triggerContext: { sourceContext },
  } }) : resolved;
}
import {interceptImmediateBonusGold} from './reviewed-field-rules';

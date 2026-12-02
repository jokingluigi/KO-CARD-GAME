import {isStandardChampion} from '../../../../../lib/game-engine/src/champion-usage';
import { validChampionChange } from '@workspace/effect-registry';
import type { CardInstance } from '../cards/types';
import type { GameState } from '../types/game-state';
import { MINION_A_ID, completeMinionACatalog } from '../champions/minion-a';
import { createChampionState } from '../champions/test-champions';
import { createDeterministicRandom, shuffle } from '../random/random';

/** Only the match authority's catalog may supply a replacement. Never accept a client definition. */
export function changeChampion(state: GameState, playerId: string, definitionId: string, sourceInstanceId: string): GameState {
  const owner = state.players.find(p => p.id === playerId);
  const definition = state.championPool?.find(c => c.id === definitionId && c.status !== 'DISABLED');
  if (state.status !== 'IN_PROGRESS' || !owner?.champion || owner.health <= 0 || !definition || owner.champion.id === definitionId) return state;
  const champion = createChampionState(definitionId, [structuredClone(definition)]);
  // Identity changes, not the player's resources. Old progress/awakening/ability overrides are not copied.
  champion.health = owner.health;
  champion.maxHealth = owner.maxHealth;
  champion.gameStartAbilityResolved = true;
  champion.finisherEventCursor = state.events.length + 1;
  const oldName = owner.champion.name;
  return {
    ...state,
    ...(definitionId === MINION_A_ID && !state.minionACardPool?.length
      ? {minionACardPool: completeMinionACatalog((state.cardPool ?? []).map(c => ({...c, text:c.rulesText, effectConfig:c.effectConfig ?? {}})))} : {}),
    players: state.players.map(p => p.id === playerId ? {...p, champion} : p),
    championQuestEventCursorByPlayer: {...state.championQuestEventCursorByPlayer, [playerId]: state.events.length + 1},
    championQuestProcessedEventIdentitiesByPlayer: {...state.championQuestProcessedEventIdentitiesByPlayer, [playerId]: []},
    latestQuestCompletedChampionId: state.latestQuestCompletedChampionId === owner.champion.id
      ? null : state.latestQuestCompletedChampionId,
    events: [...state.events, {type:'CHAMPION_CHANGED', playerId, championId:definitionId,
      source:{type:'CARD',cardInstanceId:sourceInstanceId}, target:{type:'CHAMPION',championId:definitionId},
      reason:`${oldName} → ${champion.name}`}],
  };
}

/** Fixed replacements also work in champion quests; a choice suspends its parent effects. */
export function beginChampionChange(state: GameState, playerId: string, source: CardInstance, values: unknown): GameState {
  if (!validChampionChange(values) || state.status !== 'IN_PROGRESS') return state;
  const owner = state.players.find(p => p.id === playerId);
  if (!owner?.champion || owner.health <= 0) return state;
  if (values.championDefinitionId) return changeChampion(state, playerId, values.championDefinitionId, source.instanceId);
  const pool = [...new Map((state.championPool ?? []).filter(c =>
    c.id !== owner.champion!.id && c.status !== 'DISABLED' &&
      (values.championRandomScope === 'FULL' || isStandardChampion(c) && (c.status === 'PUBLISHED' || c.status === undefined))).map(c => [c.id,c])).values()];
  pool.sort((a,b) => a.id.localeCompare(b.id));
  const choices = shuffle(pool, createDeterministicRandom(`${state.gameId}:${state.randomSeed ?? 0}:${source.instanceId}:${state.events.length}:champion`))
    .slice(0, values.championChoiceCount);
  if (!choices.length) return state;
  return {...state, targetingState:{active:true, playerId, sourceInstanceId:source.instanceId, sourceCard:source,
    effects:[], effectIndex:0, selectedTargetIds:[], lastTargetIds:[],
    validTargetIds:choices.map(c => `champion:${c.id}`), minTargets:1, maxTargets:1, mandatory:true, cancelable:false,
    championChoice:{definitionIds:choices.map(c => c.id)}, continuation:state.targetingState}};
}

export function selectChampionChange(state: GameState, targetId: string): GameState {
  const pending = state.targetingState;
  if (!pending?.championChoice || !pending.validTargetIds.includes(targetId)) return state;
  const id = targetId.startsWith('champion:') ? targetId.slice(9) : '';
  if (!pending.championChoice.definitionIds.includes(id)) return state;
  const changed = changeChampion(state, pending.playerId, id, pending.sourceInstanceId);
  return changed === state ? state : {...changed, targetingState:pending.continuation};
}

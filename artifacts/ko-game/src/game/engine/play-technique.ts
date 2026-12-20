import {battlefieldCardPlayed} from './battlefield-effects';
import {resolveCommittedTechnique} from "./resolve-technique";
import { conditionalCardUnavailableReason } from './keyword-rules';
import type { ActionResult } from '../actions/types';
import { actionFailure, actionSuccess } from '../actions/types';
import type { CardInstanceId } from '../cards/types';
import { hasMandatoryPlayerChoice, resolveQueuedEffectsForPlayedTechnique } from '../effects/effect-engine';
import type { GameState } from '../types/game-state';
import { validateCurrentPlayer } from './turn-system';
import { processChampionQuestEvents } from '../champions/quests';

/** Plays a technique only when it is directly cast from the player's hand. */
export function playTechniqueFromHand(
  state: GameState, playerId: string, cardInstanceId: CardInstanceId,
): ActionResult {
  if (state.targetingState?.active) return actionFailure(state, 'TARGET_SELECTION_PENDING', '먼저 대상을 선택하세요.');
  const turnFailure = validateCurrentPlayer(state, playerId);
  if (turnFailure) return turnFailure;
  const player = state.players.find((candidate) => candidate.id === playerId);
  const card = player?.hand.find((candidate) => candidate.instanceId === cardInstanceId);
  if (!player || !card || card.cardType !== 'TECHNIQUE') return actionFailure(state, 'CARD_NOT_IN_HAND', '사용할 수 없는 기술입니다.');

  const conditionFailure=conditionalCardUnavailableReason(state,playerId,card);
  if(conditionFailure)return actionFailure(state,'CARD_CONDITION_NOT_MET',conditionFailure);
  const queuedState = resolveQueuedEffectsForPlayedTechnique(state, playerId, cardInstanceId);
  const queuedPlayer = queuedState.players.find((candidate) => candidate.id === playerId);
  const queuedCard = queuedPlayer?.hand.find((candidate) => candidate.instanceId === cardInstanceId);
  if (!queuedPlayer || !queuedCard) return actionFailure(state, 'CARD_NOT_IN_HAND', '사용할 수 없는 기술입니다.');
  if (queuedPlayer.currentGold < queuedCard.currentCost) return actionFailure(state, 'NOT_ENOUGH_GOLD', '골드가 부족합니다.');
  // A technique never enters a board slot. Older saved techniques describe
  // their cast effect as ENTER_FIELD, so resolve that text when cast as well.
  const body = queuedCard.abilities
    .filter((ability) => ability.trigger === 'ACTIVE' || ability.trigger === 'ENTER_FIELD')
    .flatMap((ability) => ability.effects);
  if (hasMandatoryPlayerChoice(state, playerId, card, body)) {
    return actionFailure(state, 'NO_VALID_TARGET', '선택 가능한 대상이 없습니다.');
  }
  for (const source of player.board.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))) {
    const listenerEffects = source.abilities
      .filter((ability) => ability.trigger === 'TECHNIQUE_CAST')
      .flatMap((ability) => ability.effects);
    if (hasMandatoryPlayerChoice(state, playerId, source, listenerEffects)) {
      return actionFailure(state, 'NO_VALID_TARGET', '선택 가능한 대상이 없습니다.');
    }
  }
  const paid: GameState = {
    ...queuedState,
    players: queuedState.players.map((candidate) => candidate.id !== playerId ? candidate : {
      ...candidate, currentGold: candidate.currentGold - queuedCard.currentCost,
      hand: candidate.hand.filter((entry) => entry.instanceId !== cardInstanceId),
      // 사용한 주문은 소멸한다. 효과 진행에 필요한 출처는 선택 프레임의
      // sourceCard로 보존하며, 묘지나 제거 카드 보관 영역에는 넣지 않는다.
    }),
    events: [...queuedState.events, { type: 'GOLD_CHANGED', playerId, amount: -queuedCard.currentCost, reason: 'CARD_COST' }, { type: 'CARD_PLAYED', cardDefinitionId: card.definitionId, playerId, cardInstanceId, cardType: card.cardType,
      source: { type: 'PLAYER', playerId }, target: { type: 'CARD', cardInstanceId }, reason: 'PLAY_FROM_HAND',
      tags: card.tags ? [...card.tags] : [] }],
  };
  return actionSuccess(processChampionQuestEvents(state, resolveCommittedTechnique(battlefieldCardPlayed(paid,playerId),playerId,queuedCard,true)));
}

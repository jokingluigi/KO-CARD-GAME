import {activeBattlefieldEffect} from './battlefield';
import {championTokenSilenceImmune} from '../cards/silence-immunity';
import {getCardDefinition} from '../cards/test-cards';
import { draftBaseline } from '../cards/draft-mutation';
import type { ActionResult } from '../actions/types';
import { actionFailure, actionSuccess } from '../actions/types';
import type { CardInstance, CardInstanceId } from '../cards/types';
import { getActiveAbility, hasMandatoryPlayerChoice, resolveActiveAbility } from '../effects/effect-engine';
import type { GameState } from '../types/game-state';
import { validateCurrentPlayer } from './turn-system';
import { processChampionQuestEvents } from '../champions/quests';
import { removeGrantedCardText } from '../cards/granted-text';

function updateBoardCard(
  state: GameState,
  cardInstanceId: CardInstanceId,
  update: (card: NonNullable<GameState['players'][number]['board'][number]>) =>
    NonNullable<GameState['players'][number]['board'][number]>,
): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      board: player.board.map((card) =>
        card?.instanceId === cardInstanceId ? update(card) : card,
      ) as typeof player.board,
    })),
  };
}

export function isCardSilenceImmune(state:GameState,card:NonNullable<GameState['players'][number]['board'][number]>):boolean {
 const definition=state.cardPool?.find(d=>d.id===card.definitionId)??state.minionACardPool?.find(d=>d.id===card.definitionId)??getCardDefinition(card.definitionId);
 return Boolean(card.isSilenceImmune)||championTokenSilenceImmune(card,definition);
}

export function silenceCard(
  state: GameState,
  cardInstanceId: CardInstanceId,
  zones:readonly string[]=['BOARD'],
): GameState {
  const update=(card:CardInstance):CardInstance=>{
    if (isCardSilenceImmune(state,card)) return card;
    const definition = state.cardPool?.find(item => item.id === card.definitionId);
    const draft = card.draftMutation ? draftBaseline(card, definition) : undefined;
    const attack = (card.awakening?.baseAttack ?? draft?.attack ?? definition?.attack ?? card.baseAttack ?? card.currentAttack);
    const maxHealth = (card.awakening?.baseHealth ?? draft?.health ?? definition?.health ?? card.baseHealth ?? card.maxHealth);
    const bonus=activeBattlefieldEffect(state)?.type==='BUFF_SILENCED' && card.cardType==='WRESTLER'?2:0;
    return {
      ...removeGrantedCardText(card),
      grantedTags: undefined,
      isSilenced: true,
      currentAttack: Math.max(0, attack)+bonus,
      maxHealth: Math.max(1, maxHealth)+bonus,
      currentHealth: Math.min(card.currentHealth, Math.max(1, maxHealth))+bonus,
      temporaryStatModifiers: [],
      temporaryKeywordGrants: [],
      statHistory: [],
    visualStatHistory: [],
      keywords: [],
      dodgeAvailable: false,
      dodgeCharges: 0,
      countdownRemaining: undefined,
      countdownResolved: undefined,
      countdownLastTickTurn: undefined,
    };
  };
  return {...state,players:state.players.map(player=>({...player,
    board:zones.includes('BOARD')?player.board.map(card=>card?.instanceId===cardInstanceId?update(card):card) as typeof player.board:player.board,
    hand:zones.includes('HAND')?player.hand.map(card=>card.instanceId===cardInstanceId?update(card):card):player.hand,
    deck:zones.includes('DECK')?player.deck.map(card=>card.instanceId===cardInstanceId?update(card):card):player.deck,
  }))};
}

/**
 * '공격력이 0이 된 적 선수는 침묵' 같은 규칙용: 진짜 침묵(키워드·회피·카운트다운·부여 효과까지 제거)을 걸되,
 * 침묵이 약화(공격력 감소)까지 지워 공격력이 되살아나지 않게 지금 공격력을 유지한다. (2026-12-09)
 */
export function silenceKeepingAttack(state: GameState, cardInstanceId: CardInstanceId): GameState {
  const before = state.players.flatMap((p) => p.board).find((c) => c?.instanceId === cardInstanceId);
  if (!before) return state;
  const silenced = silenceCard(state, cardInstanceId);
  const bonus=activeBattlefieldEffect(state)?.type==='BUFF_SILENCED'?2:0;
  return updateBoardCard(silenced, cardInstanceId, (card) =>
    card.isSilenced ? { ...card, currentAttack: Math.min(card.currentAttack-bonus, Math.max(0, before.currentAttack))+bonus } : card);
}

export function setCardStunned(
  state: GameState,
  cardInstanceId: CardInstanceId,
  isStunned: boolean,
): GameState {
  return updateBoardCard(state, cardInstanceId, (card) => ({
    ...card,
    isStunned,
  }));
}

export function useActiveAbility(
  state: GameState,
  playerId: string,
  cardInstanceId: CardInstanceId,
): ActionResult {
  if (state.targetingState?.active) return actionFailure(state, 'TARGET_SELECTION_PENDING', '먼저 대상을 선택하세요.');
  const turnFailure = validateCurrentPlayer(state, playerId);
  if (turnFailure) return turnFailure;

  const player = state.players.find((candidate) => candidate.id === playerId);
  const card = player?.board.find(
    (candidate) => candidate?.instanceId === cardInstanceId,
  );

  if (!card || !getActiveAbility(card)) {
    return actionFailure(
      state,
      'ACTIVE_NOT_AVAILABLE',
      '사용할 수 있는 액티브 능력이 없습니다.',
    );
  }
  if (card.activeUsed || card.activeUsedThisTurn) {
    return actionFailure(
      state,
      'ACTIVE_ALREADY_USED',
      '이미 액티브 능력을 사용했습니다. 필드에 있는 동안 한 번만 사용할 수 있습니다.',
    );
  }
  if (card.enteredThisTurn || card.enteredOnTurn === state.turn) {
    return actionFailure(state, 'SUMMONED_THIS_TURN', '등장한 턴에는 액티브 능력을 사용할 수 없습니다. 다음 자기 턴부터 사용할 수 있습니다.');
  }

  const active = getActiveAbility(card)!;
  if (hasMandatoryPlayerChoice(state, playerId, card, active.effects)) {
    return actionFailure(state, 'NO_VALID_TARGET', '선택 가능한 대상이 없습니다.');
  }
  const resolved = resolveActiveAbility(state, playerId, card);
  return actionSuccess(
    processChampionQuestEvents(
      state,
      resolved,
    ),
  );
}

export function canUseActiveAbility(
  state: GameState,
  playerId: string,
  cardInstanceId: CardInstanceId,
): boolean {
  if (
    state.status !== 'IN_PROGRESS' ||
    state.activePlayerId !== playerId
  ) {
    return false;
  }
  const player = state.players.find((candidate) => candidate.id === playerId);
  const card = player?.board.find(
    (candidate) => candidate?.instanceId === cardInstanceId,
  );
  return Boolean(
    card &&
      !card.enteredThisTurn && card.enteredOnTurn !== state.turn &&
      !card.activeUsed && !card.activeUsedThisTurn &&
      getActiveAbility(card),
  );
}

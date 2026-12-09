import {activateBattlefield} from './battlefield';
import {battlefieldTurnEnd} from './battlefield-effects';
import { hasPendingHandAddition } from './hand-addition';
import { bonusGoldInterceptors,interceptImmediateBonusGold } from './reviewed-field-rules';
import { resolveChampionGameStartAbility } from './champion-system';
import { healNewCardAware } from './new-card-rules';
import { resumeCountdownTurnStart } from './countdown';
import type { GameState, PlayerState } from '../types/game-state';
import type { CardInstance } from '../cards/types';
import { normalizeCardForZone } from '../cards/zone-state';
import { getActiveCardAbilities, getActiveCardKeywords } from '../cards/granted-text';
import type { GameMediaCatalog } from '../media';
import type { ActionResult } from '../actions/types';
import { actionFailure, actionSuccess } from '../actions/types';
import type { RandomSource } from '../random/random';
import { MAX_DECK_SIZE, MIN_DECK_SIZE } from '../rules/constants';
import { drawCard } from './draw-card';
import { defaultRandom, shuffle } from '../random/random';
import { processChampionQuestEvents } from '../champions/quests';
import { applyEffect, resolveStateBasedDeaths, resolveDueDelayedEffects, resolvePendingEffects, resolveTriggeredAbilities } from '../effects/effect-engine';

function expireOwnerStartHealth(card:CardInstance):CardInstance {
 const expired=card.temporaryStatModifiers?.filter(modifier=>modifier.untilOwnerTurnStart) ?? [];
 if(!expired.length)return card;
 const health=expired.reduce((total,modifier)=>total+modifier.amount,0);
 return {...card,currentHealth:card.currentHealth-health,maxHealth:Math.max(1,card.maxHealth-health),
   temporaryStatModifiers:card.temporaryStatModifiers?.filter(modifier=>!modifier.untilOwnerTurnStart)};
}

function beginPlayerTurn(state: GameState, playerId: string): GameState {
  state=activateBattlefield(state);
  const player = state.players.find((candidate) => candidate.id === playerId);

  if (!player) {
    throw new Error(`플레이어를 찾을 수 없습니다: ${playerId}`);
  }

  const personalTurn = player.personalTurn + 1;
  const baseTurnGold = Math.min(personalTurn, 6);
  const requestedBonus=player.nextTurnGoldBonus+(player.champion?.finisherGoldBonus??0);
  const interceptors = requestedBonus > 0 ? bonusGoldInterceptors(state, playerId) : [];
  const paidBonus = interceptors.length ? 0 : requestedBonus;
  const currentGold = baseTurnGold + paidBonus;
  const turnStartedState: GameState = {
    ...state,
    players: state.players.map((candidate) =>
      candidate.id === playerId
        ? {
            ...candidate,
            personalTurn,
            currentGold,
            turnGoldBonus: paidBonus,
            nextTurnGoldBonus: 0,
             championAbilityUsedThisTurn: false,
            board: candidate.board.map((card) =>
              card
                ? {
                    ...expireOwnerStartHealth(card),
                    enteredThisTurn: false,
                    entryDefenseActive: false,
                    attacksUsedThisTurn: 0,
                    extraWrestlerAttacksThisTurn:0,
                     activeUsed: Boolean(card.activeUsed || card.activeUsedThisTurn),
                     activeUsedThisTurn: false,
                  }
                : null,
            ) as typeof candidate.board,
          }
        : candidate,
    ),
    events: [
      ...state.events,
      {
        type: 'TURN_STARTED',
        playerId,
        source: { type: 'SYSTEM' },
        target: { type: 'PLAYER', playerId },
        reason: 'TURN_START',
      },
      {
        type: 'GOLD_CHANGED',
        playerId,
        source: { type: 'SYSTEM' },
        target: { type: 'PLAYER', playerId },
        reason: 'TURN_REFRESH',
        amount: currentGold - player.currentGold,
      },
    ],
  };

  const afterInterception = interceptors.filter(i=>!i.steal).reduce((next, interceptor) => {
    const live = next.players.find(p=>p.id===interceptor.playerId)?.board.find(c=>c?.instanceId===interceptor.cardInstanceId);
    return live ? applyEffect(next,interceptor.playerId,live,{type:'STRUCTURED',action:'BUFF',target:{zone:'BOARD',owner:'SELF',selection:'SELF',count:1},values:{attack:player.nextTurnGoldBonus,health:player.nextTurnGoldBonus}}) : next;
  }, interceptImmediateBonusGold(turnStartedState,playerId,player.nextTurnGoldBonus)??turnStartedState);
  // Expiring owner-turn health can retire a wrestler whose effects end the
  // game. Do not continue into the normal draw or queued turn effects.
  const afterDeaths = resolveStateBasedDeaths(afterInterception);
  if (afterDeaths.status === 'FINISHED') return afterDeaths;
  const afterDraw = drawCard(afterDeaths, playerId);
  if (afterDraw.status === 'FINISHED') return afterDraw;
  const afterDelayed = resolveDueDelayedEffects(afterDraw, 'TURN_START', playerId);
  if (afterDelayed.status === 'FINISHED') return afterDelayed;
  const turnStartPlayer = afterDelayed.players.find((candidate) => candidate.id === playerId);
  const turnStartCards = [
    ...(turnStartPlayer?.board.filter((card): card is CardInstance => card !== null) ?? []),
    ...(turnStartPlayer?.hand.filter((card) => getActiveCardAbilities(card).some((ability) => ability.trigger === 'TURN_START' && ability.condition?.type === 'SOURCE_IN_HAND')) ?? []),
  ];
  // All owner-turn effects share the resumable queue. A later card must not
  // replace an earlier card's mandatory target selection.
  return resumeCountdownTurnStart({...afterDelayed,pendingCountdownTurnStart:{turn:state.turn,playerId,
    steps:[...(afterDelayed.battlefield ? [{instanceId:'battlefield',trigger:'BATTLEFIELD' as const}] : []), ...turnStartCards.flatMap(card=>[
      {instanceId:card.instanceId,trigger:'COUNTDOWN' as const},
      {instanceId:card.instanceId,trigger:'TURN_START' as const},
    ])]}});
}

function drawOpeningHand(
  state: GameState,
  playerId: string,
  cardCount: number,
): GameState {
  let nextState = state;

  for (let count = 0; count < cardCount; count += 1) {
    nextState = drawCard(nextState, playerId);
  }

  return nextState;
}

export function prepareDecks(
  state: GameState,
  random?: RandomSource,
  options: { flexibleDeckPlayerId?: string; flexibleDeckPlayerIds?: readonly string[] } = {},
): GameState {
  for (const player of state.players) {
    if ((player.id === options.flexibleDeckPlayerId || options.flexibleDeckPlayerIds?.includes(player.id)) && player.deck.length >= 1 && player.deck.length <= 100) continue;
    if (
      player.deck.length < MIN_DECK_SIZE ||
      player.deck.length > MAX_DECK_SIZE
    ) {
      throw new Error(
        `덱은 정확히 ${MIN_DECK_SIZE}장이어야 합니다: ${player.id}`,
      );
    }
  }

  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      deck: shuffle(player.deck.map((card) => normalizeCardForZone(card, 'DECK')), random),
    })),
  };
}

export function dealOpeningHands(state: GameState): GameState {
  const firstPlayer = state.players[0];
  const secondPlayer = state.players[1];
  const firstPlayerDealt = drawOpeningHand(state, firstPlayer.id, 3);
  return drawOpeningHand(firstPlayerDealt, secondPlayer.id, 4);
}

function resolveOpening(state:GameState):GameState {
  let next=state;
  while(next.pendingOpening && !next.targetingState?.active){
    const pending=next.pendingOpening;
    if(pending.phase==='EFFECTS'){
      const [task,...remaining]=pending.tasks;
      if(!task){next={...next,pendingOpening:{...pending,phase:'DRAW'}};continue;}
      next={...next,pendingOpening:{...pending,tasks:remaining}};
      if(!task.instanceId)next=resolveChampionGameStartAbility(next,task.playerId);
      else {const owner=next.players.find(p=>p.id===task.playerId);const card=[...(owner?.hand??[]),...(owner?.deck??[])].find(c=>c.instanceId===task.instanceId);if(card&&getActiveCardAbilities(card).some(a=>a.trigger==='GAME_START'))next=resolveTriggeredAbilities(next,task.playerId,card,'GAME_START');}
      if(next.targetingState?.active&&!hasPendingHandAddition(next))throw new Error('게임 시작 효과는 자동으로 완료되어야 합니다.');
    }else{
      const [playerId,...remaining]=pending.draws;
      if(!playerId)return {...next,pendingOpening:undefined};
      next=drawCard({...next,pendingOpening:{...pending,draws:remaining}},playerId);
    }
  }
  return next;
}
function resolveGameStartAbilities(state:GameState):GameState {
  return resolveOpening({...state,pendingOpening:{phase:'EFFECTS',tasks:state.players.flatMap(p=>[{playerId:p.id},...[...p.deck,...p.hand].map(c=>({playerId:p.id,instanceId:c.instanceId}))]),draws:[...Array(3).fill(state.players[0].id),...Array(4).fill(state.players[1].id)]}});
}
export function resumeDeferredOpening(state:GameState):GameState {
  if(!state.pendingOpening||state.targetingState?.active||state.status==='FINISHED')return state;
  const resolved=resolveOpening(state);
  return resolved.pendingOpening||resolved.targetingState?.active?resolved:processChampionQuestEvents(state,beginPlayerTurn(resolved,resolved.players[0].id));
}

export function isCurrentPlayer(
  state: GameState,
  playerId: string,
): boolean {
  return state.activePlayerId === playerId;
}

export function validateCurrentPlayer(
  state: GameState,
  playerId: string,
): ActionResult | null {
  return isCurrentPlayer(state, playerId)
    ? null
    : actionFailure(state, 'NOT_YOUR_TURN', '상대의 턴입니다.');
}

export function startGame(
  state: GameState,
  random?: RandomSource,
  mediaCatalog?: GameMediaCatalog,
  options: { flexibleDeckPlayerId?: string; flexibleDeckPlayerIds?: readonly string[] } = {},
): GameState {
  if (state.players.length !== 2) {
    throw new Error('게임을 시작하려면 플레이어가 정확히 2명이어야 합니다.');
  }

  if (state.activePlayerId !== null) {
    throw new Error('이미 시작된 게임입니다.');
  }

  const preparedState = resolveGameStartAbilities(prepareDecks(state, random, options));
  const firstPlayer = preparedState.players[0];
  const mediaRandom = random ?? defaultRandom;
  const backgroundId = mediaCatalog?.backgrounds.length
    ? mediaCatalog.backgrounds[Math.floor(mediaRandom() * mediaCatalog.backgrounds.length)]!.id
    : null;
  const bgmId = mediaCatalog?.bgms.length
    ? mediaCatalog.bgms[Math.floor(mediaRandom() * mediaCatalog.bgms.length)]!.id
    : null;

  const startedState: GameState = {
    ...preparedState,
    backgroundId,
    bgmId,
    turn: 1,
    activePlayerId: firstPlayer.id,
    status: 'IN_PROGRESS',
  };

  if(startedState.pendingOpening)return startedState;
  return processChampionQuestEvents(
    startedState,
    beginPlayerTurn(startedState, firstPlayer.id),
  );
}

export function endTurn(
  state: GameState,
  actingPlayerId: string,
): ActionResult {
  if (state.status !== 'IN_PROGRESS') {
    return actionFailure(
      state,
      'GAME_NOT_IN_PROGRESS',
      '진행 중인 게임에서만 턴을 종료할 수 있습니다.',
    );
  }
  if (state.targetingState?.active) {
    return actionFailure(state, 'TARGET_SELECTION_PENDING', '먼저 대상을 선택하세요.');
  }
  const turnFailure = validateCurrentPlayer(state, actingPlayerId);
  if (turnFailure) {
    return turnFailure;
  }

  const currentPlayerIndex = state.players.findIndex(
    (player) => player.id === actingPlayerId,
  );
  const nextPlayerIndex = (currentPlayerIndex + 1) % state.players.length;
  const nextPlayer = state.players[nextPlayerIndex];

  const turnedState: GameState = {
    ...state,
    turn: state.turn + 1,
    activePlayerId: nextPlayer.id,
    players: state.players.map((player) => {
      const expireKeywords = (card: CardInstance): CardInstance => {
        const expired = card.temporaryKeywordGrants?.filter(g => g.untilTurn <= state.turn) ?? [];
        return expired.length ? { ...card, keywords: card.keywords.filter(k => !expired.some(g => g.keyword === k)), temporaryKeywordGrants: card.temporaryKeywordGrants?.filter(g => g.untilTurn > state.turn) } : card;
      };
      if(player.champion?.abilityOverrideExpiresAtTurn!==undefined && player.champion.abilityOverrideExpiresAtTurn<=state.turn)player={...player,champion:{...player.champion,abilityOverride:undefined,abilityOverrideExpiresAtTurn:undefined}};
      player = { ...player, board: player.board.map(c => c ? expireKeywords(c) : c) as typeof player.board, hand: player.hand.map(expireKeywords), deck: player.deck.map(expireKeywords) };
      if (player.id === actingPlayerId) {
        const expireTemporaryStats = (card: CardInstance, zone: 'HAND' | 'DECK' | 'BOARD'): CardInstance => {
          const modifiers = card.temporaryStatModifiers ?? [];
          const expired = modifiers.filter((modifier) => modifier.untilTurn === state.turn);
          if (!expired.length) return card;
          const remaining = modifiers.filter((modifier) => modifier.untilTurn !== state.turn);
          const expiredCard = expired.reduce((next, modifier) => {
            if (modifier.stat === 'cost') {
              return { ...next, currentCost: Math.max(0, next.currentCost - modifier.amount) };
            }
            if (modifier.stat === 'attack') {
              return { ...next, currentAttack: next.currentAttack - modifier.amount };
            }
            return {
              ...next,
              currentHealth: Math.max(0, next.currentHealth - modifier.amount),
              maxHealth: Math.max(1, next.maxHealth - modifier.amount),
            };
          }, { ...card, temporaryStatModifiers: remaining });
          return normalizeCardForZone(expiredCard, zone);
        };
        const expireTemporaryCost = (card: CardInstance) =>
          card.temporaryCostUntilTurn === state.turn
            ? { ...card, currentCost: card.baseCost ?? card.currentCost, temporaryCostUntilTurn: undefined }
            : card;
        const expireTemporaryModifiers = (card: CardInstance, zone: 'HAND' | 'DECK' | 'BOARD') =>
          expireTemporaryCost(expireTemporaryStats(card, zone));
        return {
          ...player,
          currentGold: 0,
           board: player.board.map((card) =>
             card ? (() => { const expired = expireTemporaryModifiers(card, 'BOARD'); return { ...expired, isStunned: false, enteredThisTurn: false, currentHealth: expired.currentHealth }; })() : null,
          ) as typeof player.board,
           hand: player.hand.map((card) => expireTemporaryModifiers(card, 'HAND')),
           deck: player.deck.map((card) => expireTemporaryModifiers(card, 'DECK')),
        };
      }

      const expired = player;
      return expired;
    }),
    events: [
      ...state.events,
      {
        type: 'TURN_ENDED',
        playerId: actingPlayerId,
        source: { type: 'PLAYER', playerId: actingPlayerId },
        target: { type: 'PLAYER', playerId: actingPlayerId },
        reason: 'END_TURN',
      },
      {
        type: 'GOLD_CHANGED',
        playerId: actingPlayerId,
        source: { type: 'SYSTEM' },
        target: { type: 'PLAYER', playerId: actingPlayerId },
        reason: 'TURN_ENDED',
        amount: -state.players[currentPlayerIndex].currentGold,
      },
    ],
  };

  const resolveTurnEndPass = (passState: GameState) => {
    const owner = passState.players.find((player) => player.id === actingPlayerId);
    const cards = [
      ...(owner?.board.filter((card): card is CardInstance => card !== null) ?? []),
      ...(owner?.hand.filter((card) => getActiveCardAbilities(card).some((ability) => ability.trigger === 'TURN_END' && ability.condition?.type === 'SOURCE_IN_HAND')) ?? []),
    ];
    return cards.reduce((nextState, card) => {
        if(nextState.status==='FINISHED')return nextState;
        const currentPlayer = nextState.players.find((player) => player.id === actingPlayerId);
        const currentCard = currentPlayer?.board.find((candidate) => candidate?.instanceId === card.instanceId)
          ?? currentPlayer?.hand.find((candidate) => candidate.instanceId === card.instanceId);
        if (!currentCard) return nextState;
        const triggered = resolveTriggeredAbilities(nextState, actingPlayerId, currentCard, 'TURN_END');
        return triggered !== nextState && triggered.targetingState?.active ? resolvePendingEffects(triggered) : triggered;
      }, passState);
  };
  let regenerated = turnedState;
  for (const owner of turnedState.players) for (const card of owner.board) {
    if (card && getActiveCardKeywords(card).includes('REGEN')) regenerated = healNewCardAware(regenerated, owner.id, 2, card.instanceId);
  }
  const afterTurnEnd = resolveTurnEndPass(regenerated);
  const repeatCount = afterTurnEnd.players
    .find((player) => player.id === actingPlayerId)
    ?.board
    .filter((card): card is NonNullable<typeof card> => Boolean(card))
    .flatMap((card) => getActiveCardAbilities(card)
      .filter((ability) => ability.trigger === 'TURN_END')
      .flatMap((ability) => ability.effects))
    .filter((effect) => effect.type === 'STRUCTURED' && effect.action === 'REPEAT_TURN_END')
    .length ?? 0;
  let afterRepeated = afterTurnEnd;
  for (let repeat = 0; repeat < repeatCount; repeat += 1) {
    afterRepeated = resolveTurnEndPass(afterRepeated);
  }

  const scheduled = battlefieldTurnEnd(resolveDueDelayedEffects(afterRepeated, 'TURN_END', actingPlayerId),actingPlayerId);
  if (scheduled.status === 'FINISHED') return actionSuccess(processChampionQuestEvents(state, scheduled));
  const afterScheduled = { ...scheduled, pendingCardEffects: scheduled.pendingCardEffects?.filter(effect => effect.expiresAtTurn === undefined || effect.expiresAtTurn > state.turn) };
  if(afterScheduled.targetingState?.active)return actionSuccess(processChampionQuestEvents(state,{...afterScheduled,pendingNextTurnStart:{playerId:nextPlayer.id}}));
  return actionSuccess(
    processChampionQuestEvents(
      state,
      beginPlayerTurn(afterScheduled, nextPlayer.id),
    ),
  );
}

export function resumeDeferredTurnStart(state:GameState):GameState {
 const pending=state.pendingNextTurnStart;if(!pending||state.targetingState?.active||state.status!=='IN_PROGRESS')return state;
 const settled=battlefieldTurnEnd(state,state.players.find(p=>p.id!==pending.playerId)!.id);
 if(settled.targetingState?.active||settled.status!=='IN_PROGRESS')return settled;
 return processChampionQuestEvents(state,beginPlayerTurn({...settled,pendingNextTurnStart:undefined},pending.playerId));
}

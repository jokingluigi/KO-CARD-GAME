import {battlefieldDamage} from './battlefield';
import {activeBattlefieldEffect} from './battlefield';
import { getActiveCardAbilities } from '../cards/granted-text';
import { hasNewCardRule, silenceDamageReduction, madokawaIncomingBonus } from './new-card-rules';
import { keywordDamage, healLifesteal, hasEntryDefense } from './keyword-rules';
import type { CardInstance, CardInstanceId } from '../cards/types';
import type { ActionErrorCode, ActionResult } from '../actions/types';
import { actionFailure, actionSuccess } from '../actions/types';
import type { GameState } from '../types/game-state';
import type { EventAttribution } from '../events/types';
import { validateCurrentPlayer } from './turn-system';
import {
  applyEffect,
  getDamageModifierBonus,
  hasKeyword,
  resolveBoardListeners,
  resolveStateBasedDeaths,
  resolvePendingEffects,
  resolveTriggeredAbilities,
  resolveRegisteredRuleListeners,
  appendEffectContinuation,
} from '../effects/effect-engine';
import { processChampionQuestEvents } from '../champions/quests';
import { checkpointAwakening, hasAwakeningInvulnerability, hasAwakeningPassive, prepareAwakeningCounter, resolveAwakeningCounter } from '../champions/awakening';
import { findDirectDeployedChampion, isChampionProtectedByToken } from './direct-champion';

export type AttackTarget =
  | {
      type: 'WRESTLER';
      playerId: string;
      cardInstanceId: CardInstanceId;
    }
  | {
      type: 'PLAYER';
      playerId: string;
    };

function findBoardCard(
  state: GameState,
  playerId: string,
  cardInstanceId: CardInstanceId,
) {
  const player = state.players.find((candidate) => candidate.id === playerId);
  const card = player?.board.find(
    (candidate) => candidate?.instanceId === cardInstanceId,
  );

  return player && card ? { player, card } : null;
}

export type AttackLegality =
  | { allowed: true }
  | { allowed: false; reasonCode: ActionErrorCode; message: string };

export function getAttackLegality(
  state: GameState,
  playerId: string,
  cardInstanceId: CardInstanceId,
): AttackLegality {
  if (state.targetingState?.active) {
    return {
      allowed: false,
      reasonCode: 'TARGET_SELECTION_PENDING',
      message: '먼저 대상을 선택하세요.',
    };
  }
  if (state.activePlayerId !== playerId) {
    return {
      allowed: false,
      reasonCode: 'NOT_YOUR_TURN',
      message: '내 턴에만 공격할 수 있습니다.',
    };
  }
  if (state.status !== 'IN_PROGRESS') {
    return {
      allowed: false,
      reasonCode: 'GAME_NOT_IN_PROGRESS',
      message: '진행 중인 게임에서만 공격할 수 있습니다.',
    };
  }
  const entry = findBoardCard(state, playerId, cardInstanceId);
  if (!entry) {
    return {
      allowed: false,
      reasonCode: 'INVALID_ATTACK_TARGET',
      message: '공격할 수 없는 선수입니다.',
    };
  }
  if (hasKeyword(entry.card, "CANNOT_ATTACK")) return { allowed: false, reasonCode: "CARD_CANNOT_ATTACK", message: "공격불가 키워드를 가진 선수는 공격을 선언할 수 없습니다." };
  if (entry.card.isStunned) {
    return {
      allowed: false,
      reasonCode: 'CARD_STUNNED',
      message: '기절한 선수는 공격할 수 없습니다.',
    };
  }

  const maximumAttacks = hasKeyword(entry.card, 'MULTI_STRIKE') ? 2 : 1;
  if (entry.card.attacksUsedThisTurn >= maximumAttacks && !(entry.card.extraWrestlerAttacksThisTurn??0)) {
    return {
      allowed: false,
      reasonCode: 'ATTACK_ALREADY_USED',
      message: '이 선수는 이번 턴에 더 이상 공격할 수 없습니다.',
    };
  }

  if (
    entry.card.enteredThisTurn &&
    !hasKeyword(entry.card, 'RUSH') &&
    !hasKeyword(entry.card, 'SURPRISE')
  ) {
    return {
      allowed: false,
      reasonCode: 'SUMMONED_THIS_TURN',
      message: '이 선수는 이번 턴에 공격할 수 없습니다.',
    };
  }

  const opponent = state.players.find((player) => player.id !== playerId);
  const hasOpponentWrestler = Boolean(opponent?.board.some((card) => card !== null));
  const canAttackChampion = Boolean(
    opponent && entry.card.attacksUsedThisTurn < maximumAttacks &&
      !isChampionProtectedByToken(state, opponent.id) &&
      !(hasOpponentWrestler && !entry.card.isAbilityDisabled && getActiveCardAbilities(entry.card).some(ability => 'cannotAttackChampionWhileEnemyBoardOccupied' in ability && ability.cannotAttackChampionWhileEnemyBoardOccupied)) &&
      (!entry.card.enteredThisTurn || hasKeyword(entry.card, 'RUSH') || !hasKeyword(entry.card, 'SURPRISE')),
  );
  if (!hasOpponentWrestler && !canAttackChampion) {
    return {
      allowed: false,
      reasonCode: 'NO_VALID_TARGET',
      message: '공격할 수 있는 대상이 없습니다.',
    };
  }

  return { allowed: true };
}

export function canSelectAsAttacker(
  state: GameState,
  playerId: string,
  cardInstanceId: CardInstanceId,
): boolean {
  return getAttackLegality(state, playerId, cardInstanceId).allowed;
}

function retireDefeatedWrestlers(
  state: GameState,
  causeEventStartIndex?: number,
): GameState {
  return resolveStateBasedDeaths(state, undefined, causeEventStartIndex);
}

function receiveDamage(
  card: NonNullable<GameState['players'][number]['board'][number]>,
  amount: number,
) {
  if (card.isTrainingDummy) return { ...card, currentHealth: 1 };
  const dodgeCharges = Math.max(
    card.dodgeCharges ?? 0,
    card.dodgeAvailable ? 1 : 0,
  );
  if (
    amount > 0 &&
    dodgeCharges > 0 &&
    hasKeyword(card, 'DODGE')
  ) {
    return {
      ...card,
      dodgeAvailable: dodgeCharges > 1,
      dodgeCharges: dodgeCharges - 1,
    };
  }

  return { ...card, currentHealth: card.currentHealth - amount };
}

/**
 * '직접 타격을 당할 때' 반격으로 공격자가 먼저 쓰러진 경우 (대표님 결정 2026-12-23):
 * 공격은 무효가 되지 않는다. 공격자의 타격은 반격과 같은 순간에 들어간 것으로 보고,
 * 기록 순서도 '공격 → 타격 → 반격'이 되도록 반격 기록 앞에 끼워 넣는다(화면 연출이 이 순서로 나온다).
 */
function landStrikeAfterCounter(
  beforeCounter: GameState,
  afterCounter: GameState,
  attackingPlayerId: string,
  attacker: CardInstance,
  defendingPlayerId: string,
  defender: CardInstance,
): GameState {
  const prevented = Boolean(afterCounter.preventedDamageTargetIds?.includes(defender.instanceId)) || hasEntryDefense(defender, afterCounter.turn);
  let amount = attacker.currentAttack + getDamageModifierBonus(beforeCounter, attackingPlayerId, attacker);
  amount = keywordDamage(defender, Math.max(0, amount + (amount > 0 ? madokawaIncomingBonus(afterCounter, defendingPlayerId, defender) : 0) - silenceDamageReduction(defender, attacker)), afterCounter.turn, 'COMBAT', afterCounter);
  const dodges = !prevented && amount > 0 && defender.dodgeAvailable && hasKeyword(defender, 'DODGE');
  const dealt = prevented || dodges ? 0 : amount;
  const combatEventId = `combat:${afterCounter.gameId}:${afterCounter.turn}:${beforeCounter.events.length}`;
  const snapshot = (card: CardInstance, playerId: string) => ({ playerId, cardInstanceId: card.instanceId, cardType: card.cardType ?? 'WRESTLER' as const, boardSlot: card.boardSlot, currentAttack: card.currentAttack, currentHealth: card.currentHealth });
  const strike: GameState['events'] = [
    { type: 'ATTACK_DECLARED', playerId: attackingPlayerId, cardInstanceId: attacker.instanceId,
      source: { type: 'CARD', cardInstanceId: attacker.instanceId }, target: { type: 'CARD', cardInstanceId: defender.instanceId },
      reason: 'BASIC_ATTACK', sourceSnapshot: snapshot(attacker, attackingPlayerId), targetSnapshot: snapshot(defender, defendingPlayerId) },
    { type: 'DAMAGE_DEALT', playerId: defendingPlayerId, cardInstanceId: defender.instanceId,
      source: { type: 'CARD', cardInstanceId: attacker.instanceId }, target: { type: 'CARD', cardInstanceId: defender.instanceId },
      reason: 'COMBAT', ...(dodges ? { tags: ['DODGE'] } : {}), amount: dealt,
      before: defender.currentHealth, after: defender.currentHealth - dealt,
      sourceContext: { sourcePlayerId: attackingPlayerId, sourceActionType: 'ATTACK', sourceEffectId: attacker.definitionId, combatRole: 'ATTACKER', rootSourceEventId: combatEventId, causationId: `${combatEventId}:${attacker.instanceId}` } },
  ];
  const at = beforeCounter.events.length;
  let next: GameState = {
    ...afterCounter,
    players: afterCounter.players.map(player => player.id !== defendingPlayerId ? player : {
      ...player,
      board: player.board.map(card => card?.instanceId === defender.instanceId ? (prevented ? card : receiveDamage(card, amount)) : card) as typeof player.board,
    }),
    events: [...afterCounter.events.slice(0, at), ...strike, ...afterCounter.events.slice(at)],
  };
  const hit = findBoardCard(next, defendingPlayerId, defender.instanceId)?.card;
  if (hit && hit.currentHealth < defender.currentHealth) {
    next = resolveTriggeredAbilities(next, defendingPlayerId, hit, 'SELF_DAMAGED', { healthBefore: defender.currentHealth, healthAfter: hit.currentHealth });
    if (next.targetingState?.active) next = resolvePendingEffects(next);
  }
  next = resolveRegisteredRuleListeners({ ...next, preventedDamageTargetIds: undefined }, 'DAMAGE_TAKEN', defendingPlayerId, defender.instanceId, defender.cardType);
  return retireDefeatedWrestlers(next, at);
}

function resolveSelfAttackTrigger(
  state: GameState,
  playerId: string,
  attackerInstanceId: CardInstanceId,
  sourceContext?: EventAttribution,
): GameState {
  const attacker = findBoardCard(state, playerId, attackerInstanceId)?.card;
  return attacker
    ? resolveTriggeredAbilities(state, playerId, attacker, 'SELF_ATTACK', {
        attackerInstanceId,
        sourceContext,
      })
    : state;
}

export function attack(state:GameState,attackingPlayerId:string,attackerInstanceId:CardInstanceId,target:AttackTarget):ActionResult {
  return attackInternal(state,attackingPlayerId,attackerInstanceId,target,false);
}

/** 효과가 명시한 강제 공격도 반격·방어·회피·면역 등 실제 전투 처리는 공유한다. */
export function forceAttack(
  state: GameState, playerId: string, attackerId: string,
  target: AttackTarget, comboAlreadyResolved = false,
): GameState {
  const parent = state.targetingState;
  const next = attackInternal(
    {...state, targetingState: undefined}, playerId, attackerId, target, comboAlreadyResolved, true,
  ).state;
  return parent && next.status === 'IN_PROGRESS'
    ? next.targetingState?.active ? appendEffectContinuation(next, parent) : {...next, targetingState: parent}
    : next;
}

function attackInternal(
  state: GameState,
  attackingPlayerId: string,
  attackerInstanceId: CardInstanceId,
  target: AttackTarget,
  comboAlreadyResolved = false,
  forced = false,
): ActionResult {
  const actionStartState = state;
  if (state.targetingState?.active) {
    return actionFailure(state, 'TARGET_SELECTION_PENDING', '먼저 대상을 선택하세요.');
  }
  const retireAfterAttack = state.players.find(p=>p.id===attackingPlayerId)?.board.some(c=>hasNewCardRule(c,'마도카와') && /공격\s*이후.*리타이어/u.test((c!.grantedText?.rulesText ?? state.cardPool?.find(d=>d.id===c!.definitionId)?.rulesText ?? ''))) ?? false;
  const finishNewAttack = (next:GameState):GameState => {
    const c=findBoardCard(next,attackingPlayerId,attackerInstanceId)?.card;
    if(!retireAfterAttack || !c || c.cardType!=='WRESTLER') return next;
    const retired=applyEffect(next,attackingPlayerId,c,{type:'STRUCTURED',action:'RETIRE',target:{zone:'BOARD',owner:'SELF',selection:'SELF',count:1}});
    return retired.targetingState?.active ? resolvePendingEffects(retired) : retired;
  };
  const turnFailure = forced ? null : validateCurrentPlayer(state, attackingPlayerId);
  if (turnFailure) {
    return turnFailure;
  }

  if (state.status !== 'IN_PROGRESS') {
    return actionFailure(
      state,
      'GAME_NOT_IN_PROGRESS',
      '진행 중인 게임에서만 공격할 수 있습니다.',
    );
  }

  if (target.playerId === attackingPlayerId) {
    return actionFailure(
      state,
      'INVALID_ATTACK_TARGET',
      '해당 대상을 공격할 수 없습니다.',
    );
  }

  const attackerEntry = findBoardCard(
    state,
    attackingPlayerId,
    attackerInstanceId,
  );
  if (!attackerEntry) {
    return actionFailure(
      state,
      'INVALID_ATTACK_TARGET',
      '공격할 수 없는 선수입니다.',
    );
  }
  let { card: attacker } = attackerEntry;

  if (!forced && hasKeyword(attacker, "CANNOT_ATTACK")) return actionFailure(state, "CARD_CANNOT_ATTACK", "공격불가 키워드를 가진 선수는 공격을 선언할 수 없습니다.");
  if (!forced && attacker.isStunned) {
    return actionFailure(state, 'CARD_STUNNED', '기절한 선수는 공격할 수 없습니다.');
  }

  const canAttackOnEntry =
    hasKeyword(attacker, 'RUSH') ||
    (hasKeyword(attacker, 'SURPRISE') && target.type === 'WRESTLER');
  if (!forced && !comboAlreadyResolved && attacker.enteredThisTurn && !canAttackOnEntry) {
    return actionFailure(
      state,
      'SUMMONED_THIS_TURN',
      '이 선수는 이번 턴에 공격할 수 없습니다.',
    );
  }

  const maximumAttacks = hasKeyword(attacker, 'MULTI_STRIKE') ? 2 : 1;
  const usingExtraWrestlerAttack=attacker.attacksUsedThisTurn>=maximumAttacks;
  if (!forced && !comboAlreadyResolved && usingExtraWrestlerAttack && !((attacker.extraWrestlerAttacksThisTurn??0)>0 && target.type==='WRESTLER')) {
    return actionFailure(
      state,
      'ATTACK_ALREADY_USED',
      '이 선수는 이번 턴에 더 이상 공격할 수 없습니다.',
    );
  }

  const attackUse=(card:CardInstance)=>({attacksUsedThisTurn:card.attacksUsedThisTurn+(usingExtraWrestlerAttack?0:1),extraWrestlerAttacksThisTurn:Math.max(0,(card.extraWrestlerAttacksThisTurn??0)-(usingExtraWrestlerAttack?1:0))});
  let defendingPlayer = state.players.find(
    (player) => player.id === target.playerId,
  );
  if (target.type === 'WRESTLER') {
    const selected = defendingPlayer?.board.find(c => c?.instanceId === target.cardInstanceId);
    if (!forced && selected && hasEntryDefense(selected, state.turn)) return actionFailure(state, 'INVALID_ATTACK_TARGET', '방어 중인 선수는 다음 자기 턴 시작까지 공격할 수 없습니다.');
  }
  const tauntCards =
    defendingPlayer?.board.filter(
      (card): card is NonNullable<typeof card> =>
        card !== null && hasKeyword(card, 'TAUNT') && !(hasEntryDefense(card, state.turn)),
    ) ?? [];
  if (
    !forced && !comboAlreadyResolved && tauntCards.length > 0 &&
    !(target.type === 'PLAYER' && attacker.ignoreTauntToChampion && !attacker.isSilenced && !attacker.isAbilityDisabled) &&
    (target.type !== 'WRESTLER' ||
      !tauntCards.some(
        (card) => card.instanceId === target.cardInstanceId,
      ))
  ) {
    return actionFailure(
      state,
      'TAUNT_TARGET_REQUIRED',
      '도발 선수를 먼저 공격해야 합니다.',
    );
  }

  if (!defendingPlayer || (target.type==='WRESTLER' && !findBoardCard(state,target.playerId,target.cardInstanceId))) {
    return actionFailure(state,'INVALID_ATTACK_TARGET','해당 대상을 공격할 수 없습니다.');
  }
  if(target.type==='PLAYER'&&!comboAlreadyResolved&&!forced){
    if(defendingPlayer.board.some(Boolean)&&!attacker.isAbilityDisabled&&getActiveCardAbilities(attacker).some(ability=>'cannotAttackChampionWhileEnemyBoardOccupied' in ability&&ability.cannotAttackChampionWhileEnemyBoardOccupied))return actionFailure(state,'INVALID_ATTACK_TARGET','상대 필드에 선수가 있는 동안에는 챔피언을 공격할 수 없습니다.');
    if(isChampionProtectedByToken(state,target.playerId))return actionFailure(state,'INVALID_ATTACK_TARGET','챔피언 토큰이 활성화된 동안 챔피언 본체를 공격할 수 없습니다.');
  }
  if(!comboAlreadyResolved){
    // Reserve exactly one accepted attack before automatic combo effects. A
    // removed target or a serialized effect choice cannot provide free repeats.
    if(!forced)state={...state,players:state.players.map(player=>player.id!==attackingPlayerId?player:{...player,board:player.board.map(card=>card?.instanceId===attackerInstanceId?{...card,...attackUse(card)}:card) as typeof player.board})};
    state=resolveBoardListeners(state,attackingPlayerId,'OTHER_ALLY_ATTACK',{attackerInstanceId});
    if(state.status!=='IN_PROGRESS')return actionSuccess(processChampionQuestEvents(actionStartState,state));
    if(state.targetingState?.active){
      if(!forced)return actionSuccess(processChampionQuestEvents(actionStartState,{...state,pendingComboAttack:{gameId:state.gameId,turn:state.turn,playerId:attackingPlayerId,attackerInstanceId,target}}));
      // 콤보의 대상 선택을 저장해도 강제 공격 → 원래 주문의 처리 순서를 유지한다.
      return actionSuccess(appendEffectContinuation(state,{
        active:true,playerId:attackingPlayerId,sourceInstanceId:attackerInstanceId,sourceCard:attacker,
        effects:[{type:'STRUCTURED',action:'BUFF',values:{balance:{operation:'RESUME_FORCED_ATTACK',gameId:state.gameId,turn:state.turn,target}}}],
        effectIndex:0,selectedTargetIds:[],lastTargetIds:[],validTargetIds:[],minTargets:0,maxTargets:0,mandatory:true,cancelable:false,
      }));
    }
  }
  const currentAttacker=findBoardCard(state,attackingPlayerId,attackerInstanceId)?.card;
  if(state.status!=='IN_PROGRESS'||!currentAttacker||currentAttacker.currentHealth<=0||(!forced&&(currentAttacker.isStunned||hasKeyword(currentAttacker,'CANNOT_ATTACK')))||
    (target.type==='WRESTLER'&&!findBoardCard(state,target.playerId,target.cardInstanceId))||
    (target.type==='PLAYER'&&isChampionProtectedByToken(state,target.playerId)))return actionSuccess(processChampionQuestEvents(actionStartState,state));
  attacker=currentAttacker;
  defendingPlayer=state.players.find(player=>player.id===target.playerId)!;

  if (target.type === 'PLAYER') {
    const directChampion = findDirectDeployedChampion(
      state,
      target.playerId,
    );
    const awakeningPrevented = hasAwakeningInvulnerability(state, target.playerId);
    const attackerDamage = awakeningPrevented ? 0 : battlefieldDamage(state, Math.max(0, attacker.currentAttack +
      getDamageModifierBonus(state, attackingPlayerId, attacker) + (attacker.currentAttack>0 ? madokawaIncomingBonus(state,target.playerId):0)));
    const preDamageTriggered = directChampion
      ? resolveTriggeredAbilities(state, target.playerId, directChampion, 'BEFORE_DAMAGE')
      : state;
    const preDamageState = preDamageTriggered !== state && preDamageTriggered.targetingState?.active
      ? resolvePendingEffects(preDamageTriggered)
      : preDamageTriggered;
    const preventedChampionDamage = Boolean(
      directChampion && preDamageState.preventedDamageTargetIds?.includes(directChampion.instanceId),
    );
    const directChampionDodges = Boolean(
      directChampion &&
      !preventedChampionDamage &&
      directChampion.dodgeAvailable &&
      hasKeyword(directChampion, 'DODGE'),
    );
    const damagedDirectChampion = directChampion
      ? preventedChampionDamage ? directChampion : receiveDamage(directChampion, attackerDamage)
      : null;
    const remainingHealth = damagedDirectChampion
      ? damagedDirectChampion.currentHealth
      : defendingPlayer.health - attackerDamage;
    const attackedState: GameState = healLifesteal({
      ...preDamageState,
      players: preDamageState.players.map((player) => {
        if (player.id === attackingPlayerId) {
          return {
            ...player,
            board: player.board.map((card) =>
              card?.instanceId === attackerInstanceId
                ? {
                    ...card,

                  }
                : card,
            ) as typeof player.board,
          };
        }

        return player.id === target.playerId
          ? {
              ...player,
              ...(damagedDirectChampion
                ? {
                    board: player.board.map((card) =>
                      card?.instanceId === damagedDirectChampion.instanceId
                        ? damagedDirectChampion
                        : card,
                    ) as typeof player.board,
                  }
                : {
                    health: remainingHealth,
                    champion: player.champion
                      ? { ...player.champion, health: remainingHealth }
                      : null,
                  }),
            }
          : player;
      }),
      events: [
           ...preDamageState.events,
        {
          type: 'ATTACK_DECLARED',
          playerId: attackingPlayerId,
          cardInstanceId: attackerInstanceId,
          source: { type: 'CARD', cardInstanceId: attackerInstanceId },
          target: damagedDirectChampion
            ? {
                type: 'CARD',
                cardInstanceId: damagedDirectChampion.instanceId,
              }
            : { type: 'PLAYER', playerId: target.playerId },
          reason: directChampionDodges ? 'DODGE' : 'BASIC_ATTACK',
          sourceSnapshot: {
            playerId: attackingPlayerId,
            cardInstanceId: attacker.instanceId,
            cardType: attacker.cardType ?? 'WRESTLER',
            boardSlot: attacker.boardSlot,
            currentAttack: attacker.currentAttack,
            currentHealth: attacker.currentHealth,
          },
          ...(damagedDirectChampion ? {
            targetSnapshot: {
              playerId: target.playerId,
              cardInstanceId: damagedDirectChampion.instanceId,
              cardType: damagedDirectChampion.cardType ?? 'WRESTLER',
              boardSlot: damagedDirectChampion.boardSlot,
              currentAttack: damagedDirectChampion.currentAttack,
              currentHealth: damagedDirectChampion.currentHealth,
            },
          } : {}),
        },
        {
          type: 'DAMAGE_DEALT',
          playerId: attackingPlayerId,
          cardInstanceId: attackerInstanceId,
          source: { type: 'CARD', cardInstanceId: attackerInstanceId },
          target: damagedDirectChampion
            ? {
                type: 'CARD',
                cardInstanceId: damagedDirectChampion.instanceId,
              }
            : { type: 'PLAYER', playerId: target.playerId },
          reason: directChampionDodges ? 'DODGE' : 'BASIC_ATTACK',
           amount: directChampionDodges || preventedChampionDamage ? 0 : attackerDamage,
        },
      ],
    }, attackingPlayerId, attacker, preventedChampionDamage || directChampionDodges ? 0 : attackerDamage);

    const recordedAttack = awakeningPrevented
      ? { ...attackedState, events: attackedState.events.filter((event, index) => index < preDamageState.events.length || event.type !== 'DAMAGE_DEALT') }
      : attackedState;
    const selfAttackResolved = resolveSelfAttackTrigger(
      checkpointAwakening(state, recordedAttack), attackingPlayerId, attackerInstanceId,
    );
    const listenersResolved = selfAttackResolved;
    const damageListenersResolved = awakeningPrevented ? listenersResolved : resolveRegisteredRuleListeners(
      { ...listenersResolved, preventedDamageTargetIds: undefined },
      'DAMAGE_TAKEN',
      target.playerId,
      damagedDirectChampion?.instanceId,
      damagedDirectChampion?.cardType,
    );
    if (directChampion) {
      const resolved = retireDefeatedWrestlers(damageListenersResolved);
      return actionSuccess(
        processChampionQuestEvents(
          state,
          finishNewAttack(resolved),
        ),
      );
    }
    if (remainingHealth > 0) {
      return actionSuccess(
        processChampionQuestEvents(state, finishNewAttack(damageListenersResolved)),
      );
    }

    return actionSuccess(
      processChampionQuestEvents(state, finishNewAttack({
        ...damageListenersResolved,
        status: 'FINISHED',
        activePlayerId: null,
        winnerId: attackingPlayerId,
        loserId: target.playerId,
      })),
    );
  }

  const piercingAttack = hasAwakeningPassive(attacker, 'DEALER');
  if (piercingAttack) {
    const pierceTarget = findBoardCard(state, target.playerId, target.cardInstanceId)?.card;
    if (!pierceTarget) return actionFailure(state, 'INVALID_ATTACK_TARGET', '해당 대상을 공격할 수 없습니다.');
    state = { ...state, events: [...state.events, { type: 'ATTACK_DECLARED', playerId: attackingPlayerId,
      cardInstanceId: attackerInstanceId, source: { type: 'CARD', cardInstanceId: attackerInstanceId },
      target: { type: 'CARD', cardInstanceId: target.cardInstanceId }, reason: 'BASIC_ATTACK',
      sourceSnapshot: { playerId: attackingPlayerId, cardInstanceId: attackerInstanceId, cardType: attacker.cardType ?? 'WRESTLER', boardSlot: attacker.boardSlot, currentAttack: attacker.currentAttack, currentHealth: attacker.currentHealth },
      targetSnapshot: { playerId: target.playerId, cardInstanceId: pierceTarget.instanceId, cardType: pierceTarget.cardType ?? 'WRESTLER', boardSlot: pierceTarget.boardSlot, currentAttack: pierceTarget.currentAttack, currentHealth: pierceTarget.currentHealth },
    }] };
    state = applyEffect(state, attackingPlayerId, attacker, { type: 'STRUCTURED', action: 'DAMAGE',
      target: { zone: 'BOARD', owner: 'ENEMY', selection: 'SAME_TARGET', count: 1 },
      values: { amount: 1 + attacker.awakening!.awakeningPower } }, [target.cardInstanceId]);
    state = resolveStateBasedDeaths(state);
    if (state.status === 'FINISHED' || !findBoardCard(state, target.playerId, target.cardInstanceId) || !findBoardCard(state, attackingPlayerId, attackerInstanceId)) {
      const selfAttack = resolveSelfAttackTrigger(state, attackingPlayerId, attackerInstanceId);
      return actionSuccess(processChampionQuestEvents(actionStartState, finishNewAttack(selfAttack)));
    }
  }
  const defenderEntry = findBoardCard(
    state,
    target.playerId,
    target.cardInstanceId,
  );
  if (!defenderEntry) {
    return actionFailure(
      state,
      'INVALID_ATTACK_TARGET',
      '해당 대상을 공격할 수 없습니다.',
    );
  }
  state=resolveTriggeredAbilities(state,attackingPlayerId,attacker,'BEFORE_ATTACK',{chosenTargetInstanceIds:[target.cardInstanceId]});
  if(state.targetingState?.active)state=resolvePendingEffects(state);
  const defender=findBoardCard(state,target.playerId,target.cardInstanceId)?.card ?? defenderEntry.card;
  const defenderBeforeDamage = resolveTriggeredAbilities(
    state,
    target.playerId,
    defender,
    'BEFORE_DAMAGE',
    { attackerInstanceId },
  );
  const defenderPrepared = defenderBeforeDamage !== state && defenderBeforeDamage.targetingState?.active
    ? resolvePendingEffects(defenderBeforeDamage)
    : defenderBeforeDamage;
  const attackerCurrent = findBoardCard(defenderPrepared, attackingPlayerId, attackerInstanceId)?.card ?? attacker;
  const defenderCurrent = findBoardCard(defenderPrepared, target.playerId, defender.instanceId)?.card ?? defender;
  const attackerBeforeDamage = resolveTriggeredAbilities(
    defenderPrepared,
    attackingPlayerId,
    attackerCurrent,
    'BEFORE_DAMAGE',
  );
  let preDamageState = attackerBeforeDamage !== defenderPrepared && attackerBeforeDamage.targetingState?.active
    ? resolvePendingEffects(attackerBeforeDamage)
    : attackerBeforeDamage;
  const attackerPrepared = findBoardCard(preDamageState, attackingPlayerId, attackerInstanceId)?.card ?? attackerCurrent;
  const defenderPreparedCard = findBoardCard(preDamageState, target.playerId, defender.instanceId)?.card ?? defenderCurrent;
  // 하스스톤 방식 (2026-11-26): 공격 직전 효과로 대상이나 공격자가 필드를 떠났거나 쓰러질 상태면 공격 취소.
  // 공격 횟수는 사용한 것으로 남는다. (예전엔 사라진 카드에게서 반격 피해를 맞았음)
  const defenderStill = findBoardCard(preDamageState, target.playerId, defender.instanceId)?.card;
  const attackerStill = findBoardCard(preDamageState, attackingPlayerId, attackerInstanceId)?.card;
  // 대표님 결정 (2026-12-23): '직접 타격을 당할 때' 반격(하늘을 떨구는 자(각성))으로 공격자가 쓰러져도
  // 그 공격은 무효가 되지 않는다. 공격자는 이미 휘두른 상태라 데미지는 그대로 들어가고, 쓰러짐은 전투 뒤에 처리한다.
  const combatHitCounter = defenderBeforeDamage !== state &&
    getActiveCardAbilities(defender).some(ability => ability.trigger === 'BEFORE_DAMAGE' && 'condition' in ability && ability.condition?.type === 'COMBAT_HIT');
  const strikeLands = Boolean(combatHitCounter && attackerStill && defenderStill && defenderStill.currentHealth > 0);
  const attackerBeforeCounter = findBoardCard(state, attackingPlayerId, attackerInstanceId)?.card;
  if (combatHitCounter && !attackerStill && attackerBeforeCounter && defenderStill && defenderStill.currentHealth > 0) {
    return actionSuccess(processChampionQuestEvents(actionStartState, finishNewAttack(
      landStrikeAfterCounter(state, preDamageState, attackingPlayerId, attackerBeforeCounter, target.playerId, defenderStill),
    )));
  }
  if (!defenderStill || !attackerStill || (attackerStill.currentHealth <= 0 && !strikeLands) || defenderStill.currentHealth <= 0) {
    return actionSuccess(processChampionQuestEvents(actionStartState, finishNewAttack(retireDefeatedWrestlers(preDamageState))));
  }
  const preventedAttackerDamage = Boolean(preDamageState.preventedDamageTargetIds?.includes(defender.instanceId)) || (hasEntryDefense(defenderPreparedCard, preDamageState.turn));
  const preventedDefenderDamage = Boolean(preDamageState.preventedDamageTargetIds?.includes(attackerInstanceId)) || (hasEntryDefense(attackerPrepared, preDamageState.turn));
  const attackerDodges =
    !preventedDefenderDamage && attackerPrepared.dodgeAvailable && hasKeyword(attackerPrepared, 'DODGE');
  const defenderDodges =
    !preventedAttackerDamage && defenderPreparedCard.dodgeAvailable && hasKeyword(defenderPreparedCard, 'DODGE');

  let attackerDamage = attackerPrepared.currentAttack +
    getDamageModifierBonus(preDamageState, attackingPlayerId, attackerPrepared);
  let defenderDamage = defenderPreparedCard.currentAttack +
    getDamageModifierBonus(preDamageState, target.playerId, defenderPreparedCard);
  attackerDamage = keywordDamage(defenderPreparedCard, Math.max(0, attackerDamage + (attackerDamage > 0 ? madokawaIncomingBonus(preDamageState, target.playerId, defenderPreparedCard) : 0) - silenceDamageReduction(defenderPreparedCard, attackerPrepared)), preDamageState.turn, 'COMBAT', preDamageState);
  defenderDamage = keywordDamage(attackerPrepared, Math.max(0, defenderDamage + (defenderDamage > 0 ? madokawaIncomingBonus(preDamageState, attackingPlayerId, attackerPrepared) : 0) - silenceDamageReduction(attackerPrepared, defenderPreparedCard)), preDamageState.turn, 'COMBAT', preDamageState);
  if(activeBattlefieldEffect(preDamageState)?.type==='NO_RETALIATION')defenderDamage=0;
  const damageEventStartIndex = preDamageState.events.length;
  const combatEventId = `combat:${state.gameId}:${state.turn}:${damageEventStartIndex}`;
  const attackerAttribution: EventAttribution = {
    sourcePlayerId: attackingPlayerId,
    sourceActionType: 'ATTACK',
    sourceEffectId: attackerPrepared.definitionId,
    combatRole: 'ATTACKER',
    rootSourceEventId: combatEventId,
    causationId: `${combatEventId}:${attackerInstanceId}`,
  };
  const defenderAttribution: EventAttribution = {
    sourcePlayerId: target.playerId,
    sourceActionType: 'ATTACK',
    sourceEffectId: defenderPreparedCard.definitionId,
    combatRole: 'DEFENDER',
    rootSourceEventId: combatEventId,
    causationId: `${combatEventId}:${defenderPreparedCard.instanceId}`,
  };
  const damagedState: GameState = healLifesteal({
    ...preDamageState,
    players: preDamageState.players.map((player) => ({
      ...player,
      board: player.board.map((card) => {
        if (card?.instanceId === attackerInstanceId) {
          return {
            ...(preventedDefenderDamage ? card : receiveDamage(card, defenderDamage)),

          };
        }

        if (card?.instanceId === defender.instanceId) {
          return preventedAttackerDamage ? card : receiveDamage(card, attackerDamage);
        }

        return card;
      }) as typeof player.board,
    })),
    events: [
           ...preDamageState.events,
      {
        type: 'ATTACK_DECLARED',
        playerId: attackingPlayerId,
        cardInstanceId: attackerInstanceId,
        source: { type: 'CARD', cardInstanceId: attackerInstanceId },
        target: {
          type: 'CARD',
          cardInstanceId: defender.instanceId,
        },
        reason: 'BASIC_ATTACK',
        sourceSnapshot: {
          playerId: attackingPlayerId,
          cardInstanceId: attacker.instanceId,
          cardType: attacker.cardType ?? 'WRESTLER',
          boardSlot: attacker.boardSlot,
          currentAttack: attacker.currentAttack,
          currentHealth: attacker.currentHealth,
        },
        targetSnapshot: {
          playerId: target.playerId,
          cardInstanceId: defender.instanceId,
          cardType: defender.cardType ?? 'WRESTLER',
          boardSlot: defender.boardSlot,
          currentAttack: defender.currentAttack,
          currentHealth: defender.currentHealth,
        },
      },
      {
        type: 'DAMAGE_DEALT',
        playerId: target.playerId,
        cardInstanceId: defender.instanceId,
        source: { type: 'CARD', cardInstanceId: attackerInstanceId },
        target: {
          type: 'CARD',
          cardInstanceId: defender.instanceId,
        },
        reason: 'COMBAT',
        ...(defenderDodges && !preventedAttackerDamage && attackerDamage>0 ? {tags:['DODGE']} : {}),
          amount: defenderDodges || preventedAttackerDamage ? 0 : attackerDamage, before:defenderPreparedCard.currentHealth,after:defenderDodges||preventedAttackerDamage?defenderPreparedCard.currentHealth:defenderPreparedCard.currentHealth-attackerDamage,
        sourceContext: attackerAttribution,
      },
      {
        type: 'DAMAGE_DEALT',
        playerId: attackingPlayerId,
        cardInstanceId: attackerInstanceId,
        source: { type: 'CARD', cardInstanceId: defender.instanceId },
        target: { type: 'CARD', cardInstanceId: attackerInstanceId },
        reason: 'COMBAT',
        ...(attackerDodges && !preventedDefenderDamage && defenderDamage>0 ? {tags:['DODGE']} : {}),
          amount: attackerDodges || preventedDefenderDamage ? 0 : defenderDamage, before:attackerPrepared.currentHealth,after:attackerDodges||preventedDefenderDamage?attackerPrepared.currentHealth:attackerPrepared.currentHealth-defenderDamage,
        sourceContext: defenderAttribution,
      },
    ],
  }, attackingPlayerId, attackerPrepared, preventedAttackerDamage || defenderDodges ? 0 : attackerDamage);

  // 하스스톤 방식: 반격으로 준 피해도 흡혈로 회복한다
  const bothLifesteal = healLifesteal(damagedState, target.playerId, defenderPreparedCard, preventedDefenderDamage || attackerDodges ? 0 : defenderDamage);
  const recordedCombat = piercingAttack ? { ...bothLifesteal, events: bothLifesteal.events.filter((event, index) => index < preDamageState.events.length || event.type !== 'ATTACK_DECLARED') } : bothLifesteal;
  let afterNewDamage = prepareAwakeningCounter(recordedCombat, target.playerId, defenderPreparedCard, combatEventId);
  // Share the combat root with every automatic reaction. Keep the reacting
  // card as its own effect's actor; death resolution recovers the actual hit
  // from DAMAGE_DEALT events within this root, including counterattacks.
  const reactionAttribution = (ownerId: string, card: CardInstance): EventAttribution => ({
    sourcePlayerId: ownerId,
    sourceActionType: 'CARD_EFFECT',
    sourceEffectId: card.definitionId,
    rootSourceEventId: combatEventId,
  });
  for (const [ownerId, before] of [[attackingPlayerId,attackerPrepared],[target.playerId,defenderPreparedCard]] as const) {
    const current=findBoardCard(afterNewDamage,ownerId,before.instanceId)?.card;
    if (current && current.currentHealth<before.currentHealth) {
      afterNewDamage=resolveTriggeredAbilities(afterNewDamage,ownerId,current,'SELF_DAMAGED',{
        healthBefore:before.currentHealth,healthAfter:current.currentHealth,
        // A damage reaction may settle deaths before the final combat pass.
        sourceContext: reactionAttribution(ownerId, current),
      });
      if(afterNewDamage.targetingState?.active) afterNewDamage=resolvePendingEffects(afterNewDamage);
    }
  }
  const firstAttackedResolved = resolveTriggeredAbilities(
    afterNewDamage,
    target.playerId,
    defenderPreparedCard,
    'FIRST_ATTACKED',
    { attackerInstanceId, sourceContext: reactionAttribution(target.playerId, defenderPreparedCard) },
  );
  // 하스스톤 방식 (명예로운 처치처럼): 핀폴 카드가 반격으로 같이 쓰러질 상황이면
  // 쓰러짐 처리 전에 핀폴을 먼저 발동한다 (예: 손패로 돌아가기 → 살아남음).
  // 공격자가 살아남는 평소엔 예전처럼 상대가 쓰러진 뒤 발동 (그 자리 소환 등 카드 동작 유지).
  let exactZeroResolved = firstAttackedResolved;
  const attackerNow = findBoardCard(firstAttackedResolved, attackingPlayerId, attackerInstanceId)?.card;
  const defenderNow = findBoardCard(firstAttackedResolved, target.playerId, defender.instanceId)?.card;
  if (attackerNow && attackerNow.currentHealth <= 0 && (attackerNow.cardType ?? 'WRESTLER') === 'WRESTLER' &&
      defenderNow && !defenderNow.isTrainingDummy && defenderNow.currentHealth === 0 &&
      !defenderDodges && !preventedAttackerDamage && attackerDamage > 0) {
    const marked = { ...firstAttackedResolved, consumedNewCardEventKeys: [...(firstAttackedResolved.consumedNewCardEventKeys ?? []), `early-pinfall:${defender.instanceId}:${combatEventId}`] };
    exactZeroResolved = resolveTriggeredAbilities(marked, attackingPlayerId, attackerNow, 'EXACT_ZERO_DAMAGE', {
      sourceContext: reactionAttribution(attackingPlayerId, attackerNow),
      damagedTargetInstanceId: defender.instanceId,
      removedTarget: defenderNow,
    });
    if (exactZeroResolved.targetingState?.active) exactZeroResolved = resolvePendingEffects(exactZeroResolved);
  }
  const attackerAfterDamage = findBoardCard(exactZeroResolved, attackingPlayerId, attackerInstanceId)?.card;
  const attackSurvivedResolved = attackerAfterDamage && attackerAfterDamage.currentHealth > 0
    ? resolveTriggeredAbilities(exactZeroResolved, attackingPlayerId, attackerAfterDamage, 'ATTACK_SURVIVED', {
      attackerInstanceId,
      damagedTargetInstanceId: defender.instanceId,
      sourceContext: reactionAttribution(attackingPlayerId, attackerAfterDamage),
    })
    : exactZeroResolved;
  const selfAttackResolved = resolveSelfAttackTrigger(
    attackSurvivedResolved, attackingPlayerId, attackerInstanceId, reactionAttribution(attackingPlayerId, attackerPrepared),
  );
  const listenersResolved = selfAttackResolved;
  const damageListenersResolved = resolveRegisteredRuleListeners(
    { ...listenersResolved, preventedDamageTargetIds: undefined },
    'DAMAGE_TAKEN',
    target.playerId,
    defender.instanceId,
    defender.cardType,
  );
  const attackerDamageListenersResolved = resolveRegisteredRuleListeners(damageListenersResolved,'DAMAGE_TAKEN',attackingPlayerId,attackerInstanceId,attacker.cardType);
  const resolved = retireDefeatedWrestlers(
    resolveAwakeningCounter(attackerDamageListenersResolved, target.playerId, defenderPreparedCard, attackerInstanceId, combatEventId),
    damageEventStartIndex,
  );
  return actionSuccess(processChampionQuestEvents(actionStartState, finishNewAttack(resolved)));
}

export function resumePendingComboAttack(state:GameState):ActionResult {
 const pending=state.pendingComboAttack;
 if(!pending||state.targetingState?.active)return actionSuccess(state);
 const next={...state,pendingComboAttack:undefined};
 const attacker=findBoardCard(next,pending.playerId,pending.attackerInstanceId)?.card;
 if(next.gameId!==pending.gameId||next.turn!==pending.turn||next.activePlayerId!==pending.playerId||next.status!=='IN_PROGRESS'||!attacker||attacker.currentHealth<=0||attacker.isStunned||hasKeyword(attacker,'CANNOT_ATTACK')||
   (pending.target.type==='WRESTLER'&&(!findBoardCard(next,pending.target.playerId,pending.target.cardInstanceId)||hasEntryDefense(findBoardCard(next,pending.target.playerId,pending.target.cardInstanceId)!.card,next.turn)))||
   (pending.target.type==='PLAYER'&&isChampionProtectedByToken(next,pending.target.playerId)))return actionSuccess(next);
 return attackInternal(next,pending.playerId,pending.attackerInstanceId,pending.target,true);
}

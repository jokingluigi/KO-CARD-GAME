import {getActiveCardKeywords,getActiveCardAbilities} from '../cards/granted-text';
import {presentationHealingAfter} from "./presentation-health";
import type { CardInstance } from '../cards/types';
import type { NewCardRule } from '../cards/new-card-effects';
import type { GameState } from '../types/game-state';

export function hasNewCardRule(card:CardInstance|null|undefined,rule:NewCardRule):boolean {
  return Boolean(card && !card.isAbilityDisabled && ((!card.isSilenced && card.contentRule===rule) || card.grantedText?.contentRule===rule || card.grantedText?.contentRules?.includes(rule)));
}
export function silenceDamageReduction(target:CardInstance,source?:CardInstance):number {
  if(!source?.isSilenced || target.isAbilityDisabled)return 0;
  const passive=getActiveCardAbilities(target).find(a=>'silencedSourceDamageReduction' in a);
  return passive && 'silencedSourceDamageReduction' in passive ? passive.silencedSourceDamageReduction??0 : hasNewCardRule(target,'사일런스') ? 2 : 0;
}
export function healingTurn(state:GameState):number {
  for(let i=state.events.length-1;i>=0;i--) {
    if(state.events[i]!.type==='TURN_STARTED')return state.turn;
    if(state.events[i]!.type==='TURN_ENDED')return state.turn-1;
  }
  return state.turn;
}
/** Records attempted overhealing even without Casto; absent metadata keeps old saves compatible. */
export function healNewCardAware(state:GameState,playerId:string,amount:number,targetId?:string):GameState {
  if(amount<=0)return state;
  const p=state.players.find(p=>p.id===playerId);if(!p)return state;
  const c=targetId?p.board.find(c=>c?.instanceId===targetId):undefined;
  if(targetId&&!c)return state;
  const health=c?c.currentHealth:p.health, max=c?c.maxHealth:p.maxHealth;
  const overflow=Math.max(0,health+amount-max);
  const restored=Math.min(max,health+amount)>health;
  const healSources=restored?p.board.filter((card):card is CardInstance=>!!card&&card.currentHealth>0&&!card.isAbilityDisabled).flatMap(card=>getActiveCardAbilities(card).flatMap(ability=>'healedAllyHealthGrowth' in ability&&ability.healedAllyHealthGrowth?[{card,amount:ability.healedAllyHealthGrowth}]:[])):[];
  const extra=healSources.reduce((sum,source)=>sum+source.amount,0);
  const grow=(p.board.some(c=>hasNewCardRule(c,'카스토'))?overflow:0)+extra;
  const nextMax=max+grow,nextHealth=Math.min(nextMax-extra,health+amount)+extra;
  const presentationHealing = (!c || c.isDirectDeployedChampion) && nextHealth > health
    ? presentationHealingAfter(p,health,nextHealth)
    : p.presentationHealing;
  const turn=healingTurn(state),key=`${turn}:${playerId}`;
  const turnOwner=[...state.events].reverse().find(event=>event.type==='TURN_STARTED'||event.type==='TURN_ENDED')?.playerId ?? state.activePlayerId;
  const healed=nextHealth>health && turnOwner===playerId;
  const category=!c || c.isDirectDeployedChampion ? 'champion' : 'wrestler';
  let prior=0;
  const growthEvents=healSources.flatMap(source=>{
    const events=(['maxHealth','currentHealth'] as const).map(stat=>{const before=(stat==='maxHealth'?max+grow-extra:nextHealth-extra)+prior;return {type:'STAT_CHANGED' as const,playerId,cardInstanceId:targetId,source:{type:'CARD' as const,cardInstanceId:source.card.instanceId},target:targetId?{type:'CARD' as const,cardInstanceId:targetId}:{type:'PLAYER' as const,playerId},stat,before,after:before+source.amount,delta:source.amount,reason:'HEALING_ALLY_GROWTH'};});
    prior+=source.amount;return events;
  });
  return {...state,events:[...state.events,...growthEvents],...(healed?{ownTurnHealing:{...state.ownTurnHealing,[key]:{...state.ownTurnHealing?.[key],[category]:true}}}:{}),overhealByTurn:{...state.overhealByTurn,[key]:(state.overhealByTurn?.[key]??0)+overflow},players:state.players.map(owner=>owner.id!==playerId?owner:c?{...owner,presentationHealing,board:owner.board.map(card=>card?.instanceId===targetId?{...card,currentHealth:nextHealth,maxHealth:nextMax}:card) as typeof owner.board}:{...owner,presentationHealing,health:nextHealth,maxHealth:nextMax,champion:owner.champion?{...owner.champion,health:nextHealth,maxHealth:nextMax}:null})};
}

/** Incoming vulnerability is a field aura, independent of temporary damage modifiers. */
export function madokawaIncomingBonus(state:GameState,playerId:string,target?:CardInstance):number {
 const wanted=target&&getActiveCardKeywords(target).includes('WANTED')?state.players.flatMap(p=>p.board).reduce((sum,c)=>sum+(!c||c.currentHealth<=0||c.isAbilityDisabled?0:getActiveCardAbilities(c).reduce((n,a)=>n+('incomingWantedDamageAura' in a?a.incomingWantedDamageAura??0:0),0)),0):0;
 return wanted+(state.players.find(p=>p.id===playerId)?.board.reduce((sum,c)=>{
  if(!c || c.instanceId===target?.instanceId || c.isAbilityDisabled)return sum;
  const ability=getActiveCardAbilities(c).find(a=>'incomingDamageAura' in a);
  if(ability && 'incomingDamageAura' in ability && ability.incomingDamageAura){
   return sum + (target || ability.incomingDamageAura.includeChampion ? ability.incomingDamageAura.amount : 0);
  }
  // Old serialized matches retain the previous wrestler-only aura behavior.
  const text=c.grantedText?.rulesText ?? state.cardPool?.find(d=>d.id===c.definitionId)?.rulesText ?? '';
  return sum+(target && hasNewCardRule(c,'마도카와') && /받는\s*데미지가/u.test(text) ? Number(text.match(/받는\s*데미지가\s*(\d+)/u)?.[1] ?? 0):0);
 },0) ?? 0);
}

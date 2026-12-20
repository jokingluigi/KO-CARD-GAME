import {battlefieldDamage} from './battlefield';
import {describeCardPlayCondition} from '../../../../../lib/game-engine/src/card-play-condition';
import {fieldInvulnerable} from './balance-effects';
import { healNewCardAware } from './new-card-rules';
import type { CardInstance } from '../cards/types';
import type { GameState } from '../types/game-state';
import { getActiveCardAbilities, getActiveCardKeywords } from '../cards/granted-text';
import { evaluateChampionQuestCondition, validChampionQuestCondition } from '../../../../../lib/game-engine/src/champion-quest-conditions';
export function hasEntryDefense(card: CardInstance, turn: number): boolean {
 return getActiveCardKeywords(card).includes('DEFENSE') && (card.entryDefenseActive ?? (card.enteredOnTurn !== undefined ? turn <= card.enteredOnTurn + 1 : card.enteredThisTurn));
}
/** Only live field cards have entry protection; a stale zone copy is not protected. */
export function isEntryDefenseTargetProtected(state: GameState, card: CardInstance): boolean {
 return hasEntryDefense(card, state.turn) && state.players.some(player => player.board.some(entry => entry?.instanceId === card.instanceId));
}
export function keywordDamage(card: CardInstance, amount: number, turn: number, source: 'COMBAT' | 'EFFECT' = 'COMBAT', state?:GameState): number {
 const keywords=getActiveCardKeywords(card);
 if(hasEntryDefense(card,turn))return 0;
 if(state&&!card.isAbilityDisabled&&fieldInvulnerable(state,card))return 0;
 const cap=getActiveCardAbilities(card).flatMap(a=>'maximumDamagePerHit'in a&&a.maximumDamagePerHit!==undefined?[a.maximumDamagePerHit]:[]);
 const damage=Math.min(cap.length?Math.min(...cap):Infinity,Math.max(0,battlefieldDamage(state,amount)-(source === 'COMBAT' && keywords.includes('ARMOR')?card.grantedText?.armor??card.armor??0:0)));
 const limit=getActiveCardAbilities(card).flatMap(ability=>'incomingDamageLimitPerTurn' in ability && ability.incomingDamageLimitPerTurn!==undefined?[ability.incomingDamageLimitPerTurn]:[]);
 if(!state || !limit.length || card.isAbilityDisabled)return damage;
 const start=state.events.reduce((last,event,index)=>event.type==='TURN_STARTED'?index:last,-1);
 const taken=state.events.slice(start+1).filter(event=>event.type==='DAMAGE_DEALT' && event.target?.type==='CARD' && event.target.cardInstanceId===card.instanceId).reduce((total,event)=>total+Math.max(0,event.amount??0),0);
 return Math.min(damage,Math.max(0,Math.min(...limit)-taken));
}
export function conditionalCardUnavailableReason(state:GameState,playerId:string,card:CardInstance):string|null {
 if(!card.keywords?.includes('CONDITION')&&!card.grantedText?.keywords?.includes('CONDITION'))return null;
 if(!getActiveCardKeywords(card).includes('CONDITION'))return null;
 const condition=card.grantedText?.playCondition??card.playCondition;
 if(!validChampionQuestCondition(condition))return '카드 사용 조건이 설정되지 않았습니다. 조건 구현 또는 설정을 확인해 주세요.';
 const evaluated=evaluateChampionQuestCondition(condition,state,playerId,state.events);
 return evaluated.completed?null:`카드 사용 조건 미충족: ${describeCardPlayCondition(condition,evaluated.counts)}`;
}
export function canPlayConditionalCard(state:GameState,playerId:string,card:CardInstance):boolean {
 return conditionalCardUnavailableReason(state,playerId,card)===null;
}
export function healLifesteal(state:GameState,playerId:string,card:CardInstance,amount:number):GameState {
 if(amount<=0||!getActiveCardKeywords(card).includes('LIFESTEAL'))return state;
 return healNewCardAware(state,playerId,amount);
}

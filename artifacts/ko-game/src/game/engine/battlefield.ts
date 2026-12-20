import type { GameState } from '../types/game-state';
import type { CardInstance } from '../cards/types';
import { matchTurnNumber } from '../../../../../lib/game-engine/src/rules';
import {defaultBattlefieldRules,parseBattlefieldRules,type BattlefieldRule,type BattlefieldEffect} from '../../../../../lib/game-engine/src/battlefield-catalog';

export type BattlefieldDefinition=Omit<BattlefieldRule,'effect'>&{effect:BattlefieldEffect;description:string};
export const BATTLEFIELDS:BattlefieldDefinition[]=defaultBattlefieldRules().map(rule=>({...rule,effect:rule.effect!,description:rule.text}));
export type BattlefieldId = string;
export interface BattlefieldState {
 version:1;id:BattlefieldId;revealsOnRound:3;activatesOnRound:6;activatedAtTurn?:number;lastEndTurn?:number;
 /** 경기 중 관리자 수정이 기존 경기 규칙을 바꾸지 않도록 시작 시 복사한다. */
 rule?:BattlefieldDefinition;candidates?:Array<{id:string;name:string;description:string}>;
 /** 처리한 제거·주문 사건과 비용 예약은 저장/재접속 뒤에도 한 번만 처리한다. */
 resolvedEvents?:string[];lastStartTurn?:number;lastNukeRound?:number;
 market?:{turn:number;playerId:string;costs:Record<string,number>};
}
export function battlefieldDefinition(state:GameState) {
 const battlefield=state.battlefield;
 if(battlefield?.rule)return battlefield.rule.id===battlefield.id?battlefield.rule:undefined;
 return BATTLEFIELDS.find(rule=>rule.id===battlefield?.id);
}
export function battlefieldCandidates(state:GameState){return state.battlefield?.candidates??BATTLEFIELDS;}
export function battlefieldRevealed(state:GameState):boolean {
 return state.battlefield?.version===1 && matchTurnNumber(state.turn)>=state.battlefield.revealsOnRound;
}
export function battlefieldActive(state:GameState,id:BattlefieldId):boolean {
 return state.battlefield?.version===1 && state.battlefield.id===id && state.battlefield.activatedAtTurn!==undefined;
}
export function activeBattlefieldEffect(state:GameState):BattlefieldEffect|undefined{
 return state.battlefield&&battlefieldActive(state,state.battlefield.id)?battlefieldDefinition(state)?.effect:undefined;
}
export function enableBattlefield(state:GameState,seed:number,catalog:BattlefieldRule[]=defaultBattlefieldRules()):GameState {
 if(state.battlefield)return state;
 const enabled=parseBattlefieldRules(catalog).filter(rule=>rule.enabled&&rule.effect);
 if(!enabled.length)throw Error('추첨에 포함된 전장이 없습니다. 관리자 전장 설정에서 하나 이상 켜 주세요.');
 let mixed=seed>>>0;
 mixed=Math.imul(mixed^(mixed>>>16),0x7feb352d);
 mixed=Math.imul(mixed^(mixed>>>15),0x846ca68b);
 mixed=(mixed^(mixed>>>16))>>>0;
 let ticket=mixed%enabled.reduce((sum,rule)=>sum+rule.weight,0);
 const selected=enabled.find(rule=>{ticket-=rule.weight;return ticket<0;})!;
 return {...state,battlefield:{version:1,id:selected.id,rule:{...selected,effect:{...selected.effect!},description:selected.text},
  candidates:enabled.map(rule=>({id:rule.id,name:rule.name,description:rule.text})),revealsOnRound:3,activatesOnRound:6}};
}
export function battlefieldCard(state:GameState,card:CardInstance):CardInstance {
 const type=activeBattlefieldEffect(state)?.type;
 const keyword=type==='GRANT_RUSH'?'RUSH':type==='GRANT_SURPRISE'?'SURPRISE':type==='GRANT_WANTED'?'WANTED':undefined;
 return keyword ? {...card,battlefieldKeywords:[keyword]} : card;
}
export function activateBattlefield(state:GameState):GameState {
 if(state.status!=='IN_PROGRESS'||!battlefieldDefinition(state)||state.battlefield!.activatedAtTurn!==undefined||matchTurnNumber(state.turn)<state.battlefield!.activatesOnRound)return state;
 const next:GameState={...state,battlefield:{...state.battlefield!,activatedAtTurn:state.turn}};
 const sudden=activeBattlefieldEffect(next)?.type==='SET_CHAMPIONS_ONE';
 return {...next,players:next.players.map(p=>({...p,...(sudden?{health:1,champion:p.champion?{...p.champion,health:1}:null}:{}),board:p.board.map(c=>c?battlefieldCard(next,c):c) as typeof p.board}))};
}

export function battlefieldDamage(state:GameState|undefined,amount:number):number {
 return Math.max(0,amount)*(state&&activeBattlefieldEffect(state)?.type==='DOUBLE_DAMAGE'?2:1);
}
/** 등장할 때만 강화한다. 전장 발동 당시 이미 있던 선수는 소급 강화하지 않는다. */
export function battlefieldEntryCard(state:GameState,card:CardInstance):CardInstance {
 const entered=battlefieldCard(state,card);
 return activeBattlefieldEffect(state)?.type==='BUFF_ENTRY'&&card.cardType==='WRESTLER'
  ? {...entered,currentAttack:entered.currentAttack+2,currentHealth:entered.currentHealth+2,maxHealth:entered.maxHealth+2}:entered;
}
/** 복제본을 넣는 것은 새로운 리타이어가 아니다. 추가 복제를 재귀 호출하지 않는다. */
export function battlefieldGraveyardCards(state:GameState,card:CardInstance):CardInstance[] {
 if(card.cardType!=='WRESTLER'||activeBattlefieldEffect(state)?.type!=='COPY_GRAVE')return [card];
 const copy=structuredClone(card);
 copy.instanceId=`${card.instanceId}:grave-copy:${state.turn}:${state.events.length}:${state.players.reduce((n,p)=>n+p.graveyard.length,0)}`;
 copy.isGenerated=true;
 return [card,copy];
}

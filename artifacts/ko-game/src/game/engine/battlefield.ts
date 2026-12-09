import type { GameState } from '../types/game-state';
import type { CardInstance } from '../cards/types';
import { matchTurnNumber } from '../../../../../lib/game-engine/src/rules';

/** Only implemented, tested rules enter the random pool. Versioned for saved matches. */
export const BATTLEFIELDS = [
  {id:'silent-cathedral',name:'침묵의 성당',description:'선수의 등장 효과가 발동하지 않습니다.'},
  {id:'nameless-grave',name:'이름 없는 묘지',description:'선수 자신의 퇴장 효과가 발동하지 않습니다.'},
  {id:'lawless-ring',name:'무법의 링',description:'필드의 모든 선수가 러쉬를 얻습니다.'},
  {id:'all-in',name:'전원 난입',description:'필드의 모든 선수가 기습을 얻습니다.'},
  {id:'double-delivery',name:'두 배 배송',description:'자기 턴 시작에 카드 1장을 추가로 뽑습니다.'},
  {id:'backstage-supply',name:'백스테이지 보급소',description:'자기 턴 종료에 손패가 최소 3장이 되도록 뽑습니다.'},
  {id:'waiting-room',name:'출연 대기실',description:'자기 턴 종료에 손패의 모든 선수에게 +1/+1을 부여합니다.'},
  {id:'one-way',name:'일방통행',description:'선수의 일반 공격에서 반격 피해를 받지 않습니다.'},
  {id:'black-market',name:'암시장 균일가',description:'손패의 선수 카드 기본 지불 비용이 3이 됩니다. 다음 선수 무료 효과는 유지됩니다.'},
] as const;
export type BattlefieldId = typeof BATTLEFIELDS[number]['id'];
export interface BattlefieldState { version:1; id:BattlefieldId; revealsOnRound:3; activatesOnRound:6; activatedAtTurn?:number; lastEndTurn?:number }
export function battlefieldDefinition(state:GameState) { return BATTLEFIELDS.find(rule=>rule.id===state.battlefield?.id); }
export function battlefieldRevealed(state:GameState):boolean {
  return state.battlefield?.version===1 && matchTurnNumber(state.turn)>=state.battlefield.revealsOnRound;
}
export function battlefieldActive(state:GameState,id:BattlefieldId):boolean {
  return state.battlefield?.version===1 && state.battlefield.id===id && state.battlefield.activatedAtTurn!==undefined;
}
export function enableBattlefield(state:GameState,seed:number):GameState {
  if(state.battlefield)return state; // Remount/reconnect must never reroll a match.
  let mixed=seed>>>0;
  mixed=Math.imul(mixed^(mixed>>>16),0x7feb352d);
  mixed=Math.imul(mixed^(mixed>>>15),0x846ca68b);
  mixed=(mixed^(mixed>>>16))>>>0;
  return {...state,battlefield:{version:1,id:BATTLEFIELDS[mixed%BATTLEFIELDS.length]!.id,revealsOnRound:3,activatesOnRound:6}};
}
export function battlefieldCard(state:GameState,card:CardInstance):CardInstance {
  const keyword=battlefieldActive(state,'lawless-ring')?'RUSH':battlefieldActive(state,'all-in')?'SURPRISE':undefined;
  return keyword ? {...card,battlefieldKeywords:[keyword]} : card;
}
export function activateBattlefield(state:GameState):GameState {
  if(state.status!=='IN_PROGRESS'||!battlefieldDefinition(state)||state.battlefield!.activatedAtTurn!==undefined||matchTurnNumber(state.turn)<state.battlefield!.activatesOnRound)return state;
  const next:GameState={...state,battlefield:{...state.battlefield!,activatedAtTurn:state.turn}};
  return {...next,players:next.players.map(p=>({...p,board:p.board.map(c=>c?battlefieldCard(next,c):c) as typeof p.board}))};
}

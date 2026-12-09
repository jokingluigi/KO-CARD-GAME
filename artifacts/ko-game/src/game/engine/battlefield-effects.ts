import type {GameState} from '../types/game-state';
import type {CardEffect} from '../effects/types';
import {generateCardInstance} from '../cards/generation';
import {applyEffect} from '../effects/effect-engine';
import {activeBattlefieldEffect} from './battlefield';

function run(state:GameState,playerId:string,effect:CardEffect):GameState {
 const source=generateCardInstance({id:`battlefield:${state.battlefield?.id}`,name:'전장 효과',cardType:'WRESTLER',cost:0,attack:0,health:1,rulesText:'',keywords:[],abilities:[],isToken:true,isChampionToken:false},{instanceId:`battlefield:${state.battlefield?.id}`});
 return applyEffect(state,playerId,source,effect);
}
export function battlefieldTurnStart(state:GameState,playerId:string):GameState {
 if(state.status!=='IN_PROGRESS')return state;
 const effect=activeBattlefieldEffect(state);
 if(effect?.type==='DRAW_START')return run(state,playerId,{type:'STRUCTURED',action:'DRAW',values:{amount:effect.amount}});
 if(effect?.type==='HEAL_START')return run(state,playerId,{type:'STRUCTURED',action:'HEAL',target:{zone:'PLAYER',owner:'SELF',selection:'SELF',count:1},values:{amount:effect.amount}});
 if(effect?.type==='GOLD_START')return run(state,playerId,{type:'GAIN_GOLD',amount:effect.amount});
 return state;
}
export function battlefieldTurnEnd(state:GameState,playerId:string):GameState {
 if(!state.battlefield?.activatedAtTurn||state.status!=='IN_PROGRESS'||state.battlefield.lastEndTurn===state.turn)return state;
 if(state.targetingState?.active)return state;
 const next={...state,battlefield:{...state.battlefield,lastEndTurn:state.turn}},effect=activeBattlefieldEffect(next);
 if(effect?.type==='REFILL_HAND'){
  const count=Math.max(0,effect.amount-(next.players.find(p=>p.id===playerId)?.hand.length??effect.amount));
  return count?run(next,playerId,{type:'STRUCTURED',action:'DRAW',values:{amount:count}}):next;
 }
 if(effect?.type==='BUFF_HAND_END'||effect?.type==='BUFF_BOARD_END')return run(next,playerId,{type:'STRUCTURED',action:'BUFF',target:{zone:effect.type==='BUFF_HAND_END'?'HAND':'BOARD',owner:'SELF',cardType:'WRESTLER',selection:'ALL',count:100},values:{attack:effect.attack,health:effect.health}});
 if(effect?.type==='DAMAGE_END')return run(next,playerId,{type:'STRUCTURED',action:'DAMAGE',target:{zone:'PLAYER',owner:'SELF',selection:'SELF',count:1},values:{amount:effect.amount}});
 return next;
}

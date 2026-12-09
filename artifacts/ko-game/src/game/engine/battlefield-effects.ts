import type {GameState} from '../types/game-state';
import type {CardEffect} from '../effects/types';
import {generateCardInstance} from '../cards/generation';
import {applyEffect} from '../effects/effect-engine';
import {battlefieldActive} from './battlefield';

function run(state:GameState,playerId:string,effect:CardEffect):GameState {
  const source=generateCardInstance({id:`battlefield:${state.battlefield?.id}`,name:'전장 효과',cardType:'WRESTLER',cost:0,attack:0,health:1,rulesText:'',keywords:[],abilities:[],isToken:true,isChampionToken:false},{instanceId:`battlefield:${state.battlefield?.id}`});
  return applyEffect(state,playerId,source,effect);
}
export function battlefieldTurnStart(state:GameState,playerId:string):GameState {
  return battlefieldActive(state,'double-delivery') && state.status==='IN_PROGRESS'
    ? run(state,playerId,{type:'STRUCTURED',action:'DRAW',values:{amount:1}}) : state;
}
export function battlefieldTurnEnd(state:GameState,playerId:string):GameState {
  if(!state.battlefield?.activatedAtTurn||state.status!=='IN_PROGRESS'||state.battlefield.lastEndTurn===state.turn)return state;
  // A pending card choice must finish before the end-of-turn rule is evaluated.
  if(state.targetingState?.active)return state;
  const next={...state,battlefield:{...state.battlefield,lastEndTurn:state.turn}};
  if(battlefieldActive(next,'backstage-supply')) {
    const count=Math.max(0,3-(next.players.find(p=>p.id===playerId)?.hand.length??3));
    return count?run(next,playerId,{type:'STRUCTURED',action:'DRAW',values:{amount:count}}):next;
  }
  return battlefieldActive(next,'waiting-room') ? run(next,playerId,{type:'STRUCTURED',action:'BUFF',target:{zone:'HAND',owner:'SELF',cardType:'WRESTLER',selection:'ALL',count:100},values:{attack:1,health:1}}) : next;
}

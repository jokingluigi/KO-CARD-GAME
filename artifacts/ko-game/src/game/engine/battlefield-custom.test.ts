import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultBattlefieldRules,battlefieldDescription,type BattlefieldEffect,type BattlefieldRule} from '../../../../../lib/game-engine/src/battlefield-catalog';
import {createInitialGameState} from './create-initial-game-state';
import {startGame} from './turn-system';
import {enableBattlefield,activateBattlefield,battlefieldDefinition} from './battlefield';
import {battlefieldTurnStart,battlefieldTurnEnd} from './battlefield-effects';
import {wrestlerPlayCost} from './play-wrestler';
import {generateCardInstance} from '../cards/generation';

const rule=(effect:BattlefieldEffect):BattlefieldRule=>({id:'custom-rule',name:'관리자 전장',text:battlefieldDescription(effect),enabled:true,weight:1,effect});
// 실행기 검증용 승인된 경기 스냅샷. 관리 저장은 별도로 글 일치 검증을 거친다.
function game(effect:BattlefieldEffect){
 const state=startGame(createInitialGameState(),()=>0.5),reviewed=rule(effect);
 return activateBattlefield({...state,turn:11,battlefield:{version:1,id:reviewed.id,revealsOnRound:3,activatesOnRound:6,rule:{...reviewed,effect,description:reviewed.text}}});
}
const unit=()=>generateCardInstance({id:'custom-unit',name:'검증 선수',cardType:'WRESTLER',cost:7,attack:3,health:4,rulesText:'',keywords:[],abilities:[]},{instanceId:'custom-unit-1'});

test('추첨 제외 전장은 나오지 않고 포함된 전장이 없으면 시작을 막는다',()=>{
 const only=rule({type:'DRAW_START',amount:1});
 for(let seed=0;seed<20;seed++)assert.equal(enableBattlefield(createInitialGameState(),seed,[...defaultBattlefieldRules().map(r=>({...r,enabled:false})),only]).battlefield?.id,only.id);
 assert.throws(()=>enableBattlefield(createInitialGameState(),1,[]),/추첨에 포함된 전장/);
});
test('경기 시작 때 고른 이름·수치는 관리 설정 수정과 JSON 왕복 뒤에도 유지된다',()=>{
 const chosen=rule({type:'WRESTLER_COST',amount:3}),catalog=[chosen];
 const state=enableBattlefield(createInitialGameState(),3,catalog);
 chosen.name='새 이름';chosen.effect={type:'WRESTLER_COST',amount:8};chosen.enabled=false;
 const restored=JSON.parse(JSON.stringify(state));
 assert.equal(battlefieldDefinition(restored)?.name,'관리자 전장');assert.deepEqual(battlefieldDefinition(restored)?.effect,{type:'WRESTLER_COST',amount:3});
 assert.equal(enableBattlefield(restored,100,[]),restored);
});
test('추첨 비중이 큰 전장은 더 자주 선택된다',()=>{
 const a={...rule({type:'DRAW_START',amount:1}),id:'a',weight:1},b={...a,id:'b',weight:9};let count=0;
 for(let seed=0;seed<200;seed++)if(enableBattlefield(createInitialGameState(),seed,[a,b]).battlefield?.id==='b')count++;
 assert.ok(count>150&&count<200);
});
test('관리자 추가 드로우·고정 비용·손패 보충 수치가 실제 처리에 반영된다',()=>{
 let state=game({type:'DRAW_START',amount:3});state={...state,players:state.players.map((p,i)=>i?p:{...p,hand:[]})};
 assert.equal(battlefieldTurnStart(state,state.players[0].id).players[0].hand.length,3);
 state=game({type:'WRESTLER_COST',amount:1});assert.equal(wrestlerPlayCost(state,state.players[0].id,unit()),1);
 state=game({type:'REFILL_HAND',amount:5});state={...state,players:state.players.map((p,i)=>i?p:{...p,hand:[]})};
 assert.equal(battlefieldTurnEnd(state,state.players[0].id).players[0].hand.length,5);
});
test('추가 회복·골드·자기 데미지는 해당 플레이어에게만 적용된다',()=>{
 let state=game({type:'HEAL_START',amount:3});state={...state,players:state.players.map((p,i)=>i?p:{...p,health:p.maxHealth-5})};
 assert.equal(battlefieldTurnStart(state,state.players[0].id).players[0].health,state.players[0].health+3);
 state=game({type:'GOLD_START',amount:2});const next=battlefieldTurnStart(state,state.players[0].id);assert.equal(next.players[0].currentGold,state.players[0].currentGold+2);assert.equal(next.players[1].currentGold,state.players[1].currentGold);
 state=game({type:'DAMAGE_END',amount:2});const damaged=battlefieldTurnEnd(state,state.players[0].id);assert.equal(damaged.players[0].health,state.players[0].health-2);assert.equal(battlefieldTurnEnd(damaged,state.players[0].id),damaged);
});
test('설정한 강화 수치는 손패와 필드 대상을 정확히 구분한다',()=>{
 for(const type of ['BUFF_HAND_END','BUFF_BOARD_END'] as const){
  let state=game({type,attack:2,health:3});state={...state,players:state.players.map(p=>({...p,hand:[unit()],board:[{...unit(),instanceId:p.id+'-board'},null,null,null]}))};
  const next=battlefieldTurnEnd(state,state.players[0].id),owner=next.players[0];
  assert.equal(owner.hand[0].currentAttack,type==='BUFF_HAND_END'?5:3);assert.equal(owner.board[0]?.maxHealth,type==='BUFF_BOARD_END'?7:4);assert.deepEqual(next.players[1],state.players[1]);
 }
});

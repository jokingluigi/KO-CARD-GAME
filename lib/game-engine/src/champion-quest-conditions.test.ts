import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateChampionQuestCondition, validChampionQuestCondition } from './champion-quest-conditions';
import { createInitialGameState } from './index';
const state = () => ({...createInitialGameState(),turn:9});
test('turn and health thresholds use current match state and distinguish players',()=>{
 const s=state();s.players[0]!.health=10;s.players[1]!.health=20;
 assert.equal(evaluateChampionQuestCondition({type:'TURN',turn:5},s,s.players[0]!.id,[]).completed,true);
 assert.equal(evaluateChampionQuestCondition({type:'TURN',turn:6},s,s.players[0]!.id,[]).completed,false);
 assert.equal(evaluateChampionQuestCondition({type:'HEALTH',owner:'SELF',op:'LTE',value:10},s,s.players[0]!.id,[]).completed,true);
 assert.equal(evaluateChampionQuestCondition({type:'HEALTH',owner:'ENEMY',op:'LTE',value:10},s,s.players[0]!.id,[]).completed,false);
});
test('AND accumulates independent event leaves even when another branch is false; OR evaluates all branches',()=>{
 const s=state(),id=s.players[0]!.id;
 const condition={type:'ALL' as const,conditions:[{type:'EVENT' as const,event:'CARD_PLAYED',owner:'SELF' as const,required:2},{type:'TURN' as const,turn:6}]};
 const first=evaluateChampionQuestCondition(condition,s,id,[{type:'CARD_PLAYED',playerId:id}]);
 const second=evaluateChampionQuestCondition(condition,s,id,[{type:'CARD_PLAYED',playerId:id}],first.counts);
 assert.equal(second.completed,false);s.turn=11;
 assert.equal(evaluateChampionQuestCondition(condition,s,id,[],second.counts).completed,true);
 assert.equal(evaluateChampionQuestCondition({...condition,type:'ANY'},s,id,[]).completed,true);
});
test('condition validation bounds depth, counts and fields, rejects unknown events',()=>{
 for(const c of [{type:'TURN',turn:0},{type:'HEALTH',owner:'SELF',op:'BAD',value:10},{type:'ALL',conditions:[]},{type:'EVENT',event:'fake',owner:'SELF',required:1},{type:'TURN',turn:3,unexpected:1}])assert.equal(validChampionQuestCondition(c),false);
 assert.equal(validChampionQuestCondition({type:'HEALTH',owner:'SELF',op:'LT',value:10}),true);
});

test('수배 리타이어 조건은 제거 직전 기록만 사용하고 잘못된 키워드나 다른 이벤트는 거절한다',()=>{
 const condition={type:'EVENT' as const,event:'CARD_RETIRED',owner:'ENEMY' as const,cardType:'WRESTLER' as const,keyword:'WANTED' as const,required:2};
 assert.equal(validChampionQuestCondition(condition),true);
 assert.equal(validChampionQuestCondition({...condition,keyword:'UNKNOWN'}),false);
 assert.equal(validChampionQuestCondition({...condition,event:'CARD_PLAYED'}),false);
 const s=state(),id=s.players[0]!.id,enemy=s.players[1]!.id;
 const event={type:'CARD_RETIRED' as const,playerId:enemy,cardType:'WRESTLER' as const,targetSnapshot:{playerId:enemy,cardInstanceId:'retired',cardType:'WRESTLER' as const,boardSlot:0 as const,keywords:['WANTED' as const]}};
 const first=evaluateChampionQuestCondition(condition,s,id,[event,{...event,targetSnapshot:{...event.targetSnapshot,keywords:[]}}]);
 assert.equal(first.counts.root,1);assert.equal(first.completed,false);
 const restored=JSON.parse(JSON.stringify(first.counts));
 assert.equal(evaluateChampionQuestCondition(condition,s,id,[event],restored).completed,true);
 assert.equal(evaluateChampionQuestCondition(condition,s,id,[{...event,targetSnapshot:undefined}]).counts.root,0);
});

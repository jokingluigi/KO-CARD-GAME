import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialGameState} from './create-initial-game-state';
import {startGame,endTurn} from './turn-system';
import {BATTLEFIELDS,enableBattlefield,activateBattlefield,battlefieldActive,battlefieldRevealed,battlefieldCard,type BattlefieldId} from './battlefield';
import {battlefieldTurnEnd} from './battlefield-effects';
import {generateCardInstance} from '../cards/generation';
import {getActiveCardKeywords} from '../cards/granted-text';
import {normalizeCardForZone} from '../cards/zone-state';
import {resolveTriggeredAbilities} from '../effects/effect-engine';
import {wrestlerPlayCost} from './play-wrestler';
import {attack} from './combat';
import {executeAction,getLegalActions} from '../actions/engine-actions';
import type {GameState} from '../types/game-state';

function game(id:BattlefieldId,active=false):GameState {
 const initial=enableBattlefield(createInitialGameState(),42,BATTLEFIELDS.filter(rule=>rule.id===id));
 let state=startGame({...initial,battlefield:{...initial.battlefield!,id}},()=>0.5);
 if(active)state=activateBattlefield({...state,turn:11});
 return state;
}
const card=()=>generateCardInstance({id:'arena-test',name:'검증 선수',cardType:'WRESTLER',cost:7,attack:3,health:4,rulesText:'',keywords:[],abilities:[]},{instanceId:'arena-card'});
test('one deterministic implemented rule is selected and survives serialization without reroll',()=>{
 const ids=new Set<string>();
 for(let seed=0;seed<100;seed++){
  const state=enableBattlefield(createInitialGameState(),seed);ids.add(state.battlefield!.id);
  assert.deepEqual(state.battlefield,enableBattlefield(createInitialGameState(),seed).battlefield);
  assert.deepEqual(enableBattlefield(JSON.parse(JSON.stringify(state)),seed+1).battlefield,state.battlefield);
 }
 assert.equal(ids.size,BATTLEFIELDS.length);
});
test('activation is at displayed round six after round-three reveal; both boards activate together',()=>{
 let state=game('lawless-ring');
 state={...state,players:state.players.map((p,i)=>({...p,board:[{...card(),instanceId:'unit-'+i},null,null,null]}))};
 for(let actionTurn=1;actionTurn<11;actionTurn++){
  assert.equal(state.turn,actionTurn);assert.equal(state.battlefield?.activatedAtTurn,undefined);
  assert.equal(battlefieldRevealed(state),actionTurn>=5);
  const result=endTurn(state,state.activePlayerId!);assert.equal(result.success,true);state=result.state;
 }
 assert.equal(state.battlefield?.activatedAtTurn,11);
 for(const p of state.players)assert.ok(getActiveCardKeywords(p.board[0]!).includes('RUSH'));
 assert.equal(activateBattlefield(state),state);
});
test('normal matches have no battlefield state or keyword changes',()=>{
 const state=startGame(createInitialGameState(),()=>0.5);
 assert.equal(activateBattlefield(state),state);
 assert.equal(battlefieldTurnEnd(state,state.players[0].id),state);
 assert.equal(wrestlerPlayCost(state,state.players[0].id,card()),7);
});
for(const [id,keyword] of [['lawless-ring','RUSH'],['all-in','SURPRISE']] as const)test(id+' grants its keyword to silenced entrants and clears it outside the board',()=>{
 const state=game(id,true),unit=battlefieldCard(state,{...card(),isSilenced:true});
 assert.ok(getActiveCardKeywords(unit).includes(keyword));
 assert.ok(!getActiveCardKeywords(normalizeCardForZone(unit,'HAND')).includes(keyword));
 assert.deepEqual(card().keywords,[]);
});
test('black market changes real quoted cost only after activation and respects an existing free-play reservation',()=>{
 const before=game('black-market');assert.equal(wrestlerPlayCost(before,before.players[0].id,card()),7);
 const state=activateBattlefield({...before,turn:11});assert.equal(wrestlerPlayCost(state,state.players[0].id,card()),3);
 const free={...state,pendingCardEffects:[{playerId:state.players[0].id,sourceInstanceId:'source',trigger:'NEXT_ALLY_WRESTLER_PLAYED' as const,effect:{type:'STRUCTURED' as const,action:'SET_STAT' as const,target:{zone:'HAND' as const},values:{stat:'COST' as const,amount:0}}}]};
 assert.equal(wrestlerPlayCost(free,free.players[0].id,card()),0);
});
test('silent cathedral blocks entrance effects without removing the printed ability or changing ordinary games',()=>{
 const unit={...card(),abilities:[{trigger:'ENTER_FIELD' as const,effects:[{type:'STRUCTURED' as const,action:'DRAW' as const,values:{amount:1}}]}]};
 let state=game('silent-cathedral',true);
 state={...state,players:state.players.map((p,i)=>i?p:{...p,board:[unit,null,null,null]})};
 assert.equal(resolveTriggeredAbilities(state,state.players[0].id,unit,'ENTER_FIELD'),state);
 const normal={...state,battlefield:undefined};
 assert.equal(resolveTriggeredAbilities(normal,normal.players[0].id,unit,'ENTER_FIELD').players[0].hand.length,normal.players[0].hand.length+1);
 assert.equal(unit.abilities.length,1);
});
test('nameless grave suppresses only the retiring source, without muting destruction effects',()=>{
 const state=game('nameless-grave',true);
 const unit={...card(),abilities:[{trigger:'LEAVE_FIELD' as const,effects:[{type:'STRUCTURED' as const,action:'DRAW' as const,values:{amount:1}}]}]};
 assert.equal(resolveTriggeredAbilities(state,state.players[0].id,unit,'LEAVE_FIELD',{leaveReason:'RETIRE'}),state);
 assert.equal(resolveTriggeredAbilities(state,state.players[0].id,unit,'LEAVE_FIELD',{leaveReason:'DESTROY'}).players[0].hand.length,state.players[0].hand.length+1);
});
test('backstage supply fills only to three and is idempotent for a resumed turn',()=>{
 let state=game('backstage-supply',true);state={...state,players:state.players.map((p,i)=>i?p:{...p,hand:[]})};
 const next=battlefieldTurnEnd(state,state.players[0].id);assert.equal(next.players[0].hand.length,3);
 assert.equal(battlefieldTurnEnd(next,state.players[0].id),next);
});
test('waiting room grows only hand wrestlers once, without affecting board or the other player',()=>{
 let state=game('waiting-room',true);
 const unit=card();state={...state,players:state.players.map((p,i)=>i?p:{...p,hand:[unit],board:[{...unit,instanceId:'board-unit'},null,null,null]})};
 const next=battlefieldTurnEnd(state,state.players[0].id);
 assert.equal(next.players[0].hand[0].currentAttack,4);assert.equal(next.players[0].hand[0].maxHealth,5);
 assert.equal(next.players[0].board[0]?.currentAttack,3);assert.deepEqual(next.players[1],state.players[1]);
 assert.equal(battlefieldTurnEnd(next,state.players[0].id),next);
});
test('double delivery draws exactly one additional card per owner turn after activation',()=>{
 let state=game('double-delivery');
 for(let turn=1;turn<11;turn++){const next=endTurn(state,state.activePlayerId!);assert.equal(next.success,true);state=next.state;}
 const draws=state.events.filter(e=>e.type==='CARD_DRAWN'&&e.playerId===state.activePlayerId);
 assert.equal(draws.length,10); // opening 3 + five normal draws + extra round-six draw + first draw
 assert.ok(battlefieldActive(state,'double-delivery'));
});
test('one-way removes real retaliation while normal battle damage and attack consumption remain',()=>{
 let state=game('one-way',true);
 state={...state,players:state.players.map((p,i)=>({...p,board:[{...card(),instanceId:i?'defender':'attacker',boardSlot:0,enteredThisTurn:false,currentAttack:i?9:1},null,null,null]}))};
 const result=attack(state,state.players[0].id,'attacker',{type:'WRESTLER',playerId:state.players[1].id,cardInstanceId:'defender'});
 assert.equal(result.success,true);
 assert.equal(result.state.players[0].board[0]?.currentHealth,4);
 assert.equal(result.state.players[1].board[0]?.currentHealth,3);
 assert.equal(result.state.players[0].board[0]?.attacksUsedThisTurn,1);
});
test('nine complete matches through legal actions terminate and preserve the selected rule through JSON round trips',()=>{
 for(const rule of BATTLEFIELDS){
  let state=game(rule.id),actions=0;
  while(state.status==='IN_PROGRESS'&&actions++<1000){
   const actor=state.targetingState?.playerId??state.activePlayerId!;
   const legal=getLegalActions(state,actor);
   const preferred=legal.find(a=>a.type==='ATTACK')??legal.find(a=>a.type==='PLAY_WRESTLER')??legal.find(a=>a.type==='SELECT_EFFECT_TARGET')??legal.find(a=>a.type==='END_TURN')??legal[0];
   assert.ok(preferred,rule.id+' must allow progress');
   const result=executeAction(state,preferred);assert.equal(result.success,true,rule.id);state=result.state;
   if(actions%10===0)state=JSON.parse(JSON.stringify(state));
  }
  assert.equal(state.status,'FINISHED',rule.id+' must finish');
  assert.equal(state.battlefield?.id,rule.id);
 }
});
test('supply draw pauses for mandatory choices and resumes the next turn without duplicating the refill',()=>{
 let state=game('backstage-supply',true);
 const drawn={...card(),instanceId:'choice-on-draw',abilities:[{trigger:'CARD_DRAWN' as const,effects:[{type:'STRUCTURED' as const,action:'DAMAGE' as const,target:{zone:'BOARD' as const,owner:'ENEMY' as const,selection:'PLAYER_CHOICE' as const,count:1},values:{amount:1}}]}]};
 state={...state,players:state.players.map((p,i)=>i?{...p,board:[{...card(),instanceId:'victim',boardSlot:0,currentHealth:10,maxHealth:10},null,null,null]}:{...p,hand:[],deck:[drawn,...p.deck]})};
 const ended=executeAction(state,{type:'END_TURN',playerId:state.players[0].id});
 assert.equal(ended.success,true);assert.equal(ended.state.targetingState?.playerId,state.players[0].id);
 let next=JSON.parse(JSON.stringify(ended.state)) as GameState;
 const selection=getLegalActions(next,state.players[0].id).find(a=>a.type==='SELECT_EFFECT_TARGET');assert.ok(selection);
 const resolved=executeAction(next,selection);assert.equal(resolved.success,true);next=resolved.state;
 assert.equal(next.targetingState,undefined);
 assert.equal(next.players[0].hand.length,3);
 assert.equal(next.players[1].personalTurn,1);
 assert.equal(next.players[1].board[0]?.currentHealth,9);
});

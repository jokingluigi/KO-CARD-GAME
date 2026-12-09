import test from 'node:test';
import assert from 'node:assert/strict';
import record from '../qa/fixtures/scarlet-2026-12-02-revision12.json' with { type: 'json' };
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {generateCardInstance} from '../cards/generation';
import {createInitialGameState} from './create-initial-game-state';
import {executeAction} from '../actions/engine-actions';
import type {CardDefinition} from '../cards/types';

const scarlet=cardRecordToDefinition(record as PublishedCardRecord);
const unit:CardDefinition={id:'scarlet-check-unit',name:'검사 선수',cardType:'WRESTLER',cost:1,attack:3,health:20,rulesText:'',isToken:false,isChampionToken:false,keywords:[],abilities:[]};
test('revision 12 preserves printed stats and the villain retirement passive',()=>{
 assert.deepEqual([scarlet.cost,scarlet.attack,scarlet.health],[4,2,4]);
 const passive=scarlet.abilities.find(a=>a.trigger==='SOURCE_RETIRED_TARGET')!;
 assert.equal(passive.oncePerTurn,true);assert.equal((passive.effects[0] as any).values.attack,2);
});
for(const gold of [4,5,10])test(`real play at ${gold} gold gives exactly four attack and only a paid upgrade gives four damage`,()=>{
 const s=createInitialGameState();s.status='IN_PROGRESS';s.activePlayerId='player-1';s.turn=3;s.cardPool=[scarlet,unit];
 for(const p of s.players){p.board=[null,null,null,null];p.hand=[];p.deck=[];p.graveyard=[];}
 s.players[0].currentGold=gold;s.players[0].hand=[generateCardInstance(scarlet,{instanceId:'scarlet'})];
 for(let i=0;i<2;i++){
  s.players[0].board[i]={...generateCardInstance(unit,{instanceId:`ally-${i}`}),boardSlot:i as 0|1};
  s.players[1].board[i]={...generateCardInstance(unit,{instanceId:`enemy-${i}`}),boardSlot:i as 0|1};
 }
 const played=executeAction(s,{type:'PLAY_WRESTLER',playerId:'player-1',cardInstanceId:'scarlet',boardSlot:2});
 assert.ok(played.success,played.message);const n=played.state;
 assert.equal(n.players[0].board.reduce((sum,c)=>sum+(c?.currentAttack??0),0),3+3+2+4);
 assert.equal(n.players[1].board.reduce((sum,c)=>sum+(c?.currentHealth??0),0),40-(gold>=5?4:0));
 assert.equal(n.players[0].currentGold,gold-4-(gold>=5?1:0));
 assert.equal(n.events.filter(e=>e.type==='PROGRAM_ACTIVATED').length,gold>=5?1:0);
});

import test from 'node:test';import assert from 'node:assert/strict';
import records from '../qa/fixtures/dragon-2026-12-03.json' with { type: 'json' };
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {generateCardInstance} from '../cards/generation';import {createInitialGameState} from './create-initial-game-state';import {executeAction} from '../actions/engine-actions';import type {CardDefinition} from '../cards/types';
const defs=records.map(c=>cardRecordToDefinition(c as PublishedCardRecord));const d=(name:string)=>defs.find(c=>c.name===name)!;
const unit:CardDefinition={id:'dragon-victim',name:'검증 선수',cardType:'WRESTLER',cost:1,attack:1,health:3,rulesText:'',keywords:[],abilities:[],isToken:false,isChampionToken:false};
function setup(){const s=createInitialGameState(undefined,[...defs,unit]);s.status='IN_PROGRESS';s.activePlayerId='player-1';s.turn=3;s.events=[];for(const p of s.players){p.board=[null,null,null,null];p.hand=[];p.deck=[];p.graveyard=[];p.health=30;p.maxHealth=30;p.currentGold=20;p.champion!.quest=null;}return s;}
for(const hp of [1,2,3])test(`latest breath deals 2; exact-zero draw and hunter followup are distinct, victim HP ${hp}`,()=>{
 const s=setup();s.players[0].board[0]={...generateCardInstance(d('헌터 에델바이스(본모습)'),{instanceId:'hunter'}),boardSlot:0};
 s.players[1].board[0]={...generateCardInstance({...unit,health:hp},{instanceId:'victim'}),boardSlot:0};
 s.players[0].deck=[generateCardInstance(unit,{instanceId:'draw'})];s.players[0].hand=[generateCardInstance(d('드래곤 브레스'),{instanceId:'breath'})];
 let r=executeAction(s,{type:'PLAY_TECHNIQUE',playerId:'player-1',cardInstanceId:'breath'});assert.ok(r.success);r=executeAction(JSON.parse(JSON.stringify(r.state)),{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:'victim'});assert.ok(r.success);
 const n=r.state;assert.equal(n.players[1].health,hp<=2?28:30);assert.equal(n.players[0].hand.length,hp===2?1:0);assert.equal(n.players[1].board[0]?.currentHealth,hp>2?1:undefined);assert.equal(n.players[0].currentGold,19);assert.equal(n.targetingState,undefined);
});
test('another spell with identical damage cannot impersonate Dragon Breath; silenced hunter does not react',()=>{
 for(const mode of ['other-spell','silenced','enemy-hunter'] as const){const s=setup();const spell=mode==='other-spell'?{...d('드래곤 브레스'),id:'different-spell',name:'다른 기술',abilities:[{trigger:'ACTIVE' as const,effects:[{type:'STRUCTURED' as const,action:'DAMAGE' as const,target:{zone:'BOARD' as const,owner:'ENEMY' as const,selection:'PLAYER_CHOICE' as const,count:1},values:{amount:2}}]}]}:d('드래곤 브레스');s.cardPool!.push(spell);
 s.players[0].deck=[generateCardInstance(unit,{instanceId:'draw'})];const owner=mode==='enemy-hunter'?1:0;s.players[owner].board[1]={...generateCardInstance(d('헌터 에델바이스(본모습)'),{instanceId:'hunter'}),boardSlot:1,isSilenced:mode==='silenced'};
 s.players[1].board[0]={...generateCardInstance({...unit,health:2},{instanceId:'victim'}),boardSlot:0};s.players[0].hand=[generateCardInstance(spell,{instanceId:'spell'})];
 let r=executeAction(s,{type:'PLAY_TECHNIQUE',playerId:'player-1',cardInstanceId:'spell'});assert.ok(r.success);r=executeAction(r.state,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:'victim'});assert.ok(r.success);assert.equal(r.state.players[1].health,30);assert.equal(r.state.players[0].health,30);
 }
});
// 대표님 확정: 사용한 주문은 소멸하며 묘지에 남지 않는다.
for(const count of [0,3])test(`Legendary Dragon returns exactly ${count} remaining cards, generates matching breaths and summons the full-name hunter`,()=>{
 const s=setup();const spell=d('전설의 드래곤');const originals=Array.from({length:count},(_,i)=>generateCardInstance(unit,{instanceId:`hand-${i}`}));s.players[0].hand=[generateCardInstance(spell,{instanceId:'dragon'}),...originals];
 const r=executeAction(JSON.parse(JSON.stringify(s)),{type:'PLAY_TECHNIQUE',playerId:'player-1',cardInstanceId:'dragon'});assert.ok(r.success);const p=r.state.players[0];assert.equal(p.hand.length,count);assert.ok(p.hand.every(c=>c.definitionId===d('드래곤 브레스').id));assert.deepEqual(new Set(p.deck.map(c=>c.instanceId)),new Set(originals.map(c=>c.instanceId)));assert.equal(p.board[0]?.definitionId,d('헌터 에델바이스(본모습)').id);assert.equal(p.graveyard.filter(c=>c.instanceId==='dragon').length,0);assert.equal(p.currentGold,16);
});
test('latest definitions preserve metadata and later explicit edits take precedence',()=>{
 for(const record of records){const before=structuredClone(record),def=cardRecordToDefinition(record as PublishedCardRecord);assert.deepEqual(record,before);assert.deepEqual([def.cost,def.attack,def.health,def.keywords],[record.cost,record.attack,record.health,record.keywords]);}
 const record=records.find(c=>c.name==='전설의 드래곤')!;const later=cardRecordToDefinition({...record,effectId:'STRUCTURED_EFFECTS_V1',effectConfig:{effects:[{trigger:'ACTIVE',action:'DRAW',values:{amount:2}}]}} as PublishedCardRecord);assert.equal((later.abilities[0].effects[0] as any).action,'DRAW');
});

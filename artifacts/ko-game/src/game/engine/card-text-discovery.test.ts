import test from 'node:test';
import {isEffectScript, validChampionChange} from '@workspace/effect-registry';
import assert from 'node:assert/strict';
import records from '../qa/fixtures/card-text-discovery-2026-12-02.json' with { type: 'json' };
import {cardRecordToDefinition, type PublishedCardRecord} from '../cards/published-cards';
import {generateCardInstance} from '../cards/generation';
import {createInitialGameState} from './create-initial-game-state';
import {executeAction, getLegalActions} from '../actions/engine-actions';
import {MAX_HAND_SIZE} from '../rules/constants';
import {TEST_CHAMPIONS} from '../champions/test-champions';
import {sanitizeGameStateForViewer} from '../../../../api-server/src/online/sanitizer';
import type {CardDefinition} from '../cards/types';
const record=(name:string)=>records.find(c=>c.name===name)! as PublishedCardRecord;
const definition=(name:string)=>cardRecordToDefinition(record(name));
const guild=definition('길드 접수원'),rivera=definition('관찰자 리베라');
const unit:CardDefinition={id:'candidate',name:'후보 선수',cardType:'WRESTLER',rarity:'NORMAL',cost:1,attack:2,health:3,rulesText:'',status:'PUBLISHED',isToken:false,isChampionToken:false,keywords:[],abilities:[]};
const champions=Array.from({length:5},(_,i)=>({...structuredClone(TEST_CHAMPIONS[0]),id:`new-champion-${i}`,name:`새 챔피언 ${i}`,status:i===3?'DRAFT' as const:i===4?'DISABLED' as const:'PUBLISHED' as const}));
function setup(card=guild){const s=createInitialGameState([champions[0].id,champions[1].id],[card],champions,undefined,{randomSeed:123});s.status='IN_PROGRESS';s.activePlayerId='player-1';s.turn=4;for(const p of s.players){p.board=[null,null,null,null];p.hand=[];p.deck=[];}s.players[0].currentGold=10;s.players[0].health=9;s.players[0].champion!.health=9;s.players[0].hand=[generateCardInstance(card,{instanceId:'source'})];s.cardPool=[card,...Array.from({length:5},(_,i)=>({...unit,id:`unit-${i}`,name:`선수 ${i}`}))];return s;}
function play(s=setup()){const r=executeAction(s,{type:'PLAY_WRESTLER',playerId:'player-1',cardInstanceId:'source',boardSlot:0});assert.ok(r.success,r.message);return r.state;}
test('latest guild text compiles discovery, with no automatic grant before selection',()=>{
 const n=play();assert.equal(n.players[0].hand.length,0);assert.equal(n.targetingState?.catalogChoice?.definitionIds.length,3);assert.equal(new Set(n.targetingState!.validTargetIds).size,3);
 assert.deepEqual(play().targetingState?.validTargetIds,n.targetingState?.validTargetIds);
 assert.ok(!getLegalActions(n,'player-1').some(a=>a.type==='CANCEL_EFFECT_TARGET'||a.type==='END_TURN'));
 const t=n.targetingState!.validTargetIds[0];const picked=executeAction(JSON.parse(JSON.stringify(n)),{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:t});assert.ok(picked.success,picked.message);
 assert.equal(picked.state.players[0].hand.length,1);assert.equal(picked.state.players[0].hand[0].definitionId,t.slice(8));assert.equal(picked.state.targetingState,undefined);
});
test('standard wrestler discovery rejects techniques, draft, disabled and all token rarities',()=>{
 const s=setup();s.cardPool=[unit,{...unit,id:'spell',cardType:'TECHNIQUE'},{...unit,id:'draft',status:'DRAFT'},{...unit,id:'disabled',status:'DISABLED'},{...unit,id:'token',rarity:'LEGENDARY',isToken:true},{...unit,id:'champion-token',isChampionToken:true}];
 assert.deepEqual(play(s).targetingState!.catalogChoice!.definitionIds,[unit.id]);
 s.cardPool=[];assert.equal(play(s).targetingState,undefined);
});
test('discovery rejects forged/other-player selections and retains candidates',()=>{
 const n=play();for(const [playerId,targetId] of [['player-1','catalog:forged'],['player-2',n.targetingState!.validTargetIds[0]]]){
  const r=executeAction(n,{type:'SELECT_EFFECT_TARGET',playerId,targetId});assert.equal(r.success,false);assert.equal(r.state,n);
 }
});
test('full hand chooses candidate first, then discards exactly one existing card before receiving it',()=>{
 const s=setup();s.players[0].hand.push(...Array.from({length:MAX_HAND_SIZE},(_,i)=>generateCardInstance(unit,{instanceId:`held-${i}`})));
 const n=play(s);assert.equal(n.players[0].hand.length,MAX_HAND_SIZE);
 const targetId=n.targetingState!.validTargetIds[0];const r=executeAction(n,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId});assert.ok(r.state.targetingState?.handAddition);
 const discarded=r.state.targetingState!.validTargetIds[0];const completed=executeAction(JSON.parse(JSON.stringify(r.state)),{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:discarded});
 assert.equal(completed.state.players[0].hand.length,MAX_HAND_SIZE);assert.ok(completed.state.players[0].hand.some(c=>c.definitionId===targetId.slice(8)));assert.equal(completed.state.players[0].graveyard.length,1);assert.equal(completed.state.targetingState,undefined);
});
test('new Rivera wording rolls published and draft champions, excluding current and disabled',()=>{
 const n=play(setup(rivera));assert.deepEqual(new Set(n.targetingState!.championChoice!.definitionIds),new Set(champions.slice(1,4).map(c=>c.id)));
 const reversed=setup(rivera);reversed.championPool!.reverse();assert.deepEqual(play(reversed).targetingState!.validTargetIds,n.targetingState!.validTargetIds);
 assert.equal(n.players[0].health,9);const targetId=`champion:${champions[3].id}`;
 const owner=sanitizeGameStateForViewer(n,'player-1') as typeof n,other=sanitizeGameStateForViewer(n,'player-2') as typeof n;
 assert.ok(owner.championPool?.some(c=>c.id===champions[3].id));assert.ok(!other.championPool?.some(c=>c.id===champions[3].id));
 const selected=executeAction(JSON.parse(JSON.stringify(n)),{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId});assert.ok(selected.success,selected.message);assert.equal(selected.state.players[0].champion!.id,champions[3].id);assert.equal(selected.state.players[0].health,14);
});
test('latest merchant spacing retains effects and Scarlet stays at four attack/four damage',()=>{
 const merchant=record('암시장 상인');assert.deepEqual(cardRecordToDefinition(merchant).abilities,cardRecordToDefinition({...merchant,text:String(merchant.effectConfig.effectText)}).abilities);
 const scarlet=definition('스칼렛 파우더');const entry=scarlet.abilities.find(a=>a.trigger==='ENTER_FIELD')!;
 const buff=entry.effects.find(e=>e.type==='STRUCTURED'&&e.values?.balance?.operation==='DISTRIBUTE_RANDOM') as any;assert.equal(buff.values.balance.amount,4);
 const upgrade=entry.effects.find(e=>e.type==='STRUCTURED'&&e.action==='PROGRAM') as any;assert.equal(upgrade.values.programEffects[0].values.balance.amount,4);
});

test('FULL champion scope survives shared DSL validation and rejects malformed scopes',()=>{
 assert.ok(isEffectScript({version:'SCRIPT_V1',trigger:'ENTER_FIELD',steps:[{type:'EFFECT',effect:{action:'CHANGE_CHAMPION',values:{championChoiceCount:3,championRandomScope:'FULL'}}}]}));
 assert.equal(validChampionChange({championChoiceCount:3,championRandomScope:['FULL']}),false);
});

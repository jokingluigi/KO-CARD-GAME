import test from 'node:test';
import assert from 'node:assert/strict';
import record from '../qa/fixtures/rivera-2026-12-02.json' with { type: 'json' };
import { cardRecordToDefinition, type PublishedCardRecord } from '../cards/published-cards';
import { generateCardInstance } from '../cards/generation';
import { createInitialGameState } from './create-initial-game-state';
import { executeAction, getLegalActions } from '../actions/engine-actions';
import { TEST_CHAMPIONS } from '../champions/test-champions';
import { beginChampionChange, changeChampion } from './champion-change';
import { processChampionQuestEvents } from '../champions/quests';
import { validChampionChange, isEffectScript } from '@workspace/effect-registry';
import { sanitizeGameStateForViewer } from '../../../../api-server/src/online/sanitizer';
const rivera = cardRecordToDefinition(record as PublishedCardRecord);
const champions = Array.from({length:5},(_,i)=>({...structuredClone(TEST_CHAMPIONS[0]),id:`change-${i}`,name:`챔피언 ${i}`,status:'PUBLISHED' as const}));
function setup(){
 const s=createInitialGameState([champions[0].id,champions[1].id],[rivera],champions,undefined,{randomSeed:123,gameId:'champion-choice'});
 s.status='IN_PROGRESS';s.turn=4;s.activePlayerId='player-1';
 for(const p of s.players){p.board=[null,null,null,null];p.hand=[];p.deck=[];}
 s.players[0].currentGold=10;s.players[0].health=9;s.players[0].champion!.health=9;
 s.players[0].hand=[generateCardInstance(rivera,{instanceId:'rivera'})];return s;
}
function play(s=setup()){
 const r=executeAction(s,{type:'PLAY_WRESTLER',playerId:'player-1',cardInstanceId:'rivera',boardSlot:0});assert.ok(r.success,r.message);return r.state;
}
test('actual draft Rivera compiles entry change then heal 5; armor and printed stats remain',()=>{
 assert.equal(rivera.abilities[0].trigger,'ENTER_FIELD');assert.deepEqual(rivera.abilities[0].effects.map(e=>e.type==='STRUCTURED'?e.action:e.type),['CHANGE_CHAMPION','HEAL']);
 assert.deepEqual([rivera.cost,rivera.attack,rivera.health],[7,3,3]);assert.ok(rivera.keywords.includes('ARMOR'));
});
test('play pays once, suspends heal, offers 3 unique published alternatives deterministically',()=>{
 const n=play();assert.equal(n.players[0].currentGold,3);assert.equal(n.players[0].health,9);
 assert.equal(n.players[0].board[0]?.armor,2);
 const ids=n.targetingState!.championChoice!.definitionIds;assert.equal(ids.length,3);assert.equal(new Set(ids).size,3);assert.ok(!ids.includes(champions[0].id));
 assert.deepEqual(play().targetingState?.validTargetIds,n.targetingState?.validTargetIds);
 assert.ok(!getLegalActions(n,'player-1').some(a=>a.type==='END_TURN'||a.type==='CANCEL_EFFECT_TARGET'));
});
test('selection survives JSON roundtrip, replaces identity/ability, then heals once without refunding cost',()=>{
 const n=JSON.parse(JSON.stringify(play()));n.players[0].championAbilityUsedThisTurn=true;
 n.players[0].champion.questProgress=99;n.players[0].champion.questCompleted=true;n.players[0].champion.abilityOverride={...champions[0].ability,id:'old-override'};
 const target=n.targetingState.validTargetIds[0];const r=executeAction(n,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:target});assert.ok(r.success,r.message);
 const p=r.state.players[0];assert.equal(p.champion!.id,target.slice(9));assert.equal(p.champion!.abilityOverride,undefined);
 assert.equal(p.health,14);assert.equal(p.champion!.health,14);assert.equal(p.maxHealth,n.players[0].maxHealth);assert.equal(p.currentGold,3);
 assert.equal(p.championAbilityUsedThisTurn,true);assert.equal(p.champion!.questProgress,0);assert.equal(p.champion!.questCompleted,false);assert.equal(r.state.targetingState,undefined);
 assert.equal(r.state.events.filter(e=>e.type==='CHAMPION_CHANGED').length,1);
 assert.equal(executeAction(r.state,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:target}).success,false);
});
test('spoofed candidate, other player and cancellation cannot bypass the pending choice',()=>{
 const n=play();for(const action of [
 {type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:'champion:fake'},
 {type:'SELECT_EFFECT_TARGET',playerId:'player-2',targetId:n.targetingState!.validTargetIds[0]},
 {type:'CANCEL_EFFECT_TARGET',playerId:'player-1'},
 {type:'END_TURN',playerId:'player-1'},
 ] as const){const r=executeAction(n,action);assert.equal(r.state.players[0].champion!.id,champions[0].id);assert.equal(r.state.players[0].health,9);assert.ok(r.state.targetingState?.championChoice);}
});
test('unpublished/current champions excluded; fewer or no alternatives never deadlock; heal clamps',()=>{
 const s=setup();s.championPool=[champions[0],{...champions[1],status:'DRAFT'},champions[2]];s.players[0].health=19;
 const n=play(s);assert.deepEqual(n.targetingState!.championChoice!.definitionIds,[champions[2].id]);
 const r=executeAction(n,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:n.targetingState!.validTargetIds[0]});assert.equal(r.state.players[0].health,20);
 const empty=setup();empty.championPool=[];const e=play(empty);assert.equal(e.targetingState,undefined);assert.equal(e.players[0].health,14);
});
test('new quest does not count pre-replacement events or inherit progress',()=>{
 const s=setup();s.players[0].champion!.questCompleted=true;s.players[0].champion!.questProgress=7;
 s.events=[{type:'CARD_PLAYED',playerId:'player-1',cardType:'WRESTLER'}];
 const n=changeChampion(s,'player-1',champions[2].id,'rivera');const counted=processChampionQuestEvents({...s,events:[]},n);
 assert.equal(counted.players[0].champion!.questProgress,0);assert.equal(counted.players[0].champion!.gameStartAbilityResolved,true);
});
test('fixed replacement works and invalid configurations/catalog IDs do nothing',()=>{
 const s=setup(),source=s.players[0].hand[0];const changed=beginChampionChange(s,'player-1',source,{championDefinitionId:champions[2].id});assert.equal(changed.players[0].champion!.id,champions[2].id);
 for(const values of [{},{championChoiceCount:0},{championChoiceCount:99},{championChoiceCount:NaN},{championChoiceCount:3,championDefinitionId:'x'},{championDefinitionId:'fake'}])assert.equal(beginChampionChange(s,'player-1',source,values),s);
});
test('opponent receives waiting marker without pending candidates; owner retains selectable IDs',()=>{
 const n=play(),owner=sanitizeGameStateForViewer(n,'player-1') as typeof n,other=sanitizeGameStateForViewer(n,'player-2') as typeof n;
 assert.deepEqual(owner.targetingState!.championChoice,n.targetingState!.championChoice);assert.equal(other.targetingState,undefined);assert.equal(other.waitingForChampionChoicePlayerId,'player-1');
});
test('shared DSL recognizes fixed/choice replacement and rejects malformed values',()=>{
 assert.ok(validChampionChange({championChoiceCount:3}));assert.ok(validChampionChange({championDefinitionId:'a'}));
 const script=(values:unknown)=>({version:'SCRIPT_V1',trigger:'ENTER_FIELD',steps:[{type:'EFFECT',effect:{action:'CHANGE_CHAMPION',values}}]});
 assert.equal(isEffectScript(script({championChoiceCount:3})),true);
 assert.equal(isEffectScript(script({championDefinitionId:'a'})),true);
 assert.equal(isEffectScript(script({championChoiceCount:99})),false);
 // Explicit runtime validation is also used by persisted structured configs.
 assert.equal(validChampionChange({championChoiceCount:1.5}),false);
});
test('script-driven choice resumes subsequent effects after selection exactly once',()=>{
 const s=setup(),card=s.players[0].hand[0];card.abilities=[{trigger:'ENTER_FIELD',effects:[{type:'SCRIPT',script:{version:'SCRIPT_V1',trigger:'ENTER_FIELD',steps:[
  {type:'EFFECT',effect:{action:'CHANGE_CHAMPION',values:{championChoiceCount:3}}},
  {type:'EFFECT',effect:{action:'HEAL',target:{zone:'PLAYER',owner:'SELF',selection:'ALL',count:1},values:{amount:5}}},
 ]}}]}];
 const n=play(s);assert.equal(n.players[0].health,9);assert.ok(n.targetingState?.championChoice);
 const r=executeAction(JSON.parse(JSON.stringify(n)),{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:n.targetingState!.validTargetIds[0]});
 assert.equal(r.state.players[0].health,14);assert.equal(r.state.targetingState,undefined);
});
test('a quest can replace champion; its replacement quest cannot replay the completion action',()=>{
 const s=setup();s.players[0].champion!.quest={id:'swap-quest',name:'교체 퀘스트',description:'선수 사용',trackedEvent:'CARD_PLAYED',cardType:'WRESTLER',requiredProgress:1,reward:{type:'STRUCTURED',effects:[{type:'STRUCTURED',action:'CHANGE_CHAMPION',values:{championDefinitionId:champions[2].id}}]}};
 // Use a normal entry effect so the test isolates the quest reward replacement.
 s.players[0].hand[0].abilities=[];
 const n=play(s);assert.equal(n.players[0].champion!.id,champions[2].id);assert.equal(n.players[0].champion!.questProgress,0);assert.equal(n.players[0].champion!.questCompleted,false);
});

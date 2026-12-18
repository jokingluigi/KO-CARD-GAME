import {championPreparationProgress} from '../../lib/champion-preparation-progress';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {championRecordToDefinition,type PublishedChampionRecord} from '../champions/published-champions';
import {createChampionState} from '../champions/test-champions';
import {processChampionQuestEvents} from '../champions/quests';
import {generateCardInstance} from '../cards/generation';
import {getActiveCardKeywords} from '../cards/granted-text';
import {applyEffect,resolveTriggeredAbilities} from '../effects/effect-engine';
import {createInitialGameState} from './create-initial-game-state';
import {executeAction} from '../actions/engine-actions';
import {drawCard} from './draw-card';
import type {CardDefinition,CardInstance} from '../cards/types';
import type {GameState} from '../types/game-state';
const fixture=JSON.parse(readFileSync(new URL('../qa/fixtures/latest-effects-20261218.json',import.meta.url),'utf8'));
const defs=(fixture.cards as PublishedCardRecord[]).map(cardRecordToDefinition);
const edel=championRecordToDefinition(fixture.champions[0] as PublishedChampionRecord);
const unit:CardDefinition={id:'qa-latest-unit',name:'검증 선수',cardType:'WRESTLER',cost:2,attack:2,health:10,keywords:[],abilities:[],rulesText:'',status:'PUBLISHED',rarity:'NORMAL'};
let serial=0;
const instance=(d=unit,extra:Partial<CardInstance>={})=>({...generateCardInstance(d,{instanceId:'latest-'+ ++serial}),...extra});
function setup(){const s=createInitialGameState(undefined,[...defs,unit]);Object.assign(s,{status:'IN_PROGRESS',activePlayerId:'player-1',turn:5,openingMulligan:undefined,events:[]});for(const p of s.players){Object.assign(p,{hand:[],deck:[],board:[null,null,null,null],graveyard:[],removedFromGame:[],currentGold:10,maxGold:10,mulliganUsed:true});p.champion!.quest=null;}s.players[0].champion=createChampionState(edel.id,[edel]);return s;}
function add(s:GameState,owner=1,wanted=false,d=unit){const slot=s.players[owner].board.findIndex(x=>!x);const c=instance(d,{boardSlot:slot as 0|1|2|3,keywords:wanted?['WANTED']:[]});s.players[owner].board[slot]=c;return c;}
function act(s:GameState,action:Parameters<typeof executeAction>[1]){const r=executeAction(s,action);assert.ok(r.success,r.message);return r.state;}
function remove(s:GameState,c:CardInstance,action:'RETIRE'|'DESTROY'|'VANISH'='RETIRE',owner=0){return applyEffect(s,s.players[owner].id,instance(),{type:'STRUCTURED',action,target:{zone:'BOARD',owner:'ALL',selection:'SAME_TARGET',count:1},values:{resolvedAutomaticTarget:true}},[c.instanceId]);}
const named=(name:string)=>{const d=defs.find(d=>d.name===name);assert.ok(d,name);return d;};
test('에델바이스는 비활성 상태와 연결 피니셔를 보존하고 수배 상대 8회 조건을 적용한다',()=>{
 assert.equal(edel.status,'DISABLED');assert.ok(edel.ability.effects.length);assert.equal(edel.quest?.requiredProgress,8);assert.equal(edel.quest?.finisher?.cardDefinitionId,'2f11ae64-c827-4f96-8914-c08b9ffb1eb7');
});
for(const wanted of[false,true])test(`에델바이스: 기존 수배=${wanted}이면 부여 전 판정으로 ${wanted?3:1} 데미지를 한 번 준다`,()=>{
 const s=setup(),target=add(s,1,wanted),ally=add(s,0);let n=act(s,{type:'USE_CHAMPION_ABILITY',playerId:'player-1'});assert.deepEqual(n.targetingState?.validTargetIds,[target.instanceId]);n=act(n,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:target.instanceId});const live=n.players[1].board[0]!;assert.ok(getActiveCardKeywords(live).includes('WANTED'));assert.equal(live.currentHealth,10-(wanted?3:1));assert.equal(n.players[0].board[0]?.currentHealth,ally.currentHealth);assert.equal(n.players[0].currentGold,8);assert.equal(n.events.filter(e=>e.type==='DAMAGE_DEALT'&&e.target?.type==='CARD'&&e.target.cardInstanceId===target.instanceId).length,1);
});
test('에델바이스는 상대 선수가 없으면 비용을 쓰지 않고 능력을 사용할 수 없다',()=>{const s=setup();add(s,0);const r=executeAction(s,{type:'USE_CHAMPION_ABILITY',playerId:'player-1'});assert.equal(r.success,false);assert.equal(r.state.players[0].currentGold,10);});
test('수배 상대 리타이어 8회는 묘지 초기화·직렬화 뒤에도 세며 피니셔를 한 번만 준다',()=>{
 let s=setup();for(let i=1;i<=8;i++){const target=add(s,1,true);const before=s;s=processChampionQuestEvents(before,remove(s,target));assert.deepEqual(championPreparationProgress(s.players[0].champion!),{current:i,required:8});if(i===4)s=JSON.parse(JSON.stringify(s));if(i<8)assert.equal(s.players[0].hand.length,0);}
 assert.equal(s.players[0].champion?.questCompleted,true);assert.equal(s.players[0].hand.filter(c=>c.definitionId==='2f11ae64-c827-4f96-8914-c08b9ffb1eb7').length,1);const again=processChampionQuestEvents(s,s);assert.equal(again.players[0].hand.length,1);assert.equal(again.players[0].champion?.upgradedAbility,null);assert.deepEqual(again.players[0].champion?.ability,edel.ability);
});
for(const scenario of['아군 수배','수배 없는 상대','상대가 자기 선수 제거','파괴','소멸']as const)test(`에델바이스 퀘스트 제외: ${scenario}`,()=>{
 const s=setup(),c=add(s,scenario==='아군 수배'?0:1,scenario!=='수배 없는 상대');const action=scenario==='파괴'?'DESTROY':scenario==='소멸'?'VANISH':'RETIRE';const n=processChampionQuestEvents(s,remove(s,c,action,scenario==='상대가 자기 선수 제거'?1:0));assert.equal(n.players[0].champion?.questProgress,0);assert.equal(n.players[0].hand.length,0);
});
test('알뜰한 헌터 최신 글은 남은 골드의 기본 비용·최소 1·최대 에픽으로 생성한다',()=>{
 const d=named('알뜰한 트레져 헌터');assert.equal(d.status,'DISABLED');assert.ok(d.abilities.length);
 for(const gold of[0,1,4])for(const rarity of['NORMAL','EPIC']as const){const s=setup(),src=add(s,0,false,d),cost=Math.max(1,gold);s.players[0].currentGold=gold;s.cardPool=[{...unit,id:'eligible',cost,rarity},{...unit,id:'legend',cost,rarity:'LEGENDARY'},{...unit,id:'champion',cost,rarity:'CHAMPION'},{...unit,id:'token',cost,isToken:true},{...unit,id:'disabled',cost,status:'DISABLED'},{...unit,id:'draft',cost,status:'DRAFT'},{...unit,id:'wrong-cost',cost:cost+1}];const n=resolveTriggeredAbilities(s,'player-1',src,'ENTER_FIELD');assert.equal(n.players[0].hand.length,1);assert.equal(n.players[0].hand[0]?.definitionId,'eligible');assert.equal(n.players[0].hand[0]?.baseCost,cost);assert.equal(n.players[0].currentGold,gold);assert.deepEqual(n.cardPool,s.cardPool);}
});
test('알뜰한 헌터는 해당 비용의 일반·에픽 후보가 없으면 다른 비용이나 레전더리를 주지 않는다',()=>{const s=setup(),d=named('알뜰한 트레져 헌터'),src=add(s,0,false,d);s.players[0].currentGold=4;s.cardPool=[{...unit,cost:4,rarity:'LEGENDARY'}];const n=resolveTriggeredAbilities(s,'player-1',src,'ENTER_FIELD');assert.equal(n.players[0].hand.length,0);});
test('리브의 최신 운영 글은 예전 저장 글보다 우선하고 생성만 성장시킨다',()=>{
 const s=setup(),src=add(s,0,false,named('리브, 지식의 천사')),host=add(s,0);s.cardPool=[{...unit,id:'generated',cost:1}];s.players[0].deck=[instance()];let n=resolveTriggeredAbilities(s,'player-1',src,'ENTER_FIELD');n=act(n,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:host.instanceId});const before=n.players[0].board[1]!;assert.equal(before.currentAttack,3);n=drawCard(n,'player-1');assert.equal(n.players[0].board[1]?.currentAttack,3);n=resolveTriggeredAbilities(n,'player-1',n.players[0].board[1]!,'SELF_ATTACK');assert.equal(n.players[0].hand.filter(c=>c.definitionId==='generated').length,1);assert.equal(n.players[0].hand.find(c=>c.definitionId==='generated')?.currentCost,0);assert.equal(n.players[0].board[1]?.currentAttack,4);assert.equal(n.players[0].board[0]?.currentAttack,1);assert.equal(n.players[0].deck.length,0);
});

test('알뜰한 헌터는 손패에서 실제로 낸 비용을 낸 뒤의 골드를 기준으로 생성한다',()=>{
 const s=setup(),d=named('알뜰한 트레져 헌터'),src=instance(d);s.players[0].currentGold=6;s.players[0].hand=[src];s.cardPool=[...defs,{...unit,id:'cost-four',cost:4,rarity:'EPIC'},{...unit,id:'cost-six',cost:6}];const n=act(s,{type:'PLAY_WRESTLER',playerId:'player-1',cardInstanceId:src.instanceId,boardSlot:0});assert.equal(n.players[0].currentGold,4);assert.equal(n.players[0].hand[0]?.definitionId,'cost-four');
});
for(const owner of[0,1])test(`플레이어 ${owner+1} 에델바이스는 전투로 쓰러진 수배 상대를 세고 사건 재처리는 중복 계산하지 않는다`,()=>{
 const s=setup();if(owner===1){s.players[0].champion!.quest=null;s.players[1].champion=createChampionState(edel.id,[edel]);s.activePlayerId='player-2';}
 const ally=add(s,owner),target=add(s,1-owner,true,{...unit,health:1});const n=act(s,{type:'ATTACK',playerId:s.players[owner].id,attackerInstanceId:ally.instanceId,target:{type:'WRESTLER',playerId:s.players[1-owner].id,cardInstanceId:target.instanceId}});assert.deepEqual(championPreparationProgress(n.players[owner].champion!),{current:1,required:8});const again=processChampionQuestEvents(s,JSON.parse(JSON.stringify(n)));assert.deepEqual(championPreparationProgress(again.players[owner].champion!),{current:1,required:8});
});

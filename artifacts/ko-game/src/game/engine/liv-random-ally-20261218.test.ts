import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {generateCardInstance} from '../cards/generation';
import {getActiveCardAbilities} from '../cards/granted-text';
import {createInitialGameState} from './create-initial-game-state';
import {executeAction} from '../actions/engine-actions';
import {applyEffect} from '../effects/effect-engine';
import {drawCard} from './draw-card';
import {silenceCard} from './card-status';
import type {CardDefinition} from '../cards/types';
import type {GameState} from '../types/game-state';
import {MAX_HAND_SIZE} from '../rules/constants';

const raw=JSON.parse(readFileSync(new URL('../qa/fixtures/liv-random-ally-20261218.json',import.meta.url),'utf8')).cards[0] as PublishedCardRecord;
const liv=cardRecordToDefinition(raw);
const body:CardDefinition={id:'liv-random-host',name:'검증 선수',cardType:'WRESTLER',cost:0,attack:2,health:20,keywords:[],abilities:[],rulesText:'',status:'PUBLISHED',rarity:'NORMAL'};
const candidate:CardDefinition={...body,id:'liv-random-candidate',cost:3};
function act(s:GameState,a:Parameters<typeof executeAction>[1]){const r=executeAction(s,a);assert.ok(r.success,r.message);return r.state;}
function setup(owner=0){const s=createInitialGameState(undefined,[liv,body,candidate]);Object.assign(s,{status:'IN_PROGRESS',turn:5,activePlayerId:s.players[owner].id,openingMulligan:undefined,events:[]});for(const p of s.players){Object.assign(p,{hand:[],deck:[],graveyard:[],board:[null,null,null,null],currentGold:10,maxGold:10,mulliganUsed:true});p.champion!.quest=null;}s.players[owner].board[0]={...generateCardInstance(body,{instanceId:'host'}),boardSlot:0};s.players[1-owner].board[0]={...generateCardInstance({...body,attack:0,health:50},{instanceId:'enemy'}),boardSlot:0};s.players[owner].hand=[generateCardInstance(liv,{instanceId:'liv'})];s.players[owner].board[2]={...generateCardInstance(body,{instanceId:'other'}),boardSlot:2};return s;}
function play(s:GameState,owner=0){const p=s.players[owner].id;let n=act(s,{type:'PLAY_WRESTLER',playerId:p,cardInstanceId:'liv',boardSlot:1});assert.ok(n.targetingState?.validTargetIds.includes('host'));assert.ok(!n.targetingState?.validTargetIds.includes('enemy'));return act(n,{type:'SELECT_EFFECT_TARGET',playerId:p,targetId:'host'});}
function create(s:GameState,owner=0,count=1){return applyEffect(s,s.players[owner].id,s.players[owner].board[0]??generateCardInstance(body,{instanceId:'generator'}),{type:'STRUCTURED',action:'GENERATE',values:{definitionRef:{id:candidate.id},count,destination:'HAND'}});}
function attack(s:GameState,owner=0){s.cardPool=[candidate];return act(s,{type:'ATTACK',playerId:s.players[owner].id,attackerInstanceId:'host',target:{type:'WRESTLER',playerId:s.players[1-owner].id,cardInstanceId:'enemy'}});}
const stats=(s:GameState,slot=0,owner=0)=>{const c=s.players[owner].board[slot]!;return[c.currentAttack,c.currentHealth,c.maxHealth];};

for(const owner of[0,1])test(`리브 최신 무작위 아군 강화: 플레이어${owner+1} 실제 내기·공격·생성 비용 감소·자신 제외`,()=>{
 let s=play(setup(owner),owner);assert.deepEqual(stats(s,0,owner),[3,21,21]);assert.deepEqual(stats(s,1,owner),[1,1,1]);assert.equal(s.players[owner].currentGold,4);
 s=attack(s,owner);assert.equal(s.players[owner].hand.length,1);assert.equal(s.players[owner].hand[0]?.definitionId,candidate.id);assert.equal(s.players[owner].hand[0]?.currentCost,2);assert.deepEqual(stats(s,0,owner),[3,21,21]);assert.deepEqual(stats(s,1,owner),[1,1,1]);assert.deepEqual(stats(s,2,owner),[3,21,21]);assert.equal(s.players[1-owner].board[0]?.currentAttack,0);assert.equal(s.events.filter(e=>e.type==='CARD_GENERATED').length,1);
});
test('생성마다 다른 아군 중 정확히 한 장만 +1/+1을 받고 기사 자신과 상대는 제외된다',()=>{
 for(let seed=1;seed<=20;seed++){
  let s=play(setup());s.randomSeed=seed;s.players[0].board[3]={...generateCardInstance(body,{instanceId:'other-two'}),boardSlot:3};const before=[stats(s,2),stats(s,3)];s=create(s);const after=[stats(s,2),stats(s,3)];
  assert.deepEqual(stats(s),[3,21,21]);const gains=after.map((x,i)=>x[0]-before[i][0]);assert.deepEqual(gains.filter(x=>x===1),[1]);assert.equal(gains.reduce((a,b)=>a+b,0),1);assert.equal(after.reduce((sum,x,i)=>sum+x[2]-before[i][2],0),1);assert.equal(s.players[1].board[0]?.currentAttack,0);
 }
});
test('일반 드로우와 상대의 카드 생성에는 반응하지 않고 내 카드 생성 때만 다른 아군을 강화한다',()=>{
 let s=play(setup());s.players[0].deck=[generateCardInstance(body,{instanceId:'drawn'})];s=drawCard(s,'player-1');assert.deepEqual(stats(s,2),[2,20,20]);s=create(s,1);assert.deepEqual(stats(s,2),[2,20,20]);s=create(s);assert.deepEqual(stats(s,2),[3,21,21]);assert.deepEqual(stats(s),[3,21,21]);
});
test('리브가 사라지고 기사가 혼자 남아도 카드는 생성하되 자신을 강화하지 않는다',()=>{
 let s=play(setup());s=applyEffect(s,'player-1',s.players[0].board[0]!,{type:'STRUCTURED',action:'VANISH',target:{zone:'BOARD',owner:'SELF',selection:'SAME_TARGET',count:1},values:{resolvedAutomaticTarget:true}},['liv']);s.players[0].board[2]=null;s=attack(s);assert.equal(s.players[0].hand.length,1);assert.deepEqual(stats(s),[3,21,21]);assert.equal(s.players[0].board[1],null);
});
test('다중 생성은 생성된 카드마다 한 번씩 다른 아군을 강화한다',()=>{const s=create(play(setup()),0,2);assert.deepEqual(stats(s),[3,21,21]);assert.deepEqual(stats(s,2),[4,22,22]);assert.equal(s.players[0].hand.length,2);});
test('손패가 가득 차 실제 손패 생성이 실패하면 다른 아군에게도 강화하지 않는다',()=>{let s=play(setup());s.players[0].hand=Array.from({length:MAX_HAND_SIZE},(_,i)=>generateCardInstance(body,{instanceId:'full-'+i}));s=create(s);assert.deepEqual(stats(s,2),[2,20,20]);assert.equal(s.players[0].hand.length,MAX_HAND_SIZE);});
test('기사를 침묵시키면 카드 생성에 의한 다른 아군 강화도 중단된다',()=>{let s=play(setup());s=silenceCard(s,'host');assert.equal(getActiveCardAbilities(s.players[0].board[0]!).some(a=>'cardGainGrowth'in a),false);s=create(s);assert.deepEqual(stats(s,2),[2,20,20]);});
test('피해 입은 다른 아군은 현재·최대 체력이 각각 1 늘고 기사는 회복하지 않는다',()=>{let s=play(setup());s.players[0].board[2]!.maxHealth=5;s.players[0].board[2]!.currentHealth=2;s=create(s);assert.deepEqual(stats(s,2),[3,3,6]);assert.deepEqual(stats(s),[3,21,21]);});
test('예전 효과 기준 글이 남거나 없어도 최신 무작위 아군 강화 구현이 우선한다',()=>{
 for(const effectConfig of[{}, {effectText:"등장:필드에 있는 아군 선수 카드 한 장에게 +1/+1을 부여하고 '지식의 사자'로 임명합니다! 해당 카드에게 다음 효과를 부여합니다.\n지식의 사자:이 카드가 공격을 할 때마다 손패에 비용을 1 감소시킨 무작위 카드를 생성합니다. 이 카드는 손패에 새로운 카드를 생성할 때마다 +1/+1을 얻습니다."}]){
  const d=cardRecordToDefinition({...raw,effectConfig});const e=d.abilities.flatMap(a=>a.effects).find(e=>e.type==='STRUCTURED'&&e.values?.balance?.operation==='GRANT_MESSENGER');assert.equal(e?.type==='STRUCTURED'&&e.values?.balance?.kind,'KNOWLEDGE_GENERATE_ALLY');assert.equal(d.status,'DRAFT');assert.equal(d.rulesText,raw.text);
 }
});

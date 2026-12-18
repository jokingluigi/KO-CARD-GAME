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
const records=JSON.parse(readFileSync(new URL('../qa/fixtures/latest-effects-20261218.json',import.meta.url),'utf8')).cards as PublishedCardRecord[];
const raw=records.find(c=>c.id==='34016ea5-8a1e-431a-8e47-9c6c7bf8e572')!;
const liv=cardRecordToDefinition(raw);
const unit:CardDefinition={id:'liv-ally',name:'검증 아군',cardType:'WRESTLER',cost:2,attack:2,health:10,keywords:[],abilities:[],rulesText:'',status:'DRAFT',rarity:'NORMAL'};
const enemy:CardDefinition={...unit,id:'liv-enemy',name:'검증 상대',attack:0,health:30};
const generated:CardDefinition={...unit,id:'liv-generated',name:'생성 후보',cost:3,status:'PUBLISHED'};
function setup(owner=0,cost=3){const d={...generated,cost},s=createInitialGameState(undefined,[liv,unit,enemy,d]);Object.assign(s,{status:'IN_PROGRESS',turn:5,activePlayerId:s.players[owner].id,openingMulligan:undefined,events:[]});for(const p of s.players){Object.assign(p,{hand:[],deck:[],graveyard:[],board:[null,null,null,null],currentGold:10,maxGold:10,mulliganUsed:true});p.champion!.quest=null;}s.players[owner].board[0]={...generateCardInstance(unit,{instanceId:'host'}),boardSlot:0};s.players[1-owner].board[0]={...generateCardInstance(enemy,{instanceId:'enemy'}),boardSlot:0};s.players[owner].hand=[generateCardInstance(liv,{instanceId:'liv'})];return s;}
function act(s:GameState,action:Parameters<typeof executeAction>[1]){const r=executeAction(s,action);assert.ok(r.success,r.message);return r.state;}
function play(s:GameState,owner=0){const pending=act(s,{type:'PLAY_WRESTLER',playerId:s.players[owner].id,cardInstanceId:'liv',boardSlot:1});assert.ok(pending.targetingState?.validTargetIds.includes('host'));assert.ok(!pending.targetingState?.validTargetIds.includes('enemy'));return act(pending,{type:'SELECT_EFFECT_TARGET',playerId:s.players[owner].id,targetId:'host'});}
function create(s:GameState,owner=0){return applyEffect(s,s.players[owner].id,s.players[owner].board[0]!,{type:'STRUCTURED',action:'GENERATE',values:{definitionRef:{id:generated.id},count:1,destination:'HAND'}});}
const stats=(s:GameState,owner=0)=>{const c=s.players[owner].board[0]!;return[c.currentAttack,c.currentHealth,c.maxHealth];};

for(const owner of[0,1])test(`리브 최신 설명 / 플레이어${owner+1}: 실제 내기 → 선택한 아군만 즉시 +1/+1 → 공격 시 생성·비용 감소·성장`,()=>{
 let s=play(setup(owner),owner);assert.deepEqual(stats(s,owner),[3,11,11]);assert.equal(s.players[owner].currentGold,4);assert.equal(s.players[1-owner].board[0]?.currentHealth,30);assert.deepEqual([s.players[owner].board[1]?.currentAttack,s.players[owner].board[1]?.currentHealth],[1,1]);
 s=act(s,{type:'ATTACK',playerId:s.players[owner].id,attackerInstanceId:'host',target:{type:'WRESTLER',playerId:s.players[1-owner].id,cardInstanceId:'enemy'}});
 assert.equal(s.players[owner].hand.length,1);assert.equal(s.players[owner].hand[0]?.definitionId,generated.id);assert.equal(s.players[owner].hand[0]?.currentCost,2);assert.deepEqual(stats(s,owner),[4,12,12]);assert.equal(s.players[owner].deck.length,0);assert.equal(s.events.filter(e=>e.type==='CARD_GENERATED').length,1);
});
test('리브의 등장 +1/+1은 피해 입은 아군에게 현재 체력과 최대 체력을 각각 1만 늘린다',()=>{const s=setup();s.players[0].board[0]!.currentHealth=4;const n=play(s);assert.deepEqual(stats(n),[3,5,11]);});
test('일반 드로우·상대 생성은 성장시키지 않고 내 손패의 새 카드 생성만 성장시킨다',()=>{
 let s=play(setup());s.players[0].deck=[generateCardInstance(unit,{instanceId:'drawn'})];s=drawCard(s,'player-1');assert.deepEqual(stats(s),[3,11,11]);s=create(s,1);assert.deepEqual(stats(s),[3,11,11]);s=create(s);assert.deepEqual(stats(s),[4,12,12]);assert.deepEqual([s.players[0].board[1]?.currentAttack,s.players[0].board[1]?.currentHealth],[1,1]);
});
test('지식의 사자는 리브가 필드에서 사라져도 부여된 효과를 유지한다',()=>{let s=play(setup());s=applyEffect(s,'player-1',s.players[0].board[0]!,{type:'STRUCTURED',action:'VANISH',target:{zone:'BOARD',owner:'SELF',selection:'SAME_TARGET',count:1},values:{resolvedAutomaticTarget:true}},['liv']);s=create(s);assert.equal(s.players[0].board[1],null);assert.deepEqual(stats(s),[4,12,12]);});
test('임명된 선수가 침묵하면 생성 성장 효과도 멈춘다',()=>{let s=play(setup());s=silenceCard(s,'host');const before=stats(s);s=create(s);assert.deepEqual(stats(s),before);assert.equal(getActiveCardAbilities(s.players[0].board[0]!).some(a=>'cardGainGrowth'in a),false);});
test('생성 카드 비용 감소는 0을 하한으로 하고 상대 필드는 강화하지 않는다',()=>{let s=play(setup(0,1));s=act(s,{type:'ATTACK',playerId:'player-1',attackerInstanceId:'host',target:{type:'WRESTLER',playerId:'player-2',cardInstanceId:'enemy'}});assert.equal(s.players[0].hand[0]?.currentCost,0);assert.equal(s.players[1].board[0]?.currentAttack,0);});
test('예전 저장 효과 글이 남아 있어도 현재 문구의 생성 전용 능력을 선택한다',()=>{assert.match(String(raw.effectConfig.effectText),/드로우/);assert.match(raw.text,/비용을 1 감소/);const effect=liv.abilities.flatMap(a=>a.effects).find(e=>e.type==='STRUCTURED'&&e.values?.balance);assert.equal(effect?.type==='STRUCTURED'&&effect.values?.balance?.kind,'KNOWLEDGE_GENERATE');assert.equal(liv.rulesText,raw.text);});

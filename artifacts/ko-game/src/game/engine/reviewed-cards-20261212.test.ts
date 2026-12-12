import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {cardRecordToDefinition,type PublishedCardRecord} from "../cards/published-cards";
import {generateCardInstance} from "../cards/generation";
import {grantCardText} from "../cards/granted-text";
import type {CardDefinition,CardInstance} from "../cards/types";
import {createInitialGameState} from "./create-initial-game-state";
import {executeAction,getLegalActions} from "../actions/engine-actions";
import type {GameAction} from "../actions/types";
import {chooseBestAction} from "../actions/ai-evaluator";
import {applyEffect} from "../effects/effect-engine";
import {drawCard} from "./draw-card";
import {enterField} from "./enter-field";
import {addCardsToHand} from "./hand-addition";
import {silenceCard} from "./card-status";
const records=JSON.parse(readFileSync(new URL("../qa/fixtures/cards-2026-12-12-reviewed.json",import.meta.url),"utf8")) as PublishedCardRecord[];
const before=process.env.CARD_EFFECTS_BEFORE_FILE?JSON.parse(readFileSync(process.env.CARD_EFFECTS_BEFORE_FILE,"utf8")):null;
const defs=records.map(c=>before?.find((v:any)=>v.record.id===c.id)?.definition??cardRecordToDefinition(c));
const ids=["5923f760-9c54-4df3-ada0-bcdb3347cf1b","8c274b84-f672-4672-9d09-d676a71ee2cc","43664a08-f13d-4b43-8f4a-ce70d4d1ec4b","f33b689d-705c-4d35-abe4-c681b4588a89","a9c7c3cb-831e-41d8-be4d-6716a0c15a9a","028acb4e-71f6-4910-8c52-c51ac6c19552","14b31c92-bfab-458a-8e7e-28c17179e89c","0c41841a-94a2-47e8-875f-7db653828728","2f11ae64-c827-4f96-8914-c08b9ffb1eb7"];
const body:CardDefinition={id:"qa-dec12-body",name:"검증 선수",cardType:"WRESTLER",rarity:"NORMAL",status:"PUBLISHED",cost:1,attack:1,health:8,rulesText:"",keywords:[],abilities:[]};
const spell:CardDefinition={...body,id:"qa-dec12-spell",name:"검증 주문",cardType:"TECHNIQUE",attack:0,health:0};
const named=(name:string):CardDefinition=>{const d=defs.find((d:CardDefinition)=>d.name===name);assert.ok(d,name);return d;};
let serial=0;
const card=(definition=body,patch:Partial<CardInstance>={})=>({...generateCardInstance(definition,{instanceId:"dec12-"+ ++serial}),...patch});
function setup(){const s=createInitialGameState(undefined,[...defs,body,spell],undefined,undefined,{randomSeed:41,gameId:"dec12-"+ ++serial});Object.assign(s,{status:"IN_PROGRESS",activePlayerId:"player-1",turn:5,openingMulligan:undefined,events:[]});for(const p of s.players){Object.assign(p,{board:[null,null,null,null],hand:[],deck:Array.from({length:20},()=>card()),graveyard:[],removedFromGame:[],currentGold:50,maxGold:10,health:20,maxHealth:30});p.champion!.quest=null;p.champion!.health=20;p.champion!.maxHealth=30;}return s;}
type State=ReturnType<typeof setup>;
function put(s:State,owner:0|1,slot:number,d=body,patch:Partial<CardInstance>={}){const c=card(d,{boardSlot:slot as 0|1|2|3,enteredThisTurn:false,...patch});s.players[owner].board[slot]=c;return c;}
function act(s:State,a:GameAction){const r=executeAction(s,a);assert.ok(r.success,r.message);return r.state;}
const select=(s:State,id:string)=>act(JSON.parse(JSON.stringify(s)),{type:"SELECT_EFFECT_TARGET",playerId:"player-1",targetId:id});
function play(s:State,name:string,slot=0){const d=named(name),c=card(d);s.players[0].hand.push(c);return act(s,{type:d.cardType==="TECHNIQUE"?"PLAY_TECHNIQUE":"PLAY_WRESTLER",playerId:"player-1",cardInstanceId:c.instanceId,...(d.cardType==="WRESTLER"?{boardSlot:slot as 0|1|2|3}:{})} as GameAction);}
function hit(s:State,target:CardInstance,action:"DAMAGE"|"RETIRE"|"DESTROY",amount=1){return applyEffect(s,"player-2",card(),{type:"STRUCTURED",action,target:{zone:"BOARD",owner:"ALL",selection:"SAME_TARGET",count:1},values:{amount}},[target.instanceId]);}
function attack(s:State,a:CardInstance,v:CardInstance){return act(s,{type:"ATTACK",playerId:"player-1",attackerInstanceId:a.instanceId,target:{type:"WRESTLER",playerId:"player-2",cardInstanceId:v.instanceId}});}
for(const id of ids)test("최신 글 연결 및 수치·상태 보존: "+records.find(c=>c.id===id)!.name,()=>{const r=records.find(c=>c.id===id)!,copy=structuredClone(r),d=named(r.name);assert.ok(d.abilities.length);assert.deepEqual([d.cost,d.attack,d.health,d.status,d.keywords],[r.cost,r.attack,r.health,r.status,r.keywords]);assert.deepEqual(r,copy);});

for(const hp of [1,2])test("허름한 트레져 헌터 등장 피해와 핀폴 생성: 대상 체력 "+hp,()=>{
 const s=setup(),v=put(s,1,0,body,{currentHealth:hp});
 const n=select(play(s,"허름한 트레져 헌터"),v.instanceId);
 assert.equal(n.players[1].board[0]?.currentHealth,hp===1?undefined:1);
 assert.equal(n.players[0].deck.length,s.players[0].deck.length);
 assert.equal(n.players[0].hand.length,hp===1?1:0);
 if(hp===1){const made=n.players[0].hand[0];assert.ok(made.isGenerated);const definition=n.cardPool!.find(c=>c.id===made.definitionId)!;assert.equal(definition.status,"PUBLISHED");assert.ok(!definition.isToken&&!definition.isChampionToken);}
});
test("허름한 트레져 헌터의 전투 핀폴도 생성하며 초과 피해는 생성하지 않는다",()=>{for(const hp of [1,2]){const s=setup(),a=put(s,0,0,named("허름한 트레져 헌터"),{currentAttack:2}),v=put(s,1,0,body,{currentAttack:0,currentHealth:hp});const n=attack(s,a,v);assert.equal(n.players[0].hand.length,hp===2?1:0);}});

test("능숙한 바운티 헌터는 처치 칸의 양옆만 수배로 만든다",()=>{
 const s=setup(),a=put(s,0,0,named("능숙한 바운티 헌터")),v=put(s,1,1,body,{currentHealth:a.currentAttack,currentAttack:0});
 put(s,1,0);put(s,1,2);put(s,1,3);const n=attack(s,a,v);
 assert.ok(n.players[1].board[0]?.keywords.includes("WANTED"));assert.ok(n.players[1].board[2]?.keywords.includes("WANTED"));assert.ok(!n.players[1].board[3]?.keywords.includes("WANTED"));assert.ok(!n.players[0].board[0]?.keywords.includes("WANTED"));
});
test("능숙한 바운티 헌터의 초과 피해·침묵은 수배 전파를 발동하지 않는다",()=>{for(const mode of ["overkill","silence"]){let s=setup();const a=put(s,0,0,named("능숙한 바운티 헌터")),v=put(s,1,1,body,{currentHealth:mode==="overkill"?1:a.currentAttack,currentAttack:0});put(s,1,0);if(mode==="silence")s=silenceCard(s,a.instanceId);const n=attack(s,a,v);assert.ok(!n.players[1].board[0]?.keywords.includes("WANTED"));}});

for(const wanted of [false,true])for(const hp of [1,2,3,4])test(`사냥: 수배 ${wanted}, 체력 ${hp}의 실제 피해·핀폴 드로우`,()=>{
 const s=setup(),v=put(s,1,0,body,{currentHealth:hp,keywords:wanted?["WANTED"]:[]});const other=put(s,1,1);const deck=s.players[0].deck.length;
 const n=select(play(s,"사냥"),v.instanceId),amount=wanted?3:2;
 assert.equal(n.players[1].board[0]?.currentHealth,hp>amount?hp-amount:undefined);
 assert.equal(n.players[0].deck.length,deck-(hp===amount?1:0));assert.equal(n.players[0].hand.length,hp===amount?1:0);
 assert.equal(n.players[1].health,20);assert.equal(n.players[1].board[1]?.currentHealth,other.currentHealth);
 if(hp>amount)assert.ok(n.players[1].board[0]?.keywords.includes("WANTED"));
 assert.equal(n.events.filter(e=>e.type==="DAMAGE_DEALT"&&e.target?.type==="CARD"&&e.target.cardInstanceId===v.instanceId).length,1);
});
test("사냥은 빈 적 필드에 사용하지 못하고 비용을 지불하지 않는다",()=>{const s=setup(),c=card(named("사냥"));s.players[0].hand=[c];assert.equal(executeAction(s,{type:"PLAY_TECHNIQUE",playerId:"player-1",cardInstanceId:c.instanceId}).success,false);assert.equal(s.players[0].currentGold,50);});

for(const hp of [1,2,3])test("헌터 본모습은 나의 사냥으로 리타이어한 경우 2 피해, 대상 체력 "+hp,()=>{
 const s=setup();put(s,0,0,named("헌터 에델바이스(본모습)"));const v=put(s,1,0,body,{currentHealth:hp});
 const n=select(play(s,"사냥"),v.instanceId);assert.equal(n.players[1].health,hp<=2?18:20);
});
test("다른 카드·상대의 사냥을 구분하며 본모습 챔피언 토큰의 침묵 면역은 유지한다",()=>{
 for(const mode of ["other","enemy","silenced"]){let s=setup();const hunter=put(s,0,0,named("헌터 에델바이스(본모습)"));const v=put(s,mode==="enemy"?0:1,1,body,{currentHealth:2});if(mode==="silenced")s=silenceCard(s,hunter.instanceId);
 if(mode==="other")s=hit(s,v,"DAMAGE",2);else if(mode==="silenced")s=select(play(s,"사냥"),v.instanceId);else {const c=card(named("사냥"));s.players[1].hand=[c];s.activePlayerId="player-2";s=act(s,{type:"PLAY_TECHNIQUE",playerId:"player-2",cardInstanceId:c.instanceId});s=act(s,{type:"SELECT_EFFECT_TARGET",playerId:"player-2",targetId:v.instanceId});}
 assert.equal(s.players[1].health,mode==="silenced"?18:20);assert.equal(s.players[0].health,20);if(mode==="silenced")assert.equal(s.players[0].board[0]?.isSilenced,false);
 }
});

test("헌터 에델바이스는 등장 때 사냥을 생성하고 수배 상대 퇴장마다 다시 생성한다",()=>{
 const s=setup(),v=put(s,1,0),next=put(s,1,1);
 let n=select(play(s,"헌터 에델바이스"),v.instanceId);
 assert.ok(n.players[1].board[0]?.keywords.includes("WANTED"));assert.equal(n.players[0].hand[0]?.definitionId,named("사냥").id);
 n=hit(n,n.players[1].board[0]!,"RETIRE");
 assert.ok(n.players[1].board[1]?.keywords.includes("WANTED"));assert.equal(n.players[0].hand.filter(c=>c.definitionId===named("사냥").id).length,2);
 assert.equal(n.players[1].board[1]?.instanceId,next.instanceId);
});
test("수배 아닌 상대·아군 퇴장·상대 파괴는 에델바이스의 생성을 발동하지 않는다",()=>{
 for(const mode of ["plain","ally","destroy"]){const s=setup();put(s,0,0,named("헌터 에델바이스"));const v=put(s,mode==="ally"?0:1,1,body,{keywords:mode==="plain"?[]:["WANTED"]});const n=hit(s,v,mode==="destroy"?"DESTROY":"RETIRE");assert.equal(n.players[0].hand.length,0);}
});

test("최후의 조킹루이지는 퇴장 광역 피해 후 3/3 → 1/1로 부활하고 다음에는 부활하지 않는다",()=>{
 let n=setup();let joker=put(n,0,0,named("최후의 조킹루이지(로마니 마피아)"));put(n,1,0,body,{currentHealth:20,maxHealth:20});
 for(const [attackValue,maxHp]of [[3,3],[1,1],[0,0]]){
  n=hit(n,joker,"RETIRE");
  if(maxHp){joker=n.players[0].board[0]!;assert.equal(joker.currentAttack,attackValue);assert.equal(joker.currentHealth,maxHp);assert.equal(joker.maxHealth,maxHp);assert.equal(joker.instanceId,n.players[0].board[0]?.instanceId);}else assert.equal(n.players[0].board[0],null);
 }
 assert.equal(n.players[1].board[0]?.currentHealth,11);
});
test("최후의 조킹루이지는 파괴에 반응하지 않고 챔피언 토큰의 침묵 면역을 유지한다",()=>{for(const mode of ["destroy","silenced"]){let s=setup();const c=put(s,0,0,named("최후의 조킹루이지(로마니 마피아)"));put(s,1,0);if(mode==="silenced")s=silenceCard(s,c.instanceId);const n=hit(s,c,mode==="destroy"?"DESTROY":"RETIRE");if(mode==="destroy"){assert.equal(n.players[0].board[0],null);assert.equal(n.players[1].board[0]?.currentHealth,8);}else{assert.equal(n.players[0].board[0]?.isSilenced,false);assert.equal(n.players[0].board[0]?.maxHealth,3);assert.equal(n.players[1].board[0]?.currentHealth,5);}}});

test("헌터 협회장은 손패에서 직접 낸 아군 헌터만 강화한다",()=>{
 for(const mode of ["play","summon","revive","non-hunter","enemy","silenced"]){let s=setup();const chief=put(s,0,0,named("헌터 협회장"));const d={...body,id:"entry-"+mode,tags:mode==="non-hunter"?[]:["헌터"]};s.cardPool!.push(d);const c=card(d);
 if(mode==="silenced")s=silenceCard(s,chief.instanceId);
 const owner=mode==="enemy"?"player-2":"player-1";const n=enterField(s,owner,c,1,{type:"PLAYER",playerId:owner},undefined,mode==="summon"?"SUMMON":mode==="revive"?"REVIVE":"PLAY_FROM_HAND");const entered=n.players[mode==="enemy"?1:0].board[1]!;
 assert.equal(entered.currentAttack,c.currentAttack+(mode==="play"?1:0));assert.equal(entered.maxHealth,c.maxHealth+(mode==="play"?1:0));
 }
});

test("만신창이의 등장 생성은 일반 무작위이며 손패가 6→7장 될 때 한 번 강화된다",()=>{
 const s=setup();s.players[0].hand=Array.from({length:6},()=>card());
 const n=play(s,"만신창이 트레져 헌터");
 assert.equal(n.players[0].hand.length,7);assert.equal(n.players[0].board[0]?.currentAttack,3);assert.equal(n.players[0].board[0]?.maxHealth,4);
 assert.ok(n.players[0].hand.some(c=>c.isGenerated));
});
test("손패 포화 성장은 드로우·주문 생성·반환을 공통 처리하며 상대 손패와 초과 드로우에는 반응하지 않는다",()=>{
 for(const kind of ["draw","return","technique","opponent","overdraw","silence"]){let s=setup();const h=put(s,0,0,named("만신창이 트레져 헌터"));const owner=kind==="opponent"?1:0;s.players[owner].hand=Array.from({length:kind==="overdraw"?7:6},()=>card());if(kind==="silence")s=silenceCard(s,h.instanceId);
 const n=kind==="draw"||kind==="overdraw"||kind==="silence"?drawCard(s,"player-1"):addCardsToHand(s,s.players[owner].id,[{card:card(kind==="technique"?spell:body),returnedFromBoard:kind==="return"}]);
 const grow=!["opponent","overdraw","silence"].includes(kind);assert.equal(n.players[0].board[0]?.currentAttack,h.currentAttack+(grow?1:0));
 }
});
test("손패 초과 선택을 JSON 복구하면 새로 채워진 순간만 1회 강화하고 중복 선택을 거부한다",()=>{
 const s=setup(),h=put(s,0,0,named("만신창이 트레져 헌터"));s.players[0].hand=Array.from({length:7},()=>card());
 let n=addCardsToHand(s,"player-1",[{card:card()}]);assert.ok(n.targetingState?.handAddition);assert.equal(n.players[0].board[0]?.currentAttack,h.currentAttack);
 const discard=n.players[0].hand[0].instanceId;n=select(n,discard);assert.equal(n.players[0].board[0]?.currentAttack,h.currentAttack+1);assert.ok(!n.targetingState);
 assert.equal(executeAction(n,{type:"SELECT_EFFECT_TARGET",playerId:"player-1",targetId:discard}).success,false);
});
test("AI도 사냥의 대상 선택을 끝낸다",()=>{
 const s=setup();put(s,1,0,body,{currentHealth:2});let n=play(s,"사냥");for(let i=0;i<5&&n.targetingState;i++)n=act(n,chooseBestAction(n,getLegalActions(n,"player-1"),"player-1","EASY"));assert.ok(!n.targetingState);assert.equal(n.players[1].board[0],null);
});

test("MPG의 현재 문구도 별도 실행으로 실제 피해량만큼 공격력을 올린다",()=>{
 const s=setup();put(s,1,0,body,{currentHealth:5});put(s,1,1,body,{currentHealth:5,keywords:["IMMUNE"]});put(s,1,2,body,{currentHealth:5,keywords:["DODGE"],dodgeCharges:1,dodgeAvailable:true});
 const n=play(s,"뱀파이어 왕자 MPG");assert.equal(n.players[0].board[0]?.currentAttack,named("뱀파이어 왕자 MPG").attack!+2);assert.equal(n.players[1].board[0]?.currentHealth,4);assert.equal(n.players[1].board[1]?.currentHealth,4);assert.equal(n.players[1].board[2]?.currentHealth,5);
});

test("오타·띄어쓰기 정리 카드의 기존 효과는 남고 명시적인 새 관리자 설정을 덮어쓰지 않는다",()=>{
 for(const name of ["디 오리진","소버린","도적왕 브리간다","다이아몬드 군주 루나","리브, 지식의 천사"])assert.ok(named(name).abilities.length,name);
 const r=records.find(c=>c.name==="사냥")!;const d=cardRecordToDefinition({...r,effectId:"STRUCTURED_EFFECTS_V1",effectConfig:{effects:[{action:"DRAW",trigger:"ACTIVE",values:{amount:2}}]}});
 assert.equal((d.abilities[0].effects[0]as any).action,"DRAW");
});

test("허름한 헌터가 가득 찬 손패에 생성해도 AI가 버릴 카드를 골라 1장만 받는다",()=>{
 const s=setup(),h=put(s,0,0,named("허름한 트레져 헌터")),v=put(s,1,0,body,{currentHealth:h.currentAttack,currentAttack:0});
 s.players[0].hand=Array.from({length:7},()=>card());let n=attack(s,h,v);
 assert.ok(n.targetingState?.handAddition);
 for(let i=0;i<4&&n.targetingState;i++)n=act(n,chooseBestAction(n,getLegalActions(n,"player-1"),"player-1","EASY"));
 assert.ok(!n.targetingState);assert.equal(n.players[0].hand.length,7);assert.equal(n.players[0].hand.filter(c=>c.isGenerated).length,1);
 assert.equal(n.events.filter(e=>e.type==="CARD_GENERATED").length,1);
});

test("손패를 반복해서 채우면 매번 1회만 성장하며 침묵 후에는 성장하지 않는다",()=>{
 let s=setup();const h=put(s,0,0,named("만신창이 트레져 헌터"));
 s.players[0].hand=Array.from({length:6},()=>card());
 s=drawCard(s,"player-1");assert.equal(s.players[0].board[0]?.currentAttack,h.currentAttack+1);
 s.players[0].hand=s.players[0].hand.slice(0,6);
 s=drawCard(s,"player-1");assert.equal(s.players[0].board[0]?.currentAttack,h.currentAttack+2);
 s=silenceCard(s,h.instanceId);s.players[0].hand=s.players[0].hand.slice(0,6);
 const attackBefore=s.players[0].board[0]?.currentAttack;s=drawCard(s,"player-1");assert.equal(s.players[0].board[0]?.currentAttack,attackBefore);
});


test("복제해서 부여한 손패 포화 성장도 작동하고 침묵하면 해제된다",()=>{
 let s=setup();const receiver=put(s,0,0);s.players[0].board[0]=grantCardText(receiver,named("만신창이 트레져 헌터"));
 s.players[0].hand=Array.from({length:6},()=>card());s=drawCard(s,"player-1");assert.equal(s.players[0].board[0]?.currentAttack,receiver.currentAttack+1);
 s=silenceCard(s,receiver.instanceId);s.players[0].hand=s.players[0].hand.slice(0,6);const previous=s.players[0].board[0]!.currentAttack;s=drawCard(s,"player-1");assert.equal(s.players[0].board[0]?.currentAttack,previous);
});

for(const count of [0,3,6])test("전설의 드래곤은 남은 손패 "+count+"장을 덱으로 보내고 사냥으로 채운 뒤 본모습을 소환한다",()=>{
 const s=setup(),old=Array.from({length:count},()=>card());s.players[0].hand=[...old];
 const n=play(s,"전설의 드래곤");
 assert.equal(n.players[0].hand.length,count);assert.ok(n.players[0].hand.every(c=>c.definitionId===named("사냥").id));
 assert.ok(old.every(c=>n.players[0].deck.some(v=>v.instanceId===c.instanceId)));
 assert.equal(n.players[0].board[0]?.definitionId,named("헌터 에델바이스(본모습)").id);
 assert.ok(!n.targetingState);
});

test("전설의 드래곤의 손패 교체와 손패 포화 성장·사냥/본모습 연계가 함께 작동한다",()=>{
 const s=setup(),full=put(s,0,0,named("만신창이 트레져 헌터"));
 s.players[0].hand=Array.from({length:6},()=>card());let n=play(s,"전설의 드래곤");
 assert.equal(n.players[0].board[0]?.currentAttack,full.currentAttack);
 assert.equal(n.players[0].board[1]?.definitionId,named("헌터 에델바이스(본모습)").id);
 const v=put(n,1,0,body,{currentHealth:2});
 const spell=n.players[0].hand.find(c=>c.definitionId===named("사냥").id)!;
 n=act(n,{type:"PLAY_TECHNIQUE",playerId:"player-1",cardInstanceId:spell.instanceId});n=select(n,v.instanceId);
 assert.equal(n.players[1].health,18);assert.equal(n.players[0].hand.length,6);
});

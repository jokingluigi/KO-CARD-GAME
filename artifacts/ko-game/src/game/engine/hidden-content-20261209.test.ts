import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {championRecordToDefinition,type PublishedChampionRecord} from '../champions/published-champions';
import {createChampionState} from '../champions/test-champions';
import {generateCardInstance} from '../cards/generation';
import {createInitialGameState} from './create-initial-game-state';
import {enterField} from './enter-field';
import {applyEffect,resolveTriggeredAbilities} from '../effects/effect-engine';
import {executeAction} from '../actions/engine-actions';
import {getActiveCardKeywords} from '../cards/granted-text';
import type {CardDefinition,CardInstance} from '../cards/types';
import type {GameState} from '../types/game-state';

const records=JSON.parse(readFileSync(new URL('../qa/fixtures/cards-2026-12-09-hidden.json',import.meta.url),'utf8'));
const championRecords=JSON.parse(readFileSync(new URL('../qa/fixtures/champions-2026-12-09-hidden.json',import.meta.url),'utf8'));
// 비활성화 카드도 "공개되면" 제대로 돌아가는지 본다: 시험에서는 모두 공개 상태로 둔다.
const definitions=(records as PublishedCardRecord[]).map(r=>({...cardRecordToDefinition(r),status:'PUBLISHED'} as CardDefinition));
const champions=(championRecords as unknown as PublishedChampionRecord[]).map(r=>({...championRecordToDefinition(r),status:'PUBLISHED'}));
const def=(name:string)=>definitions.find(d=>d.name===name)!;
const unit=(id:string,extra:Partial<CardDefinition>={}):CardDefinition=>({id,name:id,cardType:'WRESTLER',cost:2,attack:2,health:3,rulesText:'',isToken:false,isChampionToken:false,keywords:[],tags:[],abilities:[],...extra});
const filler=unit('filler'),weak=unit('weak',{health:1});
function setup():GameState{
 const s=createInitialGameState();s.status='IN_PROGRESS';s.activePlayerId='player-1';s.turn=3;
 s.cardPool=[...definitions,filler,weak];s.championPool=champions as never;
 for(const p of s.players){p.board=[null,null,null,null];p.hand=[];p.deck=[];p.graveyard=[];p.currentGold=10;p.maxGold=10;}
 return s;
}
const put=(s:GameState,player:0|1,d:CardDefinition,slot:0|1|2|3,id:string,extra:Partial<CardInstance>={})=>{const c={...generateCardInstance(d,{instanceId:id}),boardSlot:slot,enteredThisTurn:false,...extra} as CardInstance;s.players[player].board[slot]=c;return c;};
const hand=(s:GameState,player:0|1,d:CardDefinition,id:string)=>{const c=generateCardInstance(d,{instanceId:id});s.players[player].hand.push(c);return c;};
const card=(s:GameState,id:string)=>s.players.flatMap(p=>[...p.board,...p.hand,...p.deck,...p.graveyard]).find(c=>c?.instanceId===id) as CardInstance|undefined;
// 고르기 효과는 고른 대상을 바로 넘겨 차례대로 적용한다(화면의 대상 고르기 단계 생략).
const run=(s:GameState,src:CardInstance,trigger:string,ids:string[]=[],ctx:Record<string,unknown>={})=>src.abilities.filter(a=>a.trigger===trigger).flatMap(a=>a.effects).reduce((n,e)=>applyEffect(n,'player-1',src,e,ids,ctx as never),s);
const wanted=(c?:CardInstance|null)=>Boolean(c&&getActiveCardKeywords(c).includes('WANTED'));

test('숨은 카드 중 글이 있는 카드는 모두 효과가 연결돼 있다 (글이 빈 크리스탈·파츠 토큰만 예외)',()=>{
 const missing=definitions.filter(d=>d.rulesText.trim()&&!d.abilities.length&&d.name!=='역사상 최강의 주문 카드').map(d=>d.name);
 assert.deepEqual(missing,[]);
});

test('대폭주: 파괴 → 판도라(폭주) 소환 → 챔피언이 판도라(폭주)로 바뀐다',()=>{
 const s=setup();s.players[0].champion=createChampionState(champions.find(c=>c.name==='판도라')!.id,champions as never);
 put(s,1,unit('big',{attack:6,health:8}),0,'victim');
 const src=generateCardInstance(def('대폭주'),{instanceId:'rampage'});
 const n=run(s,src,'ENTER_FIELD',['victim']);
 assert.equal(n.players[1].board[0],null);
 const pandora=n.players[0].board.find(c=>c?.definitionId===def('판도라(폭주)').id);
 assert.ok(pandora,'판도라(폭주) 소환');
 assert.equal(n.players[0].champion?.id,'57d906c3-80ab-4ed9-8f0d-cbf049d51df6');
});

test('판도라(폭주) 챔피언: 고른 선수에게 2 피해, 핀폴이면 체력 2 회복',()=>{
 const s=setup();s.players[0].champion=createChampionState('57d906c3-80ab-4ed9-8f0d-cbf049d51df6',champions as never);s.players[0].health=10;
 put(s,1,unit('two',{health:2}),0,'v');
 let r=executeAction(s,{type:'USE_CHAMPION_ABILITY',playerId:'player-1'});assert.ok(r.success,JSON.stringify(r));
 r=executeAction(r.state,{type:'SELECT_EFFECT_TARGET',playerId:'player-1',targetId:'v'} as never);assert.ok(r.success,JSON.stringify(r));
 let n=r.state;if(n.targetingState){const c=executeAction(n,{type:'CONFIRM_EFFECT_TARGETS',playerId:'player-1'} as never);if(c.success)n=c.state;}
 assert.equal(n.players[1].board[0],null,'2 피해로 쓰러짐');
 assert.equal(n.players[0].health,12,'핀폴 회복 2');
});

test('가람 바르케인: 등장하면 적 전체 1 피해 + 필드·손패 1장씩 수배, 핀폴이면 양옆 수배 후 비용 -1로 손패 복귀',()=>{
 const s=setup();put(s,1,filler,0,'a');put(s,1,filler,1,'b');hand(s,1,filler,'h1');
 const garam=put(s,0,def('가람 바르케인'),0,'garam');
 let n=resolveTriggeredAbilities(s,'player-1',garam,'ENTER_FIELD');
 assert.equal(card(n,'a')!.currentHealth,2);assert.equal(card(n,'b')!.currentHealth,2);
 assert.equal(n.players[1].health,s.players[1].health-1,'상대 챔피언도 1 피해');
 assert.equal(n.players[1].board.filter(wanted).length,1);
 assert.ok(wanted(card(n,'h1')),'손패 선수도 수배');
 // 핀폴: 가운데 카드를 처치
 const t=setup();put(t,1,filler,0,'left');put(t,1,filler,2,'right');
 const victim={...generateCardInstance(weak,{instanceId:'mid'}),boardSlot:1 as const};t.players[1].graveyard=[victim];
 const g=put(t,0,def('가람 바르케인'),0,'garam');
 n=resolveTriggeredAbilities(t,'player-1',g,'EXACT_ZERO_DAMAGE',{removedTarget:victim,damagedTargetInstanceId:'mid'});
 assert.ok(wanted(card(n,'left'))&&wanted(card(n,'right')),'양옆 수배');
 const back=n.players[0].hand.find(c=>c.instanceId==='garam');
 assert.ok(back,'손패로 돌아옴');assert.equal(back!.currentCost,4);
});

test('능숙한 바운티 헌터: 수배 아닌 대상은 수배만, 이미 수배면 상대 손패 선수 2장도 공개+수배',()=>{
 const s=setup();put(s,1,filler,0,'t');hand(s,1,filler,'h1');hand(s,1,filler,'h2');hand(s,1,filler,'h3');
 const hunter=put(s,0,def('능숙한 바운티 헌터'),0,'hunter');
 let n=run(s,hunter,'ENTER_FIELD',['t']);
 assert.ok(wanted(card(n,'t')));assert.equal(n.players[1].hand.filter(wanted).length,0);
 n=run(n,hunter,'ENTER_FIELD',['t']);
 assert.equal(n.players[1].hand.filter(wanted).length,2);
 assert.equal(n.events.filter(e=>e.type==='CARD_REVEALED').length,2);
});

test('리제트: 필드에 있는 동안 내가 생성한 카드 비용 -1 (최소 1)',()=>{
 const s=setup();const c3=unit('c3',{cost:3}),c1=unit('c1',{cost:1});s.cardPool!.push(c3,c1);
 const n0=enterField(s,'player-1',generateCardInstance(def('리제트'),{instanceId:'liz'}),0);
 const gen=(st:GameState,d:CardDefinition)=>applyEffect(st,'player-1',st.players[0].board[0]!,{type:'STRUCTURED',action:'GENERATE',values:{definitionRef:{id:d.id},count:1}} as never);
 let n=gen(n0,c3);
 assert.equal(n.players[0].hand.find(c=>c.definitionId==='c3')?.currentCost,2);
 n=gen(n,c1);
 assert.equal(n.players[0].hand.find(c=>c.definitionId==='c1')?.currentCost,1,'최소 1');
});

test('스타킬러: 손패에 들어오면 양쪽 수배 선수 파괴, 1장당 +1/+1, 상대 필드에 소환',()=>{
 const s=setup();put(s,1,filler,0,'w1',{keywords:['WANTED']});put(s,0,filler,1,'w2',{keywords:['WANTED']});
 const sk=hand(s,0,def('스타킬러'),'sk');s.events.push({type:'CARD_DRAWN',playerId:'player-1',cardInstanceId:'sk'} as never);
 const n=resolveTriggeredAbilities(s,'player-1',sk,'CARD_DRAWN');
 const placed=n.players[1].board.find(c=>c?.instanceId==='sk');
 assert.ok(placed,'상대 필드에 소환');assert.equal(placed!.currentAttack,4);assert.equal(placed!.maxHealth,4);
 assert.ok(!card(n,'w1')||n.players[1].graveyard.some(c=>c.instanceId==='w1'));
});

test('시간의 크리스탈: 고른 상대 기절 + 얼어있는 도적왕 소환 / 도적왕은 턴 종료에 무작위 상대 기절',()=>{
 const s=setup();put(s,1,filler,0,'t');
 const crystal=generateCardInstance(def('시간의 크리스탈'),{instanceId:'time'});
 const n=run(s,crystal,'ACTIVE',['t']);
 assert.equal(card(n,'t')!.isStunned,true);
 const king=n.players[0].board.find(c=>c?.definitionId==='f23e7cd4-eb5e-449d-98e8-4d958e0d803e');
 assert.ok(king,'도적왕 소환');
 const m=setup();put(m,1,filler,0,'x');const k=put(m,0,def('얼어있는 도적왕'),0,'king');
 assert.equal(card(resolveTriggeredAbilities(m,'player-1',k,'TURN_END'),'x')!.isStunned,true);
});

test('아르겐튬 발테리우스(선수): 등장·턴 시작에 엔젤릭 크리스탈 1장을 비용 -1로 손패에',()=>{
 const s=setup();const v=put(s,0,def('아르겐튬 발테리우스'),0,'val');
 let n=resolveTriggeredAbilities(s,'player-1',v,'ENTER_FIELD');
 const got=n.players[0].hand.map(c=>definitions.find(d=>d.id===c.definitionId)!);
 assert.equal(got.length,1);assert.ok(got[0].tags?.includes('엔젤릭 크리스탈'));assert.equal(n.players[0].hand[0].currentCost,0);
 n=resolveTriggeredAbilities(n,'player-1',n.players[0].board[0]!,'TURN_START');assert.equal(n.players[0].hand.length,2);
});

test('허름한 트레져 헌터: 등장 1 피해, 핀폴이면 1장 드로우',()=>{
 const s=setup();put(s,1,weak,0,'w');s.players[0].deck=[generateCardInstance(filler,{instanceId:'d1'})];
 const h=put(s,0,def('허름한 트레져 헌터'),0,'th');
 let n=run(s,h,'ENTER_FIELD',['w']);
 assert.equal(n.players[1].board[0],null);
 n=resolveTriggeredAbilities(n,'player-1',h,'EXACT_ZERO_DAMAGE');assert.ok(n.players[0].hand.some(c=>c.instanceId==='d1'));
});

test('극한 조킹루이지: 상대 선수 전원 1 피해, 처치 1장당 체력 1 회복',()=>{
 const s=setup();s.players[0].champion=createChampionState('37d15c5e-04a1-4b0c-be42-cedb83d17c11',champions as never);s.players[0].health=10;
 put(s,1,weak,0,'a');put(s,1,weak,1,'b');put(s,1,filler,2,'c');
 const r=executeAction(s,{type:'USE_CHAMPION_ABILITY',playerId:'player-1'});assert.ok(r.success,JSON.stringify(r));
 assert.equal(r.state.players[1].board.filter(Boolean).length,1);assert.equal(r.state.players[0].health,12);
});

// 대표님 확정: 예전 '마피아 잡졸' 설명도 실제 '로마니 마피아 신입'을 소환한다.
test('조킹루이지(로마니 마피아): 내 챔피언 1 데미지 + 로마니 마피아 신입 소환(카드가 있을 때)',()=>{
 const s=setup();s.players[0].champion=createChampionState('4744a1c0-8b1b-4ec3-8f59-ffec2ee306c0',champions as never);
 s.cardPool!.push(unit('mafia-grunt',{name:'로마니 마피아 신입'}));const before=s.players[0].health;
 const r=executeAction(s,{type:'USE_CHAMPION_ABILITY',playerId:'player-1'});assert.ok(r.success,JSON.stringify(r));
 assert.equal(r.state.players[0].health,before-1);assert.ok(r.state.players[0].board.some(c=>c?.definitionId==='mafia-grunt'));
});

test('아르겐튬 발테리유스(챔피언): 게임 시작 능력이 엔젤릭 크리스탈 6종을 덱에 섞는다',()=>{
 const c=champions.find(x=>x.name==='아르겐튬 발테리유스')!;
 assert.ok(c.gameStartAbility?.effects.length,'게임 시작 능력 연결');assert.ok(c.ability.effects.length,'고유 능력 연결');
 const s=setup();s.players[0].champion=createChampionState(c.id,champions as never);
 const source={...generateCardInstance(filler,{instanceId:`champion-${c.id}`}),boardSlot:null} as CardInstance;
 const n=applyEffect(s,'player-1',source,c.gameStartAbility!.effects[0] as never);
 assert.equal(n.players[0].deck.length,6,'크리스탈 5종 + 시간의 크리스탈');
});

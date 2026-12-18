import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {sameCardEffects} from '../../lib/card-effect-summary';
import {generateCardInstance} from '../cards/generation';
import {createInitialGameState} from './create-initial-game-state';
import {executeAction} from '../actions/engine-actions';
import {drawCard} from './draw-card';
import type {CardDefinition} from '../cards/types';
import type {GameState} from '../types/game-state';

const records=JSON.parse(readFileSync(new URL('../qa/fixtures/angel-knights-20261218.json',import.meta.url),'utf8')).cards as PublishedCardRecord[];
const rename=(text:string)=>text.replace(/(어둠|파괴|지식)의 사자/g,'$1의 기사');
const body:CardDefinition={id:'knight-host',name:'검증 선수',cardType:'WRESTLER',cost:0,attack:3,health:20,keywords:[],abilities:[],rulesText:'',status:'PUBLISHED',rarity:'NORMAL'};
const enemy:CardDefinition={...body,id:'knight-enemy',attack:8,health:1};
const candidate:CardDefinition={...body,id:'knight-generated',cost:3};
function act(s:GameState,action:Parameters<typeof executeAction>[1]){const r=executeAction(s,action);assert.ok(r.success,r.message);return r.state;}
function setup(card:CardDefinition,owner:number){
 const s=createInitialGameState(undefined,[card,body,enemy,candidate]);Object.assign(s,{status:'IN_PROGRESS',turn:5,activePlayerId:s.players[owner].id,openingMulligan:undefined,events:[]});
 for(const p of s.players){Object.assign(p,{hand:[],deck:[],graveyard:[],board:[null,null,null,null],currentGold:10,maxGold:10,mulliganUsed:true});p.champion!.quest=null;}
 s.players[owner].hand=[generateCardInstance(card,{instanceId:'angel'})];s.players[owner].board[0]={...generateCardInstance(body,{instanceId:'host'}),boardSlot:0};s.players[1-owner].board[0]={...generateCardInstance(enemy,{instanceId:'enemy'}),boardSlot:0};return s;
}

for(const raw of records){
 test(`${raw.name}: 사자·기사 명칭에서 같은 임명 효과와 상태·수치를 유지한다`,()=>{
  const before=cardRecordToDefinition(raw),legacy=cardRecordToDefinition({...raw,text:raw.text.replace(/(어둠|파괴|지식)의 기사/g,'$1의 사자')}),next=cardRecordToDefinition({...raw,text:rename(raw.text)});
  assert.ok(sameCardEffects(before,legacy));assert.ok(sameCardEffects(before,next));assert.equal(next.rulesText,rename(raw.text));assert.ok(next.abilities.length);assert.equal(next.status,raw.status);assert.equal(next.cost,before.cost);
 });
 for(const owner of[0,1])test(`${raw.name}: 플레이어${owner+1} 실제 내기·아군 선택·기사 임명·전투 효과`,()=>{
  const card=cardRecordToDefinition({...raw,text:rename(raw.text)});let s=setup(card,owner);const p=s.players[owner].id,q=s.players[1-owner].id;
  s=act(s,{type:'PLAY_WRESTLER',playerId:p,cardInstanceId:'angel',boardSlot:1});assert.ok(s.targetingState?.validTargetIds.includes('host'));assert.ok(!s.targetingState?.validTargetIds.includes('enemy'));
  s=act(s,{type:'SELECT_EFFECT_TARGET',playerId:p,targetId:'host'});const host=s.players[owner].board[0]!,knowledge=raw.name.startsWith('리브');assert.equal(host.currentAttack,knowledge?4:5);assert.equal(host.maxHealth,knowledge?21:22);assert.match(host.grantedText?.donorDefinitionId??'',/^granted-messenger:/);
  // 생성 후보를 하나로 고정해 실제 공격에서 나온 결과를 검사한다.
  s.cardPool=[candidate];s.players[owner].deck=[generateCardInstance(body,{instanceId:'drawn'})];
  s=act(s,{type:'ATTACK',playerId:p,attackerInstanceId:'host',target:{type:'WRESTLER',playerId:q,cardInstanceId:'enemy'}});
  const live=s.players[owner].board[0]!;
  if(raw.name.startsWith('네브라'))assert.equal(live.currentAttack,9,'8 공격력의 절반 4를 빼앗음');
  if(raw.name.startsWith('카르자엘')){assert.ok(s.events.some(e=>e.type==='CARD_DESTROYED'&&e.cardInstanceId==='enemy'));assert.equal(s.players[1-owner].graveyard.length,0);assert.equal(live.currentAttack,6,'파괴 시 +1/+1');}
  if(knowledge){assert.equal(s.players[owner].hand.length,1);assert.equal(s.players[owner].hand[0]?.definitionId,candidate.id);assert.equal(s.players[owner].hand[0]?.currentCost,2);assert.equal(live.currentAttack,5);assert.equal(s.players[owner].deck.length,1);s=drawCard(s,p);assert.equal(s.players[owner].board[0]?.currentAttack,5,'일반 드로우는 성장시키지 않음');}
 });
}

test('운영 명칭 변경은 배포 전 구현에서도 최신 지식 효과를 보존하는 기준 글을 함께 저장할 수 있다',()=>{
 const raw=records.find(c=>c.name.startsWith('리브'))!;const next={...raw,text:rename(raw.text),effectConfig:{...raw.effectConfig,effectText:raw.text}};assert.ok(sameCardEffects(cardRecordToDefinition(raw),cardRecordToDefinition(next)));
});

test('지식의 기사 최신 문구는 예전 드로우 스냅샷 유무와 무관하게 생성 전용 효과를 선택한다',()=>{
 const raw=records.find(c=>c.name.startsWith('리브'))!;
 for(const effectConfig of[{},raw.effectConfig,{effectText:raw.text}])assert.ok(sameCardEffects(cardRecordToDefinition(raw),cardRecordToDefinition({...raw,text:rename(raw.text),effectConfig})));
});

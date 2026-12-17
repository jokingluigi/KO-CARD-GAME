// 2026-12-17 운영 블랙마카롱: 고유 능력 5번 리타이어 → '뇌진탕 펀치' 손패 → 펀치로 리타이어하면 마피아 에픽 0비용 → 그 뒤 능력마다 마피아 카드 생성.
import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
import {cardRecordToDefinition} from '../cards/published-cards';import {championRecordToDefinition} from '../champions/published-champions';
import {setRuntimeCardDefinitions} from '../cards/test-cards';import {generateCardInstance} from '../cards/generation';
import {createInitialGameState} from '../engine/create-initial-game-state';import {executeAction} from '../actions/engine-actions';
import {act,endTurn} from './live-catalog-20261130.test';
const cards=JSON.parse(readFileSync('docs/qa/snapshots/20261217-public/cards-1110kst.json','utf8')).cards;const defs=cards.map(cardRecordToDefinition);setRuntimeCardDefinitions(defs);
const champRecs=JSON.parse(readFileSync('docs/qa/snapshots/20261217-public/champions.json','utf8')).champions;const champs=champRecs.map(championRecordToDefinition);
const cd=(n:string)=>champs.find((c:any)=>c.name===n)!;const d=(n:string)=>defs.find((c:any)=>c.name===n)!;
const on=(s:any,n:string,slot:number,owner:number,patch:any={})=>{s.players[owner].board[slot]={...generateCardInstance(d(n),{instanceId:`${owner}-${slot}`,isGenerated:false}),boardSlot:slot,enteredThisTurn:false,enteredOnTurn:-5,...patch};};
test('블랙마카롱 피니셔 전체 흐름이 실제로 동작한다',()=>{
 const bm=cd('블랙마카롱');assert.equal(bm.quest?.requiredProgress,5);assert.match(bm.ability.text??bm.ability.description??JSON.stringify(bm.ability),/신입/);
 let s:any=createInitialGameState([bm.id,cd('예거').id],defs,champs);s.cardPool=defs;s.randomSeed=7;s.status='IN_PROGRESS';s.activePlayerId='player-1';s.turn=5;s.openingMulligan=false;
 for(const p of s.players){p.currentGold=10;p.maxGold=10;p.hand=[];p.graveyard=[];p.board=[null,null,null,null];p.deck=[0,1,2,3,4,5,6,7,8,9].map(i=>generateCardInstance(d('초보 모험가'),{instanceId:`${p.id}-d${i}`}));p.mulliganUsed=true;}
 const fin=champRecs.find((r:any)=>r.name==='블랙마카롱').questCondition.finisher.cardDefinitionId;
 for(let i=0;i<8;i++){
  s.players[0].currentGold=10;on(s,'초보 모험가',0,1,{currentHealth:1});
  const pre=executeAction(s,{type:'BEGIN_TARGETED_ACTION',playerId:'player-1',action:{type:'USE_CHAMPION_ABILITY'}} as any);
  if(!pre.success){console.log('능력 시작 실패',pre.message);break}
  s=act(s,{type:'COMMIT_TARGETED_ACTION',playerId:'player-1',targetId:'1-0',action:{type:'USE_CHAMPION_ABILITY'}} as any,['1-0']);
  const c=s.players[0].champion;void(0&&console.log(`${i+1}회: 카운트 ${JSON.stringify(c.questConditionCounts)} 진행 ${c.questProgress}/${c.quest?.requiredProgress} 완료=${c.questCompleted} 상대칸=${s.players[1].board[0]?'남음':'비었음'} 내필드=${s.players[0].board.filter(Boolean).map((x:any)=>defs.find((q:any)=>q.id===x.definitionId)?.name).join(',')} 손패=${s.players[0].hand.map((x:any)=>defs.find((q:any)=>q.id===x.definitionId)?.name).join(',')}`));
  s.players[0].board=[null,null,null,null];
  assert.equal(c.questConditionCounts?.root,i+1,'피니셔 준비 칸 숫자');assert.equal(s.players[1].board[0],null);
  if(s.players[0].hand.some((h:any)=>h.definitionId===fin)){assert.equal(i,4,'정확히 5번째에 완료');break;}
  s=endTurn(endTurn(s));
 }
 assert.ok(s.players[0].hand.some((h:any)=>h.definitionId===fin),'피니셔 카드가 손패에 없음');
 // 뇌진탕 펀치 사용
 s.players[0].currentGold=10;on(s,'초보 모험가',0,1,{currentHealth:5});
 const punch=s.players[0].hand.find((h:any)=>h.definitionId===fin);
 const r=executeAction(s,{type:'PLAY_TECHNIQUE',playerId:'player-1',cardInstanceId:punch.instanceId} as any);
 let pre:any;
 s=act(s,{type:'COMMIT_TARGETED_ACTION',playerId:'player-1',targetId:'1-0',action:{type:'PLAY_TECHNIQUE',cardInstanceId:punch.instanceId}} as any,['1-0']);
 const nm=(x:any)=>{const q:any=defs.find((q:any)=>q.id===x.definitionId);return `${q?.name}(${q?.rarity},${x.currentCost})`};
 assert.equal(s.players[1].board[0],null);assert.ok(s.players[0].hand.some((x:any)=>{const q:any=defs.find((q:any)=>q.id===x.definitionId);return q?.rarity==='EPIC'&&q.tags?.includes('마피아')&&x.currentCost===0}),'마피아 에픽 0비용');assert.equal(s.players[0].champion.abilityAfterEffects?.length,1);void(0&&console.log('펀치 후 상대칸',s.players[1].board[0]?'남음':'비었음','손패',s.players[0].hand.map(nm).join(','),'능력 후효과',JSON.stringify(s.players[0].champion.abilityAfterEffects)?.slice(0,200));
 s.players[0].hand=[];s.players[0].currentGold=10;s.players[0].champion.abilityUsesThisTurn=0;s=endTurn(endTurn(s));s.players[0].currentGold=10;on(s,'초보 모험가',0,1,{currentHealth:5});
 pre=executeAction(s,{type:'BEGIN_TARGETED_ACTION',playerId:'player-1',action:{type:'USE_CHAMPION_ABILITY'}} as any);
 s=act(s,{type:'COMMIT_TARGETED_ACTION',playerId:'player-1',targetId:'1-0',action:{type:'USE_CHAMPION_ABILITY'}} as any,['1-0']);
 assert.ok(s.players[0].hand.some((x:any)=>{const q:any=defs.find((q:any)=>q.id===x.definitionId);return q?.tags?.includes('마피아')&&['NORMAL','EPIC'].includes(q.rarity)&&q.cardType==='WRESTLER'&&x.currentCost===Math.max(0,q.cost-1)}),'능력마다 마피아 카드 비용-1 생성');
});

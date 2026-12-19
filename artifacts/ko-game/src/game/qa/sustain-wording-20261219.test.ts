import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {CARD_TEXT_REVISIONS_20261219 as revisions} from '../cards/card-text-revisions-20261219';
import {createInitialGameState} from '../engine/create-initial-game-state';
import {generateCardInstance} from '../cards/generation';
import {enterField} from '../engine/enter-field';
import {applyEffect} from '../effects/effect-engine';

const {cards}=JSON.parse(readFileSync(new URL('./fixtures/sustain-wording-20261219.json',import.meta.url),'utf8')) as {cards:PublishedCardRecord[]};
const withoutWording=(value:unknown)=>{
 const normalized=JSON.parse(JSON.stringify(value));
 delete normalized.rulesText;delete normalized.text;
 return normalized;
};

for(const [id,revision]of Object.entries(revisions))test(`지속 글 변환: ${revision.name}의 실제 효과·상태·설정은 동일하다`,()=>{
 const before=cards.find(c=>c.id===id)!;
 assert.ok(before);assert.equal(before.text,revision.from);assert.ok(revision.to.includes('지속:'));
 const after=cardRecordToDefinition({...before,text:revision.to});
 assert.deepEqual(withoutWording(after),withoutWording(cardRecordToDefinition(before)));
 assert.equal(after.rulesText,revision.to);
});

test('지속 글 변환: 54개 정확한 개정만 포함하고 기존 타이밍·수치·횟수 제한은 보존한다',()=>{
 assert.equal(Object.keys(revisions).length,54);
 for(const rev of Object.values(revisions)){
  assert.equal(rev.to.split('지속:').length-1,1,rev.name+' 지속 표기는 한 번만 사용');
  for(const marker of ['등장:','등장 & 턴 시작:','턴 종료:','턴 시작:','업그레이드:','퇴장:','콤보:','액티브:','카운트다운(']){
   const count=(text:string)=>text.split(marker).length-1;
   assert.equal(count(rev.to),count(rev.from),rev.name+': '+marker);
  }
  assert.deepEqual(rev.to.match(/\d+/g),rev.from.match(/\d+/g),rev.name+' 수치');
  for(const limit of rev.from.match(/\([^)]*턴[^)]*\)/g)??[])assert.ok(rev.to.includes(limit),rev.name+' '+limit);
 }
});

test('지속 글 변환: 임명받은 기사 설명에만 지속이 붙고 천사 등장 효과에는 붙지 않는다',()=>{
 for(const name of ['카르자엘, 파괴의 천사','네브라, 어둠의 천사','리브, 지식의 천사']){
  const rev=Object.values(revisions).find(r=>r.name===name)!;
  const grantStart=rev.to.indexOf('기사:\n');
  assert.ok(grantStart>0);assert.ok(rev.to.startsWith('등장:'));
  assert.ok(!rev.to.slice(0,grantStart).includes('지속:'));
  assert.ok(rev.to.slice(grantStart).includes('지속:'));
 }
});

test('지속 글 변환: 다른 글로 수정하면 고정된 과거 효과를 강제로 덮어씌우지 않는다',()=>{
 const before=cards.find(c=>c.name==='고양이')!;
 const edited={...before,text:'지속:내 챔피언이 데미지를 입을 때마다 공격력을 9 얻습니다.',effectId:null,effectConfig:{}};
 assert.equal(cardRecordToDefinition(edited).rulesText,edited.text);
 assert.notDeepEqual(cardRecordToDefinition(edited).abilities,cardRecordToDefinition(before).abilities);
});

test('지속 글 변환: 명시적으로 저장한 구조화 효과의 변경도 보존한다',()=>{
 const before=cards.find(c=>c.name==='벨로나')!;
 const changed={...before,text:revisions[before.id]!.to,effectId:'STRUCTURED_EFFECTS_V1',effectConfig:{effects:[{trigger:'SELF_DAMAGED',action:'DAMAGE',target:{zone:'CHAMPION',owner:'ENEMY',selection:'ALL',count:1},values:{amount:7}}]}};
 assert.deepEqual(cardRecordToDefinition(changed).abilities,cardRecordToDefinition({...changed,text:before.text}).abilities);
});

test('지속 글 변환: 손패·필드 이탈·등장 전용 카드들은 대상이 아니다',()=>{
 for(const name of ['퍼플레인','프랑켄슈타인 만드릴쿤','씨 몬스터','불록스','아르카나 조커','프로젝트 P(탈피)','룬스달라이트 군주 루나']){
  const card=cards.find(c=>c.name===name)!;assert.ok(card);assert.equal(revisions[card.id],undefined,name);
 }
});

test('지속 고양이: 새 아군 마피아에게 주는 강화는 고양이가 떠나도 유지된다',()=>{
 const raw=cards.find(c=>c.name==='고양이')!,cat=cardRecordToDefinition({...raw,text:revisions[raw.id]!.to});
 const recruit=cardRecordToDefinition(cards.find(c=>c.name==='로마니 마피아 신입')!);
 const s=createInitialGameState();s.status='IN_PROGRESS';s.activePlayerId='player-1';s.cardPool=[cat,recruit];
 for(const p of s.players)p.board=[null,null,null,null];
 let next=enterField(s,'player-1',generateCardInstance(cat,{instanceId:'cat'}),0);
 next=enterField(next,'player-1',generateCardInstance(recruit,{instanceId:'recruit'}),1,undefined,undefined,'SUMMON');
 const buffed=next.players[0].board[1]!;assert.equal(buffed.currentAttack,recruit.attack+1);assert.equal(buffed.maxHealth,recruit.health+1);
 next=applyEffect(next,'player-1',next.players[0].board[0]!,{type:'STRUCTURED',action:'DESTROY',target:{zone:'BOARD',owner:'SELF',selection:'SELF',count:1}});
 assert.equal(next.players[0].board[0],null);
 assert.equal(next.players[0].board[1]!.currentAttack,recruit.attack+1);
 assert.equal(next.players[0].board[1]!.maxHealth,recruit.health+1);
 next=enterField(next,'player-1',generateCardInstance(recruit,{instanceId:'later'}),2,undefined,undefined,'SUMMON');
 assert.equal(next.players[0].board[2]!.currentAttack,recruit.attack);
});

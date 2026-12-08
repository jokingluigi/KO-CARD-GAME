import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition,reviewedWordingFor,type PublishedCardRecord} from '../cards/published-cards';
import {CARD_TEXT_REVISIONS_20261209} from '../cards/card-text-revisions-20261209';
import {CARD_TEXT_REVISIONS_20261120} from '../cards/card-text-revisions-20261120';
const records:PublishedCardRecord[]=JSON.parse(readFileSync('docs/qa/snapshots/20261118-admin/cards.json','utf8'));
const strip=(d:unknown)=>JSON.stringify(d,(k,v)=>k==='rulesText'||k==='text'?undefined:v);
const stub=(id:string,text:string):PublishedCardRecord=>({...(records.find(r=>r.id===id)??{id,name:id,cardType:'WRESTLER',cost:1,attack:1,health:1,keywords:[],tags:[],effectId:null,effectConfig:{},rarity:'NORMAL',isToken:false,isChampionToken:false,lore:'',imageUrl:null} as unknown as PublishedCardRecord),text});

test('12-09 글 통일: 모든 카드가 예전과 똑같은 효과를 내고 새 글을 보여 준다',()=>{
 for(const [id,{from,to,name}] of Object.entries(CARD_TEXT_REVISIONS_20261209)){
  const before=cardRecordToDefinition(stub(id,from)),after=cardRecordToDefinition(stub(id,to));
  assert.equal(strip(after),strip(before),name);
  assert.equal(after.rulesText,to,name);
 }
});
test('12-09 글 통일: 11-20 정리 글을 한 번 더 고친 카드는 11-20 이전 검토 글까지 거슬러 간다',()=>{
 const chained=Object.entries(CARD_TEXT_REVISIONS_20261209).filter(([id,r])=>CARD_TEXT_REVISIONS_20261120[id]?.to===r.from);
 assert.ok(chained.length>0);
 for(const [id,r] of chained)assert.equal(reviewedWordingFor(id,r.to),CARD_TEXT_REVISIONS_20261120[id]!.from);
});
test('12-09 글 통일: 관리자가 그 뒤에 다르게 고친 글은 되돌려 해석하지 않는다',()=>{
 const [id,{to}]=Object.entries(CARD_TEXT_REVISIONS_20261209)[0]!;
 assert.equal(reviewedWordingFor(id,to+' 추가'),undefined);
 assert.equal(cardRecordToDefinition(stub(id,to+' 추가')).rulesText,to+' 추가');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition,type PublishedCardRecord} from '../cards/published-cards';
import {CARD_TEXT_REVISIONS_20261217,CARD_LINE_REVISIONS_20261217} from '../cards/card-text-revisions-20261217';
// 2026-12-17 운영 공개 카드 182장 (공개 API 그대로)
const records:PublishedCardRecord[]=JSON.parse(readFileSync('docs/qa/snapshots/20261217-public/cards.json','utf8')).cards;
const strip=(d:unknown)=>JSON.stringify(d,(k,v)=>k==='rulesText'||k==='text'?undefined:v);

test('12-17 글 통일: 공개 카드 전부, 새 글로 바꿔도 효과·키워드가 예전과 똑같고 화면 글만 새 글이다',()=>{
 let n=0;
 for(const record of records){
  const rev=CARD_TEXT_REVISIONS_20261217[record.id];
  if(!rev)continue;
  assert.equal(record.text,rev.from,`${record.name}: 정리표의 '정리 전 글'이 운영 글과 같아야 한다`);
  const before=cardRecordToDefinition(record),after=cardRecordToDefinition({...record,text:rev.to});
  assert.equal(strip(after),strip(before),record.name);
  assert.equal(after.rulesText,rev.to,record.name);
  n++;
 }
 assert.equal(n,45);
});
test('12-17 글 통일: 정리표에 없는 카드는 그대로 계산된다',()=>{
 for(const record of records.filter(r=>!CARD_TEXT_REVISIONS_20261217[r.id])){
  assert.equal(cardRecordToDefinition(record).rulesText??record.text,record.text,record.name);
 }
});
test('12-17 글 통일: 관리자가 그 뒤에 다르게 고친 글은 되돌려 해석하지 않는다',()=>{
 const record=records.find(r=>CARD_TEXT_REVISIONS_20261217[r.id])!;
 const edited=CARD_TEXT_REVISIONS_20261217[record.id]!.to+' 추가';
 assert.equal(cardRecordToDefinition({...record,text:edited}).rulesText,edited);
});
test('12-17 글 통일: 정해 둔 규칙대로만 바뀐다',()=>{
 const all=Object.values(CARD_TEXT_REVISIONS_20261217).map(r=>r.to).join('\n');
 for(const bad of ['DESTROY','빼았','체력을의','턴종료','HP','상대방','아군 필드','아군 챔피언','의 사자'])assert.ok(!all.includes(bad),bad);
 assert.ok((CARD_TEXT_REVISIONS_20261217['aeaed438-3c32-48ca-88c5-c294cf0f9eb6']?.to??records.find(r=>r.name==='봉인')!.text).includes('자신의 덱으로')); // 봉인: 대상 카드 주인의 덱
 for(const {fields} of Object.values(CARD_LINE_REVISIONS_20261217))for(const {from,to} of Object.values(fields)){assert.ok(from.includes('…'));assert.equal(to,from.replaceAll('…','...'));}
});
test('12-17 글 통일: 관리자가 손으로 다듬은 고양이 글(내 필드에 … 내 필드에)도 예전과 같은 효과', () => {
 const now: PublishedCardRecord[] = JSON.parse(readFileSync('docs/qa/snapshots/20261217-public/cards-1110kst.json', 'utf8')).cards;
 for (const record of now) {
  const before = records.find(r => r.id === record.id)!;
  assert.equal(strip(cardRecordToDefinition({ ...record, version: before.version, updatedAt: before.updatedAt } as PublishedCardRecord)), strip(cardRecordToDefinition(before)), record.name);
 }
});

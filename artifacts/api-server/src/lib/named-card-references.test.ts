import test from 'node:test';
import assert from 'node:assert/strict';
import {expandNamedCardReferences} from './named-card-references';
const helper={id:'helper',name:'헬퍼',status:'DRAFT',effectId:null,effectConfig:{},text:"턴 시작:지난 턴에 아군 선수 카드와 챔피언이 자신의 최대 체력을 초과한 회복량의 총합이 5를 넘으면 '냥냥 펀치'를 손에 생성합니다."};
const token={id:'punch',name:'냥냥 펀치',status:'DRAFT',effectId:null,effectConfig:{},text:'등장:상대 선수와 상대 챔피언에게 5 데미지를 무작위로 나눠서 가합니다.'};
test('owned/unpublished Helfer includes its named token without exposing unrelated drafts',()=>{const ids=new Set(['helper']);expandNamedCardReferences([helper,token,{...token,id:'other',name:'미공개 다른 카드'}],ids);assert.deepEqual([...ids],['helper','punch']);});
test('unowned Helfer and disabled tokens are not exposed',()=>{let ids=new Set<string>();expandNamedCardReferences([helper,token],ids);assert.equal(ids.size,0);ids=new Set(['helper']);expandNamedCardReferences([helper,{...token,status:'DISABLED'}],ids);assert.deepEqual([...ids],['helper']);});
test('existing explicitly authored configurations retain their dependency policy',()=>{const ids=new Set(['helper']);expandNamedCardReferences([{...helper,effectId:'ACTIVE_GAIN_GOLD'},token],ids);assert.deepEqual([...ids],['helper']);});

test('정보 팝업은 효과 코드 유무와 공백 차이에 상관없이 명시된 비공개 카드만 읽는다',()=>{
 const cards=[{...helper,status:'PUBLISHED',effectId:'ACTIVE_GAIN_GOLD',text:"'냥냥펀치'를 생성합니다. '비활성 카드'를 생성합니다."},token,{...token,id:'off',name:'비활성 카드',status:'DISABLED'},{...token,id:'other',name:'관련 없는 비공개'}];
 const gameplay=new Set(['helper']);expandNamedCardReferences(cards,gameplay);assert.deepEqual([...gameplay],['helper']);
 const before=structuredClone(cards),popup=new Set(['helper']);expandNamedCardReferences(cards,popup,{forInfoPopup:true});assert.deepEqual([...popup],['helper','punch']);assert.deepEqual(cards,before);
 const ambiguous=new Set(['helper']);expandNamedCardReferences([...cards,{...token,id:'duplicate',name:'냥 냥 펀 치'}],ambiguous,{forInfoPopup:true});assert.deepEqual([...ambiguous],['helper']);
});

const source = { id: 'maid', name: '하녀 판도라', status: 'DRAFT', effectConfig: {
  effects: [{ action: 'TRANSFORM_SOURCE', values: { definitionRef: { name: '늑대인간' } } }],
} };

test('older name-only transformation loads a unique DRAFT form used by an AI deck', () => {
  const required = new Set(['maid']);
  expandNamedCardReferences([source, { id: 'wolf', name: '늑대인간 판도라', status: 'DRAFT', effectConfig: {} }], required);
  assert.deepEqual([...required], ['maid', 'wolf']);
});

test('test matches include the referenced DRAFT form by id without putting it in the deck', () => {
  const required = new Set(['maid-id']);
  expandNamedCardReferences([
    { id: 'maid-id', name: '하녀 판도라', status: 'DRAFT', effectConfig: { effects: [{ action: 'TRANSFORM_SOURCE', values: { definitionRef: { id: 'form-id' } } }] } },
    { id: 'form-id', name: '늑대인간 판도라', status: 'DRAFT', effectConfig: {} },
  ], required);
  assert.deepEqual([...required], ['maid-id', 'form-id']);
});

test('ambiguous or disabled forms are never chosen by partial name', () => {
  const required = new Set(['maid']);
  expandNamedCardReferences([
    source,
    { id: 'wolf-a', name: '늑대인간 판도라', status: 'PUBLISHED', effectConfig: {} },
    { id: 'wolf-b', name: '늑대인간 블랙', status: 'DRAFT', effectConfig: {} },
  ], required);
  assert.deepEqual([...required], ['maid']);
  expandNamedCardReferences([
    source, { id: 'wolf', name: '늑대인간 판도라', status: 'DISABLED', effectConfig: {} },
  ], required);
  assert.deepEqual([...required], ['maid']);
});

test('Maid Pandora stale form id loads its unique canonical wolf form', () => {
 const required = new Set(['maid']);
 expandNamedCardReferences([{ ...source, effectConfig: { effects: [{ action: 'TRANSFORM_SOURCE', values: { definitionRef: { id: 'obsolete-id' } } }] } }, { id: 'wolf', name: '늑대인간 판도라', status: 'DRAFT', effectConfig: {} }], required);
 assert.deepEqual([...required], ['maid', 'wolf']);
});

test('quoted full names add exact draft dependencies recursively, without suffix/prefix guesses',()=>{
 const cards=[
 {id:'spell',name:'전설의 드래곤',status:'PUBLISHED',effectConfig:{},text:"'헌터 에델바이스(본모습)'을 소환합니다."},
 {id:'hunter',name:'헌터 에델바이스(본모습)',status:'DRAFT',effectConfig:{},text:"'드래곤 브레스'를 사용합니다."},
 {id:'suffix',name:'에델바이스(본모습)',status:'DRAFT',effectConfig:{}},
 {id:'breath',name:'드래곤 브레스',status:'DRAFT',effectConfig:{}},
 {id:'disabled',name:'없는 헌터',status:'DISABLED',effectConfig:{}},
 ];const ids=new Set(['spell']);expandNamedCardReferences(cards,ids);assert.deepEqual([...ids].sort(),['breath','hunter','spell']);
 cards[0].text="'검증 헌터 에델바이스(본모습)'을 소환합니다. '없는 헌터'를 소환합니다.";const unknown=new Set(['spell']);expandNamedCardReferences(cards,unknown);assert.deepEqual([...unknown],['spell']);
});

test('관리자 테스트만 비활성 원본과 연결 카드의 의존성을 재귀적으로 읽고 상태는 보존한다', () => {
 const cards = [
  {id:'tree',name:'전설의 크리스마스 트리',status:'DISABLED',effectConfig:{},text:"내 손패에 비용이 0인 '선물 상자' 3장을 추가합니다."},
  {id:'gift',name:'선물 상자',status:'DISABLED',effectConfig:{},text:"'석탄'을 추가합니다."},
  {id:'coal',name:'석탄',status:'DISABLED',effectConfig:{},text:'넌 나쁜 아이구나!'},
  {id:'unrelated',name:'다른 비활성 카드',status:'DISABLED',effectConfig:{},text:''},
 ];
 const before = structuredClone(cards);
 const normal = new Set(['tree']);
 expandNamedCardReferences(cards, normal);
 assert.deepEqual([...normal], ['tree']);
 const admin = new Set(['tree']);
 expandNamedCardReferences(cards, admin, {includeDisabledForAdminTest:true});
 assert.deepEqual([...admin].sort(), ['coal','gift','tree']);
 assert.deepEqual(cards, before);
 const publishedSource = new Set(['tree']);
 expandNamedCardReferences([{...cards[0]!,status:'PUBLISHED'},...cards.slice(1)], publishedSource);
 assert.deepEqual([...publishedSource], ['tree']);
});

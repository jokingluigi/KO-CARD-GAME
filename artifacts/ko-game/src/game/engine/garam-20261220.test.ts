import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardRecordToDefinition} from '../cards/published-cards';
import {generateCardInstance} from '../cards/generation';
import {createInitialGameState} from './create-initial-game-state';
import {resolveTriggeredAbilities} from '../effects/effect-engine';
import {reviewedDecember20Abilities} from '../cards/reviewed-admin-content-20261220';

// 2026-12-20 운영 관리자 화면에 저장된 가람 바르케인 기록(글만 바뀌고 효과 설정은 빈 상태)
const record=JSON.parse(readFileSync(new URL('../qa/fixtures/card-garam-2026-12-20.json',import.meta.url),'utf8'));
const rookie={id:'rookie',name:'신입',cardType:'WRESTLER',cost:1,attack:1,health:3,text:'',rarity:'NORMAL',keywords:[],tags:[],effectId:null,effectConfig:{},status:'PUBLISHED'};

test('가람 바르케인: 바뀐 글에도 효과가 붙는다(등장 + 핀폴)',()=>{
  const def=cardRecordToDefinition(record);
  assert.deepEqual(def.abilities.map(a=>a.trigger),['ENTER_FIELD','EXACT_ZERO_DAMAGE']);
});

test('가람 바르케인 등장: 상대 선수 전체와 상대 챔피언에게 1 데미지, 상대 필드·손패 선수 한 장씩 수배',()=>{
  const garam=cardRecordToDefinition(record), r=cardRecordToDefinition(rookie as never);
  const s:any=createInitialGameState();s.status='IN_PROGRESS';s.activePlayerId='player-1';s.turn=4;s.cardPool=[garam,r];
  for(const p of s.players){p.board=[null,null,null,null];p.hand=[];p.deck=[];p.graveyard=[];}
  s.players[1].board[0]={...generateCardInstance(r,{instanceId:'e1'}),boardSlot:0,zone:'BOARD'};
  s.players[1].board[2]={...generateCardInstance(r,{instanceId:'e2'}),boardSlot:2,zone:'BOARD'};
  s.players[1].hand=[{...generateCardInstance(r,{instanceId:'h1'}),zone:'HAND'}];
  const me={...generateCardInstance(garam,{instanceId:'g'}),boardSlot:1,zone:'BOARD'};
  s.players[0].board[1]=me;
  const hp=s.players[1].health??s.players[1].championHealth;
  const n=resolveTriggeredAbilities(s,'player-1',me as never,'ENTER_FIELD');
  const opp=n.players[1] as any;
  assert.equal(opp.board[0].currentHealth,2);
  assert.equal(opp.board[2].currentHealth,2);
  assert.equal((opp.health??opp.championHealth),hp-1);
  const wanted=(c:any)=>[...(c.keywords??[]),...(c.temporaryKeywordGrants??[]).map((g:any)=>g.keyword)].includes('WANTED');
  assert.equal(opp.board.filter((c:any)=>c&&wanted(c)).length,1);
  assert.equal(opp.hand.filter(wanted).length,1);
});

test('관리자가 효과를 따로 저장했거나 글이 다르면 이 구현은 빠진다',()=>{
  assert.equal(reviewedDecember20Abilities({...record,effectConfig:{trigger:'ENTER_FIELD'}}),null);
  assert.equal(reviewedDecember20Abilities({...record,text:record.text+' 추가'}),null);
});

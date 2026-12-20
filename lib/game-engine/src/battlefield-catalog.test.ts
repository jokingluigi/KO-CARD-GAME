import test from 'node:test';
import assert from 'node:assert/strict';
import {BATTLEFIELD_EFFECT_TYPES,defaultBattlefieldEffect,defaultBattlefieldRules,battlefieldDescription,parseBattlefieldCatalog,parseBattlefieldRules,reviewedBattlefieldEffect} from './battlefield-catalog';

test('기존 9종은 검토된 글과 실행 효과가 일치하고 복사본이 독립적이다',()=>{
 const rules=defaultBattlefieldRules();assert.equal(rules.length,9);assert.deepEqual(parseBattlefieldRules(rules),rules);
 for(const rule of rules)assert.deepEqual(reviewedBattlefieldEffect(rule.text),rule.effect);
 rules[0].name='수정';rules[0].enabled=false;assert.notEqual(defaultBattlefieldRules()[0].name,'수정');assert.equal(defaultBattlefieldRules()[0].enabled,true);
});
test('새로 쓴 글은 그대로 보관하고 구현이 없으면 추첨에 넣지 못한다',()=>{
 const draft={...defaultBattlefieldRules()[0],id:'new-field',text:'턴 종료에 두 선수의 자리를 바꿉니다.',enabled:false,effect:{type:'GRANT_RUSH'}};
 const parsed=parseBattlefieldRules([draft])[0];assert.equal(parsed.text,draft.text);assert.equal(parsed.effect,null);
 assert.throws(()=>parseBattlefieldRules([{...draft,enabled:true}]),/아직 구현되지 않은 효과/);
});
test('띄어쓰기만 다른 글은 기존 구현을 쓰지만 수치를 바꾸면 구현 대기다',()=>{
 const rule=defaultBattlefieldRules()[4];assert.deepEqual(reviewedBattlefieldEffect(rule.text.replaceAll(' ','')),rule.effect);
 assert.equal(reviewedBattlefieldEffect(rule.text.replace('1장','2장')),null);
 assert.equal(reviewedBattlefieldEffect(''),null);
});
test('내부 효과는 설명을 만들 수 있지만 임의 실행 설정을 관리 화면에서 주입할 수 없다',()=>{
 // 운영 글 20종을 지원하며 기존 13개 내부 효과도 보존한다.
 assert.equal(BATTLEFIELD_EFFECT_TYPES.length,29);
 for(const option of BATTLEFIELD_EFFECT_TYPES)assert.ok(battlefieldDescription(defaultBattlefieldEffect(option.type)).length>5);
 const rule=defaultBattlefieldRules()[4];assert.deepEqual(parseBattlefieldRules([{...rule,effect:{type:'SCRIPT',code:'alert(1)'}}])[0].effect,rule.effect);
});
test('이름·식별자·비중·효과 글의 잘못된 형식과 과도한 길이를 거부한다',()=>{
 const rule=defaultBattlefieldRules()[0];
 for(const patch of [{id:'../foo'},{name:' '},{weight:0},{weight:101},{enabled:'true'},{text:null},{text:'x'.repeat(3001)}])assert.throws(()=>parseBattlefieldRules([{...rule,...patch}]));
 assert.throws(()=>parseBattlefieldRules([rule,rule]));assert.throws(()=>parseBattlefieldRules(Array.from({length:101},(_,i)=>({...rule,id:'x'+i}))));
 assert.throws(()=>parseBattlefieldCatalog({revision:-1,rules:[]}));
});
test('빈 초안과 전부 제외·삭제한 목록을 기본값으로 되살리지 않는다',()=>{
 assert.deepEqual(parseBattlefieldCatalog({revision:3,rules:[]}),{revision:3,rules:[]});
 const rule={...defaultBattlefieldRules()[0],text:'',enabled:false};assert.equal(parseBattlefieldRules([rule])[0].effect,null);
 assert.equal(parseBattlefieldRules(defaultBattlefieldRules().map(rule=>({...rule,enabled:false}))).filter(rule=>rule.enabled).length,0);
});

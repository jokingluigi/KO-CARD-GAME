import test from 'node:test';
import assert from 'node:assert/strict';
import type {ChampionPresentationLines} from '../game/champions/types';
import {updateChampionDialogueLine,updateChampionMatchupLine, updateChampionFinisherLine} from './champion-dialogue-settings';

function saved(): ChampionPresentationLines {
  return {SWAP_IN:'이전 교대',BEFORE_QUEST:{HELLO:'인사',VICTORY:'승리',DEFEAT:'패배'},AFTER_QUEST:{HELLO:'예전 인사'},QUEST_COMPLETE:'예전 완료',
    BATTLE_SPRITE:{version:1,frames:{},reactions:{}},ENTRANCE_MUSIC:{name:'주제곡',assetUrl:'/api/storage/theme.mp3',volume:70},
    MATCHUPS:{rival:{BEFORE_QUEST:{VICTORY:'특별 승리',DEFEAT:'특별 패배'},AFTER_QUEST:{VICTORY:'예전 특별 승리'}}}};
}
test('교대 대사를 바꿔도 인사·승패·상대별 대사·스프라이트·음악은 보존한다',()=>{
  const original=saved(),before=structuredClone(original),next=updateChampionDialogueLine(original,'SWAP_IN','새 교대');
  assert.deepEqual(next,{...before,SWAP_IN:'새 교대'});assert.deepEqual(original,before);
});
test('현재 감정표현을 고쳐도 사용하지 않는 준비 후·준비 완료 대사는 삭제하지 않는다',()=>{
  const original=saved(),next=updateChampionDialogueLine(original,'HELLO','새 인사');
  assert.deepEqual(next,{...original,BEFORE_QUEST:{...original.BEFORE_QUEST,HELLO:'새 인사'}});
});
test('상대별 승리 대사를 바꿔도 상대별 패배와 다른 상대·예전 설정을 보존한다',()=>{
  const original=saved();original.MATCHUPS!.other={BEFORE_QUEST:{DEFEAT:'다른 상대'}};
  const next=updateChampionMatchupLine(original,'rival','VICTORY','새 특별 승리');
  assert.deepEqual(next,{...original,MATCHUPS:{...original.MATCHUPS,rival:{...original.MATCHUPS!.rival,BEFORE_QUEST:{...original.MATCHUPS!.rival.BEFORE_QUEST,VICTORY:'새 특별 승리'}}}});
});
test('새 상대 대사를 추가하거나 비워도 다른 대사 영역을 초기화하지 않는다',()=>{
  const original=saved(),added=updateChampionMatchupLine(original,'new-rival','DEFEAT','새 상대 패배');
  assert.deepEqual(added.MATCHUPS!.rival,original.MATCHUPS!.rival);
  assert.equal(added.MATCHUPS!['new-rival'].BEFORE_QUEST!.DEFEAT,'새 상대 패배');
  assert.equal(updateChampionDialogueLine(added,'VICTORY','').BEFORE_QUEST!.VICTORY,'');
  assert.equal(added.BEFORE_QUEST!.VICTORY,'승리');
});
test('고유 능력 대사를 넣어도 교대·인사·스프라이트·음악은 보존한다',()=>{
  const original=saved(),next=updateChampionDialogueLine(original,'ABILITY','받아라!');
  assert.deepEqual(next,{...original,ABILITY:'받아라!'});assert.equal(updateChampionDialogueLine(next,'ABILITY','').ABILITY,'');
});
test('피니셔 달성 대사는 피니셔마다 따로 저장하고 나머지 대사는 보존한다',()=>{
  const original=saved(),before=structuredClone(original),one=updateChampionFinisherLine(original,'f-1','다들 모여요!'),two=updateChampionFinisherLine(one,'f-2','');
  assert.deepEqual(two,{...before,FINISHER_LINES:{'f-1':'다들 모여요!','f-2':''}});assert.deepEqual(original,before);
  assert.deepEqual(updateChampionFinisherLine(original,null,'공통'),{...before,QUEST_COMPLETE:'공통'});
});

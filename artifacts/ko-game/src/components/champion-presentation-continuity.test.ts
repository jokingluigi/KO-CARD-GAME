import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState } from '../game/engine/create-initial-game-state';
import { TEST_CHAMPIONS } from '../game/champions/test-champions';
import { changeChampion } from '../game/engine/champion-change';
import { generateCardInstance } from '../game/cards/generation';
import { specialBattleMusic } from './quest-media';
import { championSwapArt } from './champion-swap-art';
import { emptyCosmetics } from '@workspace/cosmetics';
import { sanitizeGameStateForViewer } from '../../../api-server/src/online/sanitizer';

function completed() {
  const old = {...structuredClone(TEST_CHAMPIONS[0]),id:'pandora',questCompleteAudioEnabled:true,questCompleteAudioUrl:'/quest.mp3',questCompleteAudioVolume:80,
    quest:{id:'quest',name:'핀폴',description:'8회',trackedEvent:'CARD_DESTROYED' as const,requiredProgress:8,finisher:{cardDefinitionId:'finisher'},reward:{type:'FINISHER' as const,cardDefinitionId:'finisher'}}};
  const next={...structuredClone(TEST_CHAMPIONS[1]),id:'rampage',quest:null};
  const state=createInitialGameState([old.id,next.id],undefined,[old,next]);state.status='IN_PROGRESS';
  state.players[0].champion!.questCompleted=true;state.players[0].champion!.questProgress=8;
  state.players[0].hand=[generateCardInstance({id:'finisher',name:'대폭주',cardType:'TECHNIQUE',cost:0,rulesText:'',keywords:[],abilities:[]},{instanceId:'played-finisher'})];
  state.events=[{type:'CHAMPION_QUEST_COMPLETED',playerId:'player-1',championId:old.id},{type:'CARD_PLAYED',playerId:'player-1',cardInstanceId:'played-finisher',cardDefinitionId:'finisher',cardType:'TECHNIQUE'}];
  return state;
}
test('완료한 판도라의 연결 피니셔로 변신해도 같은 음악이 이어지고 게임 상태를 바꾸지 않는다',()=>{
 const before=completed(),after=changeChampion(before,'player-1','rampage','played-finisher');
 after.players[0].graveyard=[...after.players[0].hand];after.players[0].hand=[];
 assert.deepEqual(specialBattleMusic(before),{assetUrl:'/quest.mp3',volume:80});
 assert.equal(after.players[0].champion!.questCompleted,false);
 const snapshot=JSON.stringify(after);assert.deepEqual(specialBattleMusic(after),specialBattleMusic(before));assert.equal(JSON.stringify(after),snapshot);
 assert.deepEqual(specialBattleMusic(JSON.parse(snapshot)),specialBattleMusic(before));
 assert.deepEqual(specialBattleMusic(sanitizeGameStateForViewer(after,'player-1') as typeof after),specialBattleMusic(before));
 assert.deepEqual(specialBattleMusic(sanitizeGameStateForViewer(after,'player-2') as typeof after),specialBattleMusic(before));
});
test('다른 카드의 교대와 두 번째 교대에는 예전 챔피언 음악을 잘못 물려주지 않는다',()=>{
 const before=completed();assert.equal(specialBattleMusic(changeChampion(before,'player-1','rampage','rivera')),null);
 const once=changeChampion(before,'player-1','rampage','played-finisher');
 assert.equal(specialBattleMusic(changeChampion(once,'player-1','pandora','rivera')),null);
 const ended={...once,status:'FINISHED' as const};assert.equal(specialBattleMusic(ended),null);
});
test('새 챔피언의 등장 음악과 이후 완료한 퀘스트 음악이 우선한다',()=>{
 const before=completed();before.championPool![1].presentationLines={ENTRANCE_MUSIC:{assetUrl:'/new-entrance.mp3',volume:90}};
 const after=changeChampion(before,'player-1','rampage','played-finisher');assert.deepEqual(specialBattleMusic(after),{assetUrl:'/new-entrance.mp3',volume:90});
 after.players[0].champion={...after.players[0].champion!,questCompleted:true,questCompleteAudioEnabled:true,questCompleteAudioUrl:'/new-quest.mp3',questCompleteAudioVolume:70};
 after.events.push({type:'CHAMPION_QUEST_COMPLETED',playerId:'player-1',championId:'rampage'});
 assert.deepEqual(specialBattleMusic(after),{assetUrl:'/new-quest.mp3',volume:70});
});
test('사용한 피니셔가 묘지에서 사라져도 공개된 사용 기록으로 음악 출처를 복원한다',()=>{
 const before=completed();before.events.push({type:'CARD_PLAYED',playerId:'player-1',cardInstanceId:'played-finisher',cardDefinitionId:'finisher',cardType:'TECHNIQUE'});
 const after=changeChampion(before,'player-1','rampage','played-finisher');after.players[0].hand=[];
 assert.deepEqual(specialBattleMusic(after),{assetUrl:'/quest.mp3',volume:80});
});
test('챔피언 식별자가 생략된 옛 완료 기록도 현재 화자의 완료 음악을 유지한다',()=>{
 const s=completed();delete s.events[0].championId;
 assert.deepEqual(specialBattleMusic(s),{assetUrl:'/quest.mp3',volume:80});
});
test('교대 그림은 같은 스킨의 기본/저체력 스프라이트이며 초상화를 끼워 넣지 않는다',()=>{
 const p={scale:1,x:50,y:35,flip:false,crop:false},frame=(url:string)=>({url,self:p,opponent:{...p,flip:true,crop:true}});
 const champion={...completed().players[0].champion!,imageUrl:'/portrait.png',presentationLines:{BATTLE_SPRITE:{version:1 as const,frames:{default:frame('https://example.invalid/sprite.png'),low:frame('https://example.invalid/low.png')},reactions:{IDLE:'default'}}}};
 assert.equal(championSwapArt(champion,undefined,true,false,true)?.src,'https://example.invalid/sprite.png');
 assert.equal(championSwapArt(champion,undefined,false,true,true)?.src,'https://example.invalid/low.png');
 assert.equal(championSwapArt(champion,undefined,false,false,true)?.placement?.crop,false,'알 수 없는 새 그림도 자르기를 강제하지 않음');
 const loadout={...emptyCosmetics(),skins:{'champion:pandora':{id:'skin',type:'CHAMPION_SKIN' as const,targetId:'pandora',name:'스킨',description:'',isActive:true,sortOrder:0,imageAssets:{art:'/own-skin.png'}}}};
 assert.equal(championSwapArt(champion,loadout,true,false,true)?.src,'/own-skin.png');
});

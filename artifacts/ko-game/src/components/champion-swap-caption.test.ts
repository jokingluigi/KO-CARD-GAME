import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialGameState} from '../game/engine/create-initial-game-state';
import {changeChampion} from '../game/engine/champion-change';
import {captionFromEvent,acceptChampionCaptions,championCaptionDuration} from './champion-caption-policy';

function swapped(ownerIndex = 0, text: string | undefined = '여기서부터 내가 맡는다.') {
  const state = createInitialGameState(); state.status = 'IN_PROGRESS'; state.turn = 5;
  const incoming = {...structuredClone(state.championPool![1]),id:'incoming',name:'교대 화자',status:'PUBLISHED' as const,presentationLines:{SWAP_IN:text,BEFORE_QUEST:{HELLO:'인사 대사'}}};
  state.championPool!.push(incoming);
  const owner = state.players[ownerIndex];
  const result = changeChampion(state,owner.id,incoming.id,'qa-source');
  const event = result.events.findLast(event => event.type === 'CHAMPION_CHANGED')!;
  assert.ok(event);
  return {state:result,event,ownerId:owner.id};
}
for (const ownerIndex of [0,1]) test(`플레이어 ${ownerIndex+1}: 실제 교대 결과의 새 챔피언이 전용 대사를 한다`,()=>{
  const {state,event,ownerId} = swapped(ownerIndex);
  const line=captionFromEvent(state,event,'swap',1000,false)!;
  assert.equal(line.kind,'SWAP_IN'); assert.equal(line.playerId,ownerId);
  assert.equal(line.speaker,'교대 화자'); assert.equal(line.championId,'incoming');
  assert.equal(line.text,'여기서부터 내가 맡는다.');
  assert.equal(line.expiresAt,1000+championCaptionDuration(line.text,line.speaker));
});
test('교대 대사가 없거나 공백이면 기존 인사 대사를 대신 재생하지 않는다',()=>{
  for(const text of ['', '   ']){const {state,event}=swapped(0,text);assert.equal(captionFromEvent(state,event,'swap',1000,true),null);}
  const {state,event}=swapped();delete state.players[0].champion!.presentationLines!.SWAP_IN;
  assert.equal(captionFromEvent(state,event,'swap',1000,true),null);
});
test('경기 시작·오래된 교대·종료된 경기에는 교대 대사를 만들지 않는다',()=>{
  const {state,event}=swapped();
  assert.equal(captionFromEvent(state,{type:'TURN_STARTED',playerId:state.players[0].id},'turn',1000,true),null);
  assert.equal(captionFromEvent(state,{...event,championId:'previous'},'old',1000,true),null);
  state.status='FINISHED';assert.equal(captionFromEvent(state,event,'ended',1000,true),null);
});
test('교대 대사는 일반 감정표현보다 우선하며 다른 화자의 대사를 덮지 않는다',()=>{
  const {state,event}=swapped();const line=captionFromEvent(state,event,'swap',1000,true)!;
  const emote={...line,id:'emote',kind:'EMOTE' as const,text:'인사 대사'};
  const other={...emote,playerId:state.players[1].id};
  const lines=acceptChampionCaptions({},[emote,line,other,emote],1000,state.gameId);
  assert.equal(lines[line.playerId].text,line.text);assert.equal(lines[other.playerId].text,'인사 대사');
});

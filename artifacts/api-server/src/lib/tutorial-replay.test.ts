import test from 'node:test';
import assert from 'node:assert/strict';
import {createTutorialLesson,tutorialGoal,executeAction,LESSONS,TUTORIAL_CARDS,type GameAction,type GameState} from '@workspace/game-engine';
import {replayTutorial} from './tutorial-replay';
import {rewardTutorialCatalog} from './tutorial-catalog';

const self='player-1',enemy='player-2';
/** 브라우저가 보내는 완료 기록(행동 목록)을 그대로 만들어, 서버 다시 재생이 받아 주는지 확인 */
function record(lessonId:(typeof LESSONS)[number]['id']):GameAction[]{
 let s:GameState=createTutorialLesson(rewardTutorialCatalog,lessonId,`tutorial:${lessonId}`);let cancelled=false;const out:GameAction[]=[];
 const hand=(i=0)=>s.players[0].hand[i]!.instanceId,board=(side:0|1,slot:number)=>s.players[side].board[slot]!.instanceId;
 const champ=(a:string):GameAction=>({type:'ATTACK',playerId:self,attackerInstanceId:a,target:{type:'PLAYER',playerId:enemy}});
 const card=(a:string,t:string):GameAction=>({type:'ATTACK',playerId:self,attackerInstanceId:a,target:{type:'WRESTLER',playerId:enemy,cardInstanceId:t}});
 for(let i=0;i<20;i++){
  const g=tutorialGoal(lessonId,s,rewardTutorialCatalog,cancelled);if(g.complete)break;
  const pre=s.targetingState?.phase==='PRE_COMMIT';
  const k=g.key,play=(slot:0|1|2|3):GameAction=>({type:'PLAY_WRESTLER',playerId:self,cardInstanceId:hand(),boardSlot:slot}),tech=():GameAction=>({type:'BEGIN_TARGETED_ACTION',playerId:self,action:{type:'PLAY_TECHNIQUE',cardInstanceId:hand()}});
  const a:GameAction=
   k==='mulligan'?{type:'MULLIGAN',playerId:self,cardInstanceIds:[]}
   : k==='summon'||k==='rushsummon'?play(0) : k==='positionright'?play(2)
   : k==='turn'||k==='combatturn'?{type:'END_TURN',playerId:self}
   : k==='ability'?{type:'USE_CHAMPION_ABILITY',playerId:self}
   : k==='finish'||k==='rushattack'||k==='positionfinish'?champ(s.players[0].board.find(Boolean)!.instanceId)
   : k==='tauntfinish'?champ(board(0,1))
   : k==='tauntguard'?card(board(0,0),board(1,1))
   : k.startsWith('combat')?card(board(0,0),board(1,0))
   : k==='active'?{type:'USE_ACTIVE',playerId:self,cardInstanceId:board(0,0)}
   : k==='finisher'?{type:'PLAY_TECHNIQUE',playerId:self,cardInstanceId:s.players[0].hand.find(c=>c.definitionId===TUTORIAL_CARDS.finisher.id)!.instanceId}
   : k==='cancel'?(pre?{type:'CANCEL_EFFECT_TARGET',playerId:self}:tech())
   : (pre?{type:'CONFIRM_PRECOMMIT_TARGET',playerId:self,targetId:board(1,0)}:tech());
  const r=executeAction(s,a);assert.ok(r.success,`${lessonId}/${g.key}`);s=r.state;out.push(a);
  if(a.type==='CANCEL_EFFECT_TARGET'&&pre&&!s.targetingState?.active)cancelled=true;
  if(a.type==='END_TURN'&&s.status==='IN_PROGRESS')s=executeAction(s,{type:'END_TURN',playerId:enemy}).state as GameState;
 }
 assert.ok(tutorialGoal(lessonId,s,rewardTutorialCatalog,cancelled).complete,lessonId);
 return out;
}
for(const lesson of LESSONS){
 test(`서버 보상 확인: '${lesson.title}' 완료 기록을 다시 재생해서 인정한다`,()=>{
  const actions=record(lesson.id);
  assert.equal(replayTutorial({lessonId:lesson.id,gameId:`tutorial:${lesson.id}`,actions},rewardTutorialCatalog).lessonId,lesson.id);
 });
}
test('서버 보상 확인: 끝까지 하지 않은 기록은 거절한다',()=>{
 const actions=record('basics').slice(0,2);
 assert.throws(()=>replayTutorial({lessonId:'basics',gameId:'tutorial:basics',actions},rewardTutorialCatalog));
});

for(const lesson of LESSONS)test(`서버 보상 확인: '${lesson.title}' JSON 왕복 후에도 완료 기록이 일치한다`,()=>{
 const proof={lessonId:lesson.id,gameId:`tutorial:${lesson.id}`,actions:record(lesson.id)};
 assert.deepEqual(replayTutorial(JSON.parse(JSON.stringify(proof)),rewardTutorialCatalog),proof);
});

const invalidProofs: Array<[string,(proof:{lessonId:string;gameId:string;actions:GameAction[]})=>unknown]>=[
 ['없는 실습',p=>({...p,lessonId:'missing'})],
 ['잘못된 경기 식별자',p=>({...p,gameId:'match:basics'})],
 ['너무 긴 경기 식별자',p=>({...p,gameId:'tutorial:'+ 'x'.repeat(101)})],
 ['다른 경기의 행동 목록',p=>({...p,gameId:'tutorial:different'})],
 ['빈 행동 목록',p=>({...p,actions:[]})],
 ['허용 길이를 넘는 행동 목록',p=>({...p,actions:Array.from({length:81},()=>p.actions[0])})],
 ['배열이 아닌 행동 목록',p=>({...p,actions:{}})],
 ['상대가 실행한 행동',p=>({...p,actions:p.actions.map(a=>({...a,playerId:'player-2'}))})],
 ['빈 행동 항목',p=>({...p,actions:[null,...p.actions]})],
 ['완료 뒤 반복된 마지막 행동',p=>({...p,actions:[...p.actions,p.actions.at(-1)]})],
];
for(const [name,change]of invalidProofs)test(`서버 보상 확인: ${name}는 완료로 인정하지 않는다`,()=>{
 const proof={lessonId:'basics',gameId:'tutorial:basics',actions:record('basics')};
 assert.throws(()=>replayTutorial(change(proof),rewardTutorialCatalog));
});

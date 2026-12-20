import {useEffect,useRef,useState} from 'react';
import {BattlefieldCinematic} from './battlefield-cinematic';
import {isBattlefieldSource} from './battlefield-cinematic-policy';
import './battlefield-cinematic.css';
import type {GameState} from '@/game/types/game-state';
import {battlefieldDefinition,battlefieldRevealed,battlefieldCandidates} from '@/game/engine/battlefield';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from './ui/dialog';

export function BattlefieldIndicator({state}:{state:GameState}) {
  const [open,setOpen]=useState(false);
  const [pulse,setPulse]=useState(0);
  const seen=useRef<{gameId:string;count:number}|null>(null);
  // 전장 효과(카드 뽑기·손패 강화 등)가 실제로 일어나면 버튼이 한 번 맥박친다
  useEffect(()=>{
    const prev=seen.current;seen.current={gameId:state.gameId,count:state.events.length};
    if(!prev||prev.gameId!==state.gameId||state.events.length<=prev.count)return;
    if(state.events.slice(prev.count).some(e=>e.source?.type==='CARD'&&isBattlefieldSource(e.source.cardInstanceId)))setPulse(n=>n+1);
  },[state.gameId,state.events]);
  const rule=battlefieldDefinition(state);
  const candidates=battlefieldCandidates(state);
  if(!state.battlefield)return null;
  const revealed=battlefieldRevealed(state);
  const active=state.battlefield?.activatedAtTurn!==undefined;
  const name=revealed?rule?.name??'???':'???';
  const status=active?'발동 중':revealed?'6턴 발동':'3턴 공개';
  return <>
    <BattlefieldCinematic state={state}/>
    <button key={pulse} type="button" onClick={()=>setOpen(true)} aria-label={`전장 효과: ${revealed?rule?.name??'전장':'미공개 전장'}, ${status}`} className={`ko-bf-indicator${active?' ko-bf-indicator--active':''}${pulse?' ko-bf-indicator--pulse':''}`} data-testid="battlefield-indicator">
      <small>전장</small><b>{name}</b><span role="status">{status}</span>
    </button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogTitle>전장 모드 · {revealed?rule?.name??'전장':'미공개 전장'}</DialogTitle><DialogDescription>{revealed?rule?.description:'아직 이번 경기의 전장이 공개되지 않았어요. 3턴 시작에 규칙을 확인할 수 있어요.'}</DialogDescription><p className="text-sm">전장 하나가 3턴 시작에 공개되고, 6턴 시작부터 양쪽에 적용돼요. 한 턴은 두 플레이어의 차례를 한 묶음으로 세어요.</p><p className="text-sm text-amber-200">전장 AI전은 연습 대전으로 일반전 보상과 퀘스트 진행은 지급하지 않아요.</p><details><summary className="min-h-11 cursor-pointer">전장 후보 {candidates.length}개 보기</summary><ul className="space-y-3">{candidates.map(item=><li key={item.id}><b>{item.name}</b><p className="text-sm text-neutral-400">{item.description}</p></li>)}</ul></details></DialogContent></Dialog>
  </>;
}

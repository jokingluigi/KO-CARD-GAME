import {useEffect,useRef,useState} from 'react';
import {BattlefieldCinematic} from './battlefield-cinematic';
import {isBattlefieldSource} from './battlefield-cinematic-policy';
import type {GameState} from '@/game/types/game-state';
import {battlefieldDefinition,battlefieldRevealed,BATTLEFIELDS} from '@/game/engine/battlefield';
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
  if(!rule)return null;
  const revealed=battlefieldRevealed(state);
  const active=state.battlefield?.activatedAtTurn!==undefined;
  const name=revealed?rule.name:'미공개 전장';
  const status=active?'전장 발동 중':revealed?'6턴부터 발동':'3턴에 공개';
  return <>
    <BattlefieldCinematic state={state}/>
    <button key={pulse} type="button" onClick={()=>setOpen(true)} aria-label={`전장 효과: ${name}, ${status}`} className={`h-11 min-h-11 w-20 min-w-0 shrink rounded border border-amber-700 bg-neutral-950 px-1 text-[11px] leading-[14px] text-amber-200${active?' ko-bf-indicator--active':''}${pulse?' ko-bf-indicator--pulse':''}`} data-testid="battlefield-indicator">
      <b className="block truncate">{name}</b><span className="block" role="status">{status}</span>
    </button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogTitle>전장 모드 · {name}</DialogTitle><DialogDescription>{revealed?rule.description:'아직 이번 경기의 전장이 공개되지 않았습니다. 3턴 시작에 규칙을 확인할 수 있습니다.'}</DialogDescription><p className="text-sm">전장 하나가 3턴 시작에 공개되고, 6턴 시작부터 양쪽에 적용됩니다. 한 턴은 두 플레이어의 차례를 한 묶음으로 셉니다.</p><p className="text-sm text-amber-200">AI 상대 시험 모드 · 일반전 보상과 퀘스트 진행은 지급하지 않습니다.</p><details><summary className="min-h-11 cursor-pointer">전장 후보 {BATTLEFIELDS.length}개 보기</summary><ul className="space-y-3">{BATTLEFIELDS.map(item=><li key={item.id}><b>{item.name}</b><p className="text-sm text-neutral-400">{item.description}</p></li>)}</ul></details></DialogContent></Dialog>
  </>;
}

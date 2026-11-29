import {useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react';
import {getCardDefinition,type GameState} from '@/game';
import {zoneVisualPlans,arrivalStatParts} from './battle-zone-visual-policy';
import {CardLeaveAnimation,type CardLeaveAnimationState} from './card-leave-animation';
import {prefersReducedMotion} from './presentation-config';
import './effect-readability.css';
type Refs={hand:RefObject<Map<string,HTMLDivElement>>;board:RefObject<Map<string,HTMLDivElement>>};
/** A bounded decorative channel. It never joins the action/presentation busy gate. */
export function BattleZoneVisuals({state,hand,board,introActive}:{state:GameState;introActive:boolean}&Refs){
 const host=useRef<HTMLSpanElement>(null),previous=useRef(state),positions=useRef(new Map<string,DOMRect>()),motions=useRef<Animation[]>([]),snapshotFrame=useRef(0);
 const ready=state.status==='IN_PROGRESS'&&!introActive&&!state.openingMulligan;
 const wasReady=useRef(ready),[flights,setFlights]=useState<CardLeaveAnimationState[]>([]);
 useEffect(()=>{
  const before=previous.current;previous.current=state;
  const root=host.current?.closest('.ko-game-stage'),old=positions.current;
  // 위치 측정은 레이아웃을 강제하므로(상태가 바뀔 때마다 모든 카드 측정 = 렉) 필요할 때만 한다.
  // current: 이번 상태의 위치. 떠나는 카드가 있을 때만 즉시 잰다.
  // 다음 비교용 스냅샷은 렌더가 끝난 다음 프레임에 잰다(레이아웃이 이미 계산된 시점).
  let currentCache:Map<string,DOMRect>|null=null;
  const measureAll=()=>{const m=new Map<string,DOMRect>();for(const [id,n]of [...board.current,...hand.current])m.set(id,n.getBoundingClientRect());return m;};
  const currentRect=(id:string)=>{currentCache??=measureAll();return currentCache.get(id);};
  cancelAnimationFrame(snapshotFrame.current);
  snapshotFrame.current=requestAnimationFrame(()=>{positions.current=currentCache??measureAll();});
  const reset=before.gameId!==state.gameId||before.events.length>state.events.length;
  motions.current.forEach(a=>a.cancel());motions.current=[];
  const animate=(n:Element|null|undefined,frames:Keyframe[],duration=260,delay=0)=>{if(!n||prefersReducedMotion())return;try{motions.current.push(n.animate(frames,{duration,delay,easing:'ease-out'}));}catch{}};
  const entering=ready&&!wasReady.current&&!reset;wasReady.current=ready;
  if(reset||!ready){setFlights([]);return;}
  if(entering){root?.querySelectorAll('.ko-hand-cards img,.ko-board-cards img,.ko-portrait-window img').forEach(n=>animate(n,[{opacity:.65,filter:'brightness(1.12)'},{opacity:1,filter:'brightness(1)'}],240));}
  for(const event of state.events.slice(before.events.length)){
   if(!['CARD_RETIRED','CARD_DESTROYED','CARD_VANISHED','CARD_REMOVED'].includes(event.type)||!event.playerId)continue;
   const owner=before.players.find(p=>p.id===event.playerId),slot=owner?.board.findIndex(c=>c?.instanceId===event.cardInstanceId);
   if(slot===undefined||slot<0)continue;const nextOwner=state.players.find(p=>p.id===event.playerId);if(nextOwner?.board[slot])continue;
   const side=event.playerId===state.players[0].id?'player':'opponent';
   animate(root?.querySelectorAll(`.ko-${side}-board-row .ko-board-slot`)[slot],[{boxShadow:'inset 0 0 0 2px #c9af76',filter:'brightness(1.15)'},{boxShadow:'inset 0 0 0 0px transparent',filter:'brightness(1)'}],320,280);
  }
  const next:CardLeaveAnimationState[]=[];
  for(const p of zoneVisualPlans(before,state,state.players[0].id)){
   const self=p.playerId===state.players[0].id,side=self?'player':'opponent';
   const destination=p.kind==='RETURN_DECK'?root?.querySelector(`.ko-${side}-zones [data-deck-count]`):self&&p.card?hand.current.get(p.card.instanceId):root?.querySelector(`.ko-${side}-hand`);
   if(!destination)continue;const target=destination.getBoundingClientRect();
   const source=old.get(p.sourceId??'')??currentRect(p.sourceId??'');
   const card=p.card;
   if(!card&&self)continue;
   const from=source??{left:target.left,top:target.top-24,width:Math.min(80,target.width),height:112};
   next.push({id:`${state.gameId}:${state.events.length}:${p.kind}:${p.id}`,kind:p.kind,card:card??null,concealed:!self||p.kind==='RETURN_DECK',cosmeticOwnerId:p.playerId,geometry:{left:from.left,top:from.top,width:from.width,height:from.height},destination:{left:target.left+target.width/2,top:target.top+target.height/2},targetScale:Math.min(1,target.width/Math.max(1,from.width)),delay:0});
  }
  if(next.length)setFlights(oldFlights=>[...oldFlights,...next].slice(-6));
  const oldHand=new Set(before.players[0].hand.map(c=>c.instanceId));
  for(const card of state.players[0].hand){
   const node=hand.current.get(card.instanceId);if(!node)continue;
   if(!oldHand.has(card.instanceId)){for(const part of arrivalStatParts(card))animate(node.querySelector(`[data-card-stat="${part}"]`),[{color:'#e4c779',scale:'1.2'},{scale:'1'}]);}
   if(state.events.slice(before.events.length).some(e=>e.type==='CARD_TEXT_GRANTED'&&e.cardInstanceId===card.instanceId))animate(node.querySelector('[data-card-rules]'),[{filter:'brightness(1.6)'},{filter:'brightness(1)'}]);
  }
 },[state,introActive,ready,hand,board]);
 useLayoutEffect(()=>()=>{motions.current.forEach(a=>a.cancel());cancelAnimationFrame(snapshotFrame.current);},[]);
 useLayoutEffect(()=>{const clear=()=>{setFlights([]);positions.current=new Map([...board.current,...hand.current].map(([id,node])=>[id,node.getBoundingClientRect()]));};window.addEventListener('resize',clear);return()=>window.removeEventListener('resize',clear);},[]);
 return <><span ref={host} hidden/>{flights.map(animation=><CardLeaveAnimation key={animation.id} animation={animation} onComplete={()=>setFlights(items=>items.filter(x=>x.id!==animation.id))}/>)}</>;
}

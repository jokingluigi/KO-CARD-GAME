import {spawnAbilityFlare,championPortraitAt} from './battle-moments';
import {readCombatPreferences} from "./combat-preferences";
import {useCosmeticImage} from "./cosmetic-battle";
import {CardArtwork} from "./card-artwork";
import {questPortrait} from "./quest-media";

import {getCardDefinition,type GameState} from '@/game';
import type {PresentationCue} from './presentation-feedback';
import React,{createContext,useCallback,useContext,useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {audioManager} from '@/audio/audio-manager';
import {prefersReducedMotion} from './presentation-config';
import {hasSignature} from './signature-fx';
import {cameraLevel,cinematicDuration,emptyCinematicState,finishCinematic,offerCinematic,withoutQuestCompletions,type CinematicRequest,type CinematicEvent} from './cinematic-policy';
import './cinematic-presentation.css';
import {ScreenImpactContext,useScreenImpactManager} from './screen-impact';
import {specialImpact} from './screen-impact-policy';
import { viewportHeight, viewportWidth } from "../lib/viewport-size";
import { fxRoot } from '../lib/fx-root';
const noop=(_event:CinematicRequest)=>{};
const CinematicContext=createContext<(event:CinematicRequest)=>void>(noop);
export const useCinematic=()=>useContext(CinematicContext);
export const useCinematicAvailable=()=>useContext(CinematicContext)!==noop;
export function useCinematicEvent(event:CinematicRequest|null){
 const request=useCinematic();
 useEffect(()=>{if(event)request(event);},[request,event?.id]);
}
/** Reset by match key. No callback from this provider can advance or block a battle. */
export function CinematicProvider({children,speed='NORMAL',allowQuestCompletion=true}:{children:ReactNode;speed?:'NORMAL'|'FAST';allowQuestCompletion?:boolean}){
 const [state,setState]=useState(emptyCinematicState);
 const container=useRef<HTMLDivElement>(null);
 const cameraMotions=useRef<Animation[]>([]);
 const cancelCamera=useCallback(()=>{cameraMotions.current.forEach(a=>a.cancel());cameraMotions.current=[];},[]);
 const screen=useScreenImpactManager(container,cancelCamera);
 const request=useCallback((event:CinematicRequest)=>{
  if(event.questCompletion&&!allowQuestCompletion)return;
  setState(s=>offerCinematic(s,{...event,createdAt:performance.now(),duration:cinematicDuration(event,prefersReducedMotion(),speed,s.pending.length)}));
 },[speed,allowQuestCompletion]);
 useEffect(()=>{
  if(allowQuestCompletion)return;
  if(state.active?.questCompletion && screen.impact?.id==='cinematic-special:'+state.active.id)screen.clear();
  setState(withoutQuestCompletions);
 },[allowQuestCompletion,state.active?.id,screen.clear]);
 useEffect(()=>{
  const reset=()=>setState(emptyCinematicState());
  const hidden=()=>{if(document.hidden)reset();};
  window.addEventListener('ko-combat-preferences',reset);window.addEventListener('resize',reset);document.addEventListener('visibilitychange',hidden);
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');media.addEventListener('change',reset);
  return()=>{window.removeEventListener('ko-combat-preferences',reset);window.removeEventListener('resize',reset);document.removeEventListener('visibilitychange',hidden);media.removeEventListener('change',reset);};
 },[]);
 const event=state.active?.questCompletion&&!allowQuestCompletion?null:state.active;
 useEffect(()=>{
  if(!event)return;
  const motions:Animation[]=[];
  if(!prefersReducedMotion()&&!screen.api.isActive()){
   const preferences=readCombatPreferences(),shake=screen.api.mode==='OFF'?0:screen.api.mode==='REDUCED'?.5:1,zoom=preferences.zoom;
   const level=cameraLevel(event),x=shake*Math.max(-6,Math.min(6,((event.focus?.x??viewportWidth()/2)/viewportWidth()-.5)*level*3));
   const y=shake*Math.max(-4,Math.min(4,((event.focus?.y??viewportHeight()/2)/viewportHeight()-.5)*level*2));
   const boards=Array.from(container.current?.querySelectorAll('.ko-opponent-board-row,.ko-player-board-row')??[]);
   const background=container.current?.querySelector('.ko-cinematic-background');
   // Individual transform properties leave existing impact recoil transforms intact.
   for(const [node,depth] of [...boards.map(node=>[node,1] as const),[background,.35] as const]){
    if(node instanceof HTMLElement&&typeof node.animate==='function'){
     try { motions.push(node.animate([{translate:'0px 0px',scale:'1'},{translate:`${x*depth}px ${y*depth}px`,scale:String(1+level*.003*depth*zoom),offset:.25},{translate:`${-x*.3*depth}px ${-y*.3*depth}px`,scale:String(1+level*.002*depth*zoom),offset:.55},{translate:'0px 0px',scale:'1'}],{duration:event.duration,easing:'cubic-bezier(.16,1,.3,1)'})); } catch { /* Unsupported animation APIs never stop a battle. */ }
    }
   }
  }
  cameraMotions.current=motions;
  const special=['AWAKENING','BOSS','HIDDEN_BOSS'].includes(event.kind)?window.setTimeout(()=>screen.api.request({id:'special:'+event.id,profile:specialImpact(event.kind as 'AWAKENING'|'BOSS'|'HIDDEN_BOSS'),x:viewportWidth()/2,y:viewportHeight()*.4,radial:true,nearby:true}),Math.round(event.duration*.35)):null;
  if(cameraLevel(event)>=3)audioManager.duckForPresentation(event.kind==='FINISHER'?.4:.6,Math.min(650,event.duration));
  const finish=()=>setState(s=>finishCinematic(s,event.id,performance.now()));
  const fallback=window.setTimeout(finish,event.duration+80);
  return()=>{clearTimeout(fallback);if(special!==null)clearTimeout(special);motions.forEach(m=>m.cancel());};
 },[event?.id]);
 return <ScreenImpactContext.Provider value={screen.api}><CinematicContext.Provider value={request}><div ref={container} style={{display:'contents'}}>{children}</div>
 {event&&createPortal(<CinematicScene key={event.id} event={event} />,fxRoot())}</CinematicContext.Provider></ScreenImpactContext.Provider>;
}
export function CinematicScene({event}:{event:CinematicEvent}){
 const major=!['ATTACK','SUMMON'].includes(event.kind),level=cameraLevel(event);
 const style={'--cinematic-duration':event.duration+'ms','--cinematic-x':(event.focus?.x??viewportWidth()/2)+'px','--cinematic-y':(event.focus?.y??viewportHeight()/2)+'px'} as CSSProperties;
 return <div aria-hidden="true" data-cinematic-kind={event.kind} data-camera-level={level} className={`ko-cinematic ko-cinematic--${event.kind.toLowerCase()} ${major?'ko-cinematic--major':''}`} style={style}>



 {major&&<div className="ko-cinematic__panel"><div className="ko-cinematic__emblem">KO</div>
 {event.art&&<CardArtwork src={event.art} fallbackSrc={event.artFallback} displayOverride={event.artDisplay} imagePositionY={100} alt="" className="ko-cinematic__art"/>}
 <div className="ko-cinematic__copy"><span>{event.subtitle??event.kind.replaceAll('_',' ')}</span><strong>{event.title}</strong></div></div>}


 </div>;
}

export function CinematicIntro({event}:{event:CinematicRequest}){useCinematicEvent(event);return null;}
export function CinematicCue({cue,state,spriteManaged=false}:{cue:PresentationCue;state:GameState;spriteManaged?:boolean}){
 const owner=cue.playerId ? state.players.find(p=>p.id===cue.playerId) : state.players.find(p=>p.champion?.id===cue.championId);
 const champion=owner?.champion;
 const source=state.players.flatMap(p=>[...p.board,...p.hand,...p.graveyard,...p.removedFromGame]).find(c=>c?.instanceId===cue.sourceCardInstanceId);
 const definition=source&&(state.cardPool?.find(d=>d.id===source.definitionId)??getCardDefinition(source.definitionId));
 const sourceOwner=source?state.players.find(p=>[...p.board,...p.hand,...p.graveyard,...p.removedFromGame].some(c=>c?.instanceId===source.instanceId)):undefined;
 const championArt=useCosmeticImage(owner?.id,champion?.id,'CHAMPION_SKIN',questPortrait(champion),'portrait');
 const cardArt=useCosmeticImage(sourceOwner?.id,definition?.id,'CARD_SKIN',definition?.imageUrl);
 const kind=cue.kind==='EFFECT'&&cue.championId&&!spriteManaged?'ABILITY':cue.kind==='DAMAGE'&&!cue.combat&&!cue.selfDamage&&!(spriteManaged&&cue.playerId&&!cue.cardInstanceId)&&(cue.value??0)>=10?'FINISHER':null;
 // Champion abilities get a portrait flare on the board instead of the banner panel.
 useEffect(()=>{if(kind!=='ABILITY')return;spawnAbilityFlare(championPortraitAt(cue.left,cue.top),{x:cue.left,y:cue.top});audioManager.playImpactOverlay(import.meta.env.BASE_URL+'sfx/ability-cast.wav',44,6);},[cue.id]);
 // Big effect damage no longer covers the board with a banner: the card stays visible and the hit lands on the target.
 useCinematicEvent(kind&&kind!=='ABILITY'&&kind!=='FINISHER'?{id:cue.id,kind,title:kind==='FINISHER'?definition?.name??'K.O. IMPACT':champion?.name??cue.label,subtitle:'챔피언 고유 능력',art:kind==='FINISHER'?cardArt.src:championArt.src,artFallback:kind==='FINISHER'?definition?.imageUrl:questPortrait(champion),artDisplay:kind==='FINISHER'?cardArt.display:championArt.display,focus:{x:cue.left,y:cue.top}}:null);
 return null;
}

/** The engine supplies only the intentionally revealed card's public face. */
export function CardRevealPresentation({state}:{state:GameState}) {
 const request=useContext(CinematicContext);
 const cursor=useRef(state.events.length);
 useEffect(()=>{
  const start=cursor.current;cursor.current=state.events.length;
  if(state.events.length<start)return;
  for(let index=start;index<state.events.length;index++){
   const event=state.events[index]!;const card=event.revealedCard;
   if(event.type!=='CARD_REVEALED'||!card)continue;
   // 2026-12-21: 고유 등장 연출이 있는 카드(스타킬러)는 그 연출이 곧 '공개'다 → 검은 공개 판을 따로 띄우지 않는다(움직임 줄이기 설정이면 판을 그대로 보여 줌)
   if(card.definitionId&&hasSignature(card.definitionId)&&!prefersReducedMotion())continue;
   request({id:`${state.gameId}:card-reveal:${index}`,kind:'BIG_SPELL',title:card.name,
    subtitle:`덱 맨 위 카드 공개 · 비용 ${card.cost} · 공격력 ${card.attack} · 체력 ${card.health}`,art:card.imageUrl,duration:1500});
  }
 },[state.events,state.gameId,request]);
 return null;
}

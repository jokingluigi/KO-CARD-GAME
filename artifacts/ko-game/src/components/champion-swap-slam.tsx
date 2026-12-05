import {useLayoutEffect,useRef,useState,type CSSProperties,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {audioManager} from '../audio/audio-manager';
import {prefersReducedMotion} from './presentation-config';
import {useScreenImpact} from './screen-impact';
import './champion-swap-slam.css';

export type ChampionSwap = {id:string;playerId:string;oldSrc:string|null};

/** Remembers each player's champion and reports a swap only when it changes mid-match (never on load or reconnect). */
export function useChampionSwaps(gameId:string,players:{id:string;champion?:{id:string}|null}[],portraitFor:(playerId:string)=>string|null|undefined){
  const last=useRef(new Map<string,{gameId:string;championId:string;src:string|null}>());
  const [swaps,setSwaps]=useState<Record<string,ChampionSwap>>({});
  const found:ChampionSwap[]=[];
  for(const p of players){
    const championId=p.champion?.id;if(!championId)continue;
    const prev=last.current.get(p.id),src=portraitFor(p.id)??null;
    if(prev&&prev.gameId===gameId&&prev.championId!==championId)found.push({id:`${gameId}:${p.id}:${prev.championId}>${championId}:${Date.now()}`,playerId:p.id,oldSrc:prev.src});
    last.current.set(p.id,{gameId,championId,src});
  }
  // A swap is recorded during render so the old portrait is captured before the new actor replaces it.
  const pending=useRef<ChampionSwap[]>([]);pending.current.push(...found);
  useLayoutEffect(()=>{
    if(!pending.current.length)return;
    const next=pending.current.splice(0);
    setSwaps(s=>{const copy={...s};for(const swap of next)copy[swap.playerId]=swap;return copy;});
  });
  const done=(playerId:string,id:string)=>setSwaps(s=>s[playerId]?.id===id?(({[playerId]:_,...rest})=>rest)(s):s);
  return {swaps,done};
}

const DIVE_AT=430,IMPACT_AT=600,END_AT=1250;

/**
 * Hearthstone-style hero replacement: the new champion's portrait rises above its frame,
 * dives and slams down onto the old one, with a flash, a shock ring, dust and a heavy shake.
 */
export function ChampionSwapSlam({swap,anchor,onComplete}:{swap:ChampionSwap;anchor:RefObject<HTMLDivElement|null>;onComplete:()=>void}){
  const root=useRef<HTMLDivElement>(null),complete=useRef(onComplete);complete.current=onComplete;
  const screen=useScreenImpact(),screenRef=useRef(screen);screenRef.current=screen;
  useLayoutEffect(()=>{
    const target=anchor.current,container=root.current;
    if(!target||!container){complete.current();return;}
    const windowNode=target.querySelector<HTMLElement>('.ko-portrait-window');
    const surface=windowNode&&getComputedStyle(windowNode).display!=='contents'?windowNode:target;
    const rect=surface.getBoundingClientRect();
    if(!rect.width||!rect.height){complete.current();return;}
    Object.assign(container.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
    // Lift toward the middle of the screen (never off the edge), as a hero card does before it lands.
    const vw=window.innerWidth,vh=window.innerHeight,cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    const scale=Math.max(1.25,Math.min(1.8,(vh*.48)/rect.height));
    const liftX=(vw/2-cx)*.42,liftY=Math.min((vh*.45-cy)*.42,0)-rect.height*.22;
    // Keep the enlarged portrait's top edge on screen.
    const minY=rect.height*(scale-1)*.7+12-rect.top;
    container.style.setProperty('--lift-x',Math.round(liftX)+'px');container.style.setProperty('--lift-y',Math.round(Math.max(liftY,minY))+'px');
    container.style.setProperty('--lift-s',scale.toFixed(2));
    const mask=getComputedStyle(surface).maskImage;
    const shaped=Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__shape'));
    if(mask&&mask!=='none')for(const node of shaped){node.style.maskImage=mask;node.style.webkitMaskImage=mask;node.style.maskSize='100% 100%';node.style.maskRepeat='no-repeat';}
    // The incoming portrait copies the live, already-updated image exactly (skin, fit and position).
    const image=surface.querySelector<HTMLImageElement>('.ko-champion-portrait-art img')??surface.querySelector<HTMLImageElement>('img');
    const incoming=container.querySelector<HTMLImageElement>('.ko-swap__new img');
    if(incoming&&image){
      incoming.src=image.currentSrc||image.src;
      const style=getComputedStyle(image);
      incoming.style.objectFit=style.objectFit;incoming.style.objectPosition=style.objectPosition;
      if(style.transform!=='none')incoming.style.transform=style.transform;
    }
    // The opponent's actor is drawn mirrored; the falling copy must face the same way or it flips on landing.
    const body=surface.querySelector<HTMLElement>('.ko-battle-actor__body');
    const bodyTransform=body?getComputedStyle(body).transform:'none';
    if(bodyTransform!=='none'&&new DOMMatrix(bodyTransform).a<0)container.querySelector<HTMLElement>('.ko-swap__card')?.style.setProperty('transform','scaleX(-1)');
    const previousVisibility=surface.style.visibility;
    surface.style.visibility='hidden';
    const reduced=prefersReducedMotion();
    const impactAt=reduced?120:IMPACT_AT,endAt=reduced?420:END_AT;
    container.dataset.phase=reduced?'dive':'rise';
    const timers:number[]=[];
    if(!reduced)timers.push(window.setTimeout(()=>{container.dataset.phase='dive';
      if(!document.hidden)audioManager.playImpactOverlay(import.meta.env.BASE_URL+'sfx/summon-bass-champion.wav',70,9);},DIVE_AT));
    timers.push(window.setTimeout(()=>{
      container.dataset.phase='impact';
      surface.style.visibility=previousVisibility;
      // The live portrait (which shakes with the board) takes the squash, so nothing drifts during the shake.
      if(!reduced)try{surface.animate([
        {transform:'translateY(4%) scale(1.06,.9)',filter:'brightness(2.2)'},
        {transform:'translateY(-1.5%) scale(.98,1.04)',filter:'brightness(1.3)',offset:.35},
        {transform:'none',filter:'none'},
      ],{duration:300,easing:'cubic-bezier(.2,.7,.3,1)',composite:'add'});}catch{/* optional */}
      if(!document.hidden){
        audioManager.playImpactOverlay(import.meta.env.BASE_URL+'sfx/impact-very-heavy.wav',90,9);
        const r=container.getBoundingClientRect();
        screenRef.current.request({id:'champion-swap:'+swap.id,profile:{tier:'MASSIVE',amplitude:14,duration:360,rotation:.5,aftershock:true,wave:6,bass:'champion',rarity:'CHAMPION'},x:r.left+r.width/2,y:r.top+r.height*.6,direction:{x:0,y:1},radial:true,nearby:true});
      }
    },impactAt));
    timers.push(window.setTimeout(()=>{container.dataset.phase='done';complete.current();},endAt));
    return()=>{timers.forEach(clearTimeout);surface.style.visibility=previousVisibility;};
  },[swap.id,anchor]);
  const dust=Array.from({length:10},(_,i)=><i key={i} className="ko-swap__dust" style={{'--i':i,'--dx':`${(i<5?-1:1)*(30+(i%5)*22)}%`,'--dy':`${-8-(i*13)%26}%`} as CSSProperties}/>);
  return createPortal(<div ref={root} className="ko-swap" data-testid="champion-swap-slam" aria-hidden="true">
    {swap.oldSrc&&<div className="ko-swap__old ko-swap__shape"><img src={swap.oldSrc} alt=""/></div>}
    <div className="ko-swap__shadow ko-swap__shape"/>
    <div className="ko-swap__new"><div className="ko-swap__card ko-swap__shape"><img alt=""/></div><div className="ko-swap__rim"/></div>
    <div className="ko-swap__flash ko-swap__shape"/>
    <i className="ko-swap__ring"/><i className="ko-swap__ring ko-swap__ring--late"/>
    {dust}
  </div>,document.body);
}

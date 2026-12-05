import {useLayoutEffect,useRef,useState,type CSSProperties,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {audioManager} from '../audio/audio-manager';
import {prefersReducedMotion} from './presentation-config';
import {useScreenImpact} from './screen-impact';
import {announceChampionEntrance} from './champion-entrance';
import './champion-swap-slam.css';

export type ChampionSwap = {id:string;playerId:string;oldSrc:string|null;oldName:string;newName:string};

/** Remembers each player's champion and reports a swap only when it changes mid-match (never on load or reconnect). */
export function useChampionSwaps(gameId:string,players:{id:string;champion?:{id:string;name?:string}|null}[],portraitFor:(playerId:string)=>string|null|undefined){
  const last=useRef(new Map<string,{gameId:string;championId:string;src:string|null;name:string}>());
  const [swaps,setSwaps]=useState<Record<string,ChampionSwap>>({});
  const found:ChampionSwap[]=[];
  for(const p of players){
    const championId=p.champion?.id;if(!championId)continue;
    const prev=last.current.get(p.id),src=portraitFor(p.id)??null;
    if(prev&&prev.gameId===gameId&&prev.championId!==championId)found.push({id:`${gameId}:${p.id}:${prev.championId}>${championId}:${Date.now()}`,playerId:p.id,oldSrc:prev.src,oldName:prev.name,newName:p.champion?.name??''});
    last.current.set(p.id,{gameId,championId,src,name:p.champion?.name??''});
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

/** Timeline (ms). Announcement cut-in, then fly in, hover, wind up, dive, land. */
const INTRO=1750;
const T={rise:INTRO,hover:INTRO+540,windup:INTRO+1080,dive:INTRO+1230,impact:INTRO+1380,end:INTRO+2600};
const R={rise:0,hover:0,windup:0,dive:0,impact:140,end:520};
const sfx=(name:string,volume:number)=>{if(!document.hidden)audioManager.playImpactOverlay(import.meta.env.BASE_URL+(name.includes('/')?name:'sfx/'+name),volume,9);};
const HS='vendor/hs-mixes/';

/**
 * Hearthstone-style hero replacement: the screen darkens, the new champion rises to the middle of the
 * table and hangs there, winds up and slams onto the old portrait, which shatters while the table cracks.
 */
export function ChampionSwapSlam({swap,anchor,self,onComplete}:{swap:ChampionSwap;anchor:RefObject<HTMLDivElement|null>;self:boolean;onComplete:()=>void}){
  const root=useRef<HTMLDivElement>(null),complete=useRef(onComplete);complete.current=onComplete;
  const screen=useScreenImpact(),screenRef=useRef(screen);screenRef.current=screen;
  useLayoutEffect(()=>{
    const target=anchor.current,container=root.current;
    if(!target||!container){complete.current();return;}
    const windowNode=target.querySelector<HTMLElement>('.ko-portrait-window');
    const surface=windowNode&&getComputedStyle(windowNode).display!=='contents'?windowNode:target;
    const rect=surface.getBoundingClientRect();
    if(!rect.width||!rect.height){complete.current();return;}
    const frame=container.querySelector<HTMLElement>('.ko-swap__frame')!;
    Object.assign(frame.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
    // Rise to the middle of the screen, as big as the screen allows, never off an edge.
    const vw=window.innerWidth,vh=window.innerHeight,cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    const scale=Math.max(1.4,Math.min(2.7,(vh*.5)/rect.height,(vw*.62)/rect.width));
    frame.style.setProperty('--lift-x',Math.round(vw/2-cx)+'px');frame.style.setProperty('--lift-y',Math.round(vh*.44-cy)+'px');
    frame.style.setProperty('--lift-s',scale.toFixed(2));
    // It flies in from off screen: from below for the bottom champion, from above for the top one, at a slant.
    const fromBelow=cy>vh/2,side=fromBelow?-1:1,offscreen=rect.height*scale*.75+40;
    frame.style.setProperty('--from-x',Math.round(vw/2+side*vw*.32-cx)+'px');
    frame.style.setProperty('--from-y',Math.round((fromBelow?vh+offscreen:-offscreen)-cy)+'px');
    frame.style.setProperty('--from-r',(side*-14)+'deg');
    container.style.setProperty('--hit-x',cx+'px');container.style.setProperty('--hit-y',(rect.top+rect.height*.82)+'px');
    container.style.setProperty('--hit-w',rect.width+'px');
    const mask=getComputedStyle(surface).maskImage;
    if(mask&&mask!=='none')for(const node of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__shape'))){node.style.maskImage=mask;node.style.webkitMaskImage=mask;node.style.maskSize='100% 100%';node.style.maskRepeat='no-repeat';}
    // The incoming portrait copies the live, already-updated image exactly (skin, fit, position, facing).
    const image=surface.querySelector<HTMLImageElement>('.ko-champion-portrait-art img')??surface.querySelector<HTMLImageElement>('img');
    const body=surface.querySelector<HTMLElement>('.ko-battle-actor__body');
    const bodyTransform=body?getComputedStyle(body).transform:'none';
    const mirrored=bodyTransform!=='none'&&new DOMMatrix(bodyTransform).a<0;
    const introNew=container.querySelector<HTMLImageElement>('.ko-swap-intro__new img');
    if(introNew&&image)introNew.src=image.currentSrc||image.src;
    for(const card of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__card'))){
      const img=card.querySelector('img');
      if(img&&image){
        img.src=image.currentSrc||image.src;
        const style=getComputedStyle(image);
        img.style.objectFit=style.objectFit;img.style.objectPosition=style.objectPosition;
        if(style.transform!=='none')img.style.transform=style.transform;
      }
      if(mirrored)card.style.transform='scaleX(-1)';
    }
    // The old portrait breaks into pieces of its own picture.
    if(mirrored)for(const node of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__old img,.ko-swap__shards')))node.style.transform='scaleX(-1)';
    if(swap.oldSrc)for(const shard of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__shard')))shard.style.backgroundImage=`url(${JSON.stringify(swap.oldSrc)})`;

    const previousVisibility=surface.style.visibility;
    surface.style.visibility='hidden';
    // The new name appears on the plate only when the champion lands.
    const plate=target.querySelector<HTMLElement>('.ko-portrait-name');
    const plateOpacity=plate?.style.opacity??'';
    if(plate)plate.style.opacity='0';
    const reduced=prefersReducedMotion(),t=reduced?R:T;
    const timers:number[]=[],motions:Animation[]=[];
    const at=(ms:number,fn:()=>void)=>timers.push(window.setTimeout(fn,ms));
    const phase=(name:string)=>{container.dataset.phase=name;};
    phase(reduced?'dive':'intro');
    if(!reduced){
      // Announcement: the old champion is cut down, the new one bursts in with its name.
      sfx(HS+'spell-cast.wav',70);
      at(420,()=>sfx(HS+'card-destroy.wav',80));
      at(560,()=>{sfx(HS+'legendary-slam.wav',85);sfx(HS+'summon-bass-heavy.wav',60);
        const r=container.getBoundingClientRect();
        screenRef.current.request({id:'champion-swap-intro:'+swap.id,profile:{tier:'HEAVY',amplitude:8,duration:240,rotation:.3,aftershock:false,wave:3,bass:'heavy',rarity:'LEGENDARY'},x:r.width*.7,y:r.height*.45,direction:{x:-1,y:0}});});
      at(t.rise,()=>{phase('rise');sfx(HS+'champion-riser.wav',60);});
      at(t.hover,()=>phase('hover'));
      at(t.windup,()=>phase('windup'));
      at(t.dive,()=>{phase('dive');sfx('summon-bass-champion.wav',80);});
    }
    at(t.impact,()=>{
      phase('impact');
      surface.style.visibility=previousVisibility;
      if(plate)plate.style.opacity=plateOpacity;
      announceChampionEntrance({playerId:swap.playerId});
      sfx(HS+'champion-slam.wav',100);sfx('impact-finisher.wav',85);sfx('champion-glass-shatter.wav',70);sfx('summon-bass-massive.wav',75);
      if(reduced)return;
      // Hit-stop: the landed portrait holds white-hot for a beat, then squashes and recoils.
      try{motions.push(surface.animate([
        {transform:'translateY(6%) scale(1.1,.82)',filter:'brightness(3) contrast(1.2)'},
        {transform:'translateY(6%) scale(1.1,.82)',filter:'brightness(2.4)',offset:.22},
        {transform:'translateY(-3%) scale(.95,1.07)',filter:'brightness(1.4)',offset:.5},
        {transform:'translateY(1%) scale(1.02,.98)',filter:'brightness(1.1)',offset:.75},
        {transform:'none',filter:'none'},
      ],{duration:520,easing:'cubic-bezier(.2,.7,.3,1)',composite:'add'}));}catch{/* optional */}
      // Shards of the old champion burst upward and outward; chips of the table skid sideways. Both fall.
      for(const [i,node] of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__shard')).entries()){
        const seed=(i*73)%100/100,angle=-Math.PI/2+(seed-.5)*2.8,dist=140+seed*240;
        const dx=Math.cos(angle)*dist,dy=Math.sin(angle)*dist;
        try{motions.push(node.animate([
          {transform:'translate3d(0,0,0) rotate(0deg)',opacity:1},
          {transform:`translate3d(${dx*.5}px,${dy*.55}px,0) rotate(${(i%2?1:-1)*120}deg)`,opacity:1,offset:.3},
          {transform:`translate3d(${dx}px,${dy*.2+320}px,0) rotate(${(i%2?1:-1)*(260+seed*300)}deg)`,opacity:0},
        ],{duration:1050+seed*350,easing:'cubic-bezier(.15,.55,.45,1)',fill:'both'}));}catch{node.style.opacity='0';}
      }
      for(const [i,node] of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__chip')).entries()){
        const seed=(i*41)%100/100,side=i%2?1:-1,dx=side*(90+seed*260),up=70+seed*150;
        try{motions.push(node.animate([
          {transform:'translate3d(0,0,0) rotate(0deg)',opacity:1},
          {transform:`translate3d(${dx*.5}px,${-up}px,0) rotate(${side*200}deg)`,opacity:1,offset:.4},
          {transform:`translate3d(${dx}px,${60+seed*60}px,0) rotate(${side*420}deg)`,opacity:0},
        ],{duration:850+seed*300,easing:'cubic-bezier(.2,.6,.5,1)',fill:'both'}));}catch{node.style.opacity='0';}
      }
      // The shake lands a beat after contact, which sells the weight.
      at(70,()=>{
        if(document.hidden)return;
        const r=frame.getBoundingClientRect();
        screenRef.current.request({id:'champion-swap:'+swap.id,profile:{tier:'FINISHER',amplitude:22,duration:620,rotation:.9,aftershock:true,wave:8,bass:'champion',rarity:'CHAMPION'},x:r.left+r.width/2,y:r.top+r.height*.8,direction:{x:0,y:1},radial:true,nearby:true});
      });
    });
    at(t.end,()=>{phase('done');complete.current();});
    return()=>{timers.forEach(clearTimeout);motions.forEach(m=>m.cancel());surface.style.visibility=previousVisibility;if(plate)plate.style.opacity=plateOpacity;};
  },[swap.id,swap.oldSrc,anchor]);

  const shards=Array.from({length:24},(_,i)=>{
    const c=Math.floor(i/2)%4,r=Math.floor(i/8),x=c*25,y=r*33.4;
    const points=i%2?`${x}% ${y}%,${x+25}% ${y+33.4}%,${x}% ${y+33.4}%`:`${x}% ${y}%,${x+25}% ${y}%,${x+25}% ${y+33.4}%`;
    return <i className="ko-swap__shard" key={i} style={{clipPath:`polygon(${points})`}}/>;
  });
  const chips=Array.from({length:16},(_,i)=><i key={i} className="ko-swap__chip" data-gold={i%4===0||undefined} style={{'--size':`${5+(i*7)%9}px`,'--x':`${((i*37)%100-50)*.6}px`} as CSSProperties}/>);
  const embers=Array.from({length:14},(_,i)=><i key={i} className="ko-swap__ember" style={{'--x':`${(i*29)%100}%`,'--d':`${(i*97)%900}ms`,'--s':`${.6+(i%4)*.25}`} as CSSProperties}/>);
  const dust=Array.from({length:14},(_,i)=><i key={i} className="ko-swap__dust" style={{'--i':i,'--dx':`${(i<7?-1:1)*(70+(i%7)*48)}px`,'--dy':`${-10-(i*13)%40}px`} as CSSProperties}/>);
  return createPortal(<div ref={root} className="ko-swap" data-testid="champion-swap-slam" aria-hidden="true">
    <div className="ko-swap__dim"/>
    <div className="ko-swap-intro">
      <div className="ko-swap-intro__band"><i className="ko-swap-intro__line ko-swap-intro__line--top"/><i className="ko-swap-intro__line ko-swap-intro__line--bottom"/></div>
      <div className="ko-swap-intro__label">{self?'챔피언 교체':'상대 챔피언 교체'}</div>
      <div className="ko-swap-intro__old">
        <div className="ko-swap-intro__half ko-swap-intro__half--a">{swap.oldSrc&&<img src={swap.oldSrc} alt=""/>}</div>
        <div className="ko-swap-intro__half ko-swap-intro__half--b">{swap.oldSrc&&<img src={swap.oldSrc} alt=""/>}</div>
        <i className="ko-swap-intro__slash"/>
      </div>
      <div className="ko-swap-intro__names">
        {swap.oldName&&<div className="ko-swap-intro__oldname">{swap.oldName}</div>}
        <div className="ko-swap-intro__newname">{Array.from(swap.newName).map((ch,i)=>ch===' '?<span key={i} className="ko-swap-intro__gap"/>:<span key={i} style={{animationDelay:`${700+i*45}ms`}}>{ch}</span>)}</div>
      </div>
      <div className="ko-swap-intro__new"><img alt=""/><i className="ko-swap-intro__rim"/></div>
    </div>
    <div className="ko-swap__whiteout"/>
    <svg className="ko-swap__cracks" viewBox="-100 -50 200 100" preserveAspectRatio="none"><path d="M0 0L-96 -8L-100 -20M-60 -5L-70 -30M0 0L-80 30L-98 44M-45 17L-40 48M0 0L-30 -48M0 0L-8 50M0 0L34 48M0 0L30 -46M0 0L78 -26L99 -38M52 -17L60 -48M0 0L95 10L100 26M58 6L70 34M0 0L-20 22L-28 50M0 0L20 -20"/></svg>
    <i className="ko-swap__ring"/><i className="ko-swap__ring ko-swap__ring--2"/><i className="ko-swap__ring ko-swap__ring--3"/>
    <div className="ko-swap__ground">{dust}{chips}</div>
    <div className="ko-swap__frame">
      {swap.oldSrc&&<div className="ko-swap__old ko-swap__shape"><img src={swap.oldSrc} alt=""/></div>}
      {swap.oldSrc&&<div className="ko-swap__shards">{shards}</div>}
      <div className="ko-swap__shadow ko-swap__shape"/>
      <div className="ko-swap__flight">
        <div className="ko-swap__ghost ko-swap__ghost--1"><div className="ko-swap__card ko-swap__shape"><img alt=""/></div></div>
        <div className="ko-swap__ghost ko-swap__ghost--2"><div className="ko-swap__card ko-swap__shape"><img alt=""/></div></div>
        <div className="ko-swap__new"><div className="ko-swap__card ko-swap__shape"><img alt=""/></div><div className="ko-swap__rim"/>{embers}</div>
      </div>
      <div className="ko-swap__flash ko-swap__shape"/>
    </div>
  </div>,document.body);
}

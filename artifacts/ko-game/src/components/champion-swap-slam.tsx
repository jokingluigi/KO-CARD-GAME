import {useLayoutEffect,useRef,useState,type CSSProperties,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {audioManager} from '../audio/audio-manager';
import {prefersReducedMotion} from './presentation-config';
import {useScreenImpact} from './screen-impact';
import {announceChampionEntrance} from './champion-entrance';
import './champion-swap-slam.css';
import { fxRoot } from '../lib/fx-root';
import type { ChampionSwapArt } from './champion-swap-art';

export type ChampionSwap = {id:string;gameId:string;championId:string;playerId:string;oldSrc:string|null;oldArt?:ChampionSwapArt;oldName:string;newName:string};

/** Remembers each player's champion and reports a swap only when it changes mid-match (never on load or reconnect). */
export function useChampionSwaps(gameId:string,players:{id:string;champion?:{id:string;name?:string}|null}[],portraitFor:(playerId:string)=>string|ChampionSwapArt|null|undefined){
  const last=useRef(new Map<string,{gameId:string;championId:string;src:string|null;art?:ChampionSwapArt;name:string}>());
  const [swaps,setSwaps]=useState<Record<string,ChampionSwap>>({});
  const sequence=useRef(0);
  const found:ChampionSwap[]=[];
  for(const p of players){
    const championId=p.champion?.id;if(!championId)continue;
    const prev=last.current.get(p.id),visual=portraitFor(p.id),art=typeof visual==='object'&&visual?visual:undefined,src=typeof visual==='string'?visual:art?.src??null;
    if(prev&&prev.gameId===gameId&&prev.championId!==championId)found.push({id:`${gameId}:${p.id}:${prev.championId}>${championId}:${++sequence.current}`,gameId,championId,playerId:p.id,oldSrc:prev.src,oldArt:prev.art,oldName:prev.name,newName:p.champion?.name??''});
    last.current.set(p.id,{gameId,championId,src,art,name:p.champion?.name??''});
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

/**
 * 2026-12-18 대표님 요청: 교체는 '썰어 버리기'가 아니라 '교대'.
 * 컷인: 나가는 챔피언은 고개 숙이듯 옆으로 물러나고, 들어오는 챔피언이 같은 쪽에서 들어와
 * 가운데에서 손바닥을 맞부딪치는 '교대!' 순간이 있다. 판에서는 나가는 초상이 바깥쪽 가장자리로
 * 빠지고, 같은 쪽에서 새 초상이 들어와 자리에 착 앉는다. 파편·균열·충돌 연출은 없다.
 */
const INTRO=1500;
const T={swap:INTRO,impact:INTRO+560,end:INTRO+1250};
const R={swap:0,impact:120,end:420};
const sfx=(name:string,volume:number)=>{if(!document.hidden)audioManager.playImpactOverlay(import.meta.env.BASE_URL+(name.includes('/')?name:'sfx/'+name),volume,9);};
const HS='vendor/hs-mixes/';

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
    // 교대는 화면 바깥쪽(가까운 옆 가장자리)으로 나가고, 같은 쪽에서 들어온다.
    const vw=window.innerWidth,cx=rect.left+rect.width/2,side=cx<vw/2?-1:1;
    frame.style.setProperty('--out-x',Math.round(side*rect.width*1.25)+'px');
    frame.style.setProperty('--side',String(side));
    container.style.setProperty('--hit-x',cx+'px');container.style.setProperty('--hit-y',(rect.top+rect.height*.55)+'px');
    container.style.setProperty('--hit-w',rect.width+'px');
    const mask=getComputedStyle(surface).maskImage;
    if(mask&&mask!=='none')for(const node of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__shape'))){node.style.maskImage=mask;node.style.webkitMaskImage=mask;node.style.maskSize='100% 100%';node.style.maskRepeat='no-repeat';}
    // 들어오는 초상은 이미 바뀐 실제 그림(스킨·맞춤·방향)을 그대로 쓴다.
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
        const sourceFraming=surface.querySelector<HTMLElement>('.ko-battle-actor__framing');
        if(sourceFraming){const copy=document.createElement('div');copy.className='ko-battle-actor__framing';copy.style.cssText=sourceFraming.style.cssText;img.replaceWith(copy);copy.appendChild(img);}
      }
      if(mirrored)card.style.transform='scaleX(-1)';
    }
    if(mirrored)for(const node of Array.from(container.querySelectorAll<HTMLElement>('.ko-swap__old img')))node.style.transform=(node.style.transform?node.style.transform+' ':'')+'scaleX(-1)';

    const previousVisibility=surface.style.visibility;
    surface.style.visibility='hidden';
    const plate=target.querySelector<HTMLElement>('.ko-portrait-name');
    const plateOpacity=plate?.style.opacity??'';
    if(plate)plate.style.opacity='0';
    const reduced=prefersReducedMotion(),t=reduced?R:T;
    const timers:number[]=[];
    const at=(ms:number,fn:()=>void)=>timers.push(window.setTimeout(fn,ms));
    const phase=(name:string)=>{container.dataset.phase=name;};
    phase(reduced?'swap':'intro');
    if(!reduced){
      // 컷인: 띠가 깔리고, 나가는 챔피언이 물러나며 들어오는 챔피언과 '짝' 손을 맞댄다.
      sfx(HS+'spell-cast.wav',55);
      at(520,()=>{sfx(HS+'combat-hit-1-2.wav',90);sfx(HS+'board-knock.wav',70);});
      at(t.swap,()=>{phase('swap');sfx(HS+'combat-movement.wav',60);});
      // 판에서 두 초상이 엇갈리는 순간에 한 번 더 '짝'.
      at(t.swap+240,()=>{container.dataset.tag='on';sfx(HS+'combat-hit-1-2.wav',75);});
    }
    at(t.impact,()=>{
      phase('impact');
      surface.style.visibility=previousVisibility;
      if(plate)plate.style.opacity=plateOpacity;
      announceChampionEntrance({playerId:swap.playerId});
      sfx(HS+'board-knock.wav',85);sfx('summon-bass-heavy.wav',55);
      if(reduced||document.hidden)return;
      const r=frame.getBoundingClientRect();
      screenRef.current.request({id:'champion-swap:'+swap.id,profile:{tier:'MEDIUM',amplitude:5,duration:220,rotation:.1,aftershock:false,wave:2,bass:'heavy',rarity:'CHAMPION'},x:r.left+r.width/2,y:r.top+r.height*.8,direction:{x:0,y:1}} as never);
    });
    at(t.end,()=>{phase('done');complete.current();});
    return()=>{timers.forEach(clearTimeout);surface.style.visibility=previousVisibility;if(plate)plate.style.opacity=plateOpacity;};
  },[swap.id,swap.oldSrc,anchor]);

  const dust=Array.from({length:8},(_,i)=><i key={i} className="ko-swap__dust" style={{'--i':i,'--dx':`${(i<4?-1:1)*(40+(i%4)*30)}px`,'--dy':`${-6-(i*11)%22}px`} as CSSProperties}/>);
  return createPortal(<div ref={root} className="ko-swap ko-swap--tag" data-testid="champion-swap-slam" aria-hidden="true">
    <div className="ko-swap__dim"/>
    <div className="ko-swap-intro">
      <div className="ko-swap-intro__band"><i className="ko-swap-intro__line ko-swap-intro__line--top"/><i className="ko-swap-intro__line ko-swap-intro__line--bottom"/></div>
      <div className="ko-swap-intro__label">{self?'챔피언 교대':'상대 챔피언 교대'}</div>
      <div className="ko-swap-intro__old">
        <div className="ko-swap-intro__portrait">{swap.oldSrc&&<img src={swap.oldSrc} alt=""/>}</div>
      </div>
      <div className="ko-swap-intro__tag"><i className="ko-swap-intro__tagring"/><span>교대!</span></div>
      <div className="ko-swap-intro__names">
        {swap.oldName&&<div className="ko-swap-intro__oldname">{swap.oldName}</div>}
        {/* 낱말 단위로만 줄을 바꾼다('연습 상대 나 / 토마토'처럼 낱말이 잘리지 않게). 긴 이름은 글자를 조금 줄인다. */}
        <div className="ko-swap-intro__newname" data-long={Array.from(swap.newName).length>6||undefined}>{(()=>{let n=0;return swap.newName.split(' ').map((word,w)=><span key={w} className="ko-swap-intro__word">{Array.from(word).map((ch)=><span key={n} style={{animationDelay:`${640+(n++)*40}ms`}}>{ch}</span>)}</span>);})()}</div>
      </div>
      <div className="ko-swap-intro__new"><img alt=""/><i className="ko-swap-intro__rim"/></div>
    </div>
    <i className="ko-swap__tagring"/>
    <div className="ko-swap__ground">{dust}</div>
    <div className="ko-swap__frame">
      {swap.oldSrc&&<div className="ko-swap__old ko-swap__shape"><div className="ko-battle-actor__framing" style={swap.oldArt?.framing}><img src={swap.oldSrc} alt="" style={{objectFit:swap.oldArt?.framing||swap.oldArt?.placement&&!swap.oldArt.placement.crop?'contain':'cover',...(swap.oldArt?.framing?{}:{objectPosition:`${swap.oldArt?.placement?.x??50}% ${swap.oldArt?.placement?.y??0}%`,transform:`scale(${swap.oldArt?.placement?.scale??1})`})}}/></div></div>}
      <div className="ko-swap__new"><div className="ko-swap__card ko-swap__shape"><img alt=""/></div><div className="ko-swap__rim"/></div>
    </div>
  </div>,fxRoot());
}

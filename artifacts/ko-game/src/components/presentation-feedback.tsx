import "./effect-readability.css";

import {audioManager} from '../audio/audio-manager';
import {useScreenImpact} from './screen-impact';
import {damageImpact} from './screen-impact-policy';
import {spawnHealGlow,spawnTurnBanner} from './battle-moments';
import {spawnDamageBadge,spawnImpactBurst} from './impact-burst';
import {missileTravelMs,spawnEffectMissile} from './effect-missile';
import {signatureCovered} from './signature-fx/gate';
import {impactFx} from './fx-particles';
import {noteStrike} from './strike-model';
import {effectStrikeKind,strikeEffectHit,strikeEffectLaunch} from './signature-fx/strikes';
import {prefersReducedMotion} from './presentation-config';
import {juiceForCue} from './battle-juice-cues';
import {panAt} from './battle-juice';
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { keepInside } from "../lib/viewport-size";

import type { PresentationCueDraft } from "./presentation-feedback-utils";
import { damageNumberTier } from './presentation-policy';

export type PresentationCue = PresentationCueDraft & {

  targetWidth?:number;
  left: number;
  top: number;
  sourceLeft?: number;
  sourceTop?: number;
  previousArtwork?: string;
  nextArtwork?: string;
};

const toneClass: Record<PresentationCue["kind"], string> = {
  EFFECT: "presentation-feedback--effect",
  SILENCE: "presentation-feedback--silence",
  ARMOR: "presentation-feedback--armor",
  DAMAGE: "presentation-feedback--damage",
  DODGE: "presentation-feedback--dodge",
  BLOCK: "presentation-feedback--dodge",
  HEAL: "presentation-feedback--heal",
  MAX_HEALTH:"presentation-feedback--capacity",
  PROTECTION_BREAK:"presentation-feedback--protection-break",
  BUFF: "presentation-feedback--buff",
  DEBUFF: "presentation-feedback--debuff",
  RETIRE: "presentation-feedback--retire",
  DESTROY: "presentation-feedback--destroy",
  REMOVE: "presentation-feedback--remove",
  DRAW: "presentation-feedback--draw",
  GENERATE: "presentation-feedback--generate",
  TRANSFORM: "presentation-feedback--transform",
  QUEST_PROGRESS: "presentation-feedback--quest",
  QUEST_COMPLETE: "presentation-feedback--quest-complete",
  GOLD: "presentation-feedback--gold",
  TURN: "presentation-feedback--turn",
};

export function PresentationFeedback({
  cue,
  onComplete,
  onStart,
  lethal=false,
  delay=0,
}: {
  cue: PresentationCue;
  onComplete: () => void;
  onStart?: (cue: PresentationCue) => void;
  lethal?:boolean;
  /** 3. 광역 피해 물결: 같은 순간 여러 장이 맞으면 가까운 카드부터 조금씩 늦게 */
  delay?:number;
}) {
  // 효과 데미지: 먼저 투사체가 날아가고, 닿는 순간 숫자·타격이 터진다(12-09).
  // 레전더리 고유 연출이 이미 출처→대상을 날아가 보여 줬으면 기본 투사체는 생략하고 바로 터진다
  const travel=signatureCovered((cue as {sourceCardInstanceId?:string}).sourceCardInstanceId)?0:missileTravelMs(cue,prefersReducedMotion());
  const covered=signatureCovered((cue as {sourceCardInstanceId?:string}).sourceCardInstanceId);
  const strike=cue.kind==='DAMAGE'&&!cue.combat&&!cue.selfDamage&&!covered?effectStrikeKind(cue as {sourceCardInstanceId?:string}):null;
  // 카드가 받는 데미지 숫자는 공격이든 효과든 반격이든 같은 큰 숫자로, 읽을 수 있을 만큼(약 1초) 남긴다.
  // 다음 연출은 예전처럼 cue.duration만 기다리므로 게임이 느려지지는 않는다.
  // (공격으로 맞은 카드의 숫자는 공격 연출이 이미 띄우므로 겹치지 않게 뺀다)
  const asBadge=!cue.quiet&&cue.kind==='DAMAGE'&&Boolean(cue.cardInstanceId)&&(cue.value??0)>0&&(!cue.combat||Boolean((cue as {front?:boolean}).front));
  const [ready,setReady]=useState(delay<=0&&travel<=0);
  useEffect(()=>{
    if(delay<=0&&travel<=0){setReady(true);return;}
    setReady(false);
    // 카드가 준 효과 데미지는 그 카드의 무기로 날아간다(주문·챔피언 능력은 예전 투사체)
    const launch=window.setTimeout(()=>{if(strike)strikeEffectLaunch(strike,cue,travel);else spawnEffectMissile(cue,travel);},Math.max(0,delay));
    const t=window.setTimeout(()=>setReady(true),Math.max(0,delay)+travel);
    return()=>{window.clearTimeout(launch);window.clearTimeout(t);};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[cue.id,delay,travel]);
  const spriteDamage=cue.kind==='DAMAGE'&&Boolean(cue.playerId)&&!cue.cardInstanceId;
  const screen=useScreenImpact(),screenRef=useRef(screen);screenRef.current=screen;
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onStartRef=useRef(onStart);
  const startedCueRef=useRef('');
  const tiltRef=useRef(Math.round((Math.random()*14-7)*10)/10);
  onStartRef.current=onStart;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if(!ready)return;
    completedRef.current = false;
    if(!cue.quiet&&cue.kind==='DAMAGE'&&!cue.combat&&!spriteDamage&&!cue.selfDamage)screenRef.current.request({id:'effect-impact:'+cue.id,profile:damageImpact(cue.value??0,lethal),x:cue.left,y:cue.top,radial:true});
    // 효과 데미지로 쓰러지는 카드도 맞은 것에 어울리게 부서지도록 적어 둔다(주문 = 불)
    if(cue.kind==='DAMAGE'&&!cue.combat&&cue.cardInstanceId&&(cue.value??0)>0)noteStrike(cue.cardInstanceId,strike??'fire',cue.left-(cue.sourceLeft??cue.left),cue.top-(cue.sourceTop??cue.top+1),cue.value??0);
    // Effect damage gets the same hit burst as combat, scaled by damage (finisher-class at 10+).
    // 투사체가 날아온 효과 데미지는 입자 엔진이 터짐을 그린다. 출처가 없는 효과 데미지만 기존 폭발을 쓴다.
    if(!cue.quiet&&cue.kind==='DAMAGE'&&!cue.combat&&!cue.selfDamage&&(travel<=0||strike)&&(cue.value??0)>0&&!document.hidden){spawnImpactBurst({plain:covered||Boolean(strike),x:cue.left,y:cue.top,dx:0,dy:1,damage:cue.value??0,finisher:(cue.value??0)>=10,crackAt:(cue.value??0)>=6?{x:cue.left,y:cue.top}:undefined});if(strike)strikeEffectHit(strike,cue);else if(!covered)impactFx('DAMAGE',cue.left,cue.top,Math.min(2.4,0.8+(cue.value??0)*0.12));}
    if(startedCueRef.current!==cue.id){startedCueRef.current=cue.id;
      if(asBadge)spawnDamageBadge({x:cue.left,y:cue.top,damage:cue.value??0,finisher:lethal,reduced:prefersReducedMotion(),glide:(cue as {glide?:{dx:number;dy:number}}).glide});
      const sound:Partial<Record<PresentationCue['kind'],string>>={ARMOR:'../hs-mixes/armor.wav',BLOCK:'../hs-mixes/armor.wav',DESTROY:'../hs-mixes/card-destroy.wav',RETIRE:'../hs-mixes/card-retire.wav',HEAL:'../hs-mixes/heal.wav',BUFF:'../hs-mixes/heal.wav',DRAW:'../hs-mixes/card-draw.wav',TURN:'../hs-mixes/turn-start.wav',GOLD:'rpg/handle_coins.ogg'};
      const volume:Partial<Record<PresentationCue['kind'],number>>={TURN:46,DESTROY:56,RETIRE:55,DRAW:34,HEAL:40,BUFF:32};
      if(!cue.quiet&&sound[cue.kind])audioManager.playImpactOverlay(import.meta.env.BASE_URL+'vendor/kenney/'+sound[cue.kind],volume[cue.kind]??40,cue.kind==='TURN'||cue.kind==='DESTROY'?6:4,{pan:cue.kind==='TURN'?undefined:panAt(cue.left)});
      // 효과 데미지가 닿는 순간 불꽃 폭발음(기존 타격음 위에 겹침, 데미지가 클수록 크게)
      if(!cue.quiet&&cue.kind==='DAMAGE'&&!cue.combat&&!cue.selfDamage&&(!strike||strike==='fire'||strike==='crimson'||strike==='cannon'||strike==='firework')&&(cue.value??0)>0)audioManager.playImpactOverlay(import.meta.env.BASE_URL+'vendor/fx-sfx/fire-impact.mp3',Math.min(62,34+(cue.value??0)*3),4,{pan:panAt(cue.left)});
      if(!cue.quiet)try{juiceForCue(cue,lethal);}catch{/* visual only */}
      if(!cue.quiet&&cue.kind==='HEAL')spawnHealGlow({x:cue.left,y:cue.top,size:Math.max(80,Math.min(160,cue.targetWidth??110))});
      if(!cue.quiet&&cue.kind==='TURN')spawnTurnBanner(cue.label==='YOUR TURN',cue.label==='YOUR TURN'?'내 턴':'상대 턴');
      if(!cue.quiet)onStartRef.current?.(cue);
    }
    const timeoutId = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    }, cue.duration);
    return () => window.clearTimeout(timeoutId);
  }, [cue.duration, cue.id, ready]);

  const style = {
    "--presentation-left": `${cue.left}px`,
    "--presentation-top": `${cue.top}px`,
    "--presentation-duration": `${cue.duration}ms`,
    "--presentation-source-x": `${(cue.sourceLeft ?? cue.left) - cue.left}px`,
    "--presentation-source-y": `${(cue.sourceTop ?? cue.top) - cue.top}px`,
    // 4차 10: 데미지 숫자 기울기를 매번 조금씩 다르게 (-7°~7°, 같은 숫자 안에서는 고정)
    "--dn-tilt": `${tiltRef.current}deg`,
    // 반격 데미지: 앞으로 나와 있는 공격 카드보다 위에 보이게
    ...((cue as {front?:boolean}).front?{zIndex:246}:{}),
    ...(asBadge?{visibility:'hidden'}:{}),
  } as CSSProperties;

  // 맨 왼쪽·오른쪽 칸 카드의 글자가 화면 밖으로 잘리지 않게, 뜨기 직전에 안쪽으로 밀어 넣는다
  const boxRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const box=boxRef.current;if(!ready||asBadge||!box)return;
    const left=keepInside(cue.left,box.offsetWidth);
    if(Math.abs(left-cue.left)>.5)box.style.left=`${left}px`;
  },[asBadge,cue.id,cue.left,ready]);

  if(!ready)return null;
  return (
    <>

    <div
      ref={boxRef}
      aria-hidden="true"
      className={`presentation-feedback ${toneClass[cue.kind]}`}
      data-impact={cue.kind==='DAMAGE' ? damageNumberTier(cue.value??0) : undefined}
      style={style}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget) return;
        if (completedRef.current) return;
        completedRef.current = true;
        onCompleteRef.current();
      }}
    >

      {!cue.quiet && cue.kind === "TRANSFORM" && cue.previousArtwork && cue.nextArtwork &&
        <span className="presentation-feedback__morph" aria-hidden="true">
          <img src={cue.previousArtwork} alt="" className="presentation-feedback__morph-before" />
          <img src={cue.nextArtwork} alt="" className="presentation-feedback__morph-after" />
        </span>}

      <span className="presentation-feedback__label">{cue.label}</span>
      {cue.kind === "QUEST_PROGRESS" && cue.value ? <small>+{cue.value}</small> : null}
    </div>
    </>
  );
}

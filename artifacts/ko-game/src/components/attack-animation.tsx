import { noteVoiceMoment } from '../audio/voice-moments';
import {createPortal} from 'react-dom';
import { hitHaptic } from "@/lib/haptics";
import {combatContact} from './combat-contact';
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {useScreenImpact} from './screen-impact';
import {damageImpact,impactRank} from './screen-impact-policy';
import { CardRenderer } from "./card-renderer";
import { messengerKind } from "./keyword-fx";
import { getCardDefinition } from "@/game";
import { getActiveCardKeywords } from "../game/cards/granted-text";
import { getCardRuntimeRulesText } from "../lib/card-display-state";
import type { AttackAnimationState } from "./attack-animation-utils";
import { readCombatPreferences } from './combat-preferences';
import { combatTimeline, attackFrames, targetReactionFrames, targetWeight, smearFrames } from './battle-vfx-model';
import { artRecoil } from './hit-feel-4';
import { noteStrike, strikeFlight, strikeFrames, strikeKindOf, strikeMotionOf } from './strike-model';
import { strikeHit, strikeLaunch, strikeSound } from './signature-fx/strikes';

import { audioManager } from '../audio/audio-manager';
import { prefersReducedMotion } from "./presentation-config";
import { spawnDamageBadge, spawnImpactBurst } from './impact-burst';
import { spawnPortraitCracks } from './battle-moments';
import { hitForce, kickBoard } from './card-physics';
import { attackJuice } from './battle-juice-cues';
import { impactBurstProfile, shudderFrames } from './impact-burst-model';
import { attackSpotlight, counterRecoil, preImpactVacuum, soundLead } from './hit-feel';
import { fxRoot } from '../lib/fx-root';

export function AttackAnimation({
  animation,
  onImpact,
  onImpactSound,
  slowMotion = false,
  onComplete,
  hapticsEnabled = false,
}: {
  animation: AttackAnimationState;
  onImpact: () => void;
  /** 1. 소리 지연 보정: 맞는 소리만 기기 지연만큼 먼저 튼다 (화면·체력 반영은 그대로 맞는 순간). */
  onImpactSound?: () => void;
  /** Lethal blow: the whole strike plays in slow motion with a longer hit-stop. */
  slowMotion?: boolean;
  onComplete: () => void;
  hapticsEnabled?: boolean;
}) {

  const screen=useScreenImpact(),screenRef=useRef(screen);screenRef.current=screen;
  const impactedRef = useRef(false);
  const completedRef = useRef(false);
  const onImpactRef = useRef(onImpact);
  const onCompleteRef = useRef(onComplete);
  const attackerRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<HTMLDivElement>(null);
  const [released,setReleased] = useState(false);
  const hapticsRef=useRef(hapticsEnabled);
  hapticsRef.current=hapticsEnabled;
  const [impacted,setImpacted] = useState(false);
  onImpactRef.current = onImpact;
  onCompleteRef.current = onComplete;
  const onImpactSoundRef = useRef(onImpactSound);
  onImpactSoundRef.current = onImpactSound;
  const definition = getCardDefinition(animation.attacker.definitionId);
  const geometryRef=useRef({id:animation.soundKey,value:animation.geometry});
  if(geometryRef.current.id!==animation.soundKey)geometryRef.current={id:animation.soundKey,value:animation.geometry};
  const { source, target } = geometryRef.current.value;
  const reduced = prefersReducedMotion();
  // 타격감 4차 9: 쓰러뜨리는 한 방은 멈춤을 0.06초 더 (화면 연출 시간만 늘어나고 결과와는 무관)
  const kills = animation.targetKind==='CARD' && Boolean(animation.target) && animation.damage>0 && animation.damage>=(animation.target?.currentHealth??Infinity);
  const plainTimeline = combatTimeline(animation.currentAttack,animation.damage,animation.finishingBlow,reduced);
  const baseTimeline = kills && !reduced && !animation.finishingBlow ? {duration:plainTimeline.duration+60,impact:plainTimeline.impact,release:plainTimeline.release+60} : plainTimeline;
  const slow = slowMotion && !reduced;
  const timeline = slow
    ? { duration: Math.round(baseTimeline.duration*2.4 + 260), impact: Math.round(baseTimeline.impact*2.4), release: Math.round(baseTimeline.impact*2.4 + (baseTimeline.release-baseTimeline.impact)*2 + 260) }
    : baseTimeline;
  const {duration,impact:impactDelay} = timeline;
  const {dx,dy,x:contactX,y:contactY} = combatContact(source,target);
  // 무기별 타격(2026-12-29): 카드 그림이 든 무기에 맞춘 동작·타격 모양
  const kind = strikeKindOf(definition), motionKind = strikeMotionOf(kind);
  const style = {
    "--attack-source-x": `${source.left}px`,
    "--attack-source-y": `${source.top}px`,
    "--attack-source-width": `${source.width}px`,
    "--attack-source-height": `${source.height}px`,
    "--attack-contact-x": `${contactX}px`,
    "--attack-contact-y": `${contactY}px`,
    "--attack-dx": `${dx}px`,
    "--attack-dy": `${dy}px`,
    "--attack-duration": `${duration}ms`,
    "--attack-impact-delay": `${impactDelay}ms`,
    "--attack-target-x": `${target.left}px`,
    "--attack-target-y": `${target.top}px`,
    "--attack-target-width": `${target.width}px`,
    "--attack-target-height": `${target.height}px`,
    "--attack-travel-angle": `${Math.atan2(dy,dx)*180/Math.PI}deg`,
    "--attack-travel-length": `${Math.hypot(dx,dy)}px`,
  } as CSSProperties;

  useEffect(() => {
    // 쓰러지는 카드의 대사 목소리는 맞는 순간에 나온다(맞기도 전에 비명이 나오지 않게)
    noteVoiceMoment(animation.attacker.instanceId,impactDelay);
    if(animation.targetKind==='CARD')noteVoiceMoment(animation.target?.instanceId,impactDelay);

    impactedRef.current = false;
    completedRef.current = false;
    setImpacted(false);
    setReleased(false);
    let releasedOnce=false;
    let hush:Animation|undefined;
    // Card being hit flashes white for the hit-stop, then cools back down.
    let whiteNode:HTMLElement|null|undefined;
    let whiteout:Animation|undefined;
    let shudder:Animation|undefined;
    let healthPop:Animation|undefined;
    if (animation.finishingBlow) audioManager.duckForPresentation(.4, 500);
    let soundPlayed=false,vacuumed=false,inhaled=false,launched=false;
    const strikeAt={contact:{x:contactX,y:contactY},target,source,damage:animation.damage,finisher:Boolean(animation.finishingBlow),silent:true};
    const flight=strikeFlight(kind)*(slow?2.4:1);
    // 3차 5. 공격력 6 이상: 예비 동작 동안 주변이 어두워지고 공격자·대상에만 빛
    const closeSpot=animation.currentAttack>=6&&!document.hidden
      ? attackSpotlight(
          {x:source.left+source.width/2,y:source.top+source.height/2,r:Math.max(source.width,source.height)*.62},
          {x:target.left+target.width/2,y:target.top+target.height/2,r:Math.max(target.width,target.height)*.62},
          Math.max(120,impactDelay*.7))
      : ()=>{};
    const lead=reduced?0:soundLead();
    const playImpactSound=()=>{if(soundPlayed)return;soundPlayed=true;try{onImpactSoundRef.current?.();}catch{/* 소리 */}strikeSound(kind,target.left+target.width/2,animation.damage,Boolean(animation.finishingBlow));};
    const impact = () => {
      if (impactedRef.current) return;
      impactedRef.current = true;
      playImpactSound();
      closeSpot();
      setImpacted(true);
      if(animation.finishingBlow&&!reduced)try{hush=document.querySelector(".ko-cinematic-background")?.animate([{filter:"brightness(.6)"},{filter:"brightness(1)"}],{duration:220,easing:"ease-out"});}catch{}

      if(phaseRef.current)phaseRef.current.dataset.attackPhase='HITSTOP';
      // Slam layers outlive this portal (dust settles, badge holds) so they are spawned on <body>.
      if(!document.hidden&&animation.damage>0){
        spawnImpactBurst({x:contactX,y:contactY,dx,dy,plain:true,damage:animation.damage,finisher:Boolean(animation.finishingBlow),reduced,crackAt:{x:target.left+target.width/2,y:target.top+target.height/2}});
        // 2026-12-29: 누가 때려도 같던 주황 불덩이 → 무기별 타격(칼자국·주먹·총알·불…)
        strikeHit(kind,strikeAt);
        if(animation.targetKind==='CARD')noteStrike(animation.target?.instanceId,kind,dx,dy,animation.damage);
        if((animation.counterDamage??0)>0){
          const back=animation.target?strikeKindOf(getCardDefinition(animation.target.definitionId)):'fist';
          noteStrike(animation.attacker.instanceId,back,-dx,-dy,animation.counterDamage??0);
          // 되받아친 카드의 무기 소리: 내 '퍽' 바로 뒤에 조금 작게
          window.setTimeout(()=>strikeSound(back,source.left+source.width/2,Math.max(1,Math.min(4,(animation.counterDamage??0)*.5))),95);
        }
        // The struck card's own number sits under this portal's copy of it; show the badge on top.
        if(animation.targetKind==='CHAMPION'&&!championNode?.querySelector('.ko-sprite-visual'))spawnPortraitCracks(whiteNode??null,animation.damage);
        if(animation.targetKind==='CARD')spawnDamageBadge({x:target.left+target.width/2,y:target.top+target.height/2,damage:animation.damage,finisher:Boolean(animation.finishingBlow),reduced});
        // 타격감 4차: 맞은 카드의 그림만 액자 안에서 출렁
        artRecoil(championNode?.querySelector<HTMLElement>('.ko-portrait-window')??targetRef.current,dx,dy,animation.damage);
      }
      const burst=impactBurstProfile(animation.damage,Boolean(animation.finishingBlow),{flash:readCombatPreferences().flash,reduced});
      if(burst&&whiteNode)try{
        const hold=Math.max(40,timeline.release-timeline.impact),total=hold+200;
        whiteout=whiteNode.animate([
          {offset:0,filter:`brightness(${burst.whiteout}) saturate(.2) contrast(1.2)`},
          {offset:hold/total,filter:`brightness(${burst.whiteout}) saturate(.2) contrast(1.2)`},
          {offset:(hold+60)/total,filter:'brightness(1.5) saturate(.7) contrast(1.05)'},
          {offset:1,filter:'brightness(1) saturate(1) contrast(1)'},
        ],{duration:total,easing:'ease-out'});
        // Fighting-game hit-stop: the struck card shudders in place while time is frozen.
        // Uses the separate `translate` property so it stacks on the existing recoil transform.
        // Like a health gem taking a hit: the struck card's health number bulges and flashes.
        const health=whiteNode.querySelector<HTMLElement>('[data-card-stat="health"]');
        // 데미지 색은 주황(빨간 피 색 금지 규칙)
        if(health)healthPop=health.animate([{scale:'1',color:'#fff'},{offset:.12,scale:'1.75',color:'#fff',filter:'drop-shadow(0 0 6px #ff7a1a)'},{offset:.35,scale:'1.25',color:'#ff9a3c'},{scale:'1',filter:'none'}],{duration:hold+520,easing:'ease-out'});
        if(burst.shake>0)shudder=whiteNode.animate(shudderFrames(burst.shake,Math.max(4,Math.round(hold/16))).map(translate=>({translate,easing:'steps(1,end)'})),{duration:hold+40});
      }catch{}
      if(hapticsRef.current && animation.damage>0) {
        hitHaptic(animation.damage, Boolean(animation.finishingBlow));
      }
      // Base hit playback clears old overlays; start the new bass layer afterwards.
      onImpactRef.current();
      if(!document.hidden)try{attackJuice(animation,{x:contactX,y:contactY},target);}catch{/* visual only */}
      if (!document.hidden) {
        const profile=damageImpact(animation.damage,Boolean(animation.finishingBlow));
        screenRef.current.request({id:'attack-impact:'+animation.soundKey,profile:{...profile,duration:Math.min(profile.duration,duration-impactDelay-16)},x:contactX,y:contactY,direction:{x:dx,y:dy},nearby:impactRank(profile)>=4});
      }
    };
    const release = () => {
      if(releasedOnce)return; releasedOnce=true; setReleased(true);
      if(phaseRef.current)phaseRef.current.dataset.attackPhase='REACTION';
      // 13. 반격받으면 공격한 카드도 뒤로 튕겨 나간다
      if((animation.counterDamage??0)>0&&animation.targetKind==='CARD')counterRecoil(attackerRef.current,dx,dy,animation.counterDamage??0);

    };
    const complete = () => {
      if (completedRef.current) return;
      impact();
      releasedOnce=true;
      completedRef.current = true;
      // The real struck card reappears from under the attack copy slightly tipped, then settles.
      if(animation.targetKind==='CARD'&&animation.damage>0)kickBoard(target.left+target.width/2,target.top+target.height/2,dx,dy,hitForce(animation.damage,Boolean(animation.finishingBlow)),'only');
      onCompleteRef.current();
    };
    const animate=(node:HTMLElement|null,frames:Keyframe[])=>{try{return node?.animate?.(frames,{duration,fill:'both',easing:'linear'});}catch{return undefined;}};
    const element=attackerRef.current;
    const motion=animate(element,reduced?attackFrames(dx,dy,timeline,true,animation.currentAttack):strikeFrames(motionKind,dx,dy,timeline,animation.currentAttack));
    // Shadow grows while the card lifts toward the camera, then snaps tight on contact.
    let lift:Animation|undefined;
    if(!reduced)try{
      const top=Math.max(timeline.impact*.45,timeline.impact-110)/duration,hit=timeline.impact/duration;
      lift=element?.animate([
        {offset:0,filter:'drop-shadow(0 4px 4px rgba(0,0,0,.35))'},
        {offset:top,filter:'drop-shadow(0 30px 22px rgba(0,0,0,.6))'},
        {offset:hit,filter:'drop-shadow(0 6px 5px rgba(0,0,0,.55))'},
        {offset:1,filter:'drop-shadow(0 4px 4px rgba(0,0,0,.35))'},
      ],{duration,fill:'both'});
    }catch{}
    // A champion hit moves the actual portrait, not an empty circular proxy.
    // 맞은 챔피언은 소유자 ID로 바로 찾는다(위치를 재서 비교하면 공격마다 레이아웃이 강제 계산됨).
    // 표시가 없는 예전 화면에서만 위치 비교로 찾는다.
    const ownedChampion=animation.targetKind==='CHAMPION'&&animation.targetPlayerId
      ? document.querySelector<HTMLElement>(`[data-champion-owner="${CSS.escape(animation.targetPlayerId)}"]`)
      : null;
    const championNode=animation.targetKind!=='CHAMPION' ? undefined : ownedChampion ?? Array.from(document.querySelectorAll<HTMLElement>('.ko-player-champion,.ko-opponent-champion')).find(node=>{
          const r=node.getBoundingClientRect();
          return Math.abs(r.left+r.width/2-(target.left+target.width/2))<r.width/2 && Math.abs(r.top+r.height/2-(target.top+target.height/2))<r.height/2;
        });
    // 4차 8·10: 체력이 큰 선수는 덜 밀리고, 기울기는 매번 조금씩 다르게
    const targetMotion=championNode?.querySelector(".ko-sprite-visual")?undefined:animate(championNode??targetRef.current,targetReactionFrames(dx,dy,animation.damage,timeline,reduced,targetWeight(animation.targetKind,animation.target?.currentHealth),.7+Math.random()*.6));
    // 4차 8(새 목록): 공격 카드가 가장 빠른 순간 길쭉 → 부딪히며 납작
    let smear:Animation|undefined;
    if(!reduced&&motionKind!=='shoot'&&motionKind!=='cast')try{smear=element?.animate(smearFrames(dx,dy,timeline,animation.currentAttack),{duration,fill:'both',easing:'linear'});}catch{}
    // Committed attack only: a short visual focus during existing anticipation,
    // without moving hit areas or adding any timing to the battle.
    const focusNode=championNode?.querySelector<HTMLElement>('.ko-portrait-window')??targetRef.current;
    whiteNode=focusNode;
    let focus:Animation|undefined;
    if(!reduced)try{focus=focusNode?.animate([{filter:'brightness(1)',outline:'1px solid transparent'},{filter:'brightness(1.14)',outline:'2px solid #cbb476'},{filter:'brightness(1)',outline:'1px solid transparent'}],{duration:Math.min(160,impactDelay),easing:'ease-out'});}catch{}
    const origin=performance.now();
    let frame=0;
    let movementPlayed=false;
    const tick=(now:number)=>{
      // Read the same animation clock used by the moving card, including hit stop.
      const time=Number(motion?.currentTime ?? now-origin);
      // The swing whoosh peaks just before contact (it rises over ~200ms), not during the lift.
      if(!movementPlayed && time>=Math.max(60,impactDelay-200) && time<impactDelay && !reduced && !document.hidden) {
        movementPlayed=true;
        audioManager.playImpactOverlay(import.meta.env.BASE_URL+"sfx/combat-movement.wav", 40, 4, {pan:Math.max(-.6,Math.min(.6,(contactX/Math.max(1,window.innerWidth)-.5)*1.2))});
      }
      // 4차 15. 공격력 6 이상: 맞기 직전 '숨 들이마시는' 바람 소리가 차오른다
      if(!inhaled&&animation.currentAttack>=6&&!reduced&&!document.hidden&&time>=impactDelay-360&&time<impactDelay-60){inhaled=true;try{audioManager.inhale(Math.max(150,impactDelay-time),62,Math.max(-.6,Math.min(.6,(contactX/Math.max(1,window.innerWidth)-.5)*1.2)));}catch{/* 소리 */}}
      // 2. 큰 타격 직전 음악이 확 줄었다가(진공) 맞는 순간 돌아온다
      if(!vacuumed&&!animation.finishingBlow&&time>=impactDelay-120&&time<impactDelay){vacuumed=true;preImpactVacuum(animation.damage);}
      // 1. 휴대폰 소리 지연만큼 '퍽' 소리를 먼저
      if(lead>0&&time>=impactDelay-lead)playImpactSound();
      // 쏘거나 던지는 무기: 맞기 직전에 날아가는 것을 띄운다(맞는 시각은 그대로)
      if(!launched&&flight>0&&!reduced&&!document.hidden&&animation.damage>0&&time>=impactDelay-flight&&time<impactDelay-20){launched=true;try{strikeLaunch(kind,strikeAt,impactDelay-time);}catch{/* 연출 */}}
      if(time>=impactDelay) impact();
      // 같은 값을 매 프레임 다시 쓰면 스타일 재계산이 반복되므로 바뀔 때만 쓴다.
      else if(phaseRef.current){const phase=time<100?'ANTICIPATION':'ACCELERATION';if(phaseRef.current.dataset.attackPhase!==phase)phaseRef.current.dataset.attackPhase=phase;}
      if(time>=timeline.release)release();
      if(time>=duration*.84&&phaseRef.current&&phaseRef.current.dataset.attackPhase!=='RECOVERY')phaseRef.current.dataset.attackPhase='RECOVERY';
      if(!completedRef.current) frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    if(motion) motion.onfinish=complete;
    const completeTimer = window.setTimeout(complete,duration+120);
    const hidden=()=>{if(document.hidden) complete();};
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('resize',complete);
    window.addEventListener('ko-combat-preferences',complete);
    return () => {
      closeSpot();
      cancelAnimationFrame(frame);
      if(motion){motion.onfinish=null;motion.cancel();}
      targetMotion?.cancel();smear?.cancel();hush?.cancel();focus?.cancel();whiteout?.cancel();shudder?.cancel();lift?.cancel();healthPop?.cancel();
      document.removeEventListener('visibilitychange',hidden);
      window.removeEventListener('resize',complete);
      window.removeEventListener('ko-combat-preferences',complete);
      window.clearTimeout(completeTimer);
    };
  }, [animation.soundKey,duration,impactDelay,timeline.release,dx,dy,contactX,contactY,reduced]);

  const impactClass = `attack-animation--${animation.damage>=10?'very_heavy':animation.damage>=6?'heavy':animation.damage>=3?'normal':'light'}`;
  const rarity = definition?.rarity ?? "NORMAL";

  return createPortal(
    <div
      aria-hidden="true"
      ref={phaseRef} data-attack-phase="ANTICIPATION" data-hitstop-ms={timeline.release-timeline.impact}
      className={`ko-field-proxy attack-animation attack-animation--cinematic ${impacted?'attack-animation--impacted':''} ${impactClass} attack-animation--rarity-${rarity.toLowerCase()} ${animation.target && animation.damage >= animation.target.currentHealth + 3 ? 'attack-animation--overkill' : ''} ${animation.finishingBlow ? "attack-animation--finisher" : ""}`}
      style={style}
    >
      {animation.finishingBlow && released && <div className="attack-animation__finisher"><div className="attack-animation__finisher-slash" /></div>}

      <div className="attack-animation__target" ref={targetRef}>
        {animation.targetKind === "CARD" && animation.target ? (
          <CardRenderer
            cardId={animation.target.definitionId}
            cosmeticOwnerId={(!animation.target.isToken || animation.target.isChampionToken) ? animation.targetPlayerId : undefined}
            name={getCardDefinition(animation.target.definitionId)?.name ?? "대상"}
            cardType={animation.target.cardType}
            cost={animation.target.currentCost}
            attack={animation.target.currentAttack}
            health={animation.target.currentHealth}
            rulesText={getCardRuntimeRulesText(animation.target, getCardDefinition(animation.target.definitionId)?.rulesText ?? "")}
            imageUrl={getCardDefinition(animation.target.definitionId)?.imageUrl}
            rarity={getCardDefinition(animation.target.definitionId)?.rarity}
            size="board"
            imageDisplaySettings={getCardDefinition(animation.target.definitionId)}
            runtimeKeywords={getActiveCardKeywords(animation.target)}
            isSilenced={animation.target.isSilenced}
            isStunned={animation.target.isStunned}
            isAbilityDisabled={animation.target.isAbilityDisabled}
            keywordConfig={{ ...getCardDefinition(animation.target.definitionId)?.effectConfig, armor: animation.target.grantedText?.armor ?? animation.target.armor }}
            dodgeCharges={animation.target.dodgeCharges ?? (animation.target.dodgeAvailable ? 1 : 0)}
            countdownTurns={animation.target.grantedText?.countdownTurns ?? animation.target.countdownTurns}
            countdownRemaining={animation.target.countdownRemaining}
            countdownResolved={animation.target.countdownResolved}
            isChampionToken={animation.target.isChampionToken}
            isToken={animation.target.isToken}
            isSilenceImmune={animation.target.isSilenceImmune}
            messenger={messengerKind(animation.target)}
            className="h-full w-full"
          />
        ) : (
          <div className="attack-animation__champion-impact" />
        )}
      </div>
      <div className="attack-animation__attacker" ref={attackerRef}>

        <CardRenderer
          cardId={animation.attacker.definitionId}
          cosmeticOwnerId={(!animation.attacker.isToken || animation.attacker.isChampionToken) ? animation.attackerPlayerId : undefined}
          name={definition?.name ?? "공격 카드"}
          cardType={animation.attacker.cardType}
          cost={animation.attacker.currentCost}
          attack={animation.attacker.currentAttack}
          health={animation.attacker.currentHealth}
          rulesText={getCardRuntimeRulesText(animation.attacker, definition?.rulesText ?? "")}
          imageUrl={definition?.imageUrl}
          rarity={definition?.rarity}
          size="board"
          imageDisplaySettings={definition}
          runtimeKeywords={getActiveCardKeywords(animation.attacker)}
          isSilenced={animation.attacker.isSilenced}
          isStunned={animation.attacker.isStunned}
          isAbilityDisabled={animation.attacker.isAbilityDisabled}
          keywordConfig={{ ...getCardDefinition(animation.attacker.definitionId)?.effectConfig, armor: animation.attacker.grantedText?.armor ?? animation.attacker.armor }}
          dodgeCharges={animation.attacker.dodgeCharges ?? (animation.attacker.dodgeAvailable ? 1 : 0)}
          countdownTurns={animation.attacker.grantedText?.countdownTurns ?? animation.attacker.countdownTurns}
          countdownRemaining={animation.attacker.countdownRemaining}
          countdownResolved={animation.attacker.countdownResolved}
          isChampionToken={animation.attacker.isChampionToken}
          isToken={animation.attacker.isToken}
          isSilenceImmune={animation.attacker.isSilenceImmune}
          messenger={messengerKind(animation.attacker)}
          className="h-full w-full"
        />
      </div>
      {impacted && animation.target && animation.damage>Math.max(0,animation.target.currentHealth) && <span className="ko-overkill-note" style={{left:contactX,top:contactY-40}}>초과 데미지 포함</span>}
      {released && (animation.counterDamage??0)>0 && <span className="ko-counter-contact" style={{left:contactX,top:contactY+24}}>반격</span>}

    </div>, fxRoot()
  );
}

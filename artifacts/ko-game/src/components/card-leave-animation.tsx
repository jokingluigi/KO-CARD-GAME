import {BattleCosmeticsContext,CosmeticBack} from "./cosmetic-battle";
import { useEffect, useRef, useContext } from "react";
import type { CSSProperties } from "react";

import { getCardDefinition, type CardInstance } from "@/game";
import { CardRenderer } from "./card-renderer";
import { getActiveCardKeywords } from "../game/cards/granted-text";
import { getCardRuntimeRulesText } from "../lib/card-display-state";
import { PRESENTATION_CONFIG, prefersReducedMotion } from "./presentation-config";
import { breakCard } from "./card-break";
import { breakStyleOf, strikeOn } from "./strike-model";


export type CardLeaveKind = "RETIRE" | "DESTROY" | "REMOVE" | "FUSION" | "VANISH" | "RETURN_HAND" | "RETURN_DECK" | "GENERATE";

export type CardLeaveAnimationState = {
  id: string;
  cosmeticOwnerId?:string;
  card: CardInstance|null;
  kind: CardLeaveKind;
  geometry: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  effectTriggered?: boolean;
  destination?: { left: number; top: number };
  delay: number;
  concealed?:boolean;
  targetScale?:number;
};

function durationFor(kind: CardLeaveKind) {
  const reducedMotion = prefersReducedMotion();
  if (reducedMotion) return 140;
  if (["RETURN_HAND","RETURN_DECK","GENERATE"].includes(kind))return 360;
  if (kind === "FUSION") return 400;
  if (kind === "VANISH") return 220;
  return kind === "DESTROY"
    ? PRESENTATION_CONFIG.destroyMs
    : kind === "REMOVE"
      ? PRESENTATION_CONFIG.removeMs
      : PRESENTATION_CONFIG.retireMs;
}

export function CardLeaveAnimation({
  animation,
  onComplete,
  held = false,
}: {
  animation: CardLeaveAnimationState;
  onComplete: () => void;
  /** 이 카드에 대한 피해 숫자 등 앞선 연출이 아직 차례를 기다리면, 부서지지 않고 제자리에 멈춰 있는다 */
  held?: boolean;
}) {
  const completedRef = useRef(false);
  // 2026-12-09: 한 번 쓰러지기 시작한 카드는 다시 '대기(held)'로 돌아가지 않는다.
  // 예전엔 쓰러지는 도중에 다른 연출(토큰 등장·다음 효과)이 끼면 held가 다시 켜져, 카드가 멀쩡한 모습으로
  // 다시 나타났다가 또 리타이어하는 것처럼 보였다.
  const startedRef = useRef(false);
  const effectiveHeld = held && !startedRef.current;
  const nodeRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const card=animation.card,loadouts=useContext(BattleCosmeticsContext);
  const definition = card ? getCardDefinition(card.definitionId) : undefined;
  const duration = durationFor(animation.kind);
  const transfer=["RETURN_HAND","RETURN_DECK","GENERATE"].includes(animation.kind);
  const style = {
    "--leave-left": `${animation.geometry.left}px`,
    "--leave-top": `${animation.geometry.top}px`,
    "--leave-width": `${animation.geometry.width}px`,
    "--leave-height": `${animation.geometry.height}px`,
    "--leave-delay": `${animation.delay}ms`,
    "--leave-dx": `${animation.destination ? animation.destination.left-animation.geometry.left-animation.geometry.width/2 : 0}px`,
    "--leave-dy": `${animation.destination ? animation.destination.top-animation.geometry.top-animation.geometry.height/2 : 22}px`,
    "--leave-target-scale":String(animation.targetScale??.25),
    "--leave-duration": `${duration}ms`,
  } as CSSProperties;

  useEffect(() => {
    if (effectiveHeld) return;
    startedRef.current = true;
    completedRef.current = false;
    // Destroyed cards shatter into pieces of their own face; retired cards crumble into dust.
    const g=animation.geometry;
    const struck=animation.kind==='RETIRE'?strikeOn(card?.instanceId):null;
    const moment=(animation.kind==='DESTROY'||animation.kind==='RETIRE')&&!animation.concealed?window.setTimeout(()=>{
      // 2026-12-29: 리타이어는 맞은 무기에 따라(칼=두 동강, 불=타서 재, 주먹=장외), 파괴는 언제나 산산조각.
      // 예전엔 납작하게 눌리며 사라졌고, 큰 데미지면 빈 테두리만 날아가고 진짜 카드는 제자리에 남았다.
      const hit=struck,look=hit?breakStyleOf(hit.kind):null;
      const node=nodeRef.current;
      if(node&&breakCard({source:node.firstElementChild,box:g,style:animation.kind==='DESTROY'?'shatter':look?.style??'dissolve',tone:animation.kind==='DESTROY'?'gold':look?.tone??'ember',dx:hit?.dx,dy:hit?.dy,damage:hit?.damage}))node.style.visibility='hidden';
    },animation.delay+(animation.kind==='DESTROY'?70:struck?Math.max(0,250-(Date.now()-struck.at)):0)):null;
    const timeoutId = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    }, animation.delay + duration + 80);
    return () => {window.clearTimeout(timeoutId);if(moment!==null)window.clearTimeout(moment);};
  }, [animation.delay, animation.id, duration, effectiveHeld]);

  return (
    <>

    <div
      ref={nodeRef}
      aria-hidden="true"
      className={`card-leave-animation card-leave-animation--${animation.kind.toLowerCase()}${effectiveHeld ? " card-leave-animation--held" : ""}`}
      style={style}
      onAnimationEnd={(event) => {
        if (event.target !== event.currentTarget || effectiveHeld) return;
        if (completedRef.current) return;
        completedRef.current = true;
        onCompleteRef.current();
      }}
    >
      {animation.concealed || !card ? <div className="ko-zone-concealed-back"><CosmeticBack loadout={loadouts[animation.cosmeticOwnerId??""]}/></div> : <CardRenderer cardId={card.definitionId} cosmeticOwnerId={animation.cosmeticOwnerId}
        name={definition?.name ?? "카드"}
        cardType={card.cardType === "TECHNIQUE" ? "TECHNIQUE" : "WRESTLER"}
        cost={card.currentCost}
        attack={card.currentAttack}
        health={card.currentHealth}
        rulesText={getCardRuntimeRulesText(card, definition?.rulesText ?? "")}
        imageUrl={definition?.imageUrl}
        rarity={definition?.rarity}
        size="board"
        imageDisplaySettings={definition}
        runtimeKeywords={getActiveCardKeywords(card)}
        isSilenced={card.isSilenced}
        isStunned={card.isStunned}
        isAbilityDisabled={card.isAbilityDisabled}
        className={`h-full w-full ${animation.effectTriggered ? "presentation-leave-effect" : ""}`}
      />}
    </div>
    </>
  );
}

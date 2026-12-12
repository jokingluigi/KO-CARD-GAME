import { combatImpactProfile } from './combat-impact-profile';

/** Presentation time only; these values never control a combat result. */
export function combatTimeline(
  attack: number,
  damage: number,
  finisher = false,
  reduced = false,
) {
  if (reduced) return { duration: 140, impact: 70, release: 70 };
  const p = combatImpactProfile(attack, damage, finisher);
  return {duration:p.duration,impact:p.contact,release:p.contact+p.hitstop};
}

export function attackFrames(
  dx: number,
  dy: number,
  timeline: ReturnType<typeof combatTimeline>,
  reduced = false,
  attack = 3,
): Keyframe[] {
  if (reduced)
    return [
      { opacity: 0, transform: "scale(.98)" },
      { opacity: 1, transform: "scale(1)" },
      { opacity: 0, transform: "scale(1)" },
    ];
  const weight=Math.min(1.5,.65+Math.max(0,attack)*.07);
  const tilt = Math.max(-8, Math.min(8, dx / 70 || (dy<0?-2:2))) * Math.min(1.2,weight);
  const distance = Math.hypot(dx, dy) || 1;
  const pullback = Math.min(24, distance * .06 * weight);
  const pose = (x: number, y: number, scale: number, angle = 0) =>
    `translate3d(${x}px,${y}px,0) scale(${scale}) rotate(${angle}deg)`;
  // Lift toward the camera, hang, then slam: the card rises and grows, decelerating into
  // the top of the lift, and only the last ~110ms is the accelerating strike.
  const liftEnd = Math.max(timeline.impact * .45, timeline.impact - 110);
  return [
    { offset: 0, opacity: 0, transform: pose(0, 0, 1) },
    { offset: 0.04, opacity: 1, transform: pose(0, 0, 1.03), easing: "cubic-bezier(.15,.85,.3,1)" },
    {
      offset: liftEnd / timeline.duration,
      transform: pose(-dx / distance * pullback, -dy / distance * pullback - 8, 1.1+.03*weight, -tilt),
      easing: "cubic-bezier(.75,0,1,.6)",
    },
    {
      offset: timeline.impact / timeline.duration,
      transform: pose(dx, dy, 1.06, tilt * 0.3),
      easing: "linear",
    },
    {
      offset: timeline.release / timeline.duration,
      transform: pose(dx, dy, 1.06, tilt * 0.3),
      easing: "cubic-bezier(.16,1,.3,1)",
    },
    {offset:(timeline.release+(timeline.duration-timeline.release)*.18)/timeline.duration,transform:pose(dx*.84,dy*.84,1.035,-tilt*.22),easing:"cubic-bezier(.12,.65,.25,1)"},
    {offset:(timeline.release+(timeline.duration-timeline.release)*.78)/timeline.duration,transform:pose(-dx*.018,-dy*.018,1.005,-tilt*.08),easing:"ease-out"},
    {offset:(timeline.release+(timeline.duration-timeline.release)*.93)/timeline.duration,transform:pose(dx*.003,dy*.003,1)},
    { offset: 1, opacity: 1, transform: pose(0, 0, 1) },
  ];
}

/** Target compression shares the attack clock: contact and hold precede directional recoil. */
/**
 * weight: 맞는 쪽의 '무게'(1 = 보통). 체력이 큰 선수는 덜 밀리고(0.7), 작은 선수는 더 밀린다(1.3).
 * jitter: 매번 똑같아 보이지 않게 기울기만 조금씩 다르게(0.7~1.3). 기본값 1이면 예전과 똑같다.
 */
export function targetReactionFrames(dx:number,dy:number,damage:number,timeline:ReturnType<typeof combatTimeline>,reduced=false,weight=1,jitter=1):Keyframe[] {
 const w=Math.max(.6,Math.min(1.4,Number.isFinite(weight)?weight:1)),j=Math.max(.5,Math.min(1.5,Number.isFinite(jitter)?jitter:1));
 const length=Math.hypot(dx,dy)||1, amount=reduced?0:(damage<=0?2:damage>=10?40:damage>=6?28:damage>=3?14:4)*w;
 const x=dx/length*amount,y=dy/length*amount,tilt=reduced?0:Math.sign(dx||1)*Math.min(5,amount/4)*j;
 const pose=(travel:number,scale:number,angle=0)=>({transform:`translate3d(${x*travel}px,${y*travel}px,0) scale(${scale}) rotate(${angle}deg)`});
 const contact=timeline.impact/timeline.duration,release=timeline.release/timeline.duration;
 return [{offset:0,...pose(0,1)},{offset:Math.max(0,contact-.01),...pose(0,1)},
 {offset:contact,...pose(0,reduced?1:.94)},{offset:release,...pose(0,reduced?1:.94)},
 {offset:release+(1-release)*.25,...pose(1,.98,tilt)},{offset:release+(1-release)*.6,...pose(-.15,1.01,-tilt*.2)},{offset:1,...pose(0,1)}];
}

/** 맞는 쪽 무게: 현재 체력이 클수록 묵직하게(덜 밀림). 챔피언은 늘 묵직하다. */
export function targetWeight(kind:'CARD'|'CHAMPION',health:number|undefined){
 if(kind==='CHAMPION')return .75;
 const h=Math.max(0,Number.isFinite(health)?Number(health):3);
 return Math.max(.7,Math.min(1.3,1.36-h*.08));
}

/**
 * 만화의 '스미어': 공격 카드가 가장 빠른 순간 진행 방향으로 길쭉해졌다가, 부딪히는 순간 납작해진다.
 * transform(이동)과 따로 겹치도록 개별 scale 속성만 쓴다. 세로로 날아가면 세로로, 가로면 가로로 늘인다.
 */
export function smearFrames(dx:number,dy:number,timeline:ReturnType<typeof combatTimeline>,attack=3):Keyframe[]{
 const vertical=Math.abs(dy)>=Math.abs(dx),k=Math.min(1.35,.8+Math.max(0,attack)*.06);
 const along=(a:number,c:number)=>vertical?`${c.toFixed(3)} ${a.toFixed(3)}`:`${a.toFixed(3)} ${c.toFixed(3)}`;
 const d=timeline.duration||1,hit=timeline.impact/d,liftEnd=Math.max(timeline.impact*.45,timeline.impact-110)/d;
 const fast=liftEnd+(hit-liftEnd)*.7,release=Math.min(.98,timeline.release/d);
 return [
  {offset:0,scale:'1 1'},{offset:liftEnd,scale:'1 1'},
  {offset:fast,scale:along(1+.14*k,1-.07*k)},
  {offset:hit,scale:along(1-.1*k,1+.06*k)},
  {offset:Math.min(.99,Math.max(hit+.001,release)),scale:along(1-.05*k,1+.03*k)},
  {offset:Math.min(1,release+(1-release)*.3),scale:along(1.02,.99)},
  {offset:1,scale:'1 1'},
 ];
}

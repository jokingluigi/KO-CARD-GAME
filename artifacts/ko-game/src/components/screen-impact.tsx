import {createContext,useCallback,useContext,useEffect,useRef,useState,type RefObject} from 'react';
import {boardHop,boardHopFrames,effectiveImpact,combatCameraFrames,impactFrames,impactRank,parseShakeMode,SHAKE_STORAGE_KEY,type ScreenImpact,type ShakeMode} from './screen-impact-policy';
import {readCombatPreferences,impactMultiplier} from './combat-preferences';
import {prefersReducedMotion} from './presentation-config';
import { viewportHeight, viewportWidth } from "../lib/viewport-size";
type ImpactApi={request:(impact:ScreenImpact)=>boolean;mode:ShakeMode;setMode:(mode:ShakeMode)=>void;isActive:()=>boolean};
const fallback:ImpactApi={request:()=>false,mode:'FULL',setMode:()=>{},isActive:()=>false};
export const ScreenImpactContext=createContext<ImpactApi>(fallback);
export const useScreenImpact=()=>useContext(ScreenImpactContext);
const readMode=()=>{try{return parseShakeMode(window.localStorage.getItem(SHAKE_STORAGE_KEY));}catch{return 'FULL' as const;}};
/** A single owner for global shake, nearby recoil and impact overlay. Never awaits gameplay. */
export function useScreenImpactManager(container:RefObject<HTMLDivElement|null>,cancelCamera:()=>void){
 const [mode,setPreference]=useState<ShakeMode>(readMode),modeRef=useRef(mode);
 const [impact,setImpact]=useState<ScreenImpact|null>(null);
 const current=useRef<{event:ScreenImpact;until:number;duration:number}|null>(null),motions=useRef<Animation[]>([]);
 // Board hops outlive the camera shake, so they are tracked apart from it.
 const hops=useRef<Animation[]>([]);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null),seen=useRef<string[]>([]);
 const clear=useCallback((update=true)=>{
  motions.current.forEach(a=>a.cancel());motions.current=[];current.current=null;
  if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}
  const stage=container.current?.querySelector<HTMLElement>('.ko-game-stage');
  if(stage){delete stage.dataset.screenImpactTier;delete stage.dataset.screenImpactAmplitude;delete stage.dataset.screenImpactStarted;}
  if(update)setImpact(null);
 },[container]);
 const setMode=useCallback((value:ShakeMode)=>{
  modeRef.current=value;setPreference(value);clear();cancelCamera();
  try{window.localStorage.setItem(SHAKE_STORAGE_KEY,value);}catch{/* Optional preference storage. */}
 },[clear,cancelCamera]);
 const request=useCallback((event:ScreenImpact)=>{
  if(event.profile.tier==='NONE'||document.hidden||seen.current.includes(event.id))return false;
  seen.current=[...seen.current,event.id].slice(-96);
  const active=current.current;
  // 타격감 4차 7: 흔들리는 중에 또 맞으면 버리지 않고 '쌓는다'(GDC Eiserloh의 충격 누적 방식을 단순화).
  // 남아 있는 흔들림(시간이 지날수록 줄어듦)과 새 충격을 에너지처럼 합치되, 큰 쪽의 1.6배·화면 한도를 넘지 않는다.
  const now=performance.now();
  if(active&&now<active.until){
   const strongerActive=impactRank(active.event.profile)>impactRank(event.profile)||(impactRank(active.event.profile)===impactRank(event.profile)&&active.event.profile.amplitude>event.profile.amplitude);
   const remain=Math.max(0,Math.min(1,(active.until-now)/Math.max(1,active.duration)));
   const carried=active.event.profile.amplitude*remain,fresh=event.profile.amplitude;
   const merged=Math.min(42,Math.hypot(carried,fresh),Math.max(carried,fresh)*1.6);
   if(strongerActive){
    if(merged<=active.event.profile.amplitude*1.05)return false;
    event={...active.event,id:event.id,x:event.x,y:event.y,direction:event.direction??active.event.direction,nearby:false,profile:{...active.event.profile,amplitude:merged}};
   }else if(merged>fresh)event={...event,profile:{...event.profile,amplitude:merged}};
  }
  clear();
  const reduced=prefersReducedMotion(),multiplier=impactMultiplier(readCombatPreferences().intensity),profile=effectiveImpact({...event.profile,amplitude:event.profile.amplitude*multiplier,wave:event.profile.wave*multiplier},{width:viewportWidth(),height:viewportHeight()},modeRef.current,reduced);
  current.current={event,until:performance.now()+profile.duration,duration:profile.duration};
  const stage=container.current?.querySelector<HTMLElement>('.ko-game-stage'),background=container.current?.querySelector<HTMLElement>('.ko-cinematic-background');
  const animate=(node:HTMLElement|null|undefined,frames:Keyframe[],duration:number)=>{
   if(!node?.animate)return;try{motions.current.push(node.animate(frames,{duration,easing:'linear'}));}catch{/* Always fall back to the finite overlay. */}
  };
  if(stage){stage.dataset.screenImpactTier=profile.tier;stage.dataset.screenImpactAmplitude=String(profile.amplitude);stage.dataset.screenImpactStarted=String(performance.now());}
  const zoom=reduced?0:readCombatPreferences().zoom;
  if(profile.amplitude>0||zoom>0){
   cancelCamera();
   const cameraNodes=[stage,...Array.from(document.querySelectorAll<HTMLElement>('.attack-animation,.ko-contact-camera'))].filter((node):node is HTMLElement=>Boolean(node));
   for(const node of cameraNodes){
    const rect=node.getBoundingClientRect();
    const frames=combatCameraFrames(profile,event.direction,modeRef.current==='REDUCED',zoom).map(frame=>({...frame,transformOrigin:`${event.x-rect.left}px ${event.y-rect.top}px`}));
    animate(node,frames,profile.duration);
   }
   animate(background,impactFrames({...profile,amplitude:profile.amplitude*.3,rotation:profile.rotation*.25},event.direction,event.radial),profile.duration);
   if(event.nearby&&profile.amplitude>0){
    // Heavy landings make every other card on the board hop and drop back, rolling outward.
    const cards=container.current?.querySelectorAll<HTMLElement>('.ko-board-slot-wrapper [data-rarity]')??[];
    const scale=modeRef.current==='REDUCED'?.5:1;
    hops.current.forEach(a=>a.cancel());hops.current=[];
    for(const card of Array.from(cards).slice(0,14)){
     const rect=card.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2,distance=Math.hypot(cx-event.x,cy-event.y);
     if(!rect.width||distance<Math.max(rect.width,rect.height)*.5)continue;
     const hop=boardHop(event.profile,distance);
     if(hop.height<=0)continue;
     try{hops.current.push(card.animate(boardHopFrames(hop.height*scale,cx<event.x?-1:1),{duration:520,delay:hop.delay,fill:'backwards'}));}catch{/* Visual only. */}
    }
   }
  }
  setImpact({...event,profile});
  timer.current=setTimeout(()=>clear(),profile.duration+40);
  return true;
 },[clear,container,cancelCamera]);
 useEffect(()=>{
  const reset=()=>clear(),hidden=()=>{if(document.hidden)clear();};
  const stored=(e:StorageEvent)=>{if(e.key===SHAKE_STORAGE_KEY){modeRef.current=parseShakeMode(e.newValue);setPreference(modeRef.current);clear();}};
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  window.addEventListener('ko-combat-preferences',reset);window.addEventListener('resize',reset);window.addEventListener('storage',stored);document.addEventListener('visibilitychange',hidden);media.addEventListener('change',reset);
  return()=>{clear(false);hops.current.forEach(a=>a.cancel());hops.current=[];window.removeEventListener('ko-combat-preferences',reset);window.removeEventListener('resize',reset);window.removeEventListener('storage',stored);document.removeEventListener('visibilitychange',hidden);media.removeEventListener('change',reset);};
 },[clear]);
 const isActive=useCallback(()=>Boolean(current.current&&performance.now()<current.current.until),[]);
 return {api:{request,mode,setMode,isActive},impact,clear};
}
export function ScreenShakeSetting(){
 const {mode,setMode}=useScreenImpact();
 return <label className="flex min-h-10 items-center justify-between gap-3 text-xs font-bold text-neutral-300"><span>화면 흔들림</span><select aria-label="화면 흔들림" className="rounded border border-neutral-700 bg-neutral-900 px-2 py-2 text-white" value={mode} onChange={e=>setMode(parseShakeMode(e.target.value))}><option value="FULL">강하게</option><option value="REDUCED">약하게</option><option value="OFF">끄기</option></select></label>;
}

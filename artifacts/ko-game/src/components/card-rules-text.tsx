import {rulesReferencePieces} from '../lib/rules-reference-pieces';
import {RULES_GLOSSARY,RULES_TERM_ALIASES,rulesGlossaryHelp,numericKeywordHelp} from '../lib/rules-glossary';
import { correctRulesSpelling } from '@/lib/korean-copy-display';
import {upgradeDisplayText} from "@workspace/effect-registry";
import {useTagLabels,displayTagReferences} from '@/lib/tag-labels';
import { cardSilenceProtection } from '../lib/card-protection-display';
import { SilenceImmunityNotice } from './silence-immunity-notice';
import {RecoverableArtwork} from "./recoverable-artwork";
import { memo, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { getCardDefinitions } from '../game/cards/test-cards';
import { fetchPublicCardTagCatalog } from '../game/cards/published-cards';
import { KEYWORD_DESCRIPTIONS, KEYWORD_LABELS } from './alt-inspector-utils';
import type { CardDefinition } from '../game/cards/types';
import {cardReferenceNameKey} from '@workspace/game-engine/rules';
import { positionSegments } from '../lib/position-keyword';

const escapeRe=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
/** Other spellings card texts use for a keyword. */
const KEYWORD_ALIASES:Record<string,string>={'연격':'MULTI_STRIKE','공격 불가':'CANNOT_ATTACK','카운트 다운':'COUNTDOWN'};
// 2026-12-03 렉 줄이기: 카드 설명을 그릴 때마다(카드 한 장마다, 다시 그릴 때마다) 모든 카드 이름으로
// 거대한 검색 규칙(정규식)을 새로 만들고 있었다. 카드 목록이 같으면 한 번 만든 것을 함께 쓴다.
// 결과(어떤 단어에 밑줄이 생기는지)는 예전과 똑같다.
type CardNameIndex={cards:CardDefinition[];names:string[];byName:Map<string,CardDefinition>;bySpelling:Map<string,CardDefinition|null>};
let sharedIndex:CardNameIndex|null=null;
const patternCache=new Map<string,RegExp|null>();
function cardNameIndex(cards:CardDefinition[],labels:[string,string][]):CardNameIndex{
 const old=sharedIndex;
 if(old&&old.cards.length===cards.length&&cards.every((card,i)=>old.cards[i]===card))return old;
 const byName=new Map<string,CardDefinition>([...cards].reverse().map(card=>[card.name,card]));
 const bySpelling=new Map<string,CardDefinition|null>();
 for(const card of cards){const key=cardReferenceNameKey(card.name);bySpelling.set(key,bySpelling.has(key)?null:card);}
 // Spellings the card texts actually use for the same card: spaces dropped ("밀크메이드"), "각성 리온" for "리온(각성)".
 for(const card of [...cards].reverse()){
  const tight=card.name.replace(/\s+/g,'');
  if(tight!==card.name&&tight.length>1&&!byName.has(tight))byName.set(tight,card);
  const awake=card.name.match(/^(.+)\(각성\)$/);
  if(awake&&!byName.has(`각성 ${awake[1]}`))byName.set(`각성 ${awake[1]}`,card);
 }
 const names=[...new Set([...[...byName.keys()].filter(n=>n.length>1),...labels.map(([,label])=>label),...Object.keys(KEYWORD_ALIASES),...Object.keys(RULES_GLOSSARY),...Object.keys(RULES_TERM_ALIASES)])].sort((a,b)=>b.length-a.length);
 patternCache.clear();
 return sharedIndex={cards,names,byName,bySpelling};
}
function termPattern(matcher:CardNameIndex,localTerms:string[],tagNames:string[]):RegExp|null{
 const key=localTerms.join('\u0001')+'\u0002'+tagNames.join('\u0001');
 if(patternCache.has(key))return patternCache.get(key)!;
 const sources=[...new Set([...localTerms,...matcher.names,...tagNames])].sort((a,b)=>b.length-a.length).map(escapeRe);
 const pattern=sources.length?new RegExp(`(${sources.join('|')})`,'g'):null;
 if(patternCache.size>=200)patternCache.delete(patternCache.keys().next().value!);
 patternCache.set(key,pattern);
 return pattern;
}
/** Uses real catalog entries, never invented cards, for references in effect text. */
function CardRulesTextView({text,interactive=true,sourceDefinitionId}:{text:string;interactive?:boolean;sourceDefinitionId?:string}) {
 const tagLabels=useTagLabels();
 text=displayTagReferences(upgradeDisplayText(correctRulesSpelling(text)),tagLabels);
 const [detail,setDetail]=useState<{title:string;text:string;card?:CardDefinition;tag?:string;tagCards?:CardDefinition[]}|null>(null);
 const [publicCards,setPublicCards]=useState<CardDefinition[]>([]);
 useEffect(()=>{
  if(!interactive)return;
  let disposed=false;
  // Collection/deck details can open before any match has registered a runtime catalog.
  // Reuse the published tag-browser loader and its shared request/cache; never mutate battle data.
  const load=()=>{void fetchPublicCardTagCatalog(true).then(cards=>{if(!disposed)setPublicCards(cards);}).catch(()=>{ /* Runtime references and keyword help stay available offline. */ });};
  const visible=()=>{if(!document.hidden)load();};
  load();window.addEventListener("online",load);window.addEventListener("focus",load);document.addEventListener("visibilitychange",visible);
  return()=>{disposed=true;window.removeEventListener("online",load);window.removeEventListener("focus",load);document.removeEventListener("visibilitychange",visible);};
 },[interactive]);
 const hold=useRef<ReturnType<typeof setTimeout>|null>(null);
 const holdOrigin=useRef({x:0,y:0});
 const trigger=useRef<HTMLElement|null>(null);
 const clear=()=>{if(hold.current!==null)clearTimeout(hold.current);hold.current=null;};
 useEffect(()=>{window.addEventListener("ko-card-gesture-start",clear);window.addEventListener("blur",clear);return()=>{clear();window.removeEventListener("ko-card-gesture-start",clear);window.removeEventListener("blur",clear);};},[]);
 useEffect(()=>{if(!interactive){clear();setDetail(null);}},[interactive]);
 // 포지션: (L)/(R) 쪽 글을 표시해 두면, 카드가 필드에 있을 때 바깥 틀의 data-position-side 로 안 쓰이는 쪽을 흐리게 한다(CSS).
 if(!interactive)return <>{positionSegments(text).map((s,i)=>s.branch?<span key={i} data-position-branch={s.branch}>{s.text}</span>:s.text)}</>;
 const cards=[...new Map([...getCardDefinitions(),...publicCards].map(card=>[card.id,card])).values()];
 const labels=Object.entries(KEYWORD_LABELS).filter(([key])=>KEYWORD_DESCRIPTIONS[key]);
 const matcher=cardNameIndex(cards,labels);
 const sourceId=sourceDefinitionId??cards.find(card=>card.rulesText===text)?.id;
 // Terms this text defines itself ("어둠의 기사:...") and tag references ('마피아' 태그).
 const localDefs=new Map<string,string>();
 for(const line of text.split('\n')){const m=line.match(/^\s*([^:：\n]{2,14})\s*[:：]\s*(.+)$/);if(m&&!/^(등장|퇴장|턴 종료|턴 시작|콤보|업그레이드|조건|공격 시|반격|유언|각성)$/.test(m[1]!.trim())&&new RegExp(`['‘“"]${escapeRe(m[1]!.trim())}['’”"]`).test(text))localDefs.set(m[1]!.trim(),m[2]!.trim());}
 const tagNames=[...new Set([...Object.values(tagLabels),...Object.keys(tagLabels)])].filter(t=>t.length>1);
 const pattern=termPattern(matcher,[...localDefs.keys()],tagNames);
 let segmentStart=0;
 const pieces=positionSegments(text).flatMap(segment=>{const base=segmentStart;segmentStart+=segment.text.length;return rulesReferencePieces(segment.text,pattern).map(piece=>({...piece,at:piece.at<0?piece.at:piece.at+base,branch:segment.branch}));});
 const inBranch=(piece:{branch?:'L'|'R'},index:number,node:React.ReactNode)=>piece.branch?<span key={index} data-position-branch={piece.branch}>{node}</span>:node;
 const tagCards=(tag:string)=>{const keys=new Set([tag,...Object.entries(tagLabels).filter(([,l])=>l===tag).map(([k])=>k)]);return cards.filter(c=>!c.isToken&&(c.tags??[]).some(t=>keys.has(t)));};
 return <>{pieces.map((piece,index)=>inBranch(piece,index,(()=>{
  const part=piece.text;
  if(piece.at<0)return <span key={index}>{part}</span>;
  const before=text.slice(Math.max(0,piece.at-1),piece.at),after=text.slice(piece.at+part.length,piece.at+part.length+6);
  const isTagRef=tagNames.includes(part)&&(/^['’"”]?\s*태그/.test(after)||(!matcher.byName.has(part)&&/['‘“"]/.test(before)&&/^['’"”]/.test(after)));
  const isDefLine=localDefs.has(part)&&!/['‘“"]/.test(before);
  if(isDefLine)return <span key={index}>{part}</span>;
  const card=isTagRef?undefined:matcher.byName.get(part)??matcher.bySpelling.get(cardReferenceNameKey(part))??undefined;
  const keywordTerm=part.match(/^(.+?)\s*\(\d+\)$/u)?.[1]??part;
  const keyword=labels.find(([,label])=>label===keywordTerm)??(KEYWORD_ALIASES[keywordTerm]?labels.find(([key])=>key===KEYWORD_ALIASES[keywordTerm]):undefined);
  const glossary=rulesGlossaryHelp(part,sourceId);
  const def=localDefs.get(part)??glossary?.text;
  if(!isTagRef&&!card&&!keyword&&!def)return <span key={index}>{part}</span>;
  const open=()=>setDetail(isTagRef?{title:`'${part}' 태그`,text:'',tag:part,tagCards:tagCards(part)}:def&&!card?{title:localDefs.has(part)?part:glossary?.title??part,text:def}:card?{title:card.name,text:card.rulesText,card}:{title:keyword![1],text:numericKeywordHelp(keyword![0],part,text.slice(piece.at+part.length))??KEYWORD_DESCRIPTIONS[keyword![0]]!});
  return <span key={index} role="button" tabIndex={0} className="pointer-events-auto cursor-help text-amber-200 underline decoration-dotted" aria-label={`${part} 정보 보기`}
   onPointerDown={e=>{trigger.current=e.currentTarget;clear();holdOrigin.current={x:e.clientX,y:e.clientY};if(e.pointerType==='touch')hold.current=setTimeout(open,500);}}
   onPointerUp={e=>{e.stopPropagation();clear();}} onPointerCancel={clear} onPointerMove={e=>{if(Math.hypot(e.clientX-holdOrigin.current.x,e.clientY-holdOrigin.current.y)>10)clear();}}
   onClick={e=>{e.stopPropagation();trigger.current=e.currentTarget;open();}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();trigger.current=e.currentTarget;clear();open();}}
   onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();trigger.current=e.currentTarget;open();}}}>{part}</span>;
 })()))}<Dialog open={detail!==null} onOpenChange={next=>{if(!next){clear();setDetail(null);}}}>
  {detail&&<DialogContent data-card-rules-dialog="true" overlayClassName="!z-[350]" className="!z-[351] max-h-[85dvh] w-[calc(100vw-32px)] max-w-sm overflow-auto rounded-xl border-amber-400 bg-neutral-950 p-5 text-white"
   overlayProps={{onClick:e=>{e.stopPropagation();clear();setDetail(null);},onPointerUp:e=>e.stopPropagation()}}
   onCloseAutoFocus={e=>{e.preventDefault();trigger.current?.focus();}}
   onClick={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
   <DialogTitle className="pr-6 text-lg font-bold">{detail.title}</DialogTitle>
   {detail.card&&<SilenceImmunityNotice {...cardSilenceProtection(detail.card)}/>}
   {detail.card&&<>{detail.card.imageUrl&&<RecoverableArtwork src={detail.card.imageUrl} alt={detail.title} className="mx-auto my-3 max-h-[40dvh] object-contain"/>}<p className="my-3">비용 {detail.card.cost}{detail.card.cardType!=='TECHNIQUE'&&` · 공격 ${detail.card.attack} · 체력 ${detail.card.health}`}</p></>}
   {detail.tag?<><DialogDescription className="text-sm text-neutral-400">이 태그를 가진 카드 {detail.tagCards?.length??0}장</DialogDescription>
    <div className="mt-3 grid grid-cols-2 gap-1.5">{(detail.tagCards??[]).map(c=><button key={c.id} type="button" className="min-h-10 rounded border border-neutral-700 bg-neutral-900 px-2 text-left text-sm text-neutral-100" onClick={()=>setDetail({title:c.name,text:c.rulesText,card:c})}>{c.name}</button>)}</div></>
   :<DialogDescription asChild><div className="ko-readable-content whitespace-pre-wrap break-words text-white">{detail.card?<CardRulesText text={detail.text||'효과 없음'} sourceDefinitionId={detail.card.id}/>:detail.text||'효과 없음'}</div></DialogDescription>}
   <button type="button" className="mt-4 min-h-12 w-full rounded border border-neutral-500" onClick={()=>setDetail(null)}>닫기</button>
  </DialogContent>}
 </Dialog></>;
}

export const CardRulesText=memo(CardRulesTextView);

/** Tag chips for a card's quick look: pressing one opens the shared tag browser (it outlives the quick look). */
export function TagLinks({tags}:{tags:string[]}) {
 const tagLabels=useTagLabels();
 if(!tags.length)return null;
 const stop=(e:{stopPropagation:()=>void})=>e.stopPropagation();
 return <div className="kpk-tags">{tags.map(tag=><button key={tag} type="button" className="kpk-tag" onPointerDown={stop} onPointerUp={stop} onTouchStart={stop}
  onClick={e=>{e.stopPropagation();window.dispatchEvent(new CustomEvent('ko-open-tag',{detail:tag}));window.setTimeout(()=>window.dispatchEvent(new Event('ko-close-inspector')),0);}}>{tagLabels[tag]??tag}</button>)}</div>;
}

/** One tag browser for the whole app: every card with a tag, each opening its details. */
export function TagBrowserHost() {
 const tagLabels=useTagLabels();
 const [cards,setCards]=useState<CardDefinition[]>([]);
 const [open,setOpen]=useState<{tag:string;card?:CardDefinition}|null>(null);
 useEffect(()=>{const onOpen=(e:Event)=>setOpen({tag:String((e as CustomEvent).detail)});window.addEventListener('ko-open-tag',onOpen);return()=>window.removeEventListener('ko-open-tag',onOpen);},[]);
 useEffect(()=>{if(!open)return;let disposed=false;const load=()=>{void fetchPublicCardTagCatalog().then(list=>{if(!disposed)setCards(list);}).catch(()=>{});};load();window.addEventListener('focus',load);window.addEventListener('online',load);return()=>{disposed=true;window.removeEventListener('focus',load);window.removeEventListener('online',load);};},[Boolean(open)]);
 const label=(tag:string)=>tagLabels[tag]??tag;
 const catalog=[...new Map([...getCardDefinitions(),...cards].map(card=>[card.id,card])).values()];
 const withTag=(tag:string)=>catalog.filter(c=>!c.isToken&&(c.tags??[]).some(t=>t===tag||label(t)===label(tag))).sort((a,b)=>a.cost-b.cost||a.name.localeCompare(b.name,'ko'));
 const stop=(e:{stopPropagation:()=>void})=>e.stopPropagation();
 return <Dialog open={open!==null} onOpenChange={next=>{if(!next)setOpen(null);}}>
  {open&&<DialogContent data-tag-browser-dialog="true" overlayClassName="!z-[350]" className="!z-[351] max-h-[85dvh] w-[calc(100vw-32px)] max-w-sm overflow-auto rounded-xl border-amber-400 bg-neutral-950 p-5 text-white"
    overlayProps={{onClick:e=>{e.stopPropagation();setOpen(null);},onPointerUp:e=>e.stopPropagation()}}
    onClick={stop} onPointerUp={stop} onKeyDown={stop}>
   {open.card?<>
    <DialogTitle className="pr-6 text-lg font-bold">{open.card.name}</DialogTitle>
    {open.card.imageUrl&&<RecoverableArtwork src={open.card.imageUrl} alt={open.card.name} className="mx-auto my-3 max-h-[36dvh] object-contain"/>}
    <p className="my-2 text-sm text-neutral-300">비용 {open.card.cost}{open.card.cardType!=='TECHNIQUE'&&` · 공격 ${open.card.attack} · 체력 ${open.card.health}`}</p>
    <DialogDescription asChild><div className="ko-readable-content whitespace-pre-wrap break-words text-white"><CardRulesText text={open.card.rulesText||'효과 없음'} sourceDefinitionId={open.card.id}/></div></DialogDescription>
    <button type="button" className="mt-4 min-h-11 w-full rounded border border-neutral-600" onClick={()=>setOpen({tag:open.tag})}>← '{label(open.tag)}' 카드 목록</button>
   </>:<>
    <DialogTitle className="pr-6 text-lg font-bold">'{label(open.tag)}' 태그</DialogTitle>
    <DialogDescription className="text-sm text-neutral-400">{cards.length||getCardDefinitions().length?`이 태그를 가진 카드 ${withTag(open.tag).length}장`:'불러오는 중…'}</DialogDescription>
    <div className="mt-3 grid grid-cols-2 gap-1.5">{withTag(open.tag).map(c=><button key={c.id} type="button" className="min-h-10 rounded border border-neutral-700 bg-neutral-900 px-2 text-left text-sm text-neutral-100" onClick={()=>setOpen({tag:open.tag,card:c})}><span className="mr-1 text-neutral-500">{c.cost}</span>{c.name}</button>)}</div>
   </>}
   <button type="button" className="mt-3 min-h-11 w-full rounded border border-neutral-500" onClick={()=>setOpen(null)}>닫기</button>
  </DialogContent>}
 </Dialog>;
}

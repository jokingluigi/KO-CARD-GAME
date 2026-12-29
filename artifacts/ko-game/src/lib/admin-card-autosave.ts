import {cardRecordToDefinition,type PublishedCardRecord} from '../game/cards/published-cards';
import {sameCardEffects,summarizeCardEffects} from './card-effect-summary';

/** 글 저장을 효과 변경 확인과 분리한다. 기본 저장은 기존 '글만 바꾸기'와 같은 경로다. */
export function prepareAdminCardTextSave<T extends PublishedCardRecord>(before:T,next:T) {
  if(before.text===next.text)return {card:next,decision:null};
  const {effectText:_old,...config}=next.effectConfig;
  const follow={...next,effectConfig:config};
  let current,proposed;
  try {current=cardRecordToDefinition(before);proposed=cardRecordToDefinition(follow);}catch{}
  if(current&&proposed&&sameCardEffects(current,proposed))return {card:follow,decision:null};
  let source=before.text || '이 카드는 아무런 효과도 없습니다.';
  const savedSource=before.effectConfig.effectText;
  // 검토된 새 구현이 예전 effectText보다 우선한 카드도 있다. 실제로 쓰던 효과를 보존한다.
  if(current&&typeof savedSource==='string'&&savedSource){
    try {if(sameCardEffects(current,cardRecordToDefinition({...before,text:savedSource,effectConfig:{...before.effectConfig,effectText:savedSource}})))source=savedSource;}catch{}
  }
  return {card:{...next,effectConfig:{...next.effectConfig,effectText:source}},decision:{before:current?summarizeCardEffects(current):[],after:proposed?summarizeCardEffects(proposed):['효과를 읽지 못했어요'],text:next.text}};
}

type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const fields=['name','text','lore','cardType','rarity','cost','attack','health','keywords','tags','isToken','isChampionToken','effectConfig','attackWeapon','summonLine','retireLine','destroyLine','isStarterGrant','imageDisplayMode','imageScale','imagePositionX','imagePositionY'] as const;
type Input={id:string;version:number;[key:string]:unknown};
export type LocalCardDraft={cardId:string;baseVersion:number;editId:string;values:Record<string,unknown>};
const key=(id:string)=>'ko-admin-card-draft-v1:'+id;
export function cardDraftStorage():Store|null {try{return typeof localStorage==='undefined'?null:localStorage;}catch{return null;}}
export function readLocalCardDraft(store:Store|null,id:string):LocalCardDraft|null {
  try {const d=JSON.parse(store?.getItem(key(id))??'null');return d&&d.cardId===id&&typeof d.baseVersion==='number'&&typeof d.editId==='string'&&d.values&&typeof d.values==='object'&&!Array.isArray(d.values)?{...d,values:Object.fromEntries(fields.filter(k=>Object.hasOwn(d.values,k)).map(k=>[k,d.values[k]]))}:null;}catch{return null;}
}
export function writeLocalCardDraft(store:Store|null,next:Input,before:Input):void {
  try {
    const changed=fields.filter(k=>Object.hasOwn(next,k)&&JSON.stringify(next[k])!==JSON.stringify(before[k]));
    if(!changed.length){store?.removeItem(key(next.id));return;}
    store?.setItem(key(next.id),JSON.stringify({cardId:next.id,baseVersion:before.version,editId:crypto.randomUUID(),values:Object.fromEntries(changed.map(k=>[k,next[k]]))}));
  }catch{}
}
export function cardDraftMatches(draft:LocalCardDraft,next:Input):boolean {
  // 효과 기준 글은 저장 직전 붙일 수 있으므로 입력 내용의 일치만 검사한다.
  return fields.filter(k=>k!=='effectConfig'&&Object.hasOwn(draft.values,k)).every(k=>JSON.stringify(draft.values[k])===JSON.stringify(next[k]));
}
export function clearLocalCardDraft(store:Store|null,id:string,editId?:string):void {
  try {if(editId&&readLocalCardDraft(store,id)?.editId!==editId)return;store?.removeItem(key(id));}catch{}
}

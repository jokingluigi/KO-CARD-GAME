import type {PublishedCardRecord} from './published-cards';
import type {CardAbility,CardEffect,StructuredTarget} from '../effects/types';

/**
 * 2026-12-09 비공개(DRAFT)·비활성화(DISABLED) 카드와 최근 글이 바뀐 카드의 효과.
 * 관리자 화면의 글과 정확히(띄어쓰기 무시) 같을 때만 적용한다. 글을 다시 고치면 이 구현은 자동으로 빠진다.
 */
const TEXTS: Record<string,string> = {
  // 대폭주(피니셔): 파괴·판도라(폭주) 소환 뒤 챔피언을 '판도라(폭주)'로 변경
  "c7862e59-7691-4f5d-a518-81175f956fab": "상대 선수 카드 1장을 파괴합니다. 그리고 '판도라(폭주)'를 소환해서 파괴한 카드의 공격력과 체력의 반만큼 해당 카드에게 부여합니다. 그리고 챔피언을 '판도라(폭주)'로 변경합니다.",
  "58ffdf86-9375-4f41-82e1-3d7c43209542": "등장:모든 적에게 1 데미지를 가하고 상대 필드와 손패에 있는 무작위 선수 카드 한 장씩에게 각각 '수배'를 겁니다.\n핀폴:처치한 카드의 양옆의 선수 카드를 '수배'로 만듭니다. 그리고 이 카드의 비용을 1 감소시키고 손패로 돌려보냅니다.",
  "6336e5ae-0db9-4afc-a663-addbec5cb1d5": "등장:선택한 상대 선수 카드에게 수배를 겁니다. 이때 만약 수배가 걸려있는 상대를 선택했다면 상대 손패에 있는 선수 카드 2장을 공개하고 해당 카드들에게 수배를 겁니다.",
  "8134ad34-7469-4f07-bd3c-6e3a60667d8e": "이 카드가 필드에 있는 동안에는 생성된 카드의 비용이 1 감소합니다.(최소 1)",
  "e5a60a4a-b683-45f6-a6fe-4e5739d93edd": "이 카드가 덱에서 드로우 되거나 손패에 생성되어 손패에 들어오는 순간, 모두에게 이 카드를 공개합니다. 그 후 양 플레이어의 손패와 필드에 있는 '수배'가 걸려있는 모든 선수 카드를 파괴하고 그 수만큼 한장당 이 카드의 체력과 공격력을 1 증가시킵니다. 그리고 상대 필드에 이 카드를 소환합니다.\n상대 필드가 가득 차 있다면 비용이 가장 낮은 상대 선수 카드 1장을 파괴한 뒤 이 카드를 소환합니다.",
  "1aa3c528-93d2-497d-b57d-6df5e5e2dc36": "선택한 상대 선수 카드를 기절시키고, '얼어있는 도적왕'을 소환합니다.",
  "258fd81b-bd7a-443e-9436-ef398f416b81": "등장 & 턴 시작:손패에 무작위 '엔젤 크리스탈' 카드를 비용을 1 감소시켜서 생성합니다.",
  "f23e7cd4-eb5e-449d-98e8-4d958e0d803e": "턴 종료:무작위 상대 선수 카드 한 장을 기절시킵니다.",
  "5923f760-9c54-4df3-ada0-bcdb3347cf1b": "등장:선택한 상대 선수 카드에게 1 데미지를 줍니다.\n핀폴:카드 1장을 드로우합니다.",
};
const clean=(s:string)=>s.replace(/\s/gu,'');
type Fx=Extract<CardEffect,{type:'STRUCTURED'}>;
const fx=(action:Fx['action'],target?:StructuredTarget,values?:Fx['values']):CardEffect=>({type:'STRUCTURED',action,target,values});
const op=(operation:string,target?:StructuredTarget,extra:Record<string,unknown>={}):CardEffect=>fx('BUFF',target,{balance:{operation,...extra}} as Fx['values']);
const board=(owner:'SELF'|'ENEMY'|'ALL',selection:StructuredTarget['selection'],count=1):StructuredTarget=>({zone:'BOARD',owner,cardType:'WRESTLER',selection,count});
const self:StructuredTarget={zone:'BOARD',owner:'SELF',selection:'SELF',count:1};
/** 엔젤릭 크리스탈 토큰 5종에 붙은 태그(카드 글의 '엔젤 크리스탈'). */
export const ANGELIC_CRYSTAL_TAG='엔젤릭 크리스탈';
export const FROZEN_THIEF_KING_ID='f23e7cd4-eb5e-449d-98e8-4d958e0d803e';
export const PANDORA_RAMPAGE_CHAMPION_ID='57d906c3-80ab-4ed9-8f0d-cbf049d51df6';

export function reviewedDecember9Abilities(card:PublishedCardRecord):CardAbility[]|null {
 const text=TEXTS[card.id];
 if(!text||clean(card.text)!==clean(text))return null;
 switch(card.id){
 case 'c7862e59-7691-4f5d-a518-81175f956fab':return [{trigger:'ENTER_FIELD',effects:[
  op('DESTROY_SUMMON_HALF',board('ENEMY','PLAYER_CHOICE'),{name:'판도라(폭주)'}),
  fx('CHANGE_CHAMPION',undefined,{championDefinitionId:PANDORA_RAMPAGE_CHAMPION_ID} as Fx['values'])]}];
 case '58ffdf86-9375-4f41-82e1-3d7c43209542':return [
  {trigger:'ENTER_FIELD',effects:[
   fx('DAMAGE',board('ENEMY','ALL',8),{amount:1}),
   fx('DAMAGE',{zone:'PLAYER',owner:'ENEMY',selection:'SELF',count:1},{amount:1}),
   fx('ADD_KEYWORD',{...board('ENEMY','RANDOM'),randomScope:'STANDARD'},{keyword:'WANTED'}),
   fx('ADD_KEYWORD',{zone:'HAND',owner:'ENEMY',cardType:'WRESTLER',selection:'RANDOM',count:1,randomScope:'STANDARD'},{keyword:'WANTED'})]},
  {trigger:'EXACT_ZERO_DAMAGE',effects:[
   op('WANTED_REMOVED_NEIGHBORS'),
   fx('REDUCE_COST',self,{amount:1}),
   fx('MOVE_TO_HAND',self)]}];
 case '6336e5ae-0db9-4afc-a663-addbec5cb1d5':return [{trigger:'ENTER_FIELD',effects:[op('BOUNTY_HUNT',board('ENEMY','PLAYER_CHOICE'),{reveal:2})]}];
 case '8134ad34-7469-4f07-bd3c-6e3a60667d8e':return [{trigger:'SELF_ENTERED',effects:[],generatedCostReduction:{amount:1,minimum:1}}];
 case 'e5a60a4a-b683-45f6-a6fe-4e5739d93edd':{
  const arrive=op('STAR_KILLER_ARRIVAL',undefined,{includeHand:true,attackPerDestroyed:1,healthPerDestroyed:1});
  return [{trigger:'CARD_DRAWN',sourceZones:['HAND'],effects:[arrive]},{trigger:'HAND_WRESTLER_ADDED',sourceZones:['HAND'],effects:[arrive]}];
 }
 case '1aa3c528-93d2-497d-b57d-6df5e5e2dc36':return [{trigger:'ACTIVE',effects:[
  fx('STUN',board('ENEMY','PLAYER_CHOICE')),
  fx('SUMMON',undefined,{definitionRef:{id:FROZEN_THIEF_KING_ID},count:1})]}];
 case '258fd81b-bd7a-443e-9436-ef398f416b81':{
  const crystal=op('GENERATE_RANDOM_MATCH',undefined,{tag:ANGELIC_CRYSTAL_TAG,costReduction:1});
  return [{trigger:'ENTER_FIELD',effects:[crystal]},{trigger:'TURN_START',effects:[crystal]}];
 }
 case 'f23e7cd4-eb5e-449d-98e8-4d958e0d803e':return [{trigger:'TURN_END',effects:[fx('STUN',{...board('ENEMY','RANDOM'),randomScope:'STANDARD'})]}];
 case '5923f760-9c54-4df3-ada0-bcdb3347cf1b':return [
  {trigger:'ENTER_FIELD',effects:[fx('DAMAGE',board('ENEMY','PLAYER_CHOICE'),{amount:1})]},
  {trigger:'EXACT_ZERO_DAMAGE',effects:[fx('DRAW',undefined,{amount:1})]}];
 default:return null;
 }
}

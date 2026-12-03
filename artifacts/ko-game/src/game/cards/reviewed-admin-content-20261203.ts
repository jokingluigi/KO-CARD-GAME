import type {PublishedCardRecord} from './published-cards';
import type {CardAbility,CardEffect} from '../effects/types';
const reviewed = {
  "028acb4e-71f6-4910-8c52-c51ac6c19552": {
    "text": "선택한 상대 선수 카드에게 2 데미지를 줍니다.\n핀폴:덱에서 카드를 한 장 드로우 합니다.",
    "effectId": null,
    "effectConfig": {
      "effectText": "선택한 상대 선수 카드에게 3데미지를 줍니다.\n핀폴:상대 챔피언에게 1 데미지를 줍니다."
    }
  },
  "2f11ae64-c827-4f96-8914-c08b9ffb1eb7": {
    "text": "내 손에 있는 카드들을 모두 덱으로 보내고, 그 수만큼 '드래곤 브레스'를 추가합니다. 그 후 '헌터 에델바이스(본모습)'을 소환합니다.",
    "effectId": null,
    "effectConfig": {}
  },
  "14b31c92-bfab-458a-8e7e-28c17179e89c": {
    "text": "이 카드가 아군 필드에 있을 때 나의 '드래곤 브레스'로 상대 선수 카드가 리타이어하면, 상대 챔피언에게 2 데미지를 줍니다.",
    "effectId": null,
    "effectConfig": {
      "armor": 2,
      "effectText": "이 카드가 필드에 있을때 '파이어 브레스'의 데미지가 2 증가합니다."
    }
  }
};
const stable=(value:unknown):string=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const clean=(s:string)=>s.replace(/\s/gu,'');
export function reviewedDecember3Abilities(card:PublishedCardRecord):CardAbility[]|null {
 const row=(reviewed as Record<string,{text:string;effectId:string|null;effectConfig:unknown}>)[card.id];
 if(!row||clean(card.text)!==clean(row.text)||card.effectId!==row.effectId||stable(card.effectConfig)!==stable(row.effectConfig))return null;
 const fx=(action:Extract<CardEffect,{type:'STRUCTURED'}>['action'],target?:Extract<CardEffect,{type:'STRUCTURED'}>['target'],values?:Extract<CardEffect,{type:'STRUCTURED'}>['values']):CardEffect=>({type:'STRUCTURED',action,target,values});
 switch(card.id){
 case '028acb4e-71f6-4910-8c52-c51ac6c19552':return [
 {trigger:'ACTIVE',effects:[fx('DAMAGE',{zone:'BOARD',owner:'ENEMY',cardType:'WRESTLER',selection:'PLAYER_CHOICE',count:1},{amount:2})]},
 {trigger:'EXACT_ZERO_DAMAGE',effects:[fx('DRAW',undefined,{amount:1})]}];
 case '2f11ae64-c827-4f96-8914-c08b9ffb1eb7':return [{trigger:'ACTIVE',effects:[
 fx('BUFF',undefined,{balance:{operation:'REFILL_NAMED_HAND',name:'드래곤 브레스'}}),
 fx('SUMMON',undefined,{definitionRef:{id:'14b31c92-bfab-458a-8e7e-28c17179e89c'},count:1})]}];
 case '14b31c92-bfab-458a-8e7e-28c17179e89c':return [{trigger:'CARD_RETIRED',eventOwner:'ENEMY',sourceZones:['BOARD'],condition:{type:'REMOVAL_SOURCE_DEFINITION',definitionId:'028acb4e-71f6-4910-8c52-c51ac6c19552'},effects:[fx('DAMAGE',{zone:'PLAYER',owner:'ENEMY',selection:'SELF',count:1},{amount:2})]}];
 default:return null;
 }
}

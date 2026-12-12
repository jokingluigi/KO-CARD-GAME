import type { PublishedCardRecord } from "./published-cards";
import type { BalanceOperation } from "../engine/balance-effects";
import type { CardAbility, CardEffect, StructuredTarget } from "../effects/types";

/** 최신 관리자 글과 ID가 일치하는 효과만 연결한다. 공개 상태·원본 자료는 바꾸지 않는다. */
const TEXTS: Record<string, string> = {
  "5923f760-9c54-4df3-ada0-bcdb3347cf1b": "등장:선택한 상대 선수 카드에게 1 데미지를 줍니다.\n핀폴:무작위 카드 1장을 생성합니다.",
  "028acb4e-71f6-4910-8c52-c51ac6c19552": "선택한 상대 선수 카드에게 수배를 걸고 2 데미지를 줍니다. 이때 이미 수배상태였다면 1 데미지를 추가로 줍니다.\n핀폴:덱에서 카드를 한 장 드로우 합니다.",
  "8c274b84-f672-4672-9d09-d676a71ee2cc": "퇴장:모든 상대 선수 카드에게 3 데미지를 주고, 이 카드의 최대 체력과 공격력을 2 깎고 부활합니다.",
  "43664a08-f13d-4b43-8f4a-ce70d4d1ec4b": "이 카드가 필드에 있을 때 '헌터' 태그가 있는 카드들을 내면 해당 카드에게 +1/+1을 부여합니다.",
  "f33b689d-705c-4d35-abe4-c681b4588a89": "등장:무작위 카드를 생성합니다.\n이 카드는 손패가 꽉 찰 때마다 +1/+1을 얻습니다.",
  "a9c7c3cb-831e-41d8-be4d-6716a0c15a9a": "핀폴:이카드가 리타이어시킨 선수 카드의 양옆에 있는 선수 카드를 '수배' 상태로 만듭니다.",
  "14b31c92-bfab-458a-8e7e-28c17179e89c": "이 카드가 아군 필드에 있을 때 나의 '사냥'으로 상대 선수 카드가 리타이어하면, 상대 챔피언에게 2 데미지를 줍니다.",
  "0c41841a-94a2-47e8-875f-7db653828728": "등장:선택한 상대 선수 카드에게 '수배'를 걸고, '사냥'을 손패에 추가합니다. 이 카드가 필드에 있을 때, '수배'가 걸린 상대 선수 카드가 리타이어될 때마다 필드에 있는 상대 선수 카드 중 무작위로 한 장에게 '수배'를 걸고, '사냥'을 손패에 추가합니다.",
  "2f11ae64-c827-4f96-8914-c08b9ffb1eb7": "내 손에 있는 카드들을 모두 덱으로 보내고, 그 수만큼 '사냥'을 추가합니다. 그 후 '헌터 에델바이스(본모습)'을 소환합니다."
};
type Fx = Extract<CardEffect, {type:"STRUCTURED"}>;
const fx = (action:Fx["action"],target?:StructuredTarget,values?:Fx["values"]):CardEffect=>({type:"STRUCTURED",action,target,values});
const board = (owner:"SELF"|"ENEMY",selection:StructuredTarget["selection"]="ALL"):StructuredTarget=>({zone:"BOARD",owner,cardType:"WRESTLER",selection,count:selection==="ALL"?4:1});
const op = (operation:BalanceOperation,target?:StructuredTarget,values:Record<string,unknown>={}):CardEffect=>fx("BUFF",target,{balance:{operation,...values}});
const generate = ():CardEffect=>fx("GENERATE",{zone:"HAND",owner:"SELF",selection:"RANDOM",randomScope:"STANDARD",count:1},{count:1,destination:"HAND"});
const huntId="028acb4e-71f6-4910-8c52-c51ac6c19552";
const clean=(text:string)=>text.replace(/\s/gu,"");
export function reviewedDecember12Abilities(card:PublishedCardRecord):CardAbility[]|null {
  if(card.effectId || !TEXTS[card.id] || clean(card.text)!==clean(TEXTS[card.id]))return null;
  switch(card.id){
    case "5923f760-9c54-4df3-ada0-bcdb3347cf1b":return [
      {trigger:"ENTER_FIELD",effects:[fx("DAMAGE",board("ENEMY","PLAYER_CHOICE"),{amount:1})]},
      {trigger:"EXACT_ZERO_DAMAGE",effects:[generate()]},
    ];
    case "8c274b84-f672-4672-9d09-d676a71ee2cc":return [
      {trigger:"SELF_RETIRE",effects:[fx("DAMAGE",board("ENEMY"),{amount:3}),op("REVIVE_WITH_PENALTY",undefined,{attack:-2,health:-2})]},
    ];
    case "43664a08-f13d-4b43-8f4a-ce70d4d1ec4b":return [
      {trigger:"CARD_ENTERED",eventOwner:"SELF",condition:{type:"PLAYED_FROM_HAND"},effects:[fx("BUFF",{...board("SELF","SAME_TARGET"),filter:{tagsAny:["헌터"]}},{attack:1,health:1})]},
    ];
    case "f33b689d-705c-4d35-abe4-c681b4588a89":return [
      {trigger:"ENTER_FIELD",effects:[generate()]},
      {trigger:"SELF_ENTERED",effects:[],handFullGrowth:{attack:1,health:1}},
    ];
    case "a9c7c3cb-831e-41d8-be4d-6716a0c15a9a":return [
      {trigger:"EXACT_ZERO_DAMAGE",effects:[op("WANTED_REMOVED_NEIGHBORS")]},
    ];
    case "028acb4e-71f6-4910-8c52-c51ac6c19552":return [
      {trigger:"ACTIVE",effects:[op("MARK_WANTED_DAMAGE",board("ENEMY","PLAYER_CHOICE"),{amount:2,bonus:1})]},
      {trigger:"EXACT_ZERO_DAMAGE",effects:[fx("DRAW",undefined,{amount:1})]},
    ];
    case "14b31c92-bfab-458a-8e7e-28c17179e89c":return [
      {trigger:"CARD_RETIRED",eventOwner:"ENEMY",sourceZones:["BOARD"],condition:{type:"REMOVAL_SOURCE_DEFINITION",definitionId:huntId},effects:[fx("DAMAGE",{zone:"PLAYER",owner:"ENEMY",selection:"SELF",count:1},{amount:2})]},
    ];
    case "0c41841a-94a2-47e8-875f-7db653828728":{
      const mark=fx("ADD_KEYWORD",board("ENEMY","PLAYER_CHOICE"),{keyword:"WANTED"});
      const makeHunt=fx("GENERATE",undefined,{definitionRef:{id:huntId},count:1,destination:"HAND"});
      return [
        {trigger:"ENTER_FIELD",effects:[mark,makeHunt]},
        {trigger:"CARD_RETIRED",eventOwner:"ENEMY",sourceZones:["BOARD"],condition:{type:"REMOVED_TARGET_KEYWORD",keyword:"WANTED"},effects:[fx("ADD_KEYWORD",board("ENEMY","RANDOM"),{keyword:"WANTED"}),makeHunt]},
      ];
    }
    case "2f11ae64-c827-4f96-8914-c08b9ffb1eb7":return [
      {trigger:"ACTIVE",effects:[op("REFILL_NAMED_HAND",undefined,{definitionId:huntId}),fx("SUMMON",undefined,{definitionRef:{id:"14b31c92-bfab-458a-8e7e-28c17179e89c"},count:1})]},
    ];
    default:return null;
  }
}

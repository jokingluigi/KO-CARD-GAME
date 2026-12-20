import type {CardAbility,CardEffect,StructuredTarget} from '../effects/types';
import type {PublishedCardRecord} from './published-cards';

/**
 * 2026-12-20 관리자 화면에서 글이 바뀐 카드의 효과.
 * 관리자 화면의 글과 정확히(띄어쓰기 무시) 같고, 관리자가 따로 저장한 효과가 없을 때만 적용한다.
 */
const GARAM_ID='58ffdf86-9375-4f41-82e1-3d7c43209542';
/** 가람 바르케인: 12-20 낮에 핀폴의 '처치한 카드 양옆 수배'가 빠진 글로 바뀌었고, 그때 효과 설정이 비어 게임에서 효과가 전혀 안 나갔다 */
export const GARAM_TEXT_20261220="등장:모든 적에게 1 데미지를 가하고 상대 필드와 손패에 있는 무작위 선수 카드 한 장씩에게 각각 '수배'를 겁니다.\n핀폴:이 카드의 비용을 1 감소시키고 손패로 돌려보냅니다.";

const clean=(s:string)=>s.replace(/\s/gu,'');
type Fx=Extract<CardEffect,{type:'STRUCTURED'}>;
const fx=(action:Fx['action'],target?:StructuredTarget,values?:Fx['values']):CardEffect=>({type:'STRUCTURED',action,target,values});
const self:StructuredTarget={zone:'BOARD',owner:'SELF',selection:'SELF',count:1};

export function reviewedDecember20Abilities(card:PublishedCardRecord):CardAbility[]|null{
  if(card.id!==GARAM_ID||card.effectId)return null;
  // 관리자가 새로 저장한 효과가 있으면 그쪽을 따른다
  if(Object.keys(card.effectConfig??{}).some(key=>key!=='effectText'))return null;
  if(clean(card.text)!==clean(GARAM_TEXT_20261220))return null;
  return [
    {trigger:'ENTER_FIELD',effects:[
      fx('DAMAGE',{zone:'BOARD',owner:'ENEMY',cardType:'WRESTLER',selection:'ALL',count:8},{amount:1}),
      fx('DAMAGE',{zone:'PLAYER',owner:'ENEMY',selection:'SELF',count:1},{amount:1}),
      fx('ADD_KEYWORD',{zone:'BOARD',owner:'ENEMY',cardType:'WRESTLER',selection:'RANDOM',count:1,randomScope:'STANDARD'},{keyword:'WANTED'}),
      fx('ADD_KEYWORD',{zone:'HAND',owner:'ENEMY',cardType:'WRESTLER',selection:'RANDOM',count:1,randomScope:'STANDARD'},{keyword:'WANTED'})]},
    {trigger:'EXACT_ZERO_DAMAGE',effects:[
      fx('REDUCE_COST',self,{amount:1}),
      fx('MOVE_TO_HAND',self)]}];
}

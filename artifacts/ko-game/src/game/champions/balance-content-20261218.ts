import type {PublishedChampionRecord} from './published-champions';
const compact = (s: string | null | undefined) => (s ?? '').replace(/\s/gu, '');
/** 관리자에게 확인된 에델바이스의 현재 능력·퀘스트 글만 연결한다. */
export function reviewedDecember18Champion(record: PublishedChampionRecord): PublishedChampionRecord {
  if(record.id !== 'b978632b-8845-45a1-8c36-860c15d7c9e3')return record;
  let next = record;
  if(!record.abilityEffects?.effects?.length && !record.abilityEffects?.scripts?.length &&
     compact(record.abilityText) === compact("선택한 상대 선수에게 '수배'를 걸고 1 데미지를 줍니다. 이미 '수배'상태였다면 2 데미지를 추가로 줍니다.")) {
    next = {...next,abilityEffects:{effects:[{action:'BUFF',target:{zone:'BOARD',owner:'ENEMY',cardType:'WRESTLER',selection:'PLAYER_CHOICE',count:1},values:{balance:{operation:'MARK_WANTED_DAMAGE',amount:1,bonus:2}}}]}};
  }
  if(record.hasQuest && compact(record.questText) === compact("'수배'가 걸린 상대 선수를 총 8번 리타이어시킵니다.")) {
    next = {...next,questProgressRequired:8,questCondition:{...record.questCondition,event:'CARD_RETIRED',progress:1,required:8,condition:{type:'EVENT',event:'CARD_RETIRED',owner:'ENEMY',sourceOwner:'SELF',cardType:'WRESTLER',keyword:'WANTED',required:8}}};
  }
  return next;
}

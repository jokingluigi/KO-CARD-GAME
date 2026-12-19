import type { CardAbility } from '../effects/types';
import type { PublishedCardRecord } from './published-cards';

const NATOMATO_ID = '862936b1-9a54-494e-88d1-b0ffbde83528';
export const LIV_RANDOM_ALLY_TEXT = "등장:필드에 있는 아군 선수 카드 한 장에게 +1/+1을 부여하고 '지식의 기사'로 임명합니다! 해당 카드에게 다음 효과를 부여합니다.\n지식의 기사:이 카드가 공격을 할 때마다 손패에 비용을 1 감소시킨 무작위 카드를 생성합니다. 이 카드는 손패에 새로운 카드를 생성할 때마다 이 카드를 제외한 필드에 있는 무작위 아군 선수 한 장에게 +1/+1을 부여합니다.";
const OLD_TEXT = "이 카드가 필드에 있다면 아군의 업그레이드 효과가 발동할 때 비용이 들지 않습니다.\n이 카드가 '빌런' 태그를 가진 카드를 공격하면 필드에 있는 모든 '히어로' 태그를 가진 카드에게 +1/+1을 부여합니다.";
export const NATOMATO_ALLY_TEXT = "이 카드가 내 필드에 있다면 아군의 업그레이드 효과가 발동할 때 비용이 들지 않습니다.\n이 카드가 '빌런' 태그를 가진 카드를 공격하면 내 필드에 있는 모든 '히어로' 태그를 가진 아군 선수에게 +1/+1을 부여합니다.";
const compact = (text: string) => text.replace(/\s/gu, '');
const recognized = (text: string) => [OLD_TEXT, NATOMATO_ALLY_TEXT].some(known => compact(known) === compact(text));

/** 대표님 확정: 에스페란사의 빌런 공격 보상은 아군 히어로 선수에게만 적용한다. */
export function reviewedDecember18Wording(card: PublishedCardRecord): string | undefined {
  if (card.id !== NATOMATO_ID || card.effectId !== null || !recognized(card.text)) return undefined;
  // 별도로 저장한 새 효과나 검토되지 않은 글은 덮어쓰지 않는다.
  if (Object.keys(card.effectConfig).some(key => key !== 'effectText')) return undefined;
  const savedText = card.effectConfig.effectText;
  if (savedText !== undefined && (typeof savedText !== 'string' || !recognized(savedText))) return undefined;
  return NATOMATO_ALLY_TEXT;
}

export function reviewedDecember18Abilities(card: PublishedCardRecord): CardAbility[] | null {
  if (card.id === '34016ea5-8a1e-431a-8e47-9c6c7bf8e572' && !card.effectId &&
      compact(card.text.replaceAll('지식의 사자','지식의 기사')) === compact(LIV_RANDOM_ALLY_TEXT) &&
      Object.keys(card.effectConfig).every(key => key === 'effectText')) {
    return [{trigger:'ENTER_FIELD',effects:[{type:'STRUCTURED',action:'BUFF',
      target:{zone:'BOARD',owner:'SELF',cardType:'WRESTLER',selection:'PLAYER_CHOICE',count:1},
      values:{balance:{operation:'GRANT_MESSENGER',kind:'KNOWLEDGE_GENERATE_ALLY',attack:1,health:1}}}]}];
  }
  if (card.id === 'e173c659-de87-4620-beb7-78381a0ee14e' && !card.effectId &&
      compact(card.text) === compact('등장:이 카드를 내고 남은 골드의 수치와 동일한 기본 비용의 무작위 카드를 손에 생성합니다.(생성한 카드는 최대 에픽 등급 이하이며, 생성한 카드의 최저 비용은 1 코스트)') &&
      Object.keys(card.effectConfig).every(key => key === 'effectText')) {
    return [{trigger:'ENTER_FIELD',effects:[{type:'STRUCTURED',action:'BUFF',values:{balance:{operation:'GENERATE_REMAINING_GOLD_COST',minimumCost:1,rarities:['NORMAL','EPIC']}}}]}];
  }
  if (!reviewedDecember18Wording(card)) return null;
  return [
    { trigger: 'SELF_ENTERED', effects: [], waiveUpgradeCost: true },
    {
      trigger: 'BEFORE_ATTACK',
      condition: { type: 'ATTACK_TARGET_TAG', tag: '빌런' },
      effects: [{
        type: 'STRUCTURED', action: 'BUFF',
        target: { zone: 'BOARD', owner: 'SELF', cardType: 'WRESTLER', selection: 'ALL', count: 4, filter: { tagsAny: ['히어로'] } },
        values: { attack: 1, health: 1 },
      }],
    },
  ];
}

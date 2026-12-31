import type { CardAbility, CardEffect, StructuredTarget } from '../effects/types';
import type { PublishedCardRecord } from './published-cards';

export const CARD_TEXTS_20261231 = {
  '58ffdf86-9375-4f41-82e1-3d7c43209542': '등장:모든 적에게 1 데미지를 가합니다.\n핀폴:이 카드의 비용을 1 감소시키고 손패로 돌려보냅니다.(비용 최소 1까지 감소)',
  '8be831d2-6e56-4f77-985e-3860d6eaa2d3': '등장:자신의 묘지에 있는 선수 카드 2장당 1씩 공격력이 증가합니다.',
  '198d8746-11f7-48c0-8933-feb4f69e6c2e': '등장:필드에 있는 비용이 가장 낮은 상대 선수 카드의 텍스트를 복제합니다.(등장 효과일 경우 즉시 발동시킵니다.)',
} as const;

type Fx = Extract<CardEffect, { type: 'STRUCTURED' }>;
const effect = (action: Fx['action'], target?: StructuredTarget, values?: Fx['values']): Fx => ({ type: 'STRUCTURED', action, target, values });
const self: StructuredTarget = { zone: 'BOARD', owner: 'SELF', selection: 'SELF', count: 1 };
const clean = (text: string) => text.replace(/\s/gu, '');

/** 확인한 최신 글만 적용한다. 별도로 작성한 효과나 이후의 미검토 개정은 보존한다. */
export function reviewedDecember31Abilities(card: PublishedCardRecord): CardAbility[] | null {
  const expected = CARD_TEXTS_20261231[card.id as keyof typeof CARD_TEXTS_20261231];
  if (!expected || clean(card.text) !== clean(expected) || card.effectId || Object.keys(card.effectConfig ?? {}).some(key => key !== 'effectText')) return null;
  switch (card.id) {
    case '58ffdf86-9375-4f41-82e1-3d7c43209542':
      return [
        { trigger: 'ENTER_FIELD', effects: [
          effect('DAMAGE', { zone: 'BOARD', owner: 'ENEMY', cardType: 'WRESTLER', selection: 'ALL', count: 8 }, { amount: 1 }),
          effect('DAMAGE', { zone: 'PLAYER', owner: 'ENEMY', selection: 'SELF', count: 1 }, { amount: 1 }),
        ] },
        { trigger: 'EXACT_ZERO_DAMAGE', effects: [
          effect('REDUCE_COST', self, { amount: 1, minimum: 1 }),
          effect('MOVE_TO_HAND', self),
        ] },
      ];
    case '8be831d2-6e56-4f77-985e-3860d6eaa2d3':
      return [{ trigger: 'ENTER_FIELD', effects: [effect('BUFF', self, { attackReference: 'GRAVEYARD_WRESTLER_COUNT', referenceDivisor: 2 })] }];
    case '198d8746-11f7-48c0-8933-feb4f69e6c2e':
      return [{ trigger: 'ENTER_FIELD', effects: [effect('BUFF', undefined, { balance: { operation: 'COPY_FIELD_TEXT', owner: 'ENEMY', direction: 'ASC' } })] }];
    default:
      return null;
  }
}

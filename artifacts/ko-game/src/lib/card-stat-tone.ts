/**
 * 하스스톤처럼 숫자 색으로 카드 상태를 보여 준다(2026-12-12).
 * - 비용: 원래보다 싸면 'buff'(초록), 비싸면 'debuff'(붉은 주황)
 * - 공격력: 원래보다 높으면 'buff', 낮으면 'debuff'
 * - 체력: 최대 체력보다 깎였으면 'damaged'(붉은 주황), 아니면서 원래보다 높으면 'buff'
 * 원래 값을 알 수 없으면 색을 바꾸지 않는다(undefined).
 */
export type StatTone = 'buff' | 'debuff' | 'damaged';
export type CardStatTones = { cost?: StatTone; attack?: StatTone; health?: StatTone };

type ToneCard = {
  currentCost: number; currentAttack: number; currentHealth: number; maxHealth: number;
  baseCost?: number; baseAttack?: number; baseHealth?: number;
};
type ToneDefinition = { cost?: number; attack?: number; health?: number } | null | undefined;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function cardStatTones(card: ToneCard, definition?: ToneDefinition): CardStatTones {
  const baseCost = finite(card.baseCost) ? card.baseCost : definition?.cost;
  const baseAttack = finite(card.baseAttack) ? card.baseAttack : definition?.attack;
  const baseHealth = finite(card.baseHealth) ? card.baseHealth : definition?.health;
  const tones: CardStatTones = {};
  if (finite(baseCost) && card.currentCost !== baseCost) tones.cost = card.currentCost < baseCost ? 'buff' : 'debuff';
  if (finite(baseAttack) && card.currentAttack !== baseAttack) tones.attack = card.currentAttack > baseAttack ? 'buff' : 'debuff';
  if (finite(card.maxHealth) && card.currentHealth < card.maxHealth) tones.health = 'damaged';
  else if (finite(baseHealth) && card.currentHealth > baseHealth) tones.health = 'buff';
  return tones;
}

/**
 * 필드 선수가 '나중에' 발동하는 능력을 가졌는지 작은 표시로 알려 준다(하스스톤의 해골·번개 표시처럼, 2026-12-12).
 * - retire: 퇴장할 때(LEAVE_FIELD·SELF_RETIRE·BEFORE_RETIRE)
 * - turn:   턴 시작·끝마다(TURN_START·TURN_END)
 * - react:  무언가에 반응해서(공격받을 때, 카드를 뽑을 때 등)
 * 등장 시(이미 지나감)·액티브(배지 있음)·포지션(도장 있음)·카운트다운(숫자 있음)·게임 시작은 표시하지 않는다.
 * 침묵·능력 봉인 상태면 아무것도 표시하지 않는다.
 */
export type TriggerMark = 'retire' | 'turn' | 'react';

const RETIRE = new Set(['LEAVE_FIELD', 'SELF_RETIRE', 'BEFORE_RETIRE']);
const TURN = new Set(['TURN_START', 'TURN_END']);
const SKIP = new Set(['ENTER_FIELD', 'ACTIVE', 'POSITION', 'COUNTDOWN', 'GAME_START', 'AFTER_MULLIGAN', 'SELF_ENTERED', 'SELF_RETURNED_TO_HAND', 'SELF_RETURNED_TO_DECK']);

type Ability = { trigger?: string } | null | undefined;
type MarkCard = { abilities?: Ability[]; grantedText?: { abilities?: Ability[] } | null; isSilenced?: boolean; isAbilityDisabled?: boolean };

export function cardTriggerMarks(card: MarkCard): TriggerMark[] {
  if (card.isSilenced || card.isAbilityDisabled) return [];
  const marks = new Set<TriggerMark>();
  for (const ability of [...(card.abilities ?? []), ...(card.grantedText?.abilities ?? [])]) {
    const trigger = ability?.trigger;
    if (!trigger || SKIP.has(trigger)) continue;
    marks.add(RETIRE.has(trigger) ? 'retire' : TURN.has(trigger) ? 'turn' : 'react');
  }
  return (['retire', 'turn', 'react'] as const).filter(mark => marks.has(mark));
}

export const TRIGGER_MARK_LABELS: Record<TriggerMark, string> = { retire: '퇴장 시 발동', turn: '턴마다 발동', react: '조건에 반응해 발동' };

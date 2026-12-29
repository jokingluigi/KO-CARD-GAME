import { finisherReadyLine, linkedFinisherIds } from '@workspace/game-engine';
import type { ChampionState } from '@/game/champions/types';

/** 방금 달성한 피니셔 카드. 선택지가 여러 개면 실제로 얻은 것 */
export function achievedFinisherId(champion: Pick<ChampionState, 'quest' | 'selectedFinisherId'>): string | null {
  const choices = champion.quest?.finisherChoices;
  if (choices?.length) return choices.find((choice) => choice.id === champion.selectedFinisherId)?.cardDefinitionId ?? null;
  return linkedFinisherIds(champion.quest)[0] ?? null;
}
/** 피니셔를 달성한 순간 할 말. 말한 챔피언이 그새 다른 챔피언으로 바뀌었으면 말하지 않는다. */
export function championFinisherReadyLine(champion: ChampionState | null | undefined, championId?: string): string {
  if (!champion || (championId && champion.id !== championId)) return '';
  return finisherReadyLine(champion.presentationLines, achievedFinisherId(champion));
}

export const FINISHER_LINE_MAX_MS = 5200;
/** '피니셔 획득' 판을 얼마나 띄울지: 평소 그대로, 대사가 길거나 목소리가 길면 그만큼만 더(눌러서 바로 넘길 수 있다). */
export function finisherRewardDuration(base: number, line: string, voiceMs: number, saidBeforeMs: number): number {
  if (!line) return base;
  const reading = 900 + Array.from(line).length * 130;
  return Math.round(Math.min(FINISHER_LINE_MAX_MS, Math.max(base, Math.max(reading, voiceMs ? voiceMs + 300 : 0) - saidBeforeMs)));
}

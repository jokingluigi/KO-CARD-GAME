import type { ChampionEmote, ChampionPresentationLines } from '../game/champions/types';

export type ChampionDialogueKey = ChampionEmote | 'VICTORY' | 'DEFEAT' | 'SWAP_IN' | 'ABILITY';

/** 대사만 고치고 스프라이트·음악·예전 대사 등 나머지 설정은 보존한다. */
export function updateChampionDialogueLine(lines: ChampionPresentationLines, key: ChampionDialogueKey, text: string): ChampionPresentationLines {
  return key === 'SWAP_IN' || key === 'ABILITY' ? {...lines, [key]: text} : {...lines, BEFORE_QUEST: {...lines.BEFORE_QUEST, [key]: text}};
}

/** 피니셔마다 따로 정하는 달성 대사. 빈 글도 저장한다(= 이 피니셔는 말하지 않음). 연결한 피니셔 카드가 없으면 공통 칸에 적는다. */
export function updateChampionFinisherLine(lines: ChampionPresentationLines, finisherCardId: string | null, text: string): ChampionPresentationLines {
  return finisherCardId ? {...lines, FINISHER_LINES: {...lines.FINISHER_LINES, [finisherCardId]: text}} : {...lines, QUEST_COMPLETE: text};
}

export function updateChampionMatchupLine(lines: ChampionPresentationLines, rivalId: string, kind: 'VICTORY' | 'DEFEAT', text: string): ChampionPresentationLines {
  return {...lines, MATCHUPS: {...lines.MATCHUPS, [rivalId]: {...lines.MATCHUPS?.[rivalId], BEFORE_QUEST: {...lines.MATCHUPS?.[rivalId]?.BEFORE_QUEST, [kind]: text}}}};
}

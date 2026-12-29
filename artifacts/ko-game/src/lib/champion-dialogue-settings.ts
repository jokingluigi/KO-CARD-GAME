import type { ChampionEmote, ChampionPresentationLines } from '../game/champions/types';

export type ChampionDialogueKey = ChampionEmote | 'VICTORY' | 'DEFEAT' | 'SWAP_IN' | 'ABILITY';

/** 대사만 고치고 스프라이트·음악·예전 대사 등 나머지 설정은 보존한다. */
export function updateChampionDialogueLine(lines: ChampionPresentationLines, key: ChampionDialogueKey, text: string): ChampionPresentationLines {
  return key === 'SWAP_IN' || key === 'ABILITY' ? {...lines, [key]: text} : {...lines, BEFORE_QUEST: {...lines.BEFORE_QUEST, [key]: text}};
}

export function updateChampionMatchupLine(lines: ChampionPresentationLines, rivalId: string, kind: 'VICTORY' | 'DEFEAT', text: string): ChampionPresentationLines {
  return {...lines, MATCHUPS: {...lines.MATCHUPS, [rivalId]: {...lines.MATCHUPS?.[rivalId], BEFORE_QUEST: {...lines.MATCHUPS?.[rivalId]?.BEFORE_QUEST, [kind]: text}}}};
}

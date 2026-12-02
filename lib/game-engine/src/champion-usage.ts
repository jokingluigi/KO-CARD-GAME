export const CHAMPION_USAGE_TYPES = ['STANDARD', 'QUEST_ONLY', 'NPC_ONLY'] as const;
export type ChampionUsageType = typeof CHAMPION_USAGE_TYPES[number];
export const CHAMPION_USAGE_LABELS: Record<ChampionUsageType,string> = {
  STANDARD:'일반 챔피언', QUEST_ONLY:'퀘스트 변신 전용', NPC_ONLY:'NPC 전용',
};
export function validChampionUsageType(value: unknown): value is ChampionUsageType {
  return CHAMPION_USAGE_TYPES.includes(value as ChampionUsageType);
}
export function championUsageType(champion: {usageType?: unknown}): ChampionUsageType {
  return validChampionUsageType(champion.usageType) ? champion.usageType : 'STANDARD';
}
export function isStandardChampion(champion: {usageType?: unknown}): boolean {
  return championUsageType(champion) === 'STANDARD';
}
export function canStartWithChampion(champion: {usageType?: unknown}, actor: 'PLAYER'|'NPC' = 'PLAYER'): boolean {
  return isStandardChampion(champion) || actor === 'NPC' && championUsageType(champion) === 'NPC_ONLY';
}

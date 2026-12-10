/** 출전 목록과 별개로 경기 중 고정 변신·완전히 무작위 선택에 필요한 정의를 공급한다. */
export function aiMatchChampions<T extends {id: string; status: string}>(champions: readonly T[]): T[] {
  return champions.filter(champion => champion.status !== "DISABLED" && champion.id !== "champion-tower-vanilla");
}

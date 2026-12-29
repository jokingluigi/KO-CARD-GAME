/** 교대 대사와 고유 능력 대사는 JSON 대사 설정 안에 보관하며 전투 규칙에는 관여하지 않는다. */
export function validChampionLine(value: unknown): boolean {
  return value === undefined || (typeof value === 'string' && value.length <= 120 && !/<[^>]*>|javascript:/i.test(value));
}

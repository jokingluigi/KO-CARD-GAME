/** 교대 대사와 고유 능력 대사는 JSON 대사 설정 안에 보관하며 전투 규칙에는 관여하지 않는다. */
export function validChampionLine(value: unknown): boolean {
  return value === undefined || (typeof value === 'string' && value.length <= 120 && !/<[^>]*>|javascript:/i.test(value));
}

type FinisherLink = { cardDefinitionId?: unknown } | null | undefined;
const record = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
/** 이 챔피언이 얻을 수 있는 피니셔 카드들. 선택지가 있으면 선택지마다, 없으면 연결한 하나. (관리자 기록의 questCondition 과 게임 안의 quest 가 같은 이름을 쓴다) */
export function linkedFinisherIds(quest: unknown): string[] {
  const { finisherChoices, finisher } = record(quest);
  const links = (Array.isArray(finisherChoices) && finisherChoices.length ? finisherChoices : [finisher]) as FinisherLink[];
  return [...new Set(links.flatMap((link) => (typeof link?.cardDefinitionId === 'string' && link.cardDefinitionId ? [link.cardDefinitionId] : [])))];
}
/**
 * 피니셔를 달성한 순간 한 번 하는 말. 피니셔 카드마다 따로 정한 것(FINISHER_LINES)이 먼저고,
 * 정한 적이 없으면 예전부터 있던 공통 대사(QUEST_COMPLETE)를 쓴다. 빈 글로 정해 두면 말하지 않는다.
 */
export function finisherReadyLine(lines: unknown, finisherCardId?: string | null): string {
  const all = record(lines), own = finisherCardId ? record(all.FINISHER_LINES)[finisherCardId] : undefined;
  const text = typeof own === 'string' ? own : all.QUEST_COMPLETE;
  return typeof text === 'string' ? text.trim() : '';
}
export function validFinisherLines(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= 40 && entries.every(([id, line]) => id.length > 0 && id.length <= 200 && typeof line === 'string' && validChampionLine(line));
}

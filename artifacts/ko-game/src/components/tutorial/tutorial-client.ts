import { TUTORIAL_CATALOG } from '@workspace/game-engine';

/**
 * 실습 카드 구성. 2026-12-09부터 실습 전용 고정 구성을 바로 쓴다(네트워크 필요 없음).
 * 예전에는 실제 공개 카드 목록에서 조건에 맞는 카드를 찾다가, 카드 규칙이 바뀌면 실습이 통째로 열리지 않았다.
 */
export async function fetchTutorialCatalog(_signal?: AbortSignal) {
  return TUTORIAL_CATALOG;
}

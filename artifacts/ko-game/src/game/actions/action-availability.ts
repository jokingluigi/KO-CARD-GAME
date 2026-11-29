import type { GameState } from "../types/game-state";
import type { GameAction } from "./types";
import { executeAction } from "./engine-actions";

const reasons = new WeakMap<GameState, Map<string, string>>();
/** Explain a rejected prerequisite with the same rules used by execution.
 * Probing must never spend resources or modify the authoritative snapshot. */
export function actionUnavailableReason(
  state: GameState,
  action: GameAction,
): string {
  const key = JSON.stringify(action),
    cached = reasons.get(state)?.get(key);
  if (cached !== undefined) return cached;
  const reason = explain(state, action);
  let entries = reasons.get(state);
  if (!entries) reasons.set(state, (entries = new Map()));
  if (entries.size >= 64) entries.delete(entries.keys().next().value!);
  entries.set(key, reason);
  return reason;
}
function explain(state: GameState, action: GameAction): string {
  const result = executeAction(structuredClone(state), action);
  if (!result.success) return result.message;
  const pending = result.state.targetingState;
  if (pending?.active && pending.minTargets > pending.validTargetIds.length)
    return "효과의 조건을 만족하는 선택 가능한 대상이 없습니다.";
  return state.targetingState?.active
    ? "진행 중인 대상 선택을 먼저 완료해 주세요."
    : "현재 선택한 행동의 사용 조건을 충족하지 못했습니다.";
}

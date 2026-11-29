import type { GameState } from "../game";
import { getCardDefinition } from "../game";
import { targetDescription } from "./battle-action-explanation";

/** Read the serialized execution frame, never the card's display name. */
export function targetChoiceProgress(state: GameState) {
  const frame = state.targetingState;
  if (!frame?.active) return null;
  const script = frame.scriptContinuation;
  const steps =
    script?.script.steps.filter(
      (step) =>
        step.type === "SELECT" && step.target.selection === "PLAYER_CHOICE",
    ) ?? [];
  const current = steps.findIndex(
    (step) => step.type === "SELECT" && step.id === script?.selectedResultId,
  );
  const choices = frame.effects
    .map((effect, index) => ({ effect, index }))
    .filter(
      ({ effect }) =>
        effect.type === "STRUCTURED" &&
        effect.target?.selection === "PLAYER_CHOICE",
    );
  const structuredCurrent = choices.findIndex(
    ({ index }) => index === frame.effectIndex,
  );
  const step = steps[current];
  const effect = frame.effects[frame.effectIndex];
  const target =
    step?.type === "SELECT"
      ? step.target
      : effect?.type === "STRUCTURED"
        ? effect.target
        : undefined;
  const stepNumber =
    current >= 0 ? current + 1 : Math.max(1, structuredCurrent + 1);
  const total = steps.length || choices.length || 1;
  const priorIds = script
    ? Object.entries(script.registers)
        .filter(
          ([key, value]) =>
            key !== script.selectedResultId &&
            steps.some((step) => step.type === "SELECT" && step.id === key) &&
            "ids" in value,
        )
        .flatMap(([, value]) => ("ids" in value ? value.ids : []))
    : frame.lastTargetIds;
  const cards = state.players.flatMap((p) => [
    ...p.hand,
    ...p.board.filter((c) => c !== null),
    ...p.graveyard,
  ]);
  const selected = priorIds.map((id) => {
    const card = cards.find((c) => c.instanceId === id);
    return {
      id,
      name: card
        ? ((
            state.cardPool?.find((d) => d.id === card.definitionId) ??
            getCardDefinition(card.definitionId)
          )?.name ?? "선택한 카드")
        : "이동·퇴장한 대상",
    };
  });
  const before = frame.phase === "PRE_COMMIT";
  const rollback = Boolean(frame.playRollback || frame.cancelRestoresPayment);
  return {
    step: stepNumber,
    total,
    target: frame.handAddition
      ? "손패에서 버릴 카드"
      : frame.finisherChoice
        ? "피니셔"
        : targetDescription(target),
    selected,
    selectedIds: [...new Set([...priorIds, ...frame.selectedTargetIds])],
    cost: before
      ? total > 1
        ? "첫 대상 확정 시 비용 지불 · 이후 효과 포기 시 환불 없음"
        : "대상 확정 전 · 아직 비용을 지불하지 않음"
      : rollback
        ? "취소하면 사용 전 카드·골드를 복원"
        : "이미 확정된 효과 · 이후 포기해도 비용·처리된 효과 유지",
    cancelLabel: before
      ? "사용 취소"
      : rollback
        ? "사용 취소·복원"
        : frame.cancelable
          ? "이 효과 건너뛰기"
          : "남은 효과 포기",
  };
}

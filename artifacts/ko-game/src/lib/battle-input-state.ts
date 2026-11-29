export function battleInputState(input: {
  connected: boolean;
  pending: boolean;
  finished: boolean;
  intro: boolean;
  presentation: boolean;
  mulligan: boolean;
  myTurn: boolean;
  choiceOwner?: "self" | "other";
}) {
  const reason = input.finished
    ? "경기가 종료됐어요."
    : !input.connected
      ? "연결을 복구하고 있어요."
      : input.pending
        ? "행동 결과를 서버에서 확인 중이에요."
        : input.intro
          ? "등장 연출이 끝나면 시작해요."
          : input.presentation
            ? "전투 연출 중이에요. 연출 시간은 턴 제한 시간에서 제외돼요."
            : input.mulligan
              ? "시작 손패 교체를 완료해 주세요."
              : input.choiceOwner === "other"
                ? "상대의 대상 선택을 기다리고 있어요."
                : !input.myTurn && input.choiceOwner !== "self"
                  ? "상대 행동을 기다리고 있어요."
                  : null;
  return {
    canAct: reason === null,
    reason,
    label:
      reason ??
      (input.choiceOwner === "self"
        ? "연결됨 · 대상 선택 가능"
        : "연결됨 · 내 행동 가능"),
  };
}

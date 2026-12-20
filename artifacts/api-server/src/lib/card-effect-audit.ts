import type { CardResolution } from "@workspace/game-engine";
import {
  isEffectScriptConfig,
  isStructuredEffects,
  type Analysis,
} from "./structured-effects";

type CardForAudit = {
  id: string;
  text: string;
  keywords: string[];
  effectId: string | null;
  effectConfig: unknown;
};

export type CardEffectAudit = {
  id: string;
  status: "missing" | "review" | "aligned" | "none";
  reason: string;
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** A static discrepancy check, never proof that a match actually executes in a game. */
export function auditCardEffect(
  card: CardForAudit,
  analysis?: Analysis,
  resolution?: CardResolution,
): CardEffectAudit {
  const result = (
    status: CardEffectAudit["status"],
    reason: string,
  ): CardEffectAudit => ({ id: card.id, status, reason });
  // 저장된 ID만 검사하면 검토 구현·표시용 문구 개정·키워드 복구를 놓친다.
  const runtime = resolution?.definition;
  if (resolution?.path.includes("saved-text")) {
    return result(
      "review",
      "표시 문구와 실행 기준 문구가 다릅니다. 관리자가 효과 유지를 선택한 기록을 확인해 주세요.",
    );
  }
  if (
    resolution?.path.some(
      (step) =>
        step === "reviewed-rule" ||
        step === "reviewed-wording" ||
        step === "normalized-wording",
    )
  ) {
    return result(
      "review",
      "엔진의 검토 구현 또는 문구 호환 경로가 적용됩니다. 저장 설정만으로 일치 여부를 판단하지 않으며 경기 검증이 필요합니다.",
    );
  }
  if (!card.text.trim()) {
    return card.effectId || card.keywords.length || runtime?.abilities.length
      ? result("review", "효과 문구는 비어 있지만 실행 설정이 있습니다.")
      : result("none", "효과 문구가 없는 카드입니다.");
  }
  if (
    !analysis ||
    analysis.outcome !== "supported" ||
    analysis.status !== "success"
  ) {
    return result(
      "review",
      "현재 문구 분석기로 효과를 모두 해석할 수 없어 직접 확인이 필요합니다.",
    );
  }
  const missingKeywords = analysis.keywords.filter(
    (keyword) => !(runtime?.keywords ?? card.keywords).includes(keyword),
  );
  if (missingKeywords.length)
    return result(
      "missing",
      `문구에 있는 키워드가 설정에 없습니다: ${missingKeywords.join(", ")}`,
    );

  if (analysis.effects.length === 0) {
    return card.effectId || runtime?.abilities.length
      ? result(
          "review",
          "문구에서 실행 효과가 감지되지 않았지만 효과 설정이 있습니다.",
        )
      : result("none", "문구에서 별도 실행 효과가 감지되지 않았습니다.");
  }
  if (!card.effectId && runtime?.abilities.length) {
    return result(
      "review",
      "저장된 효과 ID는 없지만 엔진 실행 효과가 연결되어 있습니다. 실제 문구와 동작을 확인해 주세요.",
    );
  }
  if (!card.effectId)
    return result(
      "missing",
      "문구에서 실행 효과가 감지됐지만 저장된 효과 ID가 없습니다.",
    );
  if (card.effectId === "STRUCTURED_EFFECTS_V1") {
    if (!isStructuredEffects(card.effectConfig))
      return runtime?.abilities.length
        ? result(
            "review",
            "엔진 실행 효과는 연결되지만 문구 분석기의 형식 검사와 다릅니다. 실행 누락으로 단정하지 않고 별도 검증이 필요합니다.",
          )
        : result("missing", "저장된 구조화 효과가 없거나 형식이 잘못됐습니다.");
    return canonical(analysis.effects) === canonical(card.effectConfig.effects)
      ? result(
          "aligned",
          "문구 분석 결과와 저장된 구조화 효과가 일치합니다. 경기 동작은 별도 확인이 필요합니다.",
        )
      : result(
          "review",
          "문구 분석 결과와 저장된 효과 설정이 다릅니다. 실제 의도와 동작을 확인해 주세요.",
        );
  }
  if (
    card.effectId === "SCRIPT_V1" &&
    !isEffectScriptConfig(card.effectConfig)
  ) {
    return result("missing", "저장된 스크립트 효과 형식이 잘못됐습니다.");
  }
  return result(
    "review",
    "이 카드의 스크립트 또는 기존 효과는 문구와 자동 대조할 수 없습니다.",
  );
}

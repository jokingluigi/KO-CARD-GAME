import type { PublishedCardRecord } from "./published-cards";
import type { CardAbility } from "../effects/types";
/** 관리자 원문과 정확히 일치할 때만 적용하며 공개 여부는 유지한다. */
export const LUKA_CONDITION_TEXT =
  "조건:'헌터' 태그가 있는 카드를 총 5장 냅니다.\n등장:'보물' 태그가 있는 카드들 중에서 무작위로 3장을 선발합니다. 그중 한 장을 골라서 가져옵니다.";
export function reviewedDecember16Abilities(
  card: PublishedCardRecord,
): CardAbility[] | null {
  if (
    card.id !== "ce60cf39-068b-4a14-bb8e-2f2429dc5089" ||
    card.effectId ||
    card.text.replace(/\s/gu, "") !== LUKA_CONDITION_TEXT.replace(/\s/gu, "")
  )
    return null;
  return [
    {
      trigger: "ENTER_FIELD",
      effects: [
        {
          type: "STRUCTURED",
          action: "BUFF",
          values: {
            balance: {
              operation: "DISCOVER_CATALOG",
              count: 3,
              tagsAny: ["보물"],
              standardOnly: true,
            },
          },
        },
      ],
    },
  ];
}

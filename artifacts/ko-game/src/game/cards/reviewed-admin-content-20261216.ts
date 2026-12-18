import type { PublishedCardRecord } from "./published-cards";
import type { BalanceOperation } from "../engine/balance-effects";
import type { CardEffect, StructuredTarget } from "../effects/types";
import type { CardAbility } from "../effects/types";
const TEXTS: Record<string, string> = {
  "f78c73c7-9365-4b74-8e67-760b5c4cc2dc":
    "손에 비용이 1 감소한 무작위 카드를 생성합니다. 이때 만약 손 혹은 덱이 3장 이하라면 비용이 1 감소한 무작위 카드를 추가로 2장 더 생성합니다.(최소 감소 비용 1)",
  "56223c21-1970-49b4-bfd1-faa08680b587":
    "이 카드가 내 필드에 있을 때 내 필드에 '마피아' 태그가 있는 카드들이 생성 혹은 소환될 때 그 카드들에게 +1/+1을 부여합니다.",
  "4bf728eb-8e56-44d0-9511-00f550a5d153":
    "등장:이 카드를 제외한 필드에 있는 모든 선수를 소멸시킵니다.(모든 효과 무시)",
  "595fe36e-03fb-4f31-aaa3-904c999030aa":
    "턴 종료:내 챔피언에게 3 데미지를 주고 내 필드에 있는 무작위 선수 카드 1장에게 공격력을 2 증가시킵니다.",
  "9d31c63d-46db-449b-a992-2de20f8635fe":
    "아군과 상대 필드의 무작위 선수에게 하나씩 '수배'를 겁니다. 해당 카드 중 먼저 리타이어 혹은 파괴당한쪽의 손패에 있는 무작위 선수 2장에게 '수배'를 겁니다.",
  "34016ea5-8a1e-431a-8e47-9c6c7bf8e572":
    "등장:필드에 있는 아군 선수 카드 한 장에게 +1/+1을 부여하고 '지식의 기사'로 임명합니다! 해당 카드에게 다음 효과를 부여합니다.\n지식의 기사:이 카드가 공격을 할 때마다 손패에 비용을 1 감소시킨 무작위 카드를 생성합니다. 이 카드는 손패에 새로운 카드를 생성할 때마다 +1/+1을 얻습니다.",
  "468d3f15-6535-4958-bf86-cd4ced77c272":
    "이 카드가 필드에 있을 때 '수배'가 걸려있는 선수는 피격 당할 때 1 데미지를 추가로 입습니다.",
  "a3b1f2a0-3ea0-4ebd-aff6-4a9deb9a5d81": "퇴장:'사냥'을 손패에 추가합니다.",
  "d89eb1a2-6718-4b66-9043-041700599e07":
    "등장:필드에 있는 상대 선수 카드 하나에게 '수배'를 겁니다.\n'수배'가 걸린 상대 선수 카드가 리타이어할 시, '사냥개 따까리'를 자신의 필드에 소환합니다.",
  "e173c659-de87-4620-beb7-78381a0ee14e":
    "등장:현재 자신이 보유한 골드의 수치와 동일한 비용의 카드를 손에 생성합니다.",
  "28601d92-1260-45a6-a50a-96e7b44480d2":
    "등장:내 손의 카드 하나를 선택해 파괴시킵니다. 그리고 카드보다 비용이 1 높은 무작위 카드를 손패에 생성합니다.(최대 비용은 6)",
};
type Fx = Extract<CardEffect, { type: "STRUCTURED" }>;
const fx = (
  action: Fx["action"],
  target?: StructuredTarget,
  values?: Fx["values"],
): CardEffect => ({ type: "STRUCTURED", action, target, values });
const board = (
  owner: "SELF" | "ENEMY",
  selection: StructuredTarget["selection"] = "PLAYER_CHOICE",
): StructuredTarget => ({
  zone: "BOARD",
  owner,
  cardType: "WRESTLER",
  selection,
  count: 1,
});
const op = (
  operation: BalanceOperation,
  target?: StructuredTarget,
  config: Record<string, unknown> = {},
): CardEffect => fx("BUFF", target, { balance: { operation, ...config } });
/** 관리자 원문과 정확히 일치할 때만 적용하며 공개 여부는 유지한다. */
export const LUKA_CONDITION_TEXT =
  "조건:'헌터' 태그가 있는 카드를 총 5장 냅니다.\n등장:'보물' 태그가 있는 카드들 중에서 무작위로 3장을 선발합니다. 그중 한 장을 골라서 가져옵니다.";
export function reviewedDecember16Abilities(
  card: PublishedCardRecord,
): CardAbility[] | null {
  if (card.effectId) return null;
  if (card.id === "9d31c63d-46db-449b-a992-2de20f8635fe" && card.text.replace(/\s/gu, "") === "아군과 상대 필드의 무작위 선수에게 하나씩 '수배'를 겁니다. 이번 턴 동안 '수배'가 걸린 선수가 리타이어할 때마다 그 선수의 챔피언에게 3 데미지를 줍니다.".replace(/\s/gu, "")) {
    return [{ trigger: "ACTIVE", effects: [op("MARK_DUEL", undefined, { retirementDamage: 3 })] }];
  }
  if (
    TEXTS[card.id] &&
    // 임명 이름만 바뀐 최신 리브도 예전 드로우 효과 스냅샷보다 우선한다.
    (card.text.replaceAll('지식의 사자','지식의 기사').replace(/\s/gu, "") === TEXTS[card.id].replace(/\s/gu, "") ||
      (card.id === "56223c21-1970-49b4-bfd1-faa08680b587" &&
        [
          TEXTS[card.id].replace("있을 때 내 필드", "있을 때 필드"),
          TEXTS[card.id]
            .replace("있을 때 내 필드", "있을 때 필드")
            .replace("내 필드에 있을 때", "아군 필드에 있을 때"),
        ].some(
          (text) => text.replace(/\s/gu, "") === card.text.replace(/\s/gu, ""),
        )))
  ) {
    switch (card.id) {
      case "56223c21-1970-49b4-bfd1-faa08680b587":
        return [
          {
            trigger: "CARD_ENTERED",
            sourceZones: ["BOARD"],
            eventOwner: "SELF",
            condition: { type: "FIELD_ENTRY_CAUSE", causes: ["SUMMON"] },
            effects: [
              fx(
                "BUFF",
                {
                  zone: "BOARD",
                  owner: "SELF",
                  selection: "SAME_TARGET",
                  count: 1,
                  filter: { tagsAny: ["마피아"] },
                },
                { attack: 1, health: 1 },
              ),
            ],
          },
        ];
      case "f78c73c7-9365-4b74-8e67-760b5c4cc2dc":
        return [
          {
            trigger: "ACTIVE",
            effects: [op("EMERGENCY_SUPPLIES", undefined, { minimumCost: 1 })],
          },
        ];

      case "4bf728eb-8e56-44d0-9511-00f550a5d153":
        return [
          { trigger: "ENTER_FIELD", effects: [op("ERASE_OTHER_WRESTLERS")] },
        ];
      case "595fe36e-03fb-4f31-aaa3-904c999030aa":
        return [
          {
            trigger: "TURN_END",
            effects: [
              fx(
                "DAMAGE",
                { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
                { amount: 3 },
              ),
              fx("BUFF", board("SELF", "RANDOM"), { attack: 2, health: 0 }),
            ],
          },
        ];
      case "34016ea5-8a1e-431a-8e47-9c6c7bf8e572":
        return [
          {
            trigger: "ENTER_FIELD",
            effects: [
              op("GRANT_MESSENGER", board("SELF"), {
                kind: "KNOWLEDGE_GENERATE",
                attack: 1,
                health: 1,
              }),
            ],
          },
        ];
      case "468d3f15-6535-4958-bf86-cd4ced77c272":
        return [
          { trigger: "SELF_ENTERED", effects: [], incomingWantedDamageAura: 1 },
        ];
      case "a3b1f2a0-3ea0-4ebd-aff6-4a9deb9a5d81":
        return [
          {
            trigger: "SELF_RETIRE",
            effects: [
              fx("GENERATE", undefined, {
                definitionRef: { id: "028acb4e-71f6-4910-8c52-c51ac6c19552" },
                count: 1,
                destination: "HAND",
              }),
            ],
          },
        ];
      case "d89eb1a2-6718-4b66-9043-041700599e07":
        return [
          {
            trigger: "ENTER_FIELD",
            effects: [fx("ADD_KEYWORD", board("ENEMY"), { keyword: "WANTED" })],
          },
          {
            trigger: "CARD_RETIRED",
            sourceZones: ["BOARD"],
            eventOwner: "ENEMY",
            condition: { type: "REMOVED_TARGET_KEYWORD", keyword: "WANTED" },
            effects: [
              fx("SUMMON", undefined, {
                definitionRef: { id: "a3b1f2a0-3ea0-4ebd-aff6-4a9deb9a5d81" },
                count: 1,
              }),
            ],
          },
        ];
      case "e173c659-de87-4620-beb7-78381a0ee14e":
        return [
          {
            trigger: "ENTER_FIELD",
            effects: [op("GENERATE_REMAINING_GOLD_COST")],
          },
        ];
      case "28601d92-1260-45a6-a50a-96e7b44480d2":
        return [
          {
            trigger: "ENTER_FIELD",
            effects: [
              op("DESTROY_HAND_UPCOST", {
                zone: "HAND",
                owner: "SELF",
                selection: "PLAYER_CHOICE",
                count: 1,
              }),
            ],
          },
        ];
      case "9d31c63d-46db-449b-a992-2de20f8635fe":
        return [{ trigger: "ACTIVE", effects: [op("MARK_DUEL")] }];
    }
  }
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

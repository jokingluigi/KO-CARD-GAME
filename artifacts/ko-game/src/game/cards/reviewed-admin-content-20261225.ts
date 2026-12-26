import type {
  CardAbility,
  CardEffect,
  StructuredTarget,
} from "../effects/types";
import type { PublishedCardRecord } from "./published-cards";

export const CHRISTMAS_CARD_IDS = {
  rudolph: "e9032485-6828-4f8f-a5dd-a189df4a2af0",
  santa: "605bfc88-11aa-4f94-ac3a-1df5be3026e4",
  tree: "20ea7124-cdcc-4574-b4d2-d02eb3f37789",
  purple: "5960e58d-81d4-497b-bf10-f86402111ecb",
  coal: "374dea21-0d86-4a35-9300-06ec8e71ed7a",
  gift: "917c8661-99df-4c9d-8bf0-a61f12d24390",
} as const;
export const CHRISTMAS_TEXTS: Record<string, string> = {
  [CHRISTMAS_CARD_IDS.rudolph]:
    "이 카드가 상대 카드를 리타이어시킬 때마다 이 카드에게 +1/+1을 부여하고, 손패에 '선물 상자'를 추가합니다.",
  [CHRISTMAS_CARD_IDS.santa]:
    "등장:양쪽의 손패를 전부 덱으로 돌려보내고, 양쪽의 손패에 '선물 상자' 5장씩 추가합니다.",
  [CHRISTMAS_CARD_IDS.tree]:
    "내 손패에 비용이 0인 '선물 상자' 3장을 추가합니다.",
  [CHRISTMAS_CARD_IDS.purple]:
    "지속:아군이 데미지를 입을 때마다 33% 확률로 '석탄'을 상대 손패에 추가합니다.",
  [CHRISTMAS_CARD_IDS.coal]: "넌 나쁜 아이구나!",
  [CHRISTMAS_CARD_IDS.gift]:
    "다음 효과 중 하나를 무작위로 발동합니다.\n\n꽝 (20%)\n1. 내 챔피언에게 데미지 2를 줍니다.\n2. 무작위 아군 선수 1장에게 데미지 2를 줍니다.\n3. 손패의 무작위 카드 1장의 비용이 1 증가합니다.\n\n일반 선물 (50%)\n1. 내 챔피언의 체력을 4 회복합니다.\n2. 카드 1장을 뽑고 비용을 1 감소시킵니다.\n3. 무작위 아군 선수 1장에게 +2/+2를 부여합니다.\n4. 손패의 무작위 선수 1장에게 +2/+2를 부여합니다.\n\n고급 선물 (25%)\n1. 무작위 선수 또는 주문 카드 1장을 손패에 생성하고 비용을 2 감소시킵니다.\n2. 다음 턴에 골드를 2 획득합니다.\n3 무작위 상대 선수 1장에게 데미지 4를 줍니다.\n\n특별 선물 (5%)\n1. 무작위 레전더리 혹은 챔피언 등급 카드 1장을 손패에 생성하고 비용을 2 감소시킵니다.",
};
type Fx = Extract<CardEffect, { type: "STRUCTURED" }>;
const fx = (
  action: Fx["action"],
  target?: StructuredTarget,
  values?: Fx["values"],
): Fx => ({ type: "STRUCTURED", action, target, values });
const operation = (
  operation: "CHANCE_EFFECTS" | "CHRISTMAS_HANDS" | "CHRISTMAS_GIFT",
  values: Record<string, unknown> = {},
): Fx => fx("BUFF", undefined, { balance: { operation, ...values } });
const self: StructuredTarget = {
  zone: "BOARD",
  owner: "SELF",
  selection: "SELF",
  count: 1,
};
const gift = (count: number) =>
  fx("GENERATE", undefined, {
    definitionRef: { id: CHRISTMAS_CARD_IDS.gift },
    count,
  });

/** 관리자가 별도로 저장한 설정을 덮어쓰지 않고, 확인한 카드 글만 구현한다. */
export function reviewedDecember25Abilities(
  card: PublishedCardRecord,
): CardAbility[] | null {
  if (
    card.effectId ||
    Object.keys(card.effectConfig ?? {}).some((key) => key !== "effectText")
  )
    return null;
  const expected = CHRISTMAS_TEXTS[card.id];
  if (
    !expected ||
    expected.replace(/\s/gu, "") !== card.text.replace(/\s/gu, "")
  )
    return null;
  switch (card.id) {
    case CHRISTMAS_CARD_IDS.rudolph:
      return [
        {
          trigger: "SOURCE_RETIRED_TARGET",
          effects: [fx("BUFF", self, { attack: 1, health: 1 }), gift(1)],
        },
      ];
    case CHRISTMAS_CARD_IDS.santa:
      return [
        { trigger: "ENTER_FIELD", effects: [operation("CHRISTMAS_HANDS")] },
      ];
    case CHRISTMAS_CARD_IDS.tree:
      return [
        {
          trigger: "ACTIVE",
          effects: [operation("CHRISTMAS_HANDS", { ownOnly: true })],
        },
      ];
    case CHRISTMAS_CARD_IDS.purple:
      return [
        {
          trigger: "SELF_ENTERED",
          effects: [
            fx("REGISTER_LISTENER", undefined, {
              listener: {
                trigger: "DAMAGE_TAKEN",
                owner: "SELF",
                requiresActiveSource: true,
                effect: {
                  action: "BUFF",
                  values: operation("CHANCE_EFFECTS", {
                    percent: 33,
                    effects: [operation("CHRISTMAS_HANDS", { coal: true })],
                  }).values,
                },
              },
            }),
          ],
        },
      ];
    case CHRISTMAS_CARD_IDS.gift:
      return [{ trigger: "ACTIVE", effects: [operation("CHRISTMAS_GIFT")] }];
    // 석탄은 대표님 확정: 사용 비용만 지불하고 소멸하는 무효과 주문이다.
    case CHRISTMAS_CARD_IDS.coal:
      return [];
    default:
      return null;
  }
}

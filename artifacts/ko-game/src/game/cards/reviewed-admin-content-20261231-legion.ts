import type {
  CardAbility,
  CardEffect,
  StructuredTarget,
} from "../effects/types";
import type { PublishedCardRecord } from "./published-cards";

export const LEGION_TEXTS_20261231 = {
  "c99cc107-b244-4973-bfe8-e712c6d504c6":
    "턴 시작:완전히 무작위 주문을 0 비용으로 손패에 생성합니다. (해당 카드는 턴이 끝났을 때 손패에 남아있었다면 소멸시킵니다.)\n지속:주문을 사용할 때마다 이 카드에게 +1/+1을 부여하고, 이 카드가 상대방의 필드에서 체력이 가장 낮은 선수를 공격합니다.",
  "7ded31c4-cdc6-4819-9d4b-6ded652b0238":
    "지속:'실험체' 태그가 있는 카드가 아군 필드에 소환되면 해당 카드의 체력을 1 감소시키고 공격력을 2 증가시킵니다.(체력 최소 감소치 1) 만약 아군 '실험체' 태그 카드가 리타이어하면 무작위 상대에게 1 데미지를 줍니다.",
  "f5f37521-b101-4b95-80b8-6f42fa584829":
    "지속:아군 필드에 '솔져' 혹은 '용병' 태그가 있는 카드가 소환되면, 해당 카드에게 +1/+1을 부여하고, 손패에 있는 무작위 '솔져' 혹은 '용병' 태그 카드 한 장의 비용을 1 감소시킵니다.",
} as const;
type Fx = Extract<CardEffect, { type: "STRUCTURED" }>;
const fx = (
  action: Fx["action"],
  target?: StructuredTarget,
  values?: Fx["values"],
): Fx => ({ type: "STRUCTURED", action, target, values });
const self: StructuredTarget = {
  zone: "BOARD",
  owner: "SELF",
  selection: "SELF",
  count: 1,
};
const clean = (text: string) => text.replace(/\s/gu, "");

/** 검토한 글만 연결하며 회피 횟수 같은 키워드 설정과 비활성 상태는 보존한다. */
export function reviewedLegionAbilities(
  card: PublishedCardRecord,
): CardAbility[] | null {
  const text =
    LEGION_TEXTS_20261231[card.id as keyof typeof LEGION_TEXTS_20261231];
  if (
    !text ||
    clean(card.text) !== clean(text) ||
    card.effectId ||
    Object.keys(card.effectConfig ?? {}).some(
      (key) =>
        key !== "effectText" &&
        !(
          card.id === "f5f37521-b101-4b95-80b8-6f42fa584829" &&
          key === "dodgeCharges"
        ),
    )
  )
    return null;
  switch (card.id) {
    case "c99cc107-b244-4973-bfe8-e712c6d504c6":
      return [
        {
          trigger: "TURN_START",
          sourceZones: ["BOARD"],
          effects: [
            fx("BUFF", undefined, {
              balance: { operation: "GENERATE_TEMPORARY_FREE_TECHNIQUE" },
            }),
          ],
        },
        {
          trigger: "TECHNIQUE_CAST",
          sourceZones: ["BOARD"],
          includeZeroCostTechniques: true,
          effects: [
            fx("BUFF", self, { attack: 1, health: 1 }),
            fx("BUFF", undefined, {
              balance: { operation: "ATTACK_LOWEST_HEALTH_ENEMY" },
            }),
          ],
        },
      ];
    case "7ded31c4-cdc6-4819-9d4b-6ded652b0238":
      return [
        {
          trigger: "CARD_ENTERED",
          sourceZones: ["BOARD"],
          eventOwner: "SELF",
          effects: [
            fx(
              "BUFF",
              {
                ...self,
                selection: "SAME_TARGET",
                cardType: "WRESTLER",
                filter: { tagsAny: ["실험체"] },
              },
              { attack: 2, health: -1, healthMinimum: 1 },
            ),
          ],
        },
        {
          trigger: "CARD_RETIRED",
          sourceZones: ["BOARD"],
          eventOwner: "SELF",
          condition: { type: "REMOVED_TARGET_TAG", tag: "실험체" },
          effects: [
            fx(
              "DAMAGE",
              {
                zone: "CHARACTER",
                owner: "ENEMY",
                selection: "RANDOM",
                count: 1,
              },
              { amount: 1 },
            ),
          ],
        },
      ];
    case "f5f37521-b101-4b95-80b8-6f42fa584829":
      return [
        {
          trigger: "CARD_ENTERED",
          sourceZones: ["BOARD"],
          eventOwner: "SELF",
          condition: { type: "EVENT_TARGET_TAGS", tagsAny: ["솔져", "용병"] },
          effects: [
            fx(
              "BUFF",
              { ...self, selection: "SAME_TARGET", cardType: "WRESTLER" },
              { attack: 1, health: 1 },
            ),
            fx(
              "REDUCE_COST",
              {
                zone: "HAND",
                owner: "SELF",
                selection: "RANDOM",
                count: 1,
                filter: { tagsAny: ["솔져", "용병"] },
              },
              { amount: 1 },
            ),
          ],
        },
      ];
    default:
      return null;
  }
}

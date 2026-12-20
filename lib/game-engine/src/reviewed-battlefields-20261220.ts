import type { BattlefieldEffect } from "./battlefield-catalog";
/** 2026-12-20 운영 관리자의 전장 글. 문구가 달라지면 자동으로 새 효과라고 주장하지 않는다. */
export const reviewedBattlefieldsDecember20: Array<{
  id: string;
  text: string;
  effect: BattlefieldEffect;
}> = [
  {
    id: "silent-cathedral",
    text: "선수 카드가 침묵되면 해당 카드에게 +2/+2를 부여합니다.",
    effect: {
      type: "BUFF_SILENCED",
    },
  },
  {
    id: "nameless-grave",
    text: "선수 카드가 묘지로 가면 해당 카드의 복제본을 추가로 묘지로 보냅니다.",
    effect: {
      type: "COPY_GRAVE",
    },
  },
  {
    id: "lawless-ring",
    text: "필드의 모든 선수가 상시 '러쉬'를 얻습니다.",
    effect: {
      type: "GRANT_RUSH",
    },
  },
  {
    id: "all-in",
    text: "필드에 있는 모든 선수가 상시 기습을 얻습니다.",
    effect: {
      type: "GRANT_SURPRISE",
    },
  },
  {
    id: "double-delivery",
    text: "드로우 할 때 추가로 한 장 더 드로우합니다.",
    effect: {
      type: "EXTRA_DRAW",
    },
  },
  {
    id: "backstage-supply",
    text: "자신의 턴 종료시 손에 무작위 카드를 추가합니다.",
    effect: {
      type: "GENERATE_END",
    },
  },
  {
    id: "waiting-room",
    text: "자신의 턴 종료시 손패의 모든 선수에게 +1/+1을 부여합니다.",
    effect: {
      type: "BUFF_HAND_END",
      attack: 1,
      health: 1,
    },
  },
  {
    id: "one-way",
    text: "선수 카드가 선수 카드를 공격시 반격 데미지가 없습니다.",
    effect: {
      type: "NO_RETALIATION",
    },
  },
  {
    id: "black-market",
    text: "매 턴 시작시 모든 손패의 카드의 비용을 3으로 만듭니다. 첫 카드를 낸 후 나머지 손패들을 원래 비용으로 되돌립니다.",
    effect: {
      type: "FIRST_CARD_COST",
    },
  },
  {
    id: "a0d52e24-be03-48e7-a127-f6565a5f7c94",
    text: "선수 카드가 리타이어 할 시 최대 체력과 공격력을 2씩 깍고 부활시킵니다.",
    effect: {
      type: "REVIVE_WEAKER",
    },
  },
  {
    id: "659b0052-02ad-4461-a77f-9a5c25ecd469",
    text: "자신의 턴 종료시 손에 완전히 무작위 카드를 생성합니다.",
    effect: {
      type: "GENERATE_FULL_END",
    },
  },
  {
    id: "addbad01-1897-406a-af29-5317879aad22",
    text: "필드에 있는 모든 선수가 상시 '수배'를 얻습니다.",
    effect: {
      type: "GRANT_WANTED",
    },
  },
  {
    id: "233af4e1-3d50-4934-9c2c-5c3265f03122",
    text: "내 선수 카드가 리타이어 하거나 주문 카드를 사용하면 해당 카드를 덱에 섞어 넣습니다.",
    effect: {
      type: "RECYCLE",
    },
  },
  {
    id: "a385d618-36ee-43c1-80ca-37735546ac7c",
    text: "이번 게임은 전장 효과가 없습니다! 만세!",
    effect: {
      type: "NONE",
    },
  },
  {
    id: "66c59e7f-bbfd-4e4c-95c3-71c66599dc5c",
    text: "아군 선수 카드가 리타이어하거나 파괴되면 챔피언이 2 데미지를 입습니다.",
    effect: {
      type: "LOSS_DAMAGE",
    },
  },
  {
    id: "357b1d5e-c3b6-455d-9f38-72ab07efb1ea",
    text: "양 챔피언의 체력을 1로 만듭니다!",
    effect: {
      type: "SET_CHAMPIONS_ONE",
    },
  },
  {
    id: "217292cf-bf2c-4f1f-8ffe-b7d967c4a22b",
    text: "데미지가 2배가 됩니다.",
    effect: {
      type: "DOUBLE_DAMAGE",
    },
  },
  {
    id: "c59a2e1d-8cc9-46ff-a5b4-5f6e9f0b1cf2",
    text: "선수 카드가 필드에 나오거나 소환 될 때 +2/+2를 부여합니다.",
    effect: {
      type: "BUFF_ENTRY",
    },
  },
  {
    id: "69d5bd3b-3547-4e9c-a999-5d04cc4fc32d",
    text: "주문 카드 사용시 손패에 비용이 1 증가한 해당 카드의 복제본을 생성합니다.",
    effect: {
      type: "COPY_SPELL",
    },
  },
  {
    id: "cf52fa81-be06-4848-875a-268bba5d13cb",
    text: "10턴째마다 필드에 있는 모든 선수 카드를 파괴합니다!(이 효과는 모든 효과를 무시하고 발동합니다.)",
    effect: {
      type: "NUKE_TENTH",
    },
  },
];

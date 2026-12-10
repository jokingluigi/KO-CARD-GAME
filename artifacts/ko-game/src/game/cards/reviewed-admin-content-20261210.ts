import { MAX_HAND_SIZE } from "../rules/constants";
import type { PublishedCardRecord } from "./published-cards";
import type {
  CardAbility,
  CardEffect,
  StructuredTarget,
} from "../effects/types";

/** 2026-12-10 관리자 최신 효과 글과 정확히 일치할 때만 연결한다. */
const TEXTS: Record<string, string> = {
  "cb18bb12-107d-4eaa-8c43-5dce24a4cec7":
    "등장:필드에 있는 'KO' 태그가 있는 선수 카드들의 공격력을 1 증가시킵니다.(L)/\n등장:내 손패에 있는 'KO' 태그가 있는 선수 카드들의 공격력을 1 증가시킵니다.(R)",
  "dcb98f4e-3a3a-4c42-9e96-c5481ce4c49b":
    "손패에 있는 카드들을 원하는 만큼 선택하고, 선택한 카드들을 전부 덱으로 보내고 섞은 다음 그 카드 수 만큼 드로우합니다. 아군의 '아르겐튬 발테리우스'가 덱에 있다면 그 카드를 드로우합니다.",
  "b22d740a-2f4f-4647-9889-f9b94e571569":
    "자신의 묘지에서 원하는 선수 카드를 손패로 가져옵니다. 아군의 '아르겐튬 발테리우스'가 어디에 있든 그 카드에게 회피를 부여합니다.",
  "f954e9f9-8fbe-452b-9ec3-1718e52dae0c":
    "필드에 있는 선택한 아군 선수 카드에게 치유를 부여합니다. 아군의 '아르겐튬 발테리우스'가 어디에 있든 그 카드의 체력을 2 증가시킵니다.",
  "6754edbb-3139-46cb-9d7c-51c5c5591679":
    "필드에 있는 모든 선수 카드에게 '기절'과 '침묵'을 걸고, '프로젝트 P(폭주)'를 소환합니다.",
  "d8b9218d-c30e-4784-aa31-3ad8d36976e0":
    "선택한 상대 선수 카드를 파괴합니다. 아군의 '아르겐튬 발테리우스'가 어디에 있든 그 카드의 공격력을 2 증가시킵니다.",
  "112e3ae4-5795-4e7d-b693-d0eed0bdd42c":
    "선택한 상대 선수 카드의 공격력을 2 낮추고, 그 후 선택한 아군 선수 카드에게 낮춘 만큼의 공격력을 부여합니다. 아군의 '아르겐튬 발테리우스'가 어디에 있든 그 카드에게 기습을 부여합니다.",
  "1aa3c528-93d2-497d-b57d-6df5e5e2dc36":
    "선택한 상대 선수 카드를 기절시킵니다. 그리고 '얼어있는 도적왕'을 소환합니다. 아군의 '아르겐튬 발테리우스'가 어디에 있든 그 카드의 비용을 1 감소시킵니다.",
  "0406315b-73fc-482f-8e34-cf53863a3ebe":
    "이 카드가 필드에 소환될 때 필드에 있는 이 카드를 제외한 모든 선수 카드를 침묵시킵니다.\n턴 종료:필드에 있는 모든 '실험체' 태그가 있는 카드들을 흡수합니다. 만약 대상 카드가 없다면 자신의 손패에 있는 선수 카드들 중 무작위로 하나를 흡수합니다.\n퇴장:아군 챔피언에게 99 데미지를 가합니다.",
  "5947a530-edb1-40da-9de8-57b32f9b180d":
    "등장:내 필드에 있는 이 카드를 제외한 카드 중 비용이 가장 높은 카드의 텍스트를 복제합니다.(등장 효과일 경우 즉시 발동시킵니다.) 그 후 상대 필드에 있는 카드 중 가장 비용이 높은 카드의 텍스트도 추가로 복제합니다.(등장 효과일 경우 즉시 발동시킵니다.)",
  "847bb320-0794-4e67-8902-aa86be5b30e4":
    "등장:선택한 아군 선수 카드에게 '치유'를 부여합니다.\n이 카드가 필드에 있을 때 아군이 체력을 회복하면 해당 아군의 체력을 1 증가시킵니다.",
  "0577c01d-dc69-4b70-a6e0-e87589e754e5":
    "등장 & 턴 시작:'솔져' 혹은 '용병' 태그가 붙어있는 에픽 등급 이하의 무작위 카드를 비용을 1 감소시켜서 손패에 추가합니다. 만약 아군 필드에 '군주' 태그가 있는 선수 카드가 있다면 해당 카드에게 +1/+1을 추가로 부여합니다.\n이 카드가 상대 선수 카드를 리타이어시킬 때마다 이 카드와 필드에 있는 아군 '솔져' 혹은 '용병' 태그가 붙어있는 카드에게 +1/+1을 부여합니다.",
  "ec5e966c-15ac-4d03-96f8-99014365c47a":
    "턴 종료:아군 필드에 있는 '실험체' 태그가 있는 선수 카드를 흡수합니다. 만약 아군 필드에 해당 카드들이 없다면 손패에 있는 '실험체' 태그가 있는 선수 카드를 흡수합니다. 선수 카드를 흡수할 때마다 '회피'를 얻습니다.",
  "b8f73ffd-5baa-4821-8d87-9c9f0fdfc6f3":
    "등장:필드와 손패에 있는 이 카드를 제외한 모든 '실험체' 태그를 가진 카드를 침묵시키고, 해당 카드들에게 +1/+1을 부여합니다.\n퇴장:'프로젝트 P(탈피)'를 소환합니다. 그리고 아군 필드에 있는 다른 '실험체' 태그가 있는 선수 카드 중 무작위로 하나를 소환한 카드에게 흡수시킵니다.",
  "198d8746-11f7-48c0-8933-feb4f69e6c2e":
    "등장:필드에 있는 비용이 가장 낮은 아군 선수 카드의 텍스트를 복제합니다.(등장 효과일 경우 즉시 발동시킵니다.)",
};
const VALTERIUS = "258fd81b-bd7a-443e-9436-ef398f416b81";
const self: StructuredTarget = {
  zone: "BOARD",
  owner: "SELF",
  selection: "SELF",
  count: 1,
};
const board = (
  owner: StructuredTarget["owner"],
  selection: StructuredTarget["selection"] = "ALL",
): StructuredTarget => ({
  zone: "BOARD",
  owner,
  cardType: "WRESTLER",
  selection,
  count: selection === "ALL" ? 8 : 1,
});
type Values = Extract<CardEffect, { type: "STRUCTURED" }>["values"];
const fx = (
  action: Extract<CardEffect, { type: "STRUCTURED" }>["action"],
  target?: StructuredTarget,
  values?: Values,
): CardEffect => ({ type: "STRUCTURED", action, target, values });
const op = (
  operation: string,
  target?: StructuredTarget,
  config: Record<string, unknown> = {},
): CardEffect =>
  fx("BUFF", target, { balance: { operation, ...config } } as Values);
const enter = (...effects: CardEffect[]): CardAbility[] => [
  { trigger: "ENTER_FIELD", effects },
];
const valterius: StructuredTarget = {
  zones: ["HAND", "DECK", "BOARD"],
  owner: "SELF",
  cardType: "WRESTLER",
  selection: "ALL",
  count: 100,
  filter: { definitionRef: { id: VALTERIUS } },
};
/** 복제의 등장 발동은 기본 규칙이다. 중복 안내 문장의 유무로 효과가 달라지지 않는다. */
function textCopyRule(text:string):string {
  return text.replace(/\((?:등장|출현)\s*효과일\s*경우\s*즉시\s*발동시킵니다\.?\)/gu,'').replace(/\s/gu,'').replace(/^출현[:：]/u,'등장:');
}
const FIELD_COPY_RULES = [
  {text:TEXTS['5947a530-edb1-40da-9de8-57b32f9b180d'],copies:[{owner:'SELF',direction:'DESC'},{owner:'ENEMY',direction:'DESC'}]},
  {text:TEXTS['198d8746-11f7-48c0-8933-feb4f69e6c2e'],copies:[{owner:'SELF',direction:'ASC'}]},
].map(rule=>({...rule,text:textCopyRule(rule.text)}));
export function reviewedDecember10Abilities(
  card: PublishedCardRecord,
): CardAbility[] | null {
  const copiedRule=card.cardType==='WRESTLER'?FIELD_COPY_RULES.find(rule=>rule.text===textCopyRule(card.text)):undefined;
  if(copiedRule)return enter(...copiedRule.copies.map(config=>op('COPY_FIELD_TEXT',undefined,config)));
  if (
    !TEXTS[card.id] ||
    TEXTS[card.id].replace(/\s/gu, "") !== card.text.replace(/\s/gu, "")
  )
    return null;
  switch (card.id) {
    case "cb18bb12-107d-4eaa-8c43-5dce24a4cec7":
      return [
        {
          trigger: "POSITION",
          boardSlots: [0, 1],
          effects: [
            fx(
              "BUFF",
              { ...board("ALL"), filter: { tagsAny: ["KO"] } },
              { attack: 1 },
            ),
          ],
        },
        {
          trigger: "POSITION",
          boardSlots: [2, 3],
          effects: [
            fx(
              "BUFF",
              {
                zone: "HAND",
                owner: "SELF",
                cardType: "WRESTLER",
                selection: "ALL",
                count: 100,
                filter: { tagsAny: ["KO"] },
              },
              { attack: 1 },
            ),
          ],
        },
      ];
    case "0577c01d-dc69-4b70-a6e0-e87589e754e5": {
      const generate = op("GENERATE_RANDOM_MATCH", undefined, {
        tagsAny: ["솔져", "용병"],
        rarities: ["NORMAL", "EPIC"],
        standardOnly: true,
        costReduction: 1,
        buffIfAllyTag: "군주",
        conditionalAttack: 1,
        conditionalHealth: 1,
      });
      return [
        { trigger: "ENTER_FIELD", effects: [generate] },
        { trigger: "TURN_START", effects: [generate] },
        {
          trigger: "SOURCE_RETIRED_TARGET",
          effects: [
            fx("BUFF", self, { attack: 1, health: 1 }),
            fx(
              "BUFF",
              {
                ...board("SELF"),
                filter: { tagsAny: ["솔져", "용병"], excludeSource: true },
              },
              { attack: 1, health: 1 },
            ),
          ],
        },
      ];
    }
    case "5947a530-edb1-40da-9de8-57b32f9b180d":
      return enter(
        op("COPY_FIELD_TEXT", undefined, { owner: "SELF", direction: "DESC" }),
        op("COPY_FIELD_TEXT", undefined, { owner: "ENEMY", direction: "DESC" }),
      );
    case "198d8746-11f7-48c0-8933-feb4f69e6c2e":
      return enter(
        op("COPY_FIELD_TEXT", undefined, { owner: "SELF", direction: "ASC" }),
      );
    case "847bb320-0794-4e67-8902-aa86be5b30e4":
      return [
        ...enter(
          fx("ADD_KEYWORD", board("SELF", "PLAYER_CHOICE"), {
            keyword: "REGEN",
          }),
        ),
        { trigger: "SELF_ENTERED", healedAllyHealthGrowth: 1, effects: [] },
      ];
    case "f954e9f9-8fbe-452b-9ec3-1718e52dae0c":
      return [
        {
          trigger: "ACTIVE",
          effects: [
            fx("ADD_KEYWORD", board("SELF", "PLAYER_CHOICE"), {
              keyword: "REGEN",
            }),
            fx("BUFF", valterius, { health: 2 }),
          ],
        },
      ];
    case "d8b9218d-c30e-4784-aa31-3ad8d36976e0":
      return [
        {
          trigger: "ACTIVE",
          effects: [
            fx("DESTROY", board("ENEMY", "PLAYER_CHOICE")),
            fx("BUFF", valterius, { attack: 2 }),
          ],
        },
      ];
    case "b22d740a-2f4f-4647-9889-f9b94e571569":
      return [
        {
          trigger: "ACTIVE",
          effects: [
            fx("MOVE_TO_HAND", {
              zone: "GRAVEYARD",
              owner: "SELF",
              cardType: "WRESTLER",
              selection: "PLAYER_CHOICE",
              count: 1,
            }),
            fx("ADD_KEYWORD", valterius, { keyword: "DODGE" }),
          ],
        },
      ];
    case "1aa3c528-93d2-497d-b57d-6df5e5e2dc36":
      return [
        {
          trigger: "ACTIVE",
          effects: [
            fx("STUN", board("ENEMY", "PLAYER_CHOICE")),
            fx("SUMMON", undefined, {
              definitionRef: { id: "f23e7cd4-eb5e-449d-98e8-4d958e0d803e" },
              count: 1,
            }),
            fx("REDUCE_COST", valterius, { amount: 1 }),
          ],
        },
      ];
    case "112e3ae4-5795-4e7d-b693-d0eed0bdd42c":
      return [
        {
          trigger: "ACTIVE",
          effects: [
            op("TRANSFER_ENEMY_ATTACK", board("ENEMY", "PLAYER_CHOICE"), {
              amount: 2,
            }),
            fx("ADD_KEYWORD", valterius, { keyword: "SURPRISE" }),
          ],
        },
      ];
    case "dcb98f4e-3a3a-4c42-9e96-c5481ce4c49b":
      return [
        {
          trigger: "ACTIVE",
          effects: [
            op("EXCHANGE_SELECTED_HAND", {
              zone: "HAND",
              owner: "SELF",
              selection: "PLAYER_CHOICE",
              count: MAX_HAND_SIZE,
              minTargets: 0,
              maxTargets: MAX_HAND_SIZE,
            }),
            op("DRAW_NAMED_FROM_DECK", undefined, { definitionId: VALTERIUS }),
          ],
        },
      ];
    case "b8f73ffd-5baa-4821-8d87-9c9f0fdfc6f3": {
      return [
        ...enter(op("P_PREPARE_EXPERIMENTS")),
        {
          trigger: "SELF_RETIRE",
          effects: [
            fx("SUMMON", undefined, {
              definitionRef: { id: "ec5e966c-15ac-4d03-96f8-99014365c47a" },
              count: 1,
            }),
            op("P_ABSORB_AFTER_SUMMON"),
          ],
        },
      ];
    }
    case "ec5e966c-15ac-4d03-96f8-99014365c47a":
      return [
        {
          trigger: "TURN_END",
          effects: [
            op("P_ABSORB_BATCH", undefined, {
              mode: "ALLY_EXPERIMENTS",
              dodge: true,
            }),
          ],
        },
      ];
    case "6754edbb-3139-46cb-9d7c-51c5c5591679":
      return [
        {
          trigger: "ACTIVE",
          effects: [
            fx("STUN", board("ALL")),
            fx("SILENCE", board("ALL")),
            fx("SUMMON", undefined, {
              definitionRef: { id: "0406315b-73fc-482f-8e34-cf53863a3ebe" },
              count: 1,
            }),
          ],
        },
      ];
    case "0406315b-73fc-482f-8e34-cf53863a3ebe":
      return [
        {
          trigger: "SELF_ENTERED",
          effects: [
            fx("SILENCE", { ...board("ALL"), filter: { excludeSource: true } }),
          ],
        },
        {
          trigger: "TURN_END",
          effects: [
            op("P_ABSORB_BATCH", undefined, {
              mode: "ALL_EXPERIMENTS_OR_RANDOM_HAND",
            }),
          ],
        },
        {
          trigger: "SELF_RETIRE",
          effects: [
            fx(
              "DAMAGE",
              { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 },
              { amount: 99 },
            ),
          ],
        },
      ];
    default:
      return null;
  }
}

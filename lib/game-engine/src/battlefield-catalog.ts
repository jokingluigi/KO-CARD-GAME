import { reviewedBattlefieldsDecember20 } from "./reviewed-battlefields-20261220";
/** 관리자 화면·저장 검증·게임 엔진이 공유하는 전장 효과 정의. */
export const BATTLEFIELD_EFFECT_TYPES = [
  ...(
    [
      "BUFF_SILENCED",
      "COPY_GRAVE",
      "EXTRA_DRAW",
      "GENERATE_END",
      "FIRST_CARD_COST",
      "REVIVE_WEAKER",
      "GENERATE_FULL_END",
      "GRANT_WANTED",
      "RECYCLE",
      "NONE",
      "LOSS_DAMAGE",
      "SET_CHAMPIONS_ONE",
      "DOUBLE_DAMAGE",
      "BUFF_ENTRY",
      "COPY_SPELL",
      "NUKE_TENTH",
    ] as const
  ).map((type) => ({
    type,
    label: (
      {
        BUFF_SILENCED: "침묵 후 강화",
        COPY_GRAVE: "묘지 복제",
        EXTRA_DRAW: "드로우 추가",
        GENERATE_END: "턴 종료 생성",
        FIRST_CARD_COST: "첫 카드 비용",
        REVIVE_WEAKER: "약화 부활",
        GENERATE_FULL_END: "턴 종료 완전 무작위 생성",
        GRANT_WANTED: "전체 수배",
        RECYCLE: "덱 순환",
        NONE: "효과 없음",
        LOSS_DAMAGE: "아군 퇴장 시 데미지",
        SET_CHAMPIONS_ONE: "양 챔피언 체력 1",
        DOUBLE_DAMAGE: "데미지 두 배",
        BUFF_ENTRY: "등장·소환 강화",
        COPY_SPELL: "주문 복제",
        NUKE_TENTH: "10턴마다 전체 파괴",
      } as const
    )[type],
  })),
  { type: "SUPPRESS_ENTER", label: "등장 효과 금지" },
  { type: "SUPPRESS_RETIRE", label: "자신의 퇴장 효과 금지" },
  { type: "GRANT_RUSH", label: "전체 선수 러쉬" },
  { type: "GRANT_SURPRISE", label: "전체 선수 기습" },
  { type: "DRAW_START", label: "턴 시작 추가 드로우" },
  { type: "REFILL_HAND", label: "턴 종료 손패 보충" },
  { type: "BUFF_HAND_END", label: "턴 종료 손패 선수 강화" },
  { type: "NO_RETALIATION", label: "일반 공격 반격 없음" },
  { type: "WRESTLER_COST", label: "선수 지불 비용 고정" },
  { type: "HEAL_START", label: "턴 시작 챔피언 회복" },
  { type: "DAMAGE_END", label: "턴 종료 자기 챔피언 데미지" },
  { type: "GOLD_START", label: "턴 시작 추가 골드" },
  { type: "BUFF_BOARD_END", label: "턴 종료 필드 선수 강화" },
] as const;
export type BattlefieldEffectType =
  (typeof BATTLEFIELD_EFFECT_TYPES)[number]["type"];
export type BattlefieldEffect =
  | {
      type:
        | "SUPPRESS_ENTER"
        | "SUPPRESS_RETIRE"
        | "GRANT_RUSH"
        | "GRANT_SURPRISE"
        | "NO_RETALIATION"
        | "BUFF_SILENCED"
        | "COPY_GRAVE"
        | "EXTRA_DRAW"
        | "GENERATE_END"
        | "FIRST_CARD_COST"
        | "REVIVE_WEAKER"
        | "GENERATE_FULL_END"
        | "GRANT_WANTED"
        | "RECYCLE"
        | "NONE"
        | "LOSS_DAMAGE"
        | "SET_CHAMPIONS_ONE"
        | "DOUBLE_DAMAGE"
        | "BUFF_ENTRY"
        | "COPY_SPELL"
        | "NUKE_TENTH";
    }
  | {
      type:
        | "DRAW_START"
        | "REFILL_HAND"
        | "WRESTLER_COST"
        | "HEAL_START"
        | "DAMAGE_END"
        | "GOLD_START";
      amount: number;
    }
  | {
      type: "BUFF_HAND_END" | "BUFF_BOARD_END";
      attack: number;
      health: number;
    };
export interface BattlefieldRule {
  id: string;
  name: string;
  text: string;
  enabled: boolean;
  weight: number;
  effect: BattlefieldEffect | null;
}
export interface BattlefieldCatalog {
  revision: number;
  rules: BattlefieldRule[];
}
export function battlefieldAmountRange(type: BattlefieldEffectType) {
  return {
    min: type === "WRESTLER_COST" ? 0 : 1,
    max:
      type === "DRAW_START"
        ? 5
        : type === "DAMAGE_END"
          ? 5
          : type === "GOLD_START"
            ? 6
            : type === "WRESTLER_COST"
              ? 9
              : 10,
  };
}
export function defaultBattlefieldEffect(
  type: BattlefieldEffectType,
): BattlefieldEffect {
  if (type === "BUFF_HAND_END" || type === "BUFF_BOARD_END")
    return { type, attack: 1, health: 1 };
  if (
    [
      "DRAW_START",
      "REFILL_HAND",
      "WRESTLER_COST",
      "HEAL_START",
      "DAMAGE_END",
      "GOLD_START",
    ].includes(type)
  )
    return {
      type,
      amount: type === "REFILL_HAND" || type === "WRESTLER_COST" ? 3 : 1,
    } as BattlefieldEffect;
  return { type } as BattlefieldEffect;
}
export function battlefieldDescription(effect: BattlefieldEffect): string {
  switch (effect.type) {
    case "SUPPRESS_ENTER":
      return "선수의 등장 효과가 발동하지 않습니다.";
    case "SUPPRESS_RETIRE":
      return "선수 자신의 퇴장 효과가 발동하지 않습니다.";
    case "GRANT_RUSH":
      return "필드의 모든 선수가 러쉬를 얻습니다.";
    case "GRANT_SURPRISE":
      return "필드의 모든 선수가 기습을 얻습니다.";
    case "DRAW_START":
      return `자기 턴 시작에 카드 ${effect.amount}장을 추가로 뽑습니다.`;
    case "REFILL_HAND":
      return `자기 턴 종료에 손패가 최소 ${effect.amount}장이 되도록 뽑습니다.`;
    case "BUFF_HAND_END":
      return `자기 턴 종료에 손패의 모든 선수에게 +${effect.attack}/+${effect.health}을 부여합니다.`;
    case "NO_RETALIATION":
      return "선수의 일반 공격에서 반격 피해를 받지 않습니다.";
    case "WRESTLER_COST":
      return `손패의 선수 카드 기본 지불 비용이 ${effect.amount}이 됩니다. 다음 선수 무료 효과는 유지됩니다.`;
    case "HEAL_START":
      return `자기 턴 시작에 자기 챔피언의 체력을 ${effect.amount} 회복합니다.`;
    case "DAMAGE_END":
      return `자기 턴 종료에 자기 챔피언이 ${effect.amount} 데미지를 받습니다.`;
    case "GOLD_START":
      return `자기 턴 시작에 골드 ${effect.amount}를 추가로 얻습니다.`;
    case "BUFF_BOARD_END":
      return `자기 턴 종료에 필드의 모든 아군 선수에게 +${effect.attack}/+${effect.health}을 부여합니다.`;
  }
  const reviewed = reviewedBattlefieldsDecember20.find(
    (r) => r.effect.type === effect.type,
  );
  if (reviewed) return reviewed.text;
  throw Error("알 수 없는 전장 효과입니다.");
}
const presets: [string, string, BattlefieldEffect][] = [
  ["silent-cathedral", "침묵의 성당", { type: "SUPPRESS_ENTER" }],
  ["nameless-grave", "이름 없는 묘지", { type: "SUPPRESS_RETIRE" }],
  ["lawless-ring", "무법의 링", { type: "GRANT_RUSH" }],
  ["all-in", "전원 난입", { type: "GRANT_SURPRISE" }],
  ["double-delivery", "두 배 배송", { type: "DRAW_START", amount: 1 }],
  ["backstage-supply", "백스테이지 보급소", { type: "REFILL_HAND", amount: 3 }],
  [
    "waiting-room",
    "출연 대기실",
    { type: "BUFF_HAND_END", attack: 1, health: 1 },
  ],
  ["one-way", "일방통행", { type: "NO_RETALIATION" }],
  ["black-market", "암시장 균일가", { type: "WRESTLER_COST", amount: 3 }],
];
/** 새 글을 구현할 때 이 검토 목록에 정확한 문구와 실행 효과를 함께 추가한다. */
export const REVIEWED_BATTLEFIELDS: Array<{
  id?: string;
  text: string;
  effect: BattlefieldEffect;
}> = [
  ...reviewedBattlefieldsDecember20,
  ...presets.map(([id, , effect]) => ({
    id,
    text: battlefieldDescription(effect),
    effect,
  })),
  // 관리자 글의 새 구현은 여기에 추가한다. 기본 추첨 목록을 새로 만들지는 않는다.
];
const normalizeBattlefieldText = (text: string) => text.replace(/\s+/gu, "");
export function reviewedBattlefieldEffect(
  text: string,
): BattlefieldEffect | null {
  const reviewed = REVIEWED_BATTLEFIELDS.find(
    (item) =>
      normalizeBattlefieldText(item.text) === normalizeBattlefieldText(text),
  );
  return reviewed ? { ...reviewed.effect } : null;
}
export function defaultBattlefieldRules(): BattlefieldRule[] {
  return presets.map(([id, name, effect]) => ({
    id,
    name,
    text: battlefieldDescription(effect),
    enabled: true,
    weight: 1,
    effect: { ...effect },
  }));
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}
/** 알 수 없는 처리나 실행 코드를 받지 않고, 구현된 효과 설정만 허용한다. */
export function parseBattlefieldRules(value: unknown): BattlefieldRule[] {
  if (!Array.isArray(value) || value.length > 100)
    throw Error("전장은 최대 100개까지 저장할 수 있습니다.");
  const ids = new Set<string>();
  return value.map((raw) => {
    if (
      !object(raw) ||
      typeof raw.id !== "string" ||
      !/^[a-z0-9][a-z0-9-]{0,79}$/.test(raw.id) ||
      ids.has(raw.id)
    )
      throw Error("전장 식별자가 잘못되었거나 중복되었습니다.");
    ids.add(raw.id);
    if (
      typeof raw.name !== "string" ||
      !raw.name.trim() ||
      raw.name.trim().length > 80
    )
      throw Error("전장 이름은 1~80자로 입력해 주세요.");
    if (typeof raw.enabled !== "boolean" || !integer(raw.weight, 1, 100))
      throw Error("추첨 여부와 추첨 비중(1~100)을 확인해 주세요.");
    if (typeof raw.text !== "string" || raw.text.length > 3000)
      throw Error("전장 효과 글은 3,000자 이내로 입력해 주세요.");
    // 관리자가 보낸 실행 설정은 신뢰하지 않는다. 저장한 글과 검토된 구현이 일치해야 한다.
    const effect = reviewedBattlefieldEffect(raw.text);
    if (raw.enabled && !effect)
      throw Error(
        "아직 구현되지 않은 효과입니다. 추첨에서 제외한 상태로 저장하고 구현을 요청해 주세요.",
      );
    return {
      id: raw.id,
      name: raw.name.trim(),
      text: raw.text,
      enabled: raw.enabled,
      weight: raw.weight,
      effect,
    };
  });
}
export function parseBattlefieldCatalog(value: unknown): BattlefieldCatalog {
  if (!object(value) || !integer(value.revision, 0, 2147483646))
    throw Error("설정 버전을 확인해 주세요. 새로 불러온 뒤 저장해 주세요.");
  return {
    revision: value.revision,
    rules: parseBattlefieldRules(value.rules),
  };
}

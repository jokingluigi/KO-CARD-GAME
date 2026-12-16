import type { ChampionQuestCondition } from "./champion-quest-conditions";
/** 맨 앞의 '조건:'은 효과 발동 조건이 아니라 손패 사용 조건이다. 해석하지 못하면 허용하지 않는다. */
export function cardPlayConditionFromText(
  text: string,
): { text: string; condition: ChampionQuestCondition | null } | null {
  const head = text.match(/^\s*조건\s*[:：]\s*([^\r\n]*)/u);
  if (!head) return null;
  const line = head[1]
    .split(
      /\s+(?=(?:등장|출현|액티브|퇴장|턴\s*시작|턴\s*종료|업그레이드|콤보|핀폴)\s*[:：])/u,
    )[0]
    .trim();
  const compact = line.replace(/\s+/gu, "").replace(/[.!?。]+$/u, "");
  const count = compact.match(
    /^(?:내가|자신이|아군이)?['‘"“]([^'’"”]+)['’"”]태그(?:가있는|를가진)(선수카드|주문카드|카드)(?:들을|를|을)?(?:총|누적)?(\d+)장(?:이상)?(?:냅니다|내야합니다|내면|냈다면|냈을때|낸경우)$/u,
  );
  if (count) {
    const required = Number(count[3]);
    if (required >= 1 && required <= 999)
      return {
        text: line,
        condition: {
          type: "EVENT",
          event: "CARD_PLAYED",
          owner: "SELF",
          required,
          tag: count[1],
          reason: "PLAY_FROM_HAND",
          ...(count[2] === "선수카드"
            ? { cardType: "WRESTLER" as const }
            : count[2] === "주문카드"
              ? { cardType: "TECHNIQUE" as const }
              : {}),
        },
      };
  }
  const turn = compact.match(
    /^(?:전체|현재)?(\d+)턴(?:이상|부터|에도달)(?:이어야합니다|이어야|입니다|일때|일때만|일경우)?$/u,
  );
  if (turn && Number(turn[1]) >= 1 && Number(turn[1]) <= 999)
    return { text: line, condition: { type: "TURN", turn: Number(turn[1]) } };
  const health = compact.match(
    /^(내|아군|자신의|상대|적)챔피언의?체력(?:이|가|은)?(\d+)(이하|미만|이상|초과|같음)(?:이어야합니다|이어야|입니다|일때|일때만|일경우)?$/u,
  );
  if (health && Number(health[2]) <= 999) {
    const ops = {
      이하: "LTE",
      미만: "LT",
      이상: "GTE",
      초과: "GT",
      같음: "EQ",
    } as const;
    return {
      text: line,
      condition: {
        type: "HEALTH",
        owner: ["상대", "적"].includes(health[1]) ? "ENEMY" : "SELF",
        op: ops[health[3] as keyof typeof ops],
        value: Number(health[2]),
      },
    };
  }
  return { text: line, condition: null };
}
/** 실패 설명은 사용 조건과 같은 정의를 읽는다. 숨겨진 손패·덱 내용은 출력하지 않는다. */
export function describeCardPlayCondition(
  condition: ChampionQuestCondition,
  counts: Record<string, number>,
  path = "root",
): string {
  if (condition.type === "TURN") return `전체 ${condition.turn}턴 이상`;
  if (condition.type === "HEALTH") {
    const op = { LTE: "이하", LT: "미만", GTE: "이상", GT: "초과", EQ: "같음" }[
      condition.op
    ];
    return `${condition.owner === "SELF" ? "내" : "상대"} 챔피언 체력 ${condition.value} ${op}`;
  }
  if (condition.type === "ZONE_COUNT") {
    const zone = { GRAVEYARD: "묘지", HAND: "손패", DECK: "덱", BOARD: "필드" }[
      condition.zone
    ];
    return `${condition.owner === "SELF" ? "내" : "상대"} ${zone}에 ${condition.tag ? `‘${condition.tag}’ 태그 ` : ""}${condition.cardType === "WRESTLER" ? "선수 " : condition.cardType === "TECHNIQUE" ? "주문 " : ""}카드 ${condition.required}장 이상`;
  }
  if (condition.type === "EVENT") {
    const event =
      condition.event === "CARD_PLAYED"
        ? `${condition.tag ? `‘${condition.tag}’ 태그 ` : ""}${condition.cardType === "WRESTLER" ? "선수 " : condition.cardType === "TECHNIQUE" ? "주문 " : ""}카드 내기`
        : ((
            {
              CARD_RETIRED: "선수 리타이어",
              CARD_DESTROYED: "카드 파괴",
              CARD_DRAWN: "카드 드로우",
              DAMAGE_DEALT: "데미지 발생",
              CHAMPION_ABILITY_USED: "고유 능력 사용",
              TURN_STARTED: "턴 시작",
            } as Record<string, string>
          )[condition.event] ?? "지정된 행동");
    return `${condition.owner === "SELF" ? "내" : condition.owner === "ENEMY" ? "상대" : "양쪽"} ${event} ${Math.min(condition.required, counts[path] ?? 0)}/${condition.required}회`;
  }
  return condition.conditions
    .map(
      (child, index) =>
        `(${describeCardPlayCondition(child, counts, `${path}.${index}`)})`,
    )
    .join(condition.type === "ALL" ? " 그리고 " : " 또는 ");
}

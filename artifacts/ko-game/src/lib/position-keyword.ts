import type { CardInstance } from "@/game";

/** 포지션(L/R) 효과가 있는 카드인지 — 엔진 동작 SWITCH_EFFECT_BRANCH 기준 */
export function hasPositionEffect(card: Pick<CardInstance, "abilities"> | null | undefined): boolean {
  return !!card?.abilities?.some((ability) =>
    ability.effects.some((effect) => effect.type === "STRUCTURED" && effect.action === "SWITCH_EFFECT_BRANCH"));
}

/** 필드 왼쪽 두 칸(0·1)이면 L, 오른쪽 두 칸(2·3)이면 R. 필드에 없으면 null */
export function positionSideOf(card: Pick<CardInstance, "abilities" | "boardSlot"> | null | undefined): "L" | "R" | null {
  if (!card || card.boardSlot === null || card.boardSlot === undefined || !hasPositionEffect(card)) return null;
  return card.boardSlot <= 1 ? "L" : "R";
}

const SIDE_MARK = /[(（]\s*([LR])\s*[)）]/i;
const LINE_TRIGGER = /^\s*(?:포지션\s*[:：]\s*)?(?:(?:필드에\s*)?(?:등장|출현|퇴장|리타이어|액티브|콤보|주문|핀폴|(?:게임|경기)\s*시작|턴\s*시작|턴\s*종료)\s*[:：]\s*)?/;

export type PositionSegment = { text: string; branch?: "L" | "R" };

/**
 * 카드 설명을 [평범한 글 | (L) 쪽 글 | (R) 쪽 글] 조각으로 나눈다.
 * 조각을 이어 붙이면 원래 글과 정확히 같다(글자를 하나도 바꾸지 않음).
 * (L)/(R)이 없으면 글 전체가 한 조각.
 */
export function positionSegments(text: string): PositionSegment[] {
  if (!SIDE_MARK.test(text)) return [{ text }];
  const out: PositionSegment[] = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    const withBreak = lineStart + line.length < text.length ? line + "\n" : line;
    lineStart += line.length + 1;
    if (!SIDE_MARK.test(line)) { out.push({ text: withBreak }); continue; }
    const lead = line.match(LINE_TRIGGER)?.[0] ?? "";
    if (lead) out.push({ text: lead });
    let rest = line.slice(lead.length);
    const marks = /([\s\S]*?[(（]\s*([LR])\s*[)）])/gi;
    let consumed = 0;
    for (const m of rest.matchAll(marks)) {
      out.push({ text: m[1]!, branch: m[2]!.toUpperCase() as "L" | "R" });
      consumed = (m.index ?? 0) + m[0].length;
    }
    rest = rest.slice(consumed) + (withBreak.endsWith("\n") ? "\n" : "");
    if (rest) out.push({ text: rest });
  }
  return out.filter((segment) => segment.text.length > 0);
}

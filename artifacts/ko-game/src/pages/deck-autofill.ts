/**
 * 덱 '남은 칸 자동으로 채우기' (2026-12-12).
 * 내가 가진(또는 시험 계정이면 모든) 공개 카드 중에서, 규칙(25장, 일반 3·에픽 2·레전더리 1장, 레전더리 총 3장)을 지키며
 * 낮은 비용 위주의 무난한 곡선이 되도록 채운다. 서버에는 아무것도 저장하지 않는다 — 덱 편집 화면에서 저장해야 반영된다.
 */
import type { DeckCard } from "@/lib/decks-client";
import { DECK_SIZE, MAX_LEGENDARY_CARDS, maxCardCopies } from "@workspace/game-engine";

/** 비용별 목표 장수(합 25): 1~2비용을 넉넉히, 6비용 이상은 조금 */
const CURVE_TARGET = [1, 4, 5, 5, 4, 3, 2, 1];

export function autoFillDeck(current: readonly string[], pool: readonly DeckCard[], options: { isTestAccount: boolean; isAdmin?: boolean }): string[] {
  const result = [...current];
  const counts = new Map<string, number>();
  for (const id of result) counts.set(id, (counts.get(id) ?? 0) + 1);
  const byId = new Map(pool.map((c) => [c.id, c]));
  let legendary = result.filter((id) => byId.get(id)?.rarity === "LEGENDARY").length;
  const usable = pool.filter((c) =>
    !c.isToken && !c.isChampionToken && c.rarity !== "TOKEN" && c.rarity !== "CHAMPION" &&
    (c.status === "PUBLISHED" || (c.status === "DRAFT" && (options.isAdmin || (c.quantity ?? 0) > 0))));
  const room = (c: DeckCard) => {
    const have = counts.get(c.id) ?? 0;
    const limit = maxCardCopies(c.rarity);
    const owned = options.isTestAccount || c.quantity === undefined ? limit : Math.min(limit, c.quantity);
    if (c.rarity === "LEGENDARY" && legendary >= MAX_LEGENDARY_CARDS) return 0;
    return Math.max(0, owned - have);
  };
  const bucket = (cost: number) => Math.min(7, Math.max(0, cost));
  const curveNow = () => { const k = new Array(8).fill(0); for (const id of result) { const c = byId.get(id); if (c) k[bucket(c.cost)]++; } return k; };
  // 같은 조건이면 선수 > 주문, 그다음 이름순(매번 같은 결과)
  const ordered = [...usable].sort((a, b) => (a.cardType === b.cardType ? 0 : a.cardType === "WRESTLER" ? -1 : 1) || a.name.localeCompare(b.name, "ko"));
  while (result.length < DECK_SIZE) {
    const curve = curveNow();
    // 목표보다 가장 많이 모자란 비용부터
    const wanted = curve.map((n, cost) => ({ cost, gap: CURVE_TARGET[cost]! - n })).sort((a, b) => b.gap - a.gap || a.cost - b.cost);
    let pick: DeckCard | undefined;
    for (const { cost } of wanted) { pick = ordered.find((c) => bucket(c.cost) === cost && room(c) > 0); if (pick) break; }
    if (!pick) pick = ordered.find((c) => room(c) > 0);
    if (!pick) break; // 더 넣을 카드가 없음
    result.push(pick.id);
    counts.set(pick.id, (counts.get(pick.id) ?? 0) + 1);
    if (pick.rarity === "LEGENDARY") legendary++;
  }
  return result;
}

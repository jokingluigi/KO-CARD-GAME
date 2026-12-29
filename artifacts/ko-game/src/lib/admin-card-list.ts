import { compareCreation } from "./admin-creation-sort";
import { missingOf, squeeze, type MissingKind } from "./admin-items";

export type CardStatus = "DRAFT" | "PUBLISHED" | "DISABLED";
export type CardSort = "updated" | "created" | "oldest" | "name" | "cost";
export type CardFilters = {
  query: string; type: "ALL" | "WRESTLER" | "TECHNIQUE"; status: "ALL" | CardStatus;
  rarity: string; tag: string; missing: "" | MissingKind; audit: string; sort: CardSort;
};
export const EMPTY_FILTERS: CardFilters = { query: "", type: "ALL", status: "ALL", rarity: "", tag: "", missing: "", audit: "", sort: "updated" };
export const CARD_SORTS: ReadonlyArray<readonly [CardSort, string]> = [["updated", "최근 고친 순"], ["created", "최근 추가한 순"], ["oldest", "먼저 추가한 순"], ["name", "이름 순"], ["cost", "비용 순"]];

export type ListCard = {
  id: string; name: string; cardType: string; rarity?: string | null; cost: number; attack: number; health: number; text?: string | null; status: string; updatedAt: string;
  isToken?: boolean; tags?: string[]; keywords?: readonly unknown[]; imageUrl?: string | null; summonLine?: unknown;
};

export function filterCards<T extends ListCard>(cards: readonly T[], f: CardFilters, tagLabels: Record<string, string>, audit: Record<string, { status: string }> | null): T[] {
  const q = squeeze(f.query);
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "ko");
  return cards
    .filter((c) => (f.type === "ALL" || c.cardType === f.type) && (f.status === "ALL" || c.status === f.status))
    .filter((c) => !f.rarity || (f.rarity === "TOKEN" ? Boolean(c.isToken) : c.rarity === f.rarity))
    .filter((c) => !f.tag || (c.tags ?? []).some((t) => t === f.tag || tagLabels[t] === f.tag || t === tagLabels[f.tag]))
    .filter((c) => !f.missing || missingOf(c).includes(f.missing))
    .filter((c) => !f.audit || audit?.[c.id]?.status === f.audit)
    .filter((c) => !q || squeeze(c.name).includes(q) || squeeze(c.text).includes(q))
    .sort((a, b) => {
      // 찾는 말이 이름에 있는 카드가 글에만 있는 카드보다 먼저
      const named = q ? Number(!squeeze(a.name).includes(q)) - Number(!squeeze(b.name).includes(q)) : 0;
      if (named) return named;
      return f.sort === "created" || f.sort === "oldest" ? compareCreation(a as never, b as never, f.sort === "oldest")
        : f.sort === "name" ? byName(a, b) : f.sort === "cost" ? Number(a.cost) - Number(b.cost) || byName(a, b)
        : String(b.updatedAt).localeCompare(String(a.updatedAt));
    });
}

export type Numbers = { cost: number; attack: number; health: number };
const NUMBER_LABEL: Record<keyof Numbers, string> = { cost: "비용", attack: "공격력", health: "체력" };
/** 능력치 표에서 바꾼 것을 공지에 붙여 넣을 글로 만든다. */
export function patchNote(before: Record<string, Numbers>, cards: readonly ListCard[]): string {
  return cards.filter((c) => before[c.id]).map((c) => {
    const old = before[c.id]!;
    const parts = (Object.keys(NUMBER_LABEL) as Array<keyof Numbers>).filter((k) => old[k] !== c[k]).map((k) => `${NUMBER_LABEL[k]} ${old[k]} → ${c[k]}`);
    return parts.length ? `· ${c.name}: ${parts.join(", ")}` : "";
  }).filter(Boolean).join("\n");
}

/**
 * 여러 장의 상태를 차례로 바꾼다. 서로 부르는 카드끼리는 순서가 맞아야 해서(먼저 공개돼 있어야 함),
 * 안 된 카드는 나머지를 바꾼 뒤 다시 해 본다. 더 나아지지 않으면 멈추고 이유를 돌려준다.
 */
export async function changeInOrder(ids: readonly string[], change: (id: string) => Promise<string | null>, onStep?: (done: number) => void) {
  let left = [...ids], done = 0;
  const why = new Map<string, string>();
  while (left.length) {
    const again: string[] = [];
    for (const id of left) {
      const problem = await change(id);
      if (problem === null) { why.delete(id); done++; onStep?.(done); } else { why.set(id, problem); again.push(id); }
    }
    if (again.length === left.length) break;
    left = again;
  }
  return { done, failed: [...why.entries()].map(([id, message]) => ({ id, message })) };
}

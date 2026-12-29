import type { AdminPageId } from "./admin-navigation";

/** 카드·챔피언을 이름으로 찾아 바로 여는 데 쓰는 공통 도구 (찾기 창·홈·목록이 함께 쓴다). */
export type AdminItemKind = "card" | "champion";
export type AdminItem = {
  kind: AdminItemKind; id: string; name: string; status: string; imageUrl: string | null; updatedAt?: string;
  text: string; tags: string[]; cardType?: string; rarity?: string; cost?: number; attack?: number; health?: number;
  isToken?: boolean; maxHealth?: number; summonLine?: string | null; retireLine?: string | null; destroyLine?: string | null;
  entranceAudioUrl?: string | null; abilityName?: string; introLineOne?: string | null;
};

const base = `${import.meta.env?.BASE_URL?.replace(/\/$/, "") ?? ""}/api/admin`;
const OPENED_KEY = "ko-admin-opened";

export const squeeze = (text: string | null | undefined) => (text ?? "").replace(/[\s·,()'"]+/g, "").toLocaleLowerCase();

/** 이름이 맞는 것을 먼저(앞글자부터 맞으면 맨 위), 그다음 효과 글에 들어 있는 것. */
export function rankItems<T extends { name: string; text?: string | null }>(items: readonly T[], query: string, limit = 8): Array<{ item: T; by: "name" | "text" }> {
  const q = squeeze(query);
  if (!q) return [];
  const scored: Array<{ item: T; by: "name" | "text"; score: number }> = [];
  for (const item of items) {
    const at = squeeze(item.name).indexOf(q);
    if (at >= 0) scored.push({ item, by: "name", score: at === 0 ? 0 : 1 });
    else if (q.length > 1 && squeeze(item.text).includes(q)) scored.push({ item, by: "text", score: 2 });
  }
  return scored.sort((a, b) => a.score - b.score || a.item.name.length - b.item.name.length || a.item.name.localeCompare(b.item.name, "ko"))
    .slice(0, limit).map(({ item, by }) => ({ item, by }));
}

export const itemPath = (kind: AdminItemKind, id: string) =>
  kind === "card" ? `/admin/cards?card=${encodeURIComponent(id)}` : `/admin/champions?champion=${encodeURIComponent(id)}`;

/** 이미 카드(챔피언) 화면에 있으면 화면을 옮기지 않고 그 자리에서 연다. */
export function openAdminItem(kind: AdminItemKind, id: string, page: AdminPageId | undefined, goPath: (path: string) => void) {
  if (page === (kind === "card" ? "cards" : "champions")) window.dispatchEvent(new CustomEvent("ko-admin-open-item", { detail: { kind, id } }));
  else goPath(itemPath(kind, id));
}

export function rememberOpened(kind: AdminItemKind, id: string) {
  try {
    const next = [{ kind, id }, ...readOpened().filter((x) => x.id !== id)].slice(0, 12);
    localStorage.setItem(OPENED_KEY, JSON.stringify(next));
  } catch { /* 저장소를 못 써도 화면은 그대로 쓴다 */ }
}
export function readOpened(): Array<{ kind: AdminItemKind; id: string }> {
  try {
    const value = JSON.parse(localStorage.getItem(OPENED_KEY) ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((x): x is { kind: AdminItemKind; id: string } => !!x && typeof x.id === "string" && (x.kind === "card" || x.kind === "champion")) : [];
  } catch { return []; }
}

let cached: { at: number; items: Promise<AdminItem[]> } | null = null;
/** 카드·챔피언 목록. 짧은 동안은 다시 받지 않는다. */
export function loadAdminItems(fresh = false): Promise<AdminItem[]> {
  if (!fresh && cached && Date.now() - cached.at < 30_000) return cached.items;
  const read = async (path: string) => {
    const response = await fetch(`${base}/${path}`, { credentials: "include" });
    if (!response.ok) throw new Error("목록을 불러오지 못했어요.");
    return response.json() as Promise<Record<string, Array<Record<string, unknown>>>>;
  };
  const items = Promise.all([read("cards"), read("champions")]).then(([cards, champions]) => [
    ...(cards.cards ?? []).map((c) => ({ ...c, kind: "card", tags: c.tags ?? [] }) as unknown as AdminItem),
    ...(champions.champions ?? []).map((c) => ({ ...c, kind: "champion", tags: [], text: [c.abilityName, c.abilityText, c.questText].filter(Boolean).join(" ") }) as unknown as AdminItem),
  ]);
  cached = { at: Date.now(), items };
  items.catch(() => { cached = null; });
  return items;
}

const RARITY: Record<string, string> = { NORMAL: "일반", EPIC: "에픽", LEGENDARY: "레전더리", CHAMPION: "챔피언", TOKEN: "토큰" };
/** 목록에 함께 적는 짧은 설명: "6코 · 3/3 · 레전더리" */
export function itemSummary(item: Pick<AdminItem, "kind" | "cardType" | "cost" | "attack" | "health" | "rarity" | "isToken" | "maxHealth" | "abilityName">) {
  if (item.kind === "champion") return `챔피언 · 체력 ${item.maxHealth ?? "?"}${item.abilityName ? ` · ${item.abilityName}` : ""}`;
  return [`${item.cost ?? 0}코`, item.cardType === "WRESTLER" ? `${item.attack}/${item.health}` : "기술", RARITY[item.rarity ?? "NORMAL"], item.isToken && item.rarity !== "TOKEN" ? "토큰" : ""].filter(Boolean).join(" · ");
}

export type MissingKind = "image" | "text" | "summon";
export const MISSING_LABEL: Record<MissingKind, string> = { image: "그림 없음", text: "효과 글 없음", summon: "등장 대사 없음" };
/** 카드에 빠진 것. 대사는 레전더리·챔피언 등급 선수만 본다(다른 등급은 없어도 된다). */
export function missingOf(card: { cardType?: string; rarity?: string | null; imageUrl?: string | null; text?: string | null; keywords?: readonly unknown[]; summonLine?: unknown }): MissingKind[] {
  const out: MissingKind[] = [];
  if (!card.imageUrl) out.push("image");
  if (!card.text?.trim() && !(card.keywords?.length) && (card.cardType === "TECHNIQUE" || card.rarity === "LEGENDARY" || card.rarity === "EPIC" || card.rarity === "CHAMPION")) out.push("text");
  if (card.cardType === "WRESTLER" && (card.rarity === "LEGENDARY" || card.rarity === "CHAMPION") && !String(card.summonLine ?? "").trim()) out.push("summon");
  return out;
}

export function agoText(iso: string | undefined, now = Date.now()) {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return "";
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}시간 전`;
  const days = Math.round(minutes / 1440);
  return days < 30 ? `${days}일 전` : new Date(at).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric", ...(days > 330 ? { year: "2-digit" } : {}) });
}

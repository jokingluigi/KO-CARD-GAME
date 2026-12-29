import { inArray, ne } from "drizzle-orm";
import { cardsTable, championsTable, db, lineVoicesTable } from "@workspace/db";
import { isLineVoiceOwner, lineKey, type PublicLineVoice } from "@workspace/game-engine/line-voice";
import { expandNamedCardReferences } from "./named-card-references";

/** 게임 화면이 쓸 대사 목소리. 비공개 카드의 목소리는 관리자에게만 보낸다(다른 공개 카드가 부르는 카드는 /cards 와 같게 포함). */
export async function publicLineVoices(admin: boolean): Promise<PublicLineVoice[]> {
  const rows = await db.select().from(lineVoicesTable);
  if (!rows.length) return [];
  const ids = (kind: string) => [...new Set(rows.filter((row) => row.ownerKind === kind).map((row) => row.ownerId))];
  const cardIds = ids("CARD"), championIds = ids("CHAMPION");
  const [cards, champions] = await Promise.all([
    cardIds.length ? db.select({ id: cardsTable.id, name: cardsTable.name, status: cardsTable.status }).from(cardsTable).where(inArray(cardsTable.id, cardIds)) : [],
    championIds.length ? db.select({ id: championsTable.id, name: championsTable.name, status: championsTable.status }).from(championsTable).where(inArray(championsTable.id, championIds)) : [],
  ]);
  const visible = new Map<string, string>();
  for (const champion of champions) if (champion.status !== "DISABLED" && (admin || champion.status === "PUBLISHED")) visible.set(`CHAMPION:${champion.id}`, champion.name);
  let called: Set<string> | null = null;
  if (!admin && cards.some((card) => card.status === "DRAFT")) {
    const all = await db.select().from(cardsTable).where(ne(cardsTable.status, "DISABLED"));
    called = new Set(all.filter((card) => card.status === "PUBLISHED").map((card) => card.id));
    expandNamedCardReferences(all, called);
  }
  for (const card of cards) if (card.status !== "DISABLED" && (admin || card.status === "PUBLISHED" || called?.has(card.id))) visible.set(`CARD:${card.id}`, card.name);
  return rows.flatMap((row): PublicLineVoice[] => {
    const who = visible.get(`${row.ownerKind}:${row.ownerId}`);
    return who === undefined || !isLineVoiceOwner(row.ownerKind) ? []
      : [{ kind: row.ownerKind, id: row.ownerId, who, key: lineKey(row.lineText), url: `/api/storage${row.audioAssetId}`, volume: row.volume }];
  });
}

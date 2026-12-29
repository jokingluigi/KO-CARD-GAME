import { eq, ne } from "drizzle-orm";
import { cardsTable, db, lineVoicesTable, voiceRequestsTable } from "@workspace/db";
import { resolveLineVoices, type LineVoiceRow, type PublicLineVoice, type VoiceRequestRow } from "@workspace/game-engine/line-voice";
import { expandNamedCardReferences } from "./named-card-references";

export async function cardLineVoiceRows(): Promise<LineVoiceRow[]> {
  const rows = await db.select().from(lineVoicesTable).where(eq(lineVoicesTable.ownerKind, "CARD"));
  return rows.map((row) => ({ cardId: row.ownerId, slot: row.slot, lineText: row.lineText, audioAssetId: row.audioAssetId, volume: row.volume }));
}

export async function cardVoiceRequests(): Promise<VoiceRequestRow[]> {
  const rows = await db.select().from(voiceRequestsTable).where(eq(voiceRequestsTable.ownerKind, "CARD"));
  return rows.map((row) => ({ cardId: row.ownerId, note: row.note, updatedAt: row.updatedAt.toISOString() }));
}

/** 게임 화면이 쓸 대사 목소리. 비공개 카드의 목소리는 관리자에게만 보낸다(공개 카드가 부르는 카드는 /cards 와 같게 포함). */
export async function publicLineVoices(admin: boolean): Promise<PublicLineVoice[]> {
  const [cards, rows] = await Promise.all([db.select().from(cardsTable).where(ne(cardsTable.status, "DISABLED")), cardLineVoiceRows()]);
  const visible = new Set(cards.filter((card) => admin || card.status === "PUBLISHED").map((card) => card.id));
  if (!admin) expandNamedCardReferences(cards, visible);
  return resolveLineVoices(cards.filter((card) => visible.has(card.id)), rows);
}

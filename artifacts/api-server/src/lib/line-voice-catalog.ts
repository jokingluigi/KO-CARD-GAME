import { and, eq, ne, or } from "drizzle-orm";
import { cardsTable, championsTable, db, lineVoicesTable, voiceRequestsTable } from "@workspace/db";
import { isVoiceOwnerKind, resolveChampionVoices, resolveLineVoices, type LineVoiceRow, type PublicChampionVoice, type PublicLineVoice, type VoiceRequestRow } from "@workspace/game-engine/line-voice";
import { expandNamedCardReferences } from "./named-card-references";

export async function lineVoiceRows(): Promise<LineVoiceRow[]> {
  const rows = await db.select().from(lineVoicesTable);
  return rows.flatMap(({ ownerKind, ownerId, slot, lineText, audioAssetId, volume }) => isVoiceOwnerKind(ownerKind) ? [{ ownerKind, ownerId, slot, lineText, audioAssetId, volume }] : []);
}

export async function voiceRequests(): Promise<VoiceRequestRow[]> {
  const rows = await db.select().from(voiceRequestsTable);
  return rows.flatMap(({ ownerKind, ownerId, note, updatedAt }) => isVoiceOwnerKind(ownerKind) ? [{ ownerKind, ownerId, note, updatedAt: updatedAt.toISOString() }] : []);
}

/** 게임 화면이 쓸 목소리. 비공개 카드·챔피언의 목소리는 관리자에게만 보낸다(공개 카드가 부르는 카드와 퀘스트로 변신하는 챔피언은 /cards·/champions 와 같게 포함). */
export async function publicLineVoices(admin: boolean): Promise<{ voices: PublicLineVoice[]; champions: PublicChampionVoice[] }> {
  const [cards, champions, rows] = await Promise.all([
    db.select().from(cardsTable).where(ne(cardsTable.status, "DISABLED")),
    db.select().from(championsTable).where(admin ? ne(championsTable.status, "DISABLED") : or(eq(championsTable.status, "PUBLISHED"), and(eq(championsTable.status, "DRAFT"), eq(championsTable.usageType, "QUEST_ONLY")))),
    lineVoiceRows(),
  ]);
  const visible = new Set(cards.filter((card) => admin || card.status === "PUBLISHED").map((card) => card.id));
  if (!admin) expandNamedCardReferences(cards, visible);
  return { voices: resolveLineVoices(cards.filter((card) => visible.has(card.id)), rows), champions: resolveChampionVoices(champions, rows) };
}

import { Router, type IRouter } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { cardsTable, championsTable, db, lineVoicesTable, type LineVoice } from "@workspace/db";
import { isLineVoiceOwner, isLineVoiceVolume, LINE_VOICE_SLOT, lineKey } from "@workspace/game-engine/line-voice";
import { getAuthenticatedUser } from "../lib/auth";
import { removeAudioIfUnreferenced, validNewAudioAsset } from "./admin";

/** 관리자가 대사마다 목소리를 직접 정하는 곳. 카드·챔피언 표는 고치지 않는다. */
const router: IRouter = Router();
router.use(async (request, response, next) => {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) { response.status(401).json({ message: "로그인이 필요합니다." }); return; }
    if (user.role !== "ADMIN") { response.status(403).json({ message: "관리자만 접근할 수 있습니다." }); return; }
    response.setHeader("Cache-Control", "no-store");
    next();
  } catch (error) { next(error); }
});
const view = (row: LineVoice) => ({
  ownerKind: row.ownerKind, ownerId: row.ownerId, slot: row.slot, lineText: row.lineText,
  audioAssetId: row.audioAssetId, url: `/api/storage${row.audioAssetId}`, volume: row.volume,
});
const place = (input: Record<string, unknown>) =>
  isLineVoiceOwner(input.ownerKind) && typeof input.ownerId === "string" && input.ownerId.length > 0 && input.ownerId.length <= 200
    && typeof input.slot === "string" && LINE_VOICE_SLOT.test(input.slot)
    ? { ownerKind: input.ownerKind, ownerId: input.ownerId, slot: input.slot } : null;
const at = (p: { ownerKind: string; ownerId: string; slot: string }) =>
  and(eq(lineVoicesTable.ownerKind, p.ownerKind), eq(lineVoicesTable.ownerId, p.ownerId), eq(lineVoicesTable.slot, p.slot));

router.get("/", async (_request, response, next) => {
  try {
    const rows = await db.select().from(lineVoicesTable).orderBy(asc(lineVoicesTable.ownerId), asc(lineVoicesTable.slot));
    response.json({ voices: rows.map(view) });
  } catch (error) { next(error); }
});

router.put("/", async (request, response, next) => {
  try {
    const input = (request.body && typeof request.body === "object" ? request.body : {}) as Record<string, unknown>;
    const p = place(input), lineText = typeof input.lineText === "string" ? input.lineText.trim() : "", volume = input.volume ?? 100;
    if (!p || !lineKey(lineText) || lineText.length > 300 || !isLineVoiceVolume(volume)) {
      response.status(400).json({ message: "목소리 정보가 올바르지 않습니다. 대사를 먼저 적어 주세요." }); return;
    }
    const [current] = await db.select().from(lineVoicesTable).where(at(p)).limit(1);
    const assetId = typeof input.audioAssetId === "string" ? input.audioAssetId : "";
    // 새로 올린 파일은 올릴 때 받은 표가 있어야 한다. 쓰던 파일은 크기·글만 고치는 것이라 그대로 통과.
    if (assetId !== current?.audioAssetId && (!assetId.startsWith("/objects/uploads/audio/")
      || !(await validNewAudioAsset(assetId, typeof input.audioUploadToken === "string" ? input.audioUploadToken : null)))) {
      response.status(400).json({ message: "소리 파일을 확인하지 못했습니다. 다시 올려 주세요." }); return;
    }
    const [owner] = p.ownerKind === "CARD"
      ? await db.select({ id: cardsTable.id }).from(cardsTable).where(eq(cardsTable.id, p.ownerId)).limit(1)
      : await db.select({ id: championsTable.id }).from(championsTable).where(eq(championsTable.id, p.ownerId)).limit(1);
    if (!owner) { response.status(404).json({ message: "카드나 챔피언을 먼저 저장해 주세요." }); return; }
    const [saved] = await db.insert(lineVoicesTable).values({ ...p, lineText, audioAssetId: assetId, volume })
      .onConflictDoUpdate({ target: [lineVoicesTable.ownerKind, lineVoicesTable.ownerId, lineVoicesTable.slot], set: { lineText, audioAssetId: assetId, volume, updatedAt: sql`now()` } })
      .returning();
    if (current && current.audioAssetId !== assetId) await removeAudioIfUnreferenced(current.audioAssetId).catch(() => undefined);
    response.json({ voice: view(saved!) });
  } catch (error) { next(error); }
});

router.delete("/", async (request, response, next) => {
  try {
    const p = place((request.body && typeof request.body === "object" ? request.body : {}) as Record<string, unknown>);
    if (!p) { response.status(400).json({ message: "목소리 정보가 올바르지 않습니다." }); return; }
    const [removed] = await db.delete(lineVoicesTable).where(at(p)).returning();
    if (removed) await removeAudioIfUnreferenced(removed.audioAssetId).catch(() => undefined);
    response.json({ removed: Boolean(removed) });
  } catch (error) { next(error); }
});
export default router;

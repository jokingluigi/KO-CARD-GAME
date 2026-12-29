import { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import { cardsTable, db, lineVoicesTable, voiceRequestsTable } from "@workspace/db";
import { BUILT_IN_LINE_VOICES, isLineVoiceSlot, isLineVoiceVolume, isTextlessSlot, lineKey, VOICE_REQUEST_MAX } from "@workspace/game-engine/line-voice";
import { getAuthenticatedUser } from "../lib/auth";
import { cardLineVoiceRows, cardVoiceRequests } from "../lib/line-voice-catalog";
import { removeAudioIfUnreferenced, validNewAudioAsset } from "./admin";

/** 관리자가 대사마다 목소리를 직접 정하는 곳. 카드 표는 고치지 않는다. */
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
const body = (value: unknown) => (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
const place = (input: Record<string, unknown>) =>
  typeof input.cardId === "string" && input.cardId.length > 0 && input.cardId.length <= 200 && isLineVoiceSlot(input.slot)
    ? { ownerKind: "CARD", ownerId: input.cardId, slot: input.slot } : null;
const at = (p: { ownerKind: string; ownerId: string; slot: string }) =>
  and(eq(lineVoicesTable.ownerKind, p.ownerKind), eq(lineVoicesTable.ownerId, p.ownerId), eq(lineVoicesTable.slot, p.slot));

router.get("/", async (_request, response, next) => {
  try {
    const [voices, requests] = await Promise.all([cardLineVoiceRows(), cardVoiceRequests()]);
    response.json({ voices, requests, builtIn: BUILT_IN_LINE_VOICES });
  } catch (error) { next(error); }
});

/** 목소리 요청사항 저장. 빈 글이면 요청을 지운다. */
router.put("/request", async (request, response, next) => {
  try {
    const input = body(request.body), cardId = typeof input.cardId === "string" ? input.cardId : "", note = typeof input.note === "string" ? input.note.trim() : null;
    if (!cardId || cardId.length > 200 || note === null || note.length > VOICE_REQUEST_MAX) {
      response.status(400).json({ message: `목소리 요청사항은 ${VOICE_REQUEST_MAX}자까지 적을 수 있어요.` }); return;
    }
    const own = and(eq(voiceRequestsTable.ownerKind, "CARD"), eq(voiceRequestsTable.ownerId, cardId));
    if (!note) await db.delete(voiceRequestsTable).where(own);
    else {
      const [card] = await db.select({ id: cardsTable.id }).from(cardsTable).where(eq(cardsTable.id, cardId)).limit(1);
      if (!card) { response.status(404).json({ message: "카드를 먼저 저장해 주세요." }); return; }
      await db.insert(voiceRequestsTable).values({ ownerKind: "CARD", ownerId: cardId, note })
        .onConflictDoUpdate({ target: [voiceRequestsTable.ownerKind, voiceRequestsTable.ownerId], set: { note, updatedAt: sql`now()` } });
    }
    response.json({ requests: await cardVoiceRequests() });
  } catch (error) { next(error); }
});

router.put("/", async (request, response, next) => {
  try {
    const input = body(request.body), p = place(input), volume = input.volume ?? 100;
    const lineText = p && !isTextlessSlot(p.slot) && typeof input.lineText === "string" ? input.lineText.trim() : "", assetId = typeof input.audioAssetId === "string" ? input.audioAssetId : "";
    if (!p || (!lineKey(lineText) && !isTextlessSlot(p.slot)) || lineText.length > 300 || !isLineVoiceVolume(volume)) {
      response.status(400).json({ message: "목소리 정보가 올바르지 않습니다. 대사를 먼저 적어 주세요." }); return;
    }
    const [current] = await db.select().from(lineVoicesTable).where(at(p)).limit(1);
    // 비어 있으면 '소리 끄기'. 새로 올린 파일은 올릴 때 받은 표가 있어야 하고, 쓰던 파일은 크기·글만 고치는 것이라 그대로 통과한다.
    if (assetId && assetId !== current?.audioAssetId && (!assetId.startsWith("/objects/uploads/audio/")
      || !(await validNewAudioAsset(assetId, typeof input.audioUploadToken === "string" ? input.audioUploadToken : null)))) {
      response.status(400).json({ message: "소리 파일을 확인하지 못했습니다. 다시 올려 주세요." }); return;
    }
    const [card] = await db.select({ id: cardsTable.id }).from(cardsTable).where(eq(cardsTable.id, p.ownerId)).limit(1);
    if (!card) { response.status(404).json({ message: "카드를 먼저 저장해 주세요." }); return; }
    await db.insert(lineVoicesTable).values({ ...p, lineText, audioAssetId: assetId, volume })
      .onConflictDoUpdate({ target: [lineVoicesTable.ownerKind, lineVoicesTable.ownerId, lineVoicesTable.slot], set: { lineText, audioAssetId: assetId, volume, updatedAt: sql`now()` } });
    if (current?.audioAssetId && current.audioAssetId !== assetId) await removeAudioIfUnreferenced(current.audioAssetId).catch(() => undefined);
    response.json({ voices: await cardLineVoiceRows() });
  } catch (error) { next(error); }
});

/** 정한 것을 지운다 → 기본 목소리가 있으면 그것으로, 없으면 소리 없음으로 돌아간다. */
router.delete("/", async (request, response, next) => {
  try {
    const p = place(body(request.body));
    if (!p) { response.status(400).json({ message: "목소리 정보가 올바르지 않습니다." }); return; }
    const [removed] = await db.delete(lineVoicesTable).where(at(p)).returning();
    if (removed?.audioAssetId) await removeAudioIfUnreferenced(removed.audioAssetId).catch(() => undefined);
    response.json({ voices: await cardLineVoiceRows() });
  } catch (error) { next(error); }
});
export default router;

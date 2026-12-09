import { Router, type IRouter } from "express";
import { devCatalogAuthorized } from "../lib/dev-catalog-auth";
import { cardsTable, championsTable, db } from "@workspace/db";

/**
 * 개발 작업용 "카드·챔피언 전체 목록 읽기" (비공개·비활성화 포함).
 * - 읽기 전용(GET). 저장·수정·삭제는 없다.
 * - 서버 환경변수 DEV_CATALOG_READ_TOKEN 이 설정돼 있을 때만 열리고, 같은 값을
 *   `Authorization: Bearer <값>` 으로 보내야 한다. 설정이 없으면 항상 404.
 * - 그림·소리 주소처럼 효과 작업에 필요 없는 큰 값은 빼고 보낸다.
 */
const router: IRouter = Router();

const OMIT = new Set([
  "imageUrl", "imageAssetId", "questCompletedPortraitUrl", "questCompletedPortraitAssetId",
  "entranceAudioUrl", "entranceAudioAssetId", "abilityAudioUrl", "abilityAudioAssetId",
  "questCompleteAudioUrl", "questCompleteAudioAssetId", "lore", "summonLine", "retireLine", "destroyLine",
  "presentationLines", "introLineOne", "introLineTwo",
]);
const slim = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !OMIT.has(key)));

router.get("/dev/catalog", async (request, response): Promise<void> => {
  response.setHeader("Cache-Control", "no-store");
  if (!devCatalogAuthorized(request)) {
    response.status(404).json({ message: "Not found" });
    return;
  }
  const [cards, champions] = await Promise.all([
    db.select().from(cardsTable),
    db.select().from(championsTable),
  ]);
  response.json({
    generatedAt: new Date().toISOString(),
    cards: cards.map((row) => slim(row as Record<string, unknown>)),
    champions: champions.map((row) => slim(row as Record<string, unknown>)),
  });
});

export default router;

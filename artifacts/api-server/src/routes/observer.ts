import { Router } from "express";
import { getAuthenticatedUser } from "../lib/auth";
import { parseObserverConfig } from "@workspace/cosmetics";
import {
  readObserverConfig,
  saveObserverConfig,
  publicObserverArtwork,
  observerImages,
  ObserverConflict,
} from "../lib/observer-media";
export const observerRouter = Router(),
  adminObserverRouter = Router();
observerRouter.get("/", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ observer: await publicObserverArtwork() });
});
adminObserverRouter.use(async (req, res, next) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (user?.role !== "ADMIN") {
      res
        .status(user ? 403 : 401)
        .json({ message: "관리자 권한이 필요합니다." });
      return;
    }
    next();
  } catch (e) {
    next(e);
  }
});
adminObserverRouter.get("/", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const [saved, images] = await Promise.all([
    readObserverConfig(),
    observerImages(),
  ]);
  res.json({ ...saved, images });
});
adminObserverRouter.put("/", async (req, res) => {
  const config = parseObserverConfig(req.body?.config),
    revision = req.body?.revision;
  if (!config || !(revision === null || typeof revision === "string")) {
    res
      .status(400)
      .json({
        message:
          "관찰자 이름·대사·이미지와 등장 간격을 확인하세요. 대사는 한 줄에 60자, 표정당 12개까지입니다.",
      });
    return;
  }
  try {
    res.json(await saveObserverConfig(config, revision));
  } catch (e) {
    res
      .status(e instanceof ObserverConflict ? 409 : 400)
      .json({
        message:
          e instanceof Error ? e.message : "관찰자 설정을 저장하지 못했습니다.",
      });
  }
});

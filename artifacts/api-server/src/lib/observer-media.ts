import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, gameMediaTable } from "@workspace/db";
import {
  defaultObserverConfig,
  parseObserverConfig,
  OBSERVER_KINDS,
  type ObserverConfig,
} from "@workspace/cosmetics";
import { BackgroundImageStorage } from "./object-storage";
const id = "battle-observer-config",
  storage = new BackgroundImageStorage();
const validPath = (p: string) =>
  /^\/objects\/uploads\/game-backgrounds\/[a-f0-9-]+\.json$/.test(p);
let cache: { path: string; config: ObserverConfig } | null = null;
export class ObserverConflict extends Error {}
export async function readObserverConfig(
  database: Pick<typeof db, "select"> = db,
) {
  const [row] = await database
    .select()
    .from(gameMediaTable)
    .where(eq(gameMediaTable.id, id))
    .limit(1);
  if (!row)
    return { config: defaultObserverConfig(), revision: null as string | null };
  if (row.mediaType !== "OBSERVER_CONFIG" || !validPath(row.assetId))
    throw Error("관찰자 설정 파일 경로를 확인하세요.");
  if (cache?.path !== row.assetId) {
    const object = await storage.download(row.assetId);
    if (!object || object.buffer.length > 64000)
      throw Error("관찰자 설정을 읽지 못했습니다.");
    const config = parseObserverConfig(
      JSON.parse(object.buffer.toString("utf8")),
    );
    if (!config) throw Error("관찰자 설정 형식이 올바르지 않습니다.");
    cache = { path: row.assetId, config };
  }
  return { config: structuredClone(cache.config), revision: row.assetId };
}
export async function observerImages() {
  return db
    .select({
      id: gameMediaTable.id,
      name: gameMediaTable.name,
      assetUrl: gameMediaTable.assetUrl,
      width: gameMediaTable.width,
      height: gameMediaTable.height,
    })
    .from(gameMediaTable)
    .where(eq(gameMediaTable.mediaType, "OBSERVER_ART"));
}
export async function publicObserverArtwork() {
  const { config } = await readObserverConfig();
  const images = await observerImages();
  return {
    ...config,
    imageUrls: Object.fromEntries(
      OBSERVER_KINDS.map((k) => [
        k,
        images.find((i) => i.id === config.reactions[k].imageId)?.assetUrl ??
          null,
      ]),
    ),
  };
}
export async function saveObserverConfig(
  config: ObserverConfig,
  revision: string | null,
) {
  const path = `/objects/uploads/game-backgrounds/${randomUUID()}.json`;
  await storage.save(
    path,
    Buffer.from(JSON.stringify(config)),
    "application/json",
  );
  let oldPath: string | undefined;
  try {
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('battle-observer-config'))`,
      );
      const [old] = await tx
        .select()
        .from(gameMediaTable)
        .where(eq(gameMediaTable.id, id))
        .limit(1);
      if ((old?.assetId ?? null) !== revision)
        throw new ObserverConflict(
          "다른 화면에서 설정이 변경됐습니다. 입력을 보관하고 다시 불러와 주세요.",
        );
      for (const imageId of new Set(
        OBSERVER_KINDS.map((k) => config.reactions[k].imageId).filter(
          (v): v is string => !!v,
        ),
      )) {
        const [image] = await tx
          .select()
          .from(gameMediaTable)
          .where(eq(gameMediaTable.id, imageId))
          .limit(1);
        if (image?.mediaType !== "OBSERVER_ART")
          throw Error("등록된 관찰자 이미지를 선택하세요.");
      }
      if (old?.mediaType === "OBSERVER_CONFIG" && validPath(old.assetId))
        oldPath = old.assetId;
      const record = {
        mediaType: "OBSERVER_CONFIG",
        name: "전투 관찰자 설정",
        assetId: path,
        assetUrl: `/api/storage${path}`,
        fileName: "observer.json",
        contentType: "application/json",
        gameEnabled: false,
        titleEnabled: false,
        enabled: false,
        mainEnabled: false,
        updatedAt: new Date(),
      };
      await tx
        .insert(gameMediaTable)
        .values({ id, ...record })
        .onConflictDoUpdate({ target: gameMediaTable.id, set: record });
    });
  } catch (e) {
    await storage.remove(path).catch(() => {});
    throw e;
  }
  cache = { path, config: structuredClone(config) };
  if (oldPath) await storage.remove(oldPath).catch(() => {});
  return readObserverConfig();
}
export async function removeObserverImage(imageId: string) {
  let path: string | undefined;
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('battle-observer-config'))`,
    );
    const { config } = await readObserverConfig(tx);
    if (OBSERVER_KINDS.some((k) => config.reactions[k].imageId === imageId))
      throw Error(
        "사용 중인 이미지입니다. 먼저 관찰자 설정에서 연결을 해제하고 저장하세요.",
      );
    const [image] = await tx
      .select()
      .from(gameMediaTable)
      .where(eq(gameMediaTable.id, imageId))
      .limit(1);
    if (image?.mediaType !== "OBSERVER_ART")
      throw Error("관찰자 이미지가 없습니다.");
    path = image.assetId;
    await tx.delete(gameMediaTable).where(eq(gameMediaTable.id, imageId));
  });
  if (path) await storage.remove(path).catch(() => {});
}

/** Isolated, disposable preview deployment. Never imported by the production entry point. */
import { createRequire } from "node:module";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, mkdir, access, cp } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./src/schema";
import { localPreviewDatabaseUrl, openPreviewPostgres } from "./preview-database";

if (process.env.KO_ISOLATED_SPRITE_PREVIEW !== "1")
  throw Error("Preview must be explicitly enabled");
// Fail closed: no production database URL or storage credentials can be inherited.
if (
  process.env.DATABASE_URL &&
  !process.env.DATABASE_URL.includes("127.0.0.1:1/preview-disabled")
)
  throw Error("Preview refuses an external database");
for (const key of [
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_STORAGE_BUCKET",
])
  if (process.env[key])
    throw Error("Preview refuses inherited storage configuration");
const postgresUrl = process.env.KO_PREVIEW_DATABASE_URL
  ? localPreviewDatabaseUrl(process.env.KO_PREVIEW_DATABASE_URL) : null;
process.env.DATABASE_URL = postgresUrl ?? "postgresql://unused@127.0.0.1:1/preview-disabled";
process.env.NODE_ENV = "production";
process.env.ENABLE_TEST_AUTH = "false";
const port = Number(process.env.PORT || 10000);
const origin =
  process.env.RENDER_EXTERNAL_URL ||
  process.env.PREVIEW_ORIGIN ||
  `http://127.0.0.1:${port}`;
const root = resolve(process.env.PREVIEW_DATA_DIR || "/tmp/ko-sprite-preview");
await mkdir(root, { recursive: true });
if (!postgresUrl) try {
  await access(resolve(root, "database/PG_VERSION"));
} catch {
  await cp(
    resolve("artifacts/api-server/dist-sprite-preview/database-template"),
    resolve(root, "database"),
    { recursive: true },
  );
}

const dbRequire = createRequire(resolve("lib/db/package.json"));
const { PGlite } = dbRequire("@electric-sql/pglite");
const localPostgres = postgresUrl ? await openPreviewPostgres(postgresUrl) : null;
const pg = localPostgres?.pg ?? new PGlite(resolve(root, "database"), {
  initialMemory: 128 * 1024 * 1024,
  postgresqlconf: [
    "shared_buffers=16MB",
    "work_mem=2MB",
    "maintenance_work_mem=16MB",
  ],
});
if (!localPostgres) await (pg as InstanceType<typeof PGlite>).waitReady;
const database = localPostgres?.database ?? drizzle(pg as InstanceType<typeof PGlite>, { schema });
await pg.exec(
  "CREATE TABLE IF NOT EXISTS preview_objects (key text PRIMARY KEY, bytes bytea NOT NULL, mime text NOT NULL)",
);
const { db } = await import("./src/index");
for (const method of [
  "select",
  "insert",
  "update",
  "delete",
  "transaction",
  "execute",
] as const)
  Object.assign(db, { [method]: database[method].bind(database) });
if (postgresUrl) {
  const { ensureApplicationStorage } = await import("../../artifacts/api-server/src/lib/startup-schema");
  await ensureApplicationStorage();
}
// 운영 콘텐츠 사본(카드·챔피언·전장·AI 덱·팩·상점 등)으로 덮어써서 운영과 똑같이 맞춘다(설정돼 있을 때만)
const { loadMirror, applyMirror } = await import("./preview-mirror");
// 사본을 못 받아도(열쇠 틀림·운영 서버 잠듦) 테스트 서버는 켜지고, 위쪽 띠에 '운영 사본 못 받음'이 보인다
let mirrorCounts: Record<string, number> = {};
const mirror = await (async () => {
  const loaded = await loadMirror();
  if (!loaded) {
    if (process.env.KO_PREVIEW_REQUIRE_MIRROR === "1") throw new Error("최신 운영 사본이 필요합니다. 읽기 전용 사본 연결을 설정해 주세요.");
    return null;
  }
  mirrorCounts = await applyMirror(pg, database, loaded, { unlockHidden: process.env.KO_PREVIEW_UNLOCK_HIDDEN !== "0" });
  return loaded;
})().catch((error: Error) => {
  if (process.env.KO_PREVIEW_REQUIRE_MIRROR === "1") throw error;
  console.error("PREVIEW_MIRROR_FAILED " + error.message);
  return "failed" as const;
});
if (mirror && mirror !== "failed") {
  console.log(`PREVIEW_MIRROR ${mirror.generatedAt} rev=${mirror.revision ?? "?"} cards=${mirrorCounts.cards ?? 0} champions=${mirrorCounts.champions ?? 0}`);
}
if (
  !process.env.ADMIN_EMAIL ||
  !process.env.ADMIN_PASSWORD ||
  !process.env.ADMIN_USERNAME
)
  throw Error("Dedicated preview administrator credentials required");
const firstStart = !(
  await database
    .select({ id: schema.usersTable.id })
    .from(schema.usersTable)
    .where(eq(schema.usersTable.email, process.env.ADMIN_EMAIL))
).length;
const { ensureProductionAdmin } =
  await import("../../artifacts/api-server/src/lib/production-admin");
await ensureProductionAdmin();
const [admin] = await database
  .select()
  .from(schema.usersTable)
  .where(eq(schema.usersTable.email, process.env.ADMIN_EMAIL));
if (!admin) throw Error("Preview administrator missing");
{
  // 개발자 계정에 모든 카드·챔피언을 준다(사본이 바뀌어도 매번 시작할 때 새 카드까지)
  const cards = await database.select().from(schema.cardsTable),
    champions = await database.select().from(schema.championsTable);
  for (let i = 0; i < cards.length; i += 200)
    await database
      .insert(schema.userCardCollectionsTable)
      .values(cards.slice(i, i + 200).map((c) => ({ userId: admin.id, cardDefinitionId: c.id, quantity: 3 })))
      .onConflictDoNothing();
  await database
    .insert(schema.userChampionCollectionsTable)
    .values(champions.map((c) => ({ userId: admin.id, championDefinitionId: c.id, owned: true })))
    .onConflictDoNothing();
  if (mirror && mirror !== "failed") {
    // 운영 AI 덱을 그대로 쓰고, 개발자 덱이 없으면 운영 AI 덱 두 개를 복사해 준다
    const mine = await database.select({ id: schema.decksTable.id }).from(schema.decksTable).where(eq(schema.decksTable.userId, admin.id));
    if (!mine.length) {
      const aiDecks = (await database.select().from(schema.aiDecksTable)).filter((d) => d.enabled).slice(0, 2);
      for (const [i, d] of aiDecks.entries())
        await database.insert(schema.decksTable).values({ id: `preview-deck-${i}`, userId: admin.id, name: d.name, championDefinitionId: d.championDefinitionId, cardDefinitionIds: d.cardDefinitionIds, isSelected: i === 0 });
    }
  } else if (firstStart) {
    const pool = cards.filter(
      (c) =>
        c.status === "PUBLISHED" &&
        c.cardType === "WRESTLER" &&
        c.rarity === "NORMAL" &&
        !c.isToken &&
        !c.isChampionToken,
    );
    const deck = pool.flatMap((c) => [c.id, c.id, c.id]).slice(0, 25);
    if (deck.length !== 25) throw Error("Cannot seed a valid preview deck");
    for (const [i, champion] of champions
      .filter((c) => c.status === "PUBLISHED")
      .entries()) {
      await database.insert(schema.aiDecksTable).values({
        id: `preview-ai-${i}`,
        name: champion.name + " 테스트 덱",
        championDefinitionId: champion.id,
        cardDefinitionIds: deck,
        enabled: true,
      });
      if (i < 2)
        await database.insert(schema.decksTable).values({
          id: `preview-deck-${i}`,
          userId: admin.id,
          name: champion.name + " 테스트 덱",
          championDefinitionId: champion.id,
          cardDefinitionIds: deck,
          isSelected: i === 0,
        });
    }
  }
}
const secret = randomBytes(32).toString("hex");
// 개발 업로드 확인서도 서명 검증을 거친다. 운영 열쇠를 복사하지 않고 실행마다 별도로 만든다.
process.env.SESSION_SECRET = randomBytes(32).toString("hex");
process.env.STORAGE_PROVIDER = "supabase";
process.env.SUPABASE_URL = origin;
process.env.SUPABASE_SECRET_KEY = secret;
process.env.SUPABASE_STORAGE_BUCKET = "preview";
const apiRequire = createRequire(resolve("artifacts/api-server/package.json"));
const express = apiRequire("express");
const app = express();
app.disable("x-powered-by");
app.use((_req: any, res: any, next: any) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});
function service(req: any, res: any, next: any) {
  if (
    req.headers.authorization !== `Bearer ${secret}` &&
    req.headers.apikey !== secret
  )
    return res.sendStatus(401);
  next();
}
function key(req: any) {
  return req.params.key.join("/");
}
function sign(path: string, expires: number) {
  return createHmac("sha256", secret)
    .update(path + ":" + expires)
    .digest("hex");
}
async function save(req: any, res: any) {
  const k = key(req);
  if (!k.startsWith("preview/uploads/") || k.includes(".."))
    return res.sendStatus(400);
  await pg.query(
    "INSERT INTO preview_objects(key,bytes,mime) VALUES($1,$2,$3) ON CONFLICT(key) DO UPDATE SET bytes=excluded.bytes,mime=excluded.mime",
    [k, req.body, req.headers["content-type"] || "application/octet-stream"],
  );
  res.json({ Key: k });
}
app.post(
  "/storage/v1/object/upload/sign/*key",
  service,
  (req: any, res: any) => {
    const path = key(req),
      expires = Date.now() + 900000;
    res.json({
      url: `/object/upload/sign/${path}?expires=${expires}&token=${sign(path, expires)}`,
    });
  },
);
app.put(
  "/storage/v1/object/upload/sign/*key",
  express.raw({ type: "*/*", limit: "25mb" }),
  (req: any, res: any, next: any) => {
    const expires = Number(req.query.expires),
      actual = String(req.query.token || ""),
      expected = sign(key(req), expires);
    if (
      expires < Date.now() ||
      expires > Date.now() + 900001 ||
      actual.length !== expected.length ||
      !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
    )
      return res.sendStatus(403);
    save(req, res).catch(next);
  },
);
app.get(
  ["/storage/v1/object/authenticated/*key", "/storage/v1/object/*key"],
  service,
  async (req: any, res: any) => {
    const result = await pg.query(
      "SELECT bytes,mime FROM preview_objects WHERE key=$1",
      [key(req)],
    );
    const item = result.rows[0];
    if (!item) return res.status(404).json({ message: "Object not found" });
    res.type(item.mime).send(Buffer.from(item.bytes));
  },
);
app.post("/storage/v1/object/list/:bucket", service, (_req: any, res: any) =>
  res.json([]),
);
app.post(
  "/storage/v1/object/*key",
  service,
  express.raw({ type: "*/*", limit: "25mb" }),
  (req: any, res: any, next: any) => save(req, res).catch(next),
);
app.delete(
  "/storage/v1/object/:bucket",
  service,
  express.json(),
  async (req: any, res: any) => {
    for (const p of req.body.prefixes || [])
      await pg.query("DELETE FROM preview_objects WHERE key=$1", [
        req.params.bucket + "/" + p,
      ]);
    res.json([]);
  },
);
// 원본 공개 미디어만 GET/HEAD로 읽는다. 같은 출처로 보내야 프레임 좌표 판독도 운영과 같다.
// 계정·세션·API 쓰기·업로드·DB 요청은 운영으로 전달하지 않는다.
app.get("/api/storage/objects/*key", async (req: any, res: any, next: any) => {
  const path = key(req);
  const r = await pg.query(
    "SELECT bytes,mime FROM preview_objects WHERE key=$1",
    ["preview/" + path],
  );
  if (r.rows[0]) {
    res.type(r.rows[0].mime).send(Buffer.from(r.rows[0].bytes));
    return;
  }
  if (/^uploads\/[a-z-]+\/[a-zA-Z0-9_.-]+$/.test(path)) {
    const cancelled = new AbortController();
    res.once("close", () => { if (!res.writableEnded) cancelled.abort(); });
    try {
      const url = new URL("https://ko-card-game.onrender.com/api/storage/objects/" + path);
      url.search = new URL(req.originalUrl, origin).search;
      const readHeaders: Record<string,string> = {};
      if (typeof req.headers.range === "string") readHeaders.range=req.headers.range;
      if (process.env.KO_PREVIEW_MIRROR_TOKEN) readHeaders.authorization=`Bearer ${process.env.KO_PREVIEW_MIRROR_TOKEN}`;
      const upstream = await fetch(url, {
        method: req.method === "HEAD" ? "HEAD" : "GET",
        headers: readHeaders,
        signal: AbortSignal.any([AbortSignal.timeout(45_000), cancelled.signal]),
      });
      res.status(upstream.status);
      for (const header of ["content-type", "cache-control", "etag", "accept-ranges", "content-range"])
        if (upstream.headers.has(header)) res.setHeader(header, upstream.headers.get(header)!);
      if (!upstream.body || req.method === "HEAD") return res.end();
      Readable.fromWeb(upstream.body as any).on("error", error => { if (!res.destroyed) next(error); }).pipe(res);
      return;
    } catch (error) { if (!res.destroyed) return next(error); return; }
  }
  next();
});
const { default: api } = await import("../../artifacts/api-server/src/app");
const { getAuthenticatedUser } = await import("../../artifacts/api-server/src/lib/auth");
// 테스트 서버에만 존재하는 상태 창구. 운영 app.ts에는 등록하지 않는다.
app.get("/api/preview/status", async (req: any, res: any) => {
  const user = await getAuthenticatedUser(req);
  if (user?.role !== "ADMIN") return res.sendStatus(401);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    codeRevision: process.env.VITE_BUILD_REVISION ?? process.env.RENDER_GIT_COMMIT ?? "local",
    workingTreeChanged: process.env.KO_PREVIEW_SOURCE_CHANGED === "1",
    codeMatchesSource: !!mirror && mirror !== "failed" && mirror.revision === (process.env.VITE_BUILD_REVISION ?? process.env.RENDER_GIT_COMMIT) && process.env.KO_PREVIEW_SOURCE_CHANGED !== "1",
    nodeVersion: process.versions.node, database: postgresUrl ? "postgresql" : "pglite",
    mirrorStatus: mirror === "failed" ? "failed" : mirror ? "ready" : "not-configured",
    sourceRevision: mirror && mirror !== "failed" ? mirror.revision : null,
    generatedAt: mirror && mirror !== "failed" ? mirror.generatedAt : null,
    mirrorSource: process.env.KO_PREVIEW_MIRROR_FILE ? "file" : mirror && mirror !== "failed" ? "live" : "none",
    counts: mirrorCounts, unlockHidden: process.env.KO_PREVIEW_UNLOCK_HIDDEN !== "0",
  });
});
app.use(api);
const web = resolve("artifacts/ko-game/dist/public");
app.use(express.static(web, { index: false }));
const html = (await readFile(resolve(web, "index.html"), "utf8")).replace(
  "</body>",
  `<aside aria-label="테스트 환경" style="position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:9999;pointer-events:none;background:rgba(0,0,0,.72);color:#d8c79a;font:10px sans-serif;padding:1px 6px;border-radius:0 0 4px 4px;max-width:100%;text-align:center">테스트 서버${mirror === "failed" ? " · 운영 사본 못 받음" : mirror ? ` · 운영 사본 ${mirror.generatedAt.slice(5, 16).replace("T", " ")} UTC` : " · 운영 사본 미설정"}${process.env.KO_PREVIEW_UNLOCK_HIDDEN !== "0" ? " · 비활성 테스트 허용" : ""}</aside></body>`,
);
app.get("/{*path}", (req: any, res: any) =>
  req.path.startsWith("/api/")
    ? res.sendStatus(404)
    : res.type("html").send(html),
);
app.use((error: any, _req: any, res: any, _next: any) => {
  console.error("Preview request failed:", error.message);
  if (!res.headersSent)
    res.status(500).json({ message: "테스트 서버 처리 오류" });
});
const server = createServer(app);
const { attachOnlineMatchWebSocket } =
  await import("../../artifacts/api-server/src/online/websocket");
attachOnlineMatchWebSocket(server);
server.listen(port, "0.0.0.0", () =>
  console.log("SPRITE_PREVIEW_READY " + origin),
);

// PostgreSQL 개발 환경에서는 실제 운영과 같은 진행 처리 작업도 실행한다.
if (postgresUrl) {
  const { startDraftWorker } = await import("../../artifacts/api-server/src/lib/draft-service");
  const { startQuestProgressWorker } = await import("../../artifacts/api-server/src/lib/quest-progress-outbox");
  const { startUsageStatisticsWorker } = await import("../../artifacts/api-server/src/lib/usage-statistics-store");
  startDraftWorker(); startQuestProgressWorker(); startUsageStatisticsWorker();
}

process.on("SIGTERM", () => {
  server.close(async () => {
    await pg.close();
    process.exit(0);
  });
});

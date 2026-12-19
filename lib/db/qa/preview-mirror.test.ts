import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { generateMigration, generateDrizzleJson } from "drizzle-kit/api";
import * as schema from "../src/schema";
import { applyMirror, loadMirror, validateMirror, type Mirror } from "../preview-mirror";
import { localPreviewDatabaseUrl } from "../preview-database";
import { MIRRORED_TABLES } from "../../../artifacts/api-server/src/lib/content-mirror";

const pg = new PGlite();
const database = drizzle(pg, { schema });
test.before(async () => {
  await pg.waitReady;
  for (const ddl of await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema))) await pg.exec(ddl);
  await database.insert(schema.usersTable).values({ id: "local-only", email: "fixture@qa.invalid", nickname: "검사용", passwordHash: "fixture", currency: 765 });
});
test.after(async () => { await pg.close(); });
function mirror(): Mirror {
  const tables = Object.fromEntries(MIRRORED_TABLES.map(name => [name, []])) as Mirror["tables"];
  tables.cards = [{ id: "card", name: "새 카드", cardType: "WRESTLER", text: "최신 효과", cost: 2, attack: 3, health: 4, status: "DISABLED", imageUrl: "/api/storage/objects/uploads/cards/current.png", createdAt: "2026-12-19T00:00:00.000Z" }];
  tables.champions = [{ id: "champion", name: "새 챔피언", abilityName: "", abilityEffects: {}, status: "DISABLED" }];
  return { generatedAt: "2026-12-19T00:00:00.000Z", revision: "fixture-revision", tables };
}
test("운영 콘텐츠를 그대로 복사하고 테스트용 해제는 선택했을 때만 적용한다", async () => {
  await applyMirror(pg, database, mirror(), { unlockHidden: false });
  const [card] = await database.select().from(schema.cardsTable);
  assert.equal(card.status, "DISABLED"); assert.equal(card.text, "최신 효과");
  assert.equal(card.imageUrl, mirror().tables.cards[0].imageUrl);
  assert.equal(card.createdAt.toISOString(), "2026-12-19T00:00:00.000Z");
  await applyMirror(pg, database, mirror(), { unlockHidden: true });
  assert.equal((await database.select().from(schema.cardsTable))[0].status, "DRAFT");
  assert.equal((await database.select().from(schema.championsTable))[0].status, "DRAFT");
  assert.equal(mirror().tables.cards[0].status, "DISABLED");
});
test("뒤쪽 표 삽입이 실패해도 앞에서 바꾼 카드와 챔피언을 모두 되돌린다", async () => {
  const beforeCards = await database.select().from(schema.cardsTable);
  const beforeChampions = await database.select().from(schema.championsTable);
  const broken = mirror(); broken.tables.cards[0].name = "남으면 안 되는 이름";
  broken.tables.champions = [{ id: "invalid-missing-name" }];
  await assert.rejects(applyMirror(pg, database, broken, { unlockHidden: true }));
  assert.deepEqual(await database.select().from(schema.cardsTable), beforeCards);
  assert.deepEqual(await database.select().from(schema.championsTable), beforeChampions);
  assert.equal((await pg.query<{session_replication_role:string}>("SHOW session_replication_role")).rows[0].session_replication_role, "origin");
});
test("필수 표가 없거나 빈 사본이면 기존 자료를 지우기 전에 거부한다", async () => {
  const before = await database.select().from(schema.cardsTable);
  const broken = mirror(); delete broken.tables.card_frame_definitions;
  await assert.rejects(applyMirror(pg, database, broken, { unlockHidden: true }), /card_frame_definitions/);
  const empty = mirror(); empty.tables.cards = [];
  assert.throws(() => validateMirror(empty), /비어 있는/);
  assert.throws(() => validateMirror({ ...mirror(), generatedAt: "invalid" }), /시각/);
  assert.deepEqual(await database.select().from(schema.cardsTable), before);
});
test("운영 계정이 사본에 섞여 와도 무시하고 로컬 계정·재화를 보존한다", async () => {
  const input = mirror(); input.tables.users = [{ id: "production-user", currency: 999999 }];
  await applyMirror(pg, database, input, { unlockHidden: false });
  const users = await database.select().from(schema.usersTable);
  assert.equal(users.length, 1); assert.equal(users[0].id, "local-only"); assert.equal(users[0].currency, 765);
});
test("사본 주소와 열쇠가 일부만 설정됐으면 무설정으로 숨기지 않는다", async () => {
  assert.equal(await loadMirror({}), null);
  await assert.rejects(loadMirror({ KO_PREVIEW_MIRROR_URL: "https://example.invalid/api/dev/mirror" }), /함께 설정/);
  await assert.rejects(loadMirror({ KO_PREVIEW_MIRROR_TOKEN: "fixture" }), /함께 설정/);
});
test("사본 다운로드 실패·불완전한 응답은 성공으로 처리하지 않는다", async t => {
  const env = { KO_PREVIEW_MIRROR_URL: "https://example.invalid/api/dev/mirror", KO_PREVIEW_MIRROR_TOKEN: "fixture" };
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 503 }));
  await assert.rejects(loadMirror(env), /503/);
  t.mock.restoreAll();
  t.mock.method(globalThis, "fetch", async () => Response.json({ ...mirror(), tables: {} }));
  await assert.rejects(loadMirror(env), /필요한 표/);
});
test("개발용 PostgreSQL은 로컬의 별도 DB만 허용한다", () => {
  const good = "postgresql://fixture@127.0.0.1:5432/ko_preview_codex";
  assert.equal(localPreviewDatabaseUrl(good), good);
  for (const bad of ["postgresql://fixture@production.invalid/ko_preview_codex", "postgresql://fixture@127.0.0.1/ko_game", good + "?host=production.invalid", good + "#fragment", "invalid"])
    assert.throws(() => localPreviewDatabaseUrl(bad), /테스트/);
});

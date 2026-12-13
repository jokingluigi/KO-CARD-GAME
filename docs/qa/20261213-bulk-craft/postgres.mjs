/** 격리된 로컬 PostgreSQL의 실제 라우터·인증·트랜잭션 검사. 운영 연결은 받지 않는다. */
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
await import("../checkpoints/20261006/qa-loader.mjs");
process.env.DATABASE_URL =
  "postgresql://craft_runner@127.0.0.1:56438/ko_craft_test";
process.env.NODE_ENV = "test";
process.env.ENABLE_TEST_AUTH = "true";
const { db, pool, ...schema } = await import("../../../lib/db/src/index.ts");
const { generateDrizzleJson, generateMigration } =
  await import("../../../lib/db/node_modules/drizzle-kit/api.mjs");
assert.equal(
  Number(
    (
      await pool.query(
        "SELECT count(*) AS n FROM information_schema.tables WHERE table_schema='public'",
      )
    ).rows[0].n,
  ),
  0,
  "격리 검사 DB는 비어 있어야 한다",
);
for (const sql of await generateMigration(
  generateDrizzleJson({}),
  generateDrizzleJson(schema),
))
  await pool.query(sql);
const {
  usersTable,
  cardsTable,
  prismEconomySettingsTable,
  userCardCollectionsTable,
  sessionsTable,
} = schema;
const { eq } =
  await import("../../../artifacts/api-server/node_modules/drizzle-orm/index.js");
const require = createRequire(
  new URL("../../../artifacts/api-server/package.json", import.meta.url),
);
const express = require("express");
const { default: router } =
  await import("../../../artifacts/api-server/src/routes/prism.ts");
const app = express();
app.use(express.json());
app.use("/prism", router);
const server = app.listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const origin = "http://127.0.0.1:" + server.address().port;
const cases = [];
async function fixture({
  rarity = "NORMAL",
  owned = 0,
  balance = 1000,
  cost = 10,
  status = "PUBLISHED",
  token = false,
  unlimited = false,
  configured = true,
} = {}) {
  const id = randomUUID(),
    uid = randomUUID(),
    session = randomUUID();
  await db
    .insert(usersTable)
    .values({
      id: uid,
      email: unlimited
        ? "ko-test-user@localhost.test"
        : uid + "@example.invalid",
      nickname: uid,
      passwordHash: "unused-local-session-only",
      prismBalance: balance,
      shopCurrencyStarterGrantedAt: new Date(),
    });
  await db
    .insert(sessionsTable)
    .values({
      id: randomUUID(),
      userId: uid,
      tokenHash: createHash("sha256").update(session).digest("hex"),
      expiresAt: new Date(Date.now() + 60000),
    });
  await db
    .insert(cardsTable)
    .values({
      id,
      name: "제작 검사",
      cardType: "WRESTLER",
      rarity,
      cost: 1,
      attack: 1,
      health: 1,
      text: "",
      status,
      isToken: token,
    });
  if (owned)
    await db
      .insert(userCardCollectionsTable)
      .values({ userId: uid, cardDefinitionId: id, quantity: owned });
  await db
    .delete(prismEconomySettingsTable)
    .where(eq(prismEconomySettingsTable.rarity, rarity));
  if (configured)
    await db
      .insert(prismEconomySettingsTable)
      .values({ rarity, craftCost: cost, disenchantReward: 1 });
  const craft = (quantity, auth = true) =>
    fetch(origin + "/prism/craft/" + id, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(auth ? { Cookie: "ko_session=" + session } : {}),
      },
      body: JSON.stringify(quantity === undefined ? {} : { quantity }),
    });
  const read = async () => {
    const u = (
      await pool.query("select prism_balance from users where id=$1", [uid])
    ).rows[0];
    const ownership = (
      await pool.query(
        "select quantity from user_card_collections where user_id=$1 and card_definition_id=$2",
        [uid, id],
      )
    ).rows[0];
    const ledger = (
      await pool.query(
        "select amount,metadata from prism_transactions where user_id=$1",
        [uid],
      )
    ).rows;
    return {
      balance: u.prism_balance,
      owned: ownership?.quantity ?? 0,
      ledger,
    };
  };
  return { craft, read };
}
async function check(name, fn) {
  await fn();
  cases.push(name);
}
try {
  await check("미인증 거절", async () => {
    const f = await fixture();
    assert.equal((await f.craft(3, false)).status, 401);
    assert.equal((await f.read()).ledger.length, 0);
  });
  for (const value of [0, -1, 4, 1.5, "2", null, {}, Number.MAX_SAFE_INTEGER])
    await check("잘못된 수량 " + JSON.stringify(value), async () => {
      const f = await fixture();
      assert.equal((await f.craft(value)).status, 400);
      assert.deepEqual(await f.read(), { balance: 1000, owned: 0, ledger: [] });
    });
  await check("기존 수량 없는 요청은 1장", async () => {
    const f = await fixture();
    const r = await f.craft();
    assert.equal(r.status, 200);
    assert.equal((await r.json()).craftedQuantity, 1);
    assert.equal((await f.read()).owned, 1);
  });
  for (const [rarity, q, cost] of [
    ["NORMAL", 3, 10],
    ["EPIC", 2, 30],
    ["LEGENDARY", 1, 100],
  ])
    await check(rarity + " 최대 제작", async () => {
      const f = await fixture({ rarity, cost });
      const r = await f.craft(q);
      assert.equal(r.status, 200);
      const body = await r.json();
      assert.equal(body.craftedQuantity, q);
      assert.equal(body.cost, q * cost);
      assert.deepEqual(await f.read(), {
        balance: 1000 - q * cost,
        owned: q,
        ledger: [
          {
            amount: -q * cost,
            metadata: JSON.stringify({ rarity, quantity: q }),
          },
        ],
      });
    });
  await check("기존 1장 + 2장 제작", async () => {
    const f = await fixture({ owned: 1 });
    assert.equal((await f.craft(2)).status, 200);
    assert.equal((await f.read()).owned, 3);
  });
  for (const [owned, q] of [
    [2, 2],
    [3, 1],
  ])
    await check(
      "보유 한도 초과는 비용·카드·기록 모두 롤백 " + owned,
      async () => {
        const f = await fixture({ owned });
        assert.equal((await f.craft(q)).status, 422);
        assert.deepEqual(await f.read(), { balance: 1000, owned, ledger: [] });
      },
    );
  await check("레전더리 2장 요청 거절", async () => {
    const f = await fixture({ rarity: "LEGENDARY" });
    assert.equal((await f.craft(2)).status, 422);
    assert.equal((await f.read()).balance, 1000);
  });
  await check("총 비용 부족시 부분 제작 없음", async () => {
    const f = await fixture({ balance: 20 });
    assert.equal((await f.craft(3)).status, 422);
    assert.deepEqual(await f.read(), { balance: 20, owned: 0, ledger: [] });
  });
  await check("가격 미설정 거절", async () => {
    const f = await fixture({ configured: false });
    assert.equal((await f.craft(2)).status, 503);
    assert.equal((await f.read()).owned, 0);
  });
  for (const opts of [
    { status: "DISABLED" },
    { status: "DRAFT" },
    { token: true },
  ])
    await check("제작 불가 카드 " + JSON.stringify(opts), async () => {
      const f = await fixture(opts);
      assert.equal((await f.craft(2)).status, 404);
      assert.equal((await f.read()).ledger.length, 0);
    });
  await check("무료 제작", async () => {
    const f = await fixture({ cost: 0, balance: 0 });
    assert.equal((await f.craft(3)).status, 200);
    assert.equal((await f.read()).owned, 3);
    assert.equal((await f.read()).balance, 0);
  });
  await check("총 비용 정수 범위 초과 거절", async () => {
    const f = await fixture({ cost: 1000000000 });
    assert.equal((await f.craft(3)).status, 422);
    assert.deepEqual(await f.read(), { balance: 1000, owned: 0, ledger: [] });
  });
  await check("동시 2장 제작 요청 12회: 1회만 결제", async () => {
    const f = await fixture();
    const rs = await Promise.all(Array.from({ length: 12 }, () => f.craft(2)));
    assert.equal(rs.filter((r) => r.status === 200).length, 1);
    assert.ok(rs.every((r) => [200, 422].includes(r.status)));
    const s = await f.read();
    assert.equal(s.balance, 980);
    assert.equal(s.owned, 2);
    assert.equal(s.ledger.length, 1);
  });
  await check("동시 1/2장 제작: 합계 한도와 비용 일치", async () => {
    const f = await fixture();
    const rs = await Promise.all(
      Array.from({ length: 12 }, (_, i) => f.craft((i % 2) + 1)),
    );
    assert.ok(rs.every((r) => [200, 422].includes(r.status)));
    const s = await f.read();
    assert.equal(s.owned, 3);
    assert.equal(s.balance, 970);
    assert.equal(
      s.ledger.reduce((a, r) => a + r.amount, 0),
      -30,
    );
  });
  await check("개발자 무제한 잔액에도 보유 한도 유지", async () => {
    const f = await fixture({ unlimited: true, balance: 0 });
    assert.equal((await f.craft(3)).status, 200);
    assert.equal((await f.craft(1)).status, 422);
    assert.equal((await f.read()).owned, 3);
    assert.equal((await f.read()).balance, 0);
  });
  const result = {
    database: "격리 로컬 PostgreSQL 17",
    passed: cases.length,
    cases,
  };
  await writeFile(
    "/workspace/outputs/bulk-craft-20261213/postgres-result.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await pool.end();
}

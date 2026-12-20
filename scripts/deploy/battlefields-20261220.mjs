/** 대표님이 승인한 전장 20종 공개에 한정한다. 운영 DB 직접 접속과 카드/챔피언 쓰기는 없다. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { catalogFingerprint, digest } from "../quality/catalog.mjs";
const origin = "https://ko-card-game-vr69.onrender.com";
const out = resolve(".local/release-battlefields-20261220");
const mode = process.argv[2];
if (!["capture", "enable", "verify"].includes(mode))
  throw Error("capture / enable / verify 중 하나를 지정해 주세요.");
const response = await fetch(
  "https://api.render.com/v1/services/srv-daml9kqd0e5s73fsnjs0/env-vars?limit=100",
  {
    headers: { Authorization: "Bearer " + process.env.RENDER_API_KEY },
    signal: AbortSignal.timeout(30000),
  },
);
if (!response.ok)
  throw Error("운영 설정을 읽지 못했습니다: " + response.status);
// 비밀값은 현재 프로세스 메모리에만 보관한다. 파일/인수/로그에 기록하지 않는다.
const env = Object.fromEntries(
  (await response.json()).map((x) => {
    const v = x.envVar ?? x;
    return [v.key, v.value];
  }),
);
async function mirror() {
  const r = await fetch(origin + "/api/dev/mirror", {
    headers: { Authorization: "Bearer " + env.DEV_CATALOG_READ_TOKEN },
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw Error("운영 사본을 읽지 못했습니다: " + r.status);
  return r.json();
}
function fingerprint(d) {
  const sorted = (table) => [...table].sort((a, b) => a.id.localeCompare(b.id));
  assert.ok(
    d.tables.cards.length && d.tables.champions.length,
    "카드·챔피언 사본이 비어 있습니다.",
  );
  return {
    sourceRevision: d.revision,
    cards: digest(sorted(d.tables.cards)),
    champions: digest(sorted(d.tables.champions)),
    cardRules: catalogFingerprint(d.tables.cards),
    cardCount: d.tables.cards.length,
    championCount: d.tables.champions.length,
  };
}
await mkdir(out, { recursive: true });
if (mode === "capture") {
  const before = fingerprint(await mirror());
  await writeFile(resolve(out, "before.json"), JSON.stringify(before, null, 2));
  console.log(
    JSON.stringify({ action: "읽기 전용 배포 전 기준 저장", ...before }),
  );
} else if (mode === "enable") {
  const before = JSON.parse(
    await readFile(resolve(out, "before.json"), "utf8"),
  );
  const current = fingerprint(await mirror());
  assert.equal(
    current.cards,
    before.cards,
    "작업 중 운영 카드가 변경됐습니다. 내용을 확인해야 합니다.",
  );
  assert.equal(
    current.champions,
    before.champions,
    "작업 중 운영 챔피언이 변경됐습니다. 내용을 확인해야 합니다.",
  );
  const login = await fetch(origin + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!login.ok) throw Error("기존 관리자 로그인 실패: " + login.status);
  const cookie = login.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  if (!cookie) throw Error("관리자 세션을 받지 못했습니다.");
  async function admin(method = "GET", body) {
    const r = await fetch(origin + "/api/admin/battlefields", {
      method,
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(45000),
    });
    if (!r.ok) throw Error("전장 관리 요청 실패: " + r.status);
    return r.json();
  }
  const actual = await admin();
  const fixture = JSON.parse(
    await readFile(
      new URL(
        "../../artifacts/ko-game/src/game/qa/fixtures/battlefields-20261220.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.equal(
    actual.rules.length,
    20,
    "운영 전장 개수가 바뀌었습니다. 덮어쓰지 않습니다.",
  );
  for (const rule of actual.rules) {
    const expected = fixture.rules.find((r) => r.id === rule.id);
    assert.ok(expected, "새 전장 식별자가 있습니다.");
    assert.equal(
      rule.text.replace(/\s/gu, ""),
      expected.text.replace(/\s/gu, ""),
      "전장 글이 변경되어 재검토가 필요합니다.",
    );
    assert.ok(rule.effect, "아직 배포된 서버에 구현이 없습니다.");
  }
  // 원래 이름·글·비중·순서를 보존하며 추첨 여부만 켠다. 최신 revision으로 동시 저장을 보호한다.
  const updated = await admin("PUT", {
    revision: actual.revision,
    rules: actual.rules.map((rule) => ({ ...rule, enabled: true })),
  });
  const after = await admin();
  assert.deepEqual(after, updated);
  assert.ok(after.rules.every((r) => r.enabled && r.effect));
  assert.deepEqual(
    after.rules.map(({ enabled, ...r }) => r),
    actual.rules.map(({ enabled, ...r }) => r),
  );
  const audit = {
    action: "승인된 전장 20개 추첨 포함",
    beforeRevision: actual.revision,
    afterRevision: after.revision,
    rules: after.rules.map((r) => ({
      id: r.id,
      name: r.name,
      enabled: r.enabled,
      effectType: r.effect.type,
    })),
  };
  await writeFile(resolve(out, "enabled.json"), JSON.stringify(audit, null, 2));
  console.log(
    JSON.stringify({
      action: audit.action,
      count: audit.rules.length,
      revision: audit.afterRevision,
    }),
  );
} else {
  const before = JSON.parse(
    await readFile(resolve(out, "before.json"), "utf8"),
  );
  const d = await mirror(),
    after = fingerprint(d);
  const report = {
    ...after,
    cardsUnchanged: before.cards === after.cards,
    championsUnchanged: before.champions === after.champions,
    battlefields: d.tables.battlefield_settings[0].rules.map((r) => ({
      id: r.id,
      enabled: r.enabled,
      implemented: !!r.effect,
    })),
  };
  await writeFile(resolve(out, "after.json"), JSON.stringify(report, null, 2));
  assert.ok(
    report.cardsUnchanged && report.championsUnchanged,
    "배포 전후 카드·챔피언 정보가 다릅니다. 즉시 확인이 필요합니다.",
  );
  assert.equal(report.battlefields.length, 20);
  assert.ok(report.battlefields.every((r) => r.enabled && r.implemented));
  console.log(
    JSON.stringify({
      action: "배포 후 전장·콘텐츠 검증",
      revision: after.sourceRevision,
      cardsUnchanged: true,
      championsUnchanged: true,
      battlefields: 20,
    }),
  );
}

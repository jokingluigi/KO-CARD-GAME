/** 공개 전장 메뉴, 실제 유저 간 대기열/친선전/재접속과 AI 진입을 검사한다. 운영에는 요청하지 않는다. */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const fixture = JSON.parse(process.env.KO_QUALITY_FIXTURE);
delete process.env.KO_QUALITY_FIXTURE;
const origin = process.env.KO_QUALITY_ORIGIN,
  out = process.env.KO_QUALITY_OUTPUT;
if (!["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
  throw Error("로컬 검사만 허용합니다.");
const { chromium } = await import(
  pathToFileURL(
    process.env.KO_QA_PLAYWRIGHT ??
      "/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs",
  ).href
);
const browser = await chromium.launch({
  executablePath:
    process.env.KO_QA_CHROMIUM_EXECUTABLE ??
    (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: ["--no-sandbox"],
});
const entries = [],
  results = [],
  errors = [];
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(predicate, label, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await predicate()) return;
    await delay(60);
  }
  throw Error("확인 시간 초과: " + label);
}
async function api(x, path, method = "GET", body) {
  return x.page.evaluate(
    async ({ path, method, body }) => {
      const r = await fetch("/api" + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: r.status, body: await r.json() };
    },
    { path, method, body },
  );
}
async function user(id, width) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    deviceScaleFactor: width === 390 ? 2 : 1,
    isMobile: width === 390,
    hasTouch: width === 390,
  });
  await context.addInitScript(() => {
    localStorage.setItem("ko-match-coach-v1", "done");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const x = {
    id,
    context,
    page,
    messages: [],
    snap: null,
    seat: null,
    generation: 0,
    snapshotGeneration: 0,
  };
  entries.push(x);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  page.on("websocket", (socket) => {
    const generation = ++x.generation;
    socket.on("framesent", (frame) => {
      try {
        const m = JSON.parse(String(frame.payload));
        x.messages.push({
          type: "SENT:" + m.type,
          matchId: m.matchId,
          version: m.expectedVersion,
          action: m.action?.type,
        });
        if (x.messages.length > 70) x.messages.shift();
      } catch {}
    });
    socket.on("framereceived", (frame) => {
      try {
        if (generation !== x.generation) return;
        const m = JSON.parse(String(frame.payload));
        if (m.seat) x.seat = m.seat;
        x.messages.push(m);
        if (x.messages.length > 70) x.messages.shift();
        if (m.state && m.matchId) {
          x.snap = m;
          x.snapshotGeneration = generation;
        }
      } catch {}
    });
  });
  await page.goto(origin + "/battlefield");
  const auth = await page.evaluate(
    async ({ id, password }) => {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: id + "@shop-decks.invalid", password }),
      });
      return { status: r.status, body: await r.json() };
    },
    { id, password: fixture.password },
  );
  assert.equal(auth.status, 200);
  if (id !== "admin") assert.equal(auth.body.user.role, "USER");
  await page.reload();
  return x;
}
async function menu(x) {
  await x.page.goto(origin + "/online");
  await x.page.getByTestId("button-mode-battlefield").click();
  await x.page.getByTestId("button-battlefield-ai").waitFor();
  await until(
    () => x.page.getByTestId("button-battlefield-ai").isEnabled(),
    "전장 목록 준비",
  );
  assert.ok(
    await x.page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
}
async function readyBattle(a, b) {
  await Promise.all([
    a.page.waitForURL("**/online/match/**"),
    b.page.waitForURL("**/online/match/**"),
  ]);
  await Promise.all(
    [a, b].map(async (x) => {
      const keep = x.page.getByRole("button", {
        name: "그대로 시작",
        exact: true,
      });
      await keep.waitFor({ timeout: 30000 });
      await keep.click();
      await keep.waitFor({ state: "hidden" });
    }),
  );
  await until(
    () =>
      a.snap &&
      b.snap &&
      a.snap.state.openingMulligan !== true &&
      b.snap.state.openingMulligan !== true,
    "양쪽 멀리건 완료",
  );
  assert.equal(a.snap.matchId, b.snap.matchId);
}
async function state(x) {
  const r = await api(x, "/online-matches/" + x.snap.matchId);
  assert.equal(r.status, 200);
  return r.body;
}
async function act(x, action) {
  assert.equal(action.type, "END_TURN");
  const current = await state(x),
    before = current.state.turn;
  // 실제 연결의 UI로 행동한다. HTTP로 주 연결 보호를 우회하지 않는다.
  const end = x.page.locator('button[aria-label^="턴 종료"]');
  await end.click();
  const confirm = x.page.getByRole("button", {
    name: "남은 행동이 있지만 턴 종료 확정",
    exact: true,
  });
  if (await confirm.isVisible()) await confirm.click();
  await until(
    async () => (await state(x)).state.turn > before,
    "턴 종료 서버 반영",
  );
  return state(x);
}

async function abandon(x) {
  if (x.snap) {
    const r = await api(
      x,
      "/online-matches/" + x.snap.matchId + "/abandon",
      "POST",
      {},
    );
    assert.equal(r.status, 200);
    x.snap = null;
  }
}
await writeFile(
  out + "/battlefield-browser.json",
  JSON.stringify({ status: "running", results: [] }),
);
try {
  const [a, b, c, admin] = await Promise.all([
    user("battlefield-a", 390),
    user("battlefield-b", 1440),
    user("battlefield-c", 390),
    user("admin", 1440),
  ]);
  const original = await api(admin, "/admin/battlefields");
  assert.equal(original.status, 200);
  // 검증 DB에서만 한 규칙을 고정해 6턴 추가 드로우의 실제 결과까지 확인한다.
  const liveRules = JSON.parse(
    readFileSync(
      new URL(
        "../../artifacts/ko-game/src/game/qa/fixtures/battlefields-20261220.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ).rules.map((r) => ({ ...r, enabled: true }));
  const draw = liveRules.find((r) => r.id === "double-delivery");
  assert.ok(draw);
  let saved = await api(admin, "/admin/battlefields", "PUT", {
    revision: original.body.revision,
    rules: [draw],
  });
  assert.equal(saved.status, 200);
  for (const x of [a, b]) {
    await menu(x);
    await x.page.waitForTimeout(700);
    await x.page.screenshot({
      path: out + "/battlefield-menu-" + (x === a ? 390 : 1440) + ".png",
      fullPage: true,
    });
  }
  results.push({
    name: "일반 계정으로 빌드된 공개 메뉴·모바일/PC 배치",
    status: "passed",
  });
  assert.equal(
    (
      await api(a, "/admin/battlefields", "PUT", {
        revision: saved.body.revision,
        rules: [],
      })
    ).status,
    403,
  );
  results.push({ name: "일반 계정 전장 편집 권한 차단", status: "passed" });
  await a.page.getByTestId("button-battlefield-ai").click();
  const keep = a.page.getByRole("button", { name: "그대로 시작", exact: true });
  await keep.waitFor({ timeout: 30000 });
  await keep.click();
  await keep.waitFor({ state: "hidden" });
  await a.page.getByTestId("battlefield-indicator").waitFor();
  assert.match(
    await a.page.getByTestId("battlefield-indicator").innerText(),
    /3턴 공개/,
  );
  await a.page.screenshot({
    path: out + "/battlefield-ai-390.png",
    fullPage: true,
  });
  results.push({
    name: "일반 계정 전장 AI전·멀리건·미공개 전장 표시",
    status: "passed",
  });
  await menu(a);
  await a.page.getByTestId("button-battlefield-quick").click();
  await until(
    () => a.messages.some((m) => m.type === "QUICK_QUEUE_JOINED"),
    "전장 대기열 입장",
  );
  await c.page.goto(origin + "/online/quick");
  await until(
    () => c.messages.some((m) => m.type === "QUICK_QUEUE_JOINED"),
    "일반 대기열 입장",
  );
  await delay(600);
  assert.ok(!a.messages.some((m) => m.type === "MATCH_FOUND"));
  assert.ok(!c.messages.some((m) => m.type === "MATCH_FOUND"));
  await b.page.getByTestId("button-battlefield-quick").click();
  await readyBattle(a, b);
  assert.ok(!c.messages.some((m) => m.type === "MATCH_FOUND"));
  await c.page.getByTestId("button-quick-cancel").click();
  results.push({
    name: "일반전과 전장 대기열 분리·동일 모드 유저끼리 실제 매칭",
    status: "passed",
  });
  const first = await state(a),
    second = await state(b);
  assert.equal(first.state.battlefield.id, "hidden");
  assert.equal(first.state.battlefield.rule, undefined);
  assert.deepEqual(first.state.battlefield, second.state.battlefield);
  const alternate = liveRules.find((r) => r.id === "waiting-room");
  assert.ok(alternate);
  saved = await api(admin, "/admin/battlefields", "PUT", {
    revision: saved.body.revision,
    rules: [alternate],
  });
  assert.equal(saved.status, 200);
  let current = first;
  while (current.state.turn < 11) {
    const actor = current.state.activePlayerId === a.seat ? a : b;
    current = await act(actor, { type: "END_TURN" });
    if (current.state.turn >= 5 && current.state.turn < 11) {
      assert.equal(current.state.battlefield.id, draw.id);
      assert.equal(current.state.battlefield.activatedAtTurn, undefined);
    }
  }
  const atSix = await state(a),
    otherSix = await state(b);
  assert.equal(atSix.state.battlefield.id, draw.id);
  assert.equal(atSix.state.battlefield.activatedAtTurn, 11);
  assert.deepEqual(atSix.state.battlefield, otherSix.state.battlefield);
  const player = atSix.state.players.find(
    (p) => p.id === atSix.state.activePlayerId,
  );
  const draws = atSix.state.events.filter(
    (e) => e.type === "CARD_DRAWN" && e.playerId === player.id,
  );
  assert.equal(
    draws.length,
    10,
    "3장 시작+일반 드로우 6회+전장 추가 드로우 1회",
  );
  await until(
    async () =>
      /발동 중/.test(
        await a.page.getByTestId("battlefield-indicator").innerText(),
      ),
    "6턴 발동 표시",
  );
  await delay(1200);
  await a.page.screenshot({
    path: out + "/battlefield-active-390.png",
    fullPage: true,
  });
  await b.page.screenshot({
    path: out + "/battlefield-active-1440.png",
    fullPage: true,
  });
  results.push({
    name: "3턴 전 정보 비공개·3턴 공개·6턴 양쪽 발동 및 실제 추가 드로우",
    status: "passed",
  });
  results.push({
    name: "관리자 설정 변경이 진행 중인 경기 규칙을 바꾸지 않음",
    status: "passed",
  });
  const id = a.snap.matchId,
    generation = a.generation;
  await a.page.reload();
  await until(
    () =>
      a.generation > generation &&
      a.snapshotGeneration === a.generation &&
      a.snap?.matchId === id &&
      a.snap.state.battlefield?.activatedAtTurn === 11,
    "재접속 스냅샷",
  );
  assert.equal(a.snap.state.battlefield.id, draw.id);
  results.push({
    name: "새로고침 후 같은 전장·발동 상태 복구",
    status: "passed",
  });
  await abandon(a);
  b.snap = null;
  // 친구 코드로 일반 친선전 화면에서 들어와도 방장이 고른 전장 모드를 따른다.
  await a.page.goto(origin + "/online/friendly?mode=battlefield");
  await a.page.getByTestId("button-room-create-mode").click();
  await a.page.getByTestId("button-room-create").click();
  await a.page.getByTestId("text-room-code").waitFor();
  const code = await a.page.getByTestId("text-room-code").innerText();
  await b.page.goto(origin + "/online/friendly");
  await b.page.getByTestId("button-room-join-mode").click();
  await b.page.getByTestId("input-room-code").fill(code);
  await b.page.getByTestId("button-room-join").click();
  await b.page
    .getByRole("heading", { name: "전장 친선전 대기실", exact: true })
    .waitFor();
  await a.page.getByTestId("button-room-ready").click();
  await b.page.getByTestId("button-room-ready").click();
  await readyBattle(a, b);
  assert.equal((await state(a)).state.battlefield.id, "hidden");
  await abandon(a);
  b.snap = null;
  results.push({
    name: "전장 친선전 생성·일반 화면에서 코드 참가·양쪽 준비 후 경기 시작",
    status: "passed",
  });
  saved = await api(admin, "/admin/battlefields", "PUT", {
    revision: saved.body.revision,
    rules: [],
  });
  assert.equal(saved.status, 200);
  await a.page.goto(origin + "/battlefield");
  await a.page.getByText("현재 열린 전장이 없어요.", { exact: true }).waitFor();
  for (const id of ["quick", "friendly", "ai"])
    assert.equal(
      await a.page.getByTestId("button-battlefield-" + id).isEnabled(),
      false,
    );
  results.push({ name: "전장 없음·전체 제외 시 입장 차단", status: "passed" });
  assert.equal(
    (
      await api(admin, "/admin/battlefields", "PUT", {
        revision: saved.body.revision,
        rules: original.body.rules,
      })
    ).status,
    200,
  );
  assert.deepEqual(errors, []);
  await writeFile(
    out + "/battlefield-browser.json",
    JSON.stringify(
      {
        status: "passed",
        results,
        pageErrors: errors,
        viewports: [
          [390, 844],
          [1440, 900],
        ],
        dataSource: "isolated-synthetic-native-postgresql-fixture",
        productionChanged: false,
      },
      null,
      2,
    ),
  );
  console.log("전장 공개·AI·유저 대전 검사 " + results.length + "개 통과");
} catch (error) {
  await writeFile(
    out + "/battlefield-browser.json",
    JSON.stringify(
      { status: "failed", results, error: error.message },
      null,
      2,
    ),
  );
  for (const x of entries) {
    const matchId = x.page.url().split("/online/match/")[1]?.split("?")[0];
    const authoritative = matchId
      ? await api(x, "/online-matches/" + matchId).catch(() => null)
      : null;
    const summary = (m) =>
      m && {
        type: m.type,
        matchId: m.matchId,
        version: m.version,
        code: m.code,
        action: m.action,
        turn: m.state?.turn,
        opening: m.state?.openingMulligan,
        players: m.state?.players?.map((p) => ({
          id: p.id,
          mulligan: p.mulliganUsed,
        })),
      };
    console.error(
      "검사 진단",
      JSON.stringify({
        user: x.id,
        generation: x.generation,
        matchId,
        snapshot: summary(x.snap),
        authoritative: summary(authoritative?.body),
        messages: x.messages.slice(-15).map(summary),
      }),
    );
  }
  for (const [i, x] of entries.entries())
    if (!x.page.isClosed())
      await x.page
        .screenshot({
          path: out + "/battlefield-failure-" + i + ".png",
          fullPage: true,
        })
        .catch(() => {});
  console.error("전장 검사 실패:", error.message);
  throw error;
} finally {
  await browser.close();
}

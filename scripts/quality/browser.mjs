import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { installProbe, browserMetrics } from "./performance.mjs";
const fixture = JSON.parse(process.env.KO_QUALITY_FIXTURE);
delete process.env.KO_QUALITY_FIXTURE;
const origin = process.env.KO_QUALITY_ORIGIN;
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
const results = [],
  performance = [],
  pageErrors = [],
  pages = [];
const output = process.env.KO_QUALITY_OUTPUT;
async function api(page, path, method = "GET", body) {
  return page.evaluate(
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
async function login(page, user) {
  await page.goto(origin + "/decks");
  await page.waitForFunction(
    () =>
      document.querySelector("input[type=email]") ||
      [...document.querySelectorAll("button")].some(
        (b) => b.textContent.trim() === "로그인",
      ),
  );
  if (!(await page.locator("input[type=email]").count()))
    await page
      .getByRole("button", { name: "로그인", exact: true })
      .first()
      .click();
  await page.locator("input[type=email]").fill(user + "@shop-decks.invalid");
  await page.locator("input[type=password]").fill(fixture.password);
  const saved = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/auth/login" &&
      r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "로그인", exact: true })
    .last()
    .click();
  assert.equal((await saved).status(), 200);
  await page.getByTestId("text-page-title").waitFor();
  const current = await api(page, "/auth/me");
  assert.equal(current.status, 200);
  assert.equal(current.body.authenticated, true);
}
try {
  for (const width of [390, 1440]) {
    const ctx = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      deviceScaleFactor: width === 390 ? 2 : 1,
      isMobile: width === 390,
      hasTouch: width === 390,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem("ko-match-coach-v1", "done");
    });
    const p = await ctx.newPage();
    pages.push(p);
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => pageErrors.push(e.message));
    p.on("dialog", (d) => d.accept());
    await installProbe(p);
    const session = await ctx.newCDPSession(p);
    await session.send("Performance.enable");
    await login(p, "buyer");
    results.push({ flow: "로그인·인증 복원", width, status: "passed" });
    await p.goto(origin + "/decks?edit=" + fixture.purchasedDeckId);
    const name = p.locator("#deck-name");
    const showInfo = async () => {
      await name.waitFor({ state: "attached" });
      if (!(await name.isVisible())) await p.locator(".kdb-peek").click();
      await name.waitFor();
    };
    await showInfo();
    await name.fill("품질 검증 덱 " + width);
    await p.getByTestId("button-save-deck").click();
    await p.getByTestId("status-decks-success").waitFor();
    await p.reload();
    await showInfo();
    assert.equal(await name.inputValue(), "품질 검증 덱 " + width);
    const decks = await api(p, "/decks");
    const deck = decks.body.decks.find((d) => d.id === fixture.purchasedDeckId);
    assert.equal(deck.isValid, true);
    // 매번 같은 왕복을 실행하고 GC 이후 생존 힙과 실제 긴 작업/이미지 요청을 기록한다.
    const heaps = [];
    const timeOrigin = await p.evaluate(() => performance.timeOrigin);
    for (let cycle = 0; cycle < 3; cycle++) {
      const close = p.getByRole("button", { name: "덱 닫기", exact: true });
      if (await close.isVisible()) await close.click();
      await p.locator('a[href="/collection"]:visible').first().click();
      await p.waitForURL("**/collection");
      await p.getByTestId("collection-card-grid").waitFor();
      await p.locator('a[href="/decks"]:visible').first().click();
      await p.waitForURL("**/decks");
      const open = p.getByTestId("button-open-deck-" + fixture.purchasedDeckId);
      await open.waitFor();
      await open.click();
      await showInfo();
      await p.waitForTimeout(300);
      assert.equal(
        await p.evaluate(() => performance.timeOrigin),
        timeOrigin,
        "왕복 메모리 측정은 새로고침 없는 SPA 이동이어야 한다",
      );
      await session.send("HeapProfiler.collectGarbage");
      const metric = await browserMetrics(p, session);
      heaps.push(metric.jsHeapUsedBytes);
    }
    await p.waitForTimeout(1000);
    const metrics = await browserMetrics(p, session);
    assert.ok(
      metrics.imageRequests > 0,
      "이미지 요청이 없는 장면은 이미지 성능 검사로 인정하지 않는다",
    );
    performance.push({
      width,
      phase: "deck-editor",
      ...metrics,
      retainedHeapGrowthBytes: Math.max(0, heaps.at(-1) - heaps[0]),
      heapSamples: heaps,
    });
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await p.screenshot({
      path: output + "/deck-" + width + ".png",
      fullPage: true,
    });
    results.push({ flow: "덱 수정·저장·재조회", width, status: "passed" });
    if (!deck.isSelected)
      assert.equal(
        (await api(p, "/decks/" + deck.id + "/select", "POST", {})).status,
        200,
      );
    await p.goto(origin + "/ai-match");
    // 기본 덱 자동 출전과 준비 화면을 모두 허용하되 실제 경기 손패가 있어야 성공이다.
    await p.waitForFunction(
      () =>
        document.querySelector(".ko-player-hand .ko-hand-card") ||
        [...document.querySelectorAll("button")].some(
          (b) => b.textContent === "경기 시작",
        ),
      {},
      { timeout: 30000 },
    );
    const start = p.getByRole("button", { name: "경기 시작", exact: true });
    if (await start.isVisible()) await start.click();
    const keep = p.getByRole("button", { name: "그대로 시작", exact: true });
    await keep.waitFor({ state: "visible", timeout: 30000 });
    await keep.click();
    await keep.waitFor({ state: "hidden" });
    const okay = p.getByRole("button", { name: "확인", exact: true });
    if (await okay.isVisible()) await okay.click();
    await p.locator(".ko-player-hand .ko-hand-card").first().waitFor();
    await p.waitForTimeout(700);
    await p.screenshot({
      path: output + "/ai-" + width + ".png",
      fullPage: true,
    });
    for (const index of [0, 1]) {
      const grave = p
        .getByRole("button", { name: "묘지 열기, 0장", exact: true })
        .nth(index);
      await grave.click();
      await p
        .getByRole("dialog")
        .filter({ hasText: "묘지 카드 0장" })
        .waitFor();
      await p.getByRole("button", { name: "닫기", exact: true }).click();
    }
    results.push({
      flow: "선택 덱으로 AI전 멀리건·실제 손패·양쪽 묘지 진입",
      width,
      status: "passed",
    });
    // 별도 관리자도 실제 로그인 폼을 거친다. 운영 서버에는 요청하지 않는다.
    await ctx.clearCookies();
    await login(p, "admin");
    await p.goto(origin + "/admin/cards");
    await p.getByRole("searchbox", { name: "카드 찾기" }).fill("상점 검증 선수 0");
    await p
      .locator(".kcb-list li button")
      .filter({ hasText: "상점 검증 선수 0" })
      .click();
    const fields = p.locator(".kst-fields");
    await fields.scrollIntoViewIfNeeded();
    const text = fields.locator("textarea").first();
    await text.waitFor();
    const before = (await api(p, "/admin/cards")).body.cards.find(
      (c) => c.id === "deck-unit-0",
    );
    const wording = width === 390 ? "등장:카드를 1장 뽑습니다." : "도발";
    const saved = p.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/admin/cards/deck-unit-0" &&
        r.request().method() === "PATCH",
    );
    await text.fill(wording);
    assert.equal((await saved).status(), 200);
    const after = (await api(p, "/admin/cards")).body.cards.find(
      (c) => c.id === "deck-unit-0",
    );
    assert.equal(after.text, wording);
    for (const key of ["cost", "attack", "health", "rarity", "status", "name"])
      assert.deepEqual(after[key], before[key]);
    // 새로고침하면 고치던 카드가 그대로 다시 열리고, 목록에서 새로 들어가도 저장한 글이 보여야 한다.
    await p.reload();
    await text.waitFor();
    assert.equal(await text.inputValue(), wording);
    await p.goto(origin + "/admin/cards");
    await p.getByRole("searchbox", { name: "카드 찾기" }).fill("상점 검증 선수 0");
    await p
      .locator(".kcb-list li button")
      .filter({ hasText: "상점 검증 선수 0" })
      .click();
    await text.waitFor();
    await fields.scrollIntoViewIfNeeded();
    assert.equal(await text.inputValue(), wording);
    await p.screenshot({
      path: output + "/admin-" + width + ".png",
      fullPage: true,
    });
    const audit = await api(p, "/admin/cards/effect-audit");
    assert.equal(audit.status, 200);
    assert.ok(
      audit.body.results.every((r) => Array.isArray(r.resolution.path)),
    );
    results.push({
      flow: "관리자 카드 글 자동 저장·재접속·효과 점검",
      width,
      status: "passed",
    });
    await ctx.close();
  }
  assert.deepEqual(pageErrors, []);
  await writeFile(
    output + "/browser.json",
    JSON.stringify(
      {
        status: "passed",
        dataSource: "isolated-synthetic-native-postgresql-fixture",
        results,
        performance,
        pageErrors,
        physicalDeviceTested: false,
      },
      null,
      2,
    ),
  );
  console.log("핵심 동선 " + results.length + "개 통과");
} catch (error) {
  for (const [i, page] of pages.entries())
    if (!page.isClosed()) {
      await page
        .screenshot({ path: output + "/failure-" + i + ".png", fullPage: true })
        .catch(() => {});
      const text = await page
        .locator("body")
        .innerText()
        .catch(() => "");
      console.error(
        "실패 화면:",
        new URL(page.url()).pathname,
        text.slice(0, 500),
      );
    }
  console.error("화면 오류:", pageErrors);
  throw error;
} finally {
  await browser.close();
}

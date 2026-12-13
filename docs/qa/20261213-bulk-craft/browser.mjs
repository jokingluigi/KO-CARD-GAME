/** 실제 CollectionPage를 로컬에서 검사한다. API 응답만 격리하며 운영 데이터는 쓰지 않는다. */
import assert from "node:assert/strict";
import { writeFile, readFile, rm } from "node:fs/promises";
import { chromium } from "/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs";
const app = new URL("../../../artifacts/ko-game/", import.meta.url),
  out = "/workspace/outputs/bulk-craft-20261213";
const actual = JSON.parse(
  await readFile(
    "/workspace/outputs/disabled-card-deploy-20261213/before-cards.json",
    "utf8",
  ),
).cards;
const base = ["NORMAL", "EPIC", "LEGENDARY"].map((rarity) => ({
  ...actual.find(
    (c) =>
      c.rarity === rarity && !c.isToken && !c.isChampionToken && c.imageUrl,
  ),
  id: "qa-" + rarity.toLowerCase(),
  quantity: 0,
}));
const images = new Map();
for (const c of base) {
  const response = await fetch(
    new URL(c.imageUrl, "https://ko-card-game-vr69.onrender.com"),
  );
  assert.ok(response.ok);
  images.set(c.imageUrl, {
    body: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get("content-type"),
  });
}
const html = new URL("qa-bulk-craft.html", app),
  tsx = new URL("qa-bulk-craft.tsx", app);
await writeFile(
  html,
  '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/qa-bulk-craft.tsx"></script></body></html>',
);
await writeFile(
  tsx,
  `import React from'react';import{createRoot}from'react-dom/client';import{QueryClient,QueryClientProvider}from'@tanstack/react-query';import{TooltipProvider}from'./src/components/ui/tooltip';import CollectionPage from'./src/pages/collection';import'./src/index.css';createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient()}><TooltipProvider><CollectionPage/></TooltipProvider></QueryClientProvider>);`,
);
const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  }),
  results = [];
try {
  for (const mobile of [true, false]) {
    const width = mobile ? 390 : 1440,
      height = mobile ? 844 : 900,
      c = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: mobile ? 2 : 1,
        isMobile: mobile,
        hasTouch: mobile,
      }),
      p = await c.newPage(),
      errors = [],
      requests = [];
    p.on("pageerror", (e) => errors.push(e.message));
    let cards = structuredClone(base),
      balance = 1000;
    const collection = () => ({
      cards: cards.filter((c) => c.quantity > 0),
      craftableCards: cards,
      champions: [],
      prismBalance: balance,
      championPrismBalance: 0,
      championPrismSetting: {
        configured: true,
        craftCost: 100,
        duplicateReward: 10,
      },
      prismSettings: ["NORMAL", "EPIC", "LEGENDARY"].map((rarity) => ({
        rarity,
        craftCost: 10,
        disenchantReward: 1,
        configured: true,
      })),
      isTestAccount: false,
    });
    await c.route("**/api/**", async (r) => {
      const path = new URL(r.request().url()).pathname;
      if (images.has(path)) {
        await r.fulfill(images.get(path));
        return;
      }
      if (path === "/api/collection") {
        await r.fulfill({ json: collection() });
        return;
      }
      if (path.startsWith("/api/prism/craft/")) {
        const body = r.request().postDataJSON();
        requests.push(body);
        const card = cards.find((c) => path.endsWith(c.id));
        assert.ok(card);
        assert.equal(body.quantity, 3);
        await new Promise((resolve) => setTimeout(resolve, 180));
        card.quantity += body.quantity;
        balance -= body.quantity * 10;
        await r.fulfill({
          json: {
            card,
            quantity: card.quantity,
            craftedQuantity: body.quantity,
            cost: body.quantity * 10,
            prismBalance: balance,
          },
        });
        return;
      }
      await r.fulfill({
        json: path.includes("/card-tags")
          ? { labels: {} }
          : { cards: [], champions: [], items: [], frames: [] },
      });
    });
    const act = async (loc) => (mobile ? loc.tap() : loc.click());
    const open = async (i) => {
      await act(
        p.getByRole("button", {
          name: base[i].name + " 자세히 보기",
          exact: true,
        }),
      );
      await p
        .getByRole("dialog", { name: base[i].name, exact: true })
        .waitFor();
    };
    const closeCard = async (i) => {
      const dialog = p.getByRole("dialog", { name: base[i].name, exact: true });
      await act(
        dialog.getByRole("button", { name: "닫기", exact: true }).first(),
      );
      await dialog.waitFor({ state: "hidden" });
    };
    const section = () => p.getByRole("region", { name: "카드 제작" }),
      confirm = () =>
        p.getByRole("dialog", { name: "카드 제작 확인", exact: true });
    await p.goto("http://127.0.0.1:4178/qa-bulk-craft.html");
    await open(0);
    assert.deepEqual(
      await p
        .getByLabel("제작 수량", { exact: true })
        .locator("option")
        .allTextContents(),
      ["1장", "2장", "3장"],
    );
    await p.getByLabel("제작 수량", { exact: true }).selectOption("3");
    assert.match(await section().innerText(), /30 프리즘/);
    assert.match(await section().innerText(), /3\/3장 보유/);
    await section().scrollIntoViewIfNeeded();
    await p.screenshot({ path: out + "/craft-controls-" + width + ".png" });
    await act(
      section().getByRole("button", { name: "최대 제작 (3장)", exact: true }),
    );
    assert.match(await confirm().innerText(), /30 프리즘/);
    assert.match(await confirm().innerText(), /3장 제작/);
    await act(confirm().getByRole("button", { name: "취소", exact: true }));
    await confirm().waitFor({ state: "hidden" });
    assert.equal(requests.length, 0);
    await act(
      section().getByRole("button", { name: "최대 제작 (3장)", exact: true }),
    );
    await p.waitForFunction(() =>
      [
        ...document.querySelectorAll('[role="dialog"][data-state="open"]'),
      ].every((d) => Number(getComputedStyle(d).opacity) >= 0.99),
    );
    await p.screenshot({ path: out + "/craft-confirm-" + width + ".png" });
    await act(confirm().getByRole("button", { name: "제작", exact: true }));
    await p.getByText("제작 한도 도달 · 최대 3장", { exact: true }).waitFor();
    assert.deepEqual(requests, [{ quantity: 3 }]);
    assert.equal(cards[0].quantity, 3);
    assert.equal(balance, 970);
    // 실제 목록을 다시 읽은 뒤 한도 상태가 유지되는지와 부분 보유·잔액 부족 표시를 검사한다.
    cards[0].quantity = 1;
    balance = 10;
    await p.reload();
    await open(0);
    assert.deepEqual(
      await p
        .getByLabel("제작 수량", { exact: true })
        .locator("option")
        .allTextContents(),
      ["1장", "2장"],
    );
    assert.equal(
      await section()
        .getByRole("button", { name: "최대 제작 (2장)", exact: true })
        .isDisabled(),
      true,
    );
    await p.getByLabel("제작 수량", { exact: true }).selectOption("2");
    assert.equal(
      await section()
        .getByRole("button", { name: "2장 제작", exact: true })
        .isDisabled(),
      true,
    );
    assert.match(await section().innerText(), /프리즘이 부족합니다/);
    await p.getByLabel("제작 수량", { exact: true }).selectOption("1");
    await act(section().getByRole("button", { name: "1장 제작", exact: true }));
    assert.match(await confirm().innerText(), /10 프리즘/);
    assert.match(await confirm().innerText(), /1장 제작/);
    await act(confirm().getByRole("button", { name: "취소", exact: true }));
    await confirm().waitFor({ state: "hidden" });
    await closeCard(0);
    await open(1);
    assert.deepEqual(
      await p
        .getByLabel("제작 수량", { exact: true })
        .locator("option")
        .allTextContents(),
      ["1장", "2장"],
    );
    assert.equal(
      await p.getByLabel("제작 수량", { exact: true }).inputValue(),
      "1",
    );
    await closeCard(1);
    await open(2);
    assert.deepEqual(
      await p
        .getByLabel("제작 수량", { exact: true })
        .locator("option")
        .allTextContents(),
      ["1장"],
    );
    assert.equal(
      await section()
        .getByRole("button", { name: /최대 제작/ })
        .count(),
      0,
    );
    await closeCard(2);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    assert.deepEqual(errors, []);
    results.push({
      width,
      mobile,
      oneRequestForThreeCards: true,
      totalCostAndConfirmation: true,
      cancelNoRequest: true,
      remainingQuantity: true,
      insufficientFunds: true,
      epicAndLegendaryLimits: true,
      noHorizontalOverflow: true,
      errors,
    });
    await c.close();
  }
} finally {
  await browser.close();
  await Promise.all([rm(html, { force: true }), rm(tsx, { force: true })]);
}
await writeFile(out + "/browser-result.json", JSON.stringify(results, null, 2));
console.log(JSON.stringify(results));

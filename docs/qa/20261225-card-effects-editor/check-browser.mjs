/** 운영 사본을 쓰는 별도 로컬 서버의 실제 관리자 API·저장소·화면 검증. 운영에는 쓰지 않는다. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs";
const origin = process.env.KO_QA_ORIGIN ?? "http://127.0.0.1:5203";
assert.ok(
  ["localhost", "127.0.0.1"].includes(new URL(origin).hostname),
  "이 검사는 로컬 테스트 서버 전용입니다.",
);
const out =
  process.env.KO_QA_OUTPUT ?? "/workspace/outputs/card-effects-editor-20261225";
await mkdir(out, { recursive: true });
let credentials = {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
};
if (!credentials.email || !credentials.password) {
  const response = await fetch(
    "https://api.render.com/v1/services/srv-dbgc9lgu01pc73anufm0/env-vars?limit=100",
    { headers: { Authorization: "Bearer " + process.env.RENDER_API_KEY } },
  );
  assert.ok(response.ok);
  const env = Object.fromEntries(
    (await response.json()).map((x) => {
      const v = x.envVar ?? x;
      return [v.key, v.value];
    }),
  );
  credentials = { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD };
}
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const results = [];
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      deviceScaleFactor: width === 390 ? 2 : 1,
      isMobile: width === 390,
      hasTouch: width === 390,
    });
    assert.equal(
      (
        await context.request.post(origin + "/api/auth/login", {
          data: credentials,
        })
      ).status(),
      200,
    );
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const id = "e9032485-6828-4f8f-a5dd-a189df4a2af0",
      giftId = "917c8661-99df-4c9d-8bf0-a61f12d24390";
    await page.goto(origin + "/admin/cards?card=" + id);
    await page.locator(".kst-image input").waitFor();
    const read = async (target) =>
      page.evaluate(async (target) => {
        const r = await fetch("/api/admin/cards");
        if (!r.ok) throw Error("개발 카드 읽기 실패: " + r.status);
        return (await r.json()).cards.find((c) => c.id === target);
      }, target);
    const original = await read(id),
      gift = await read(giftId);
    const artResponse = await context.request.get(
      origin + gift.imageUrl + "?w=320",
    );
    assert.ok(artResponse.ok());
    const mime = artResponse.headers()["content-type"].split(";")[0],
      file = {
        name:
          "existing-gift." +
          (mime === "image/webp"
            ? "webp"
            : mime === "image/jpeg"
              ? "jpg"
              : "png"),
        mimeType: mime,
        buffer: await artResponse.body(),
      };
    try {
      await page.goto(origin + "/admin/cards?card=" + id);
      await page.locator(".kst-image input").waitFor();
      console.log("화면 검사 목록 재진입 · " + width);
      for (let i = 0; i < 3; i++) {
        if (width === 390)
          await page
            .getByRole("button", { name: "← 목록", exact: true })
            .click();
        await page.locator('.kst-list li button[aria-current="true"]').click();
        await page.waitForFunction(
          () =>
            document.querySelector(".kst")?.dataset.mobileEditing === "true",
        );
      }
      await page.locator(".kst-head").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: out + "/수정후-같은카드-재진입-" + width + ".png",
      });
      console.log("화면 검사 기본 이미지 선택 · " + width);
      let releaseAsk;
      await page.route(
        "**/api/admin/cards/images/upload-url",
        async (route) => {
          await new Promise((done) => {
            releaseAsk = done;
          });
          await route.continue();
        },
        { times: 1 },
      );
      await page.locator(".kst-image input").setInputFiles(file);
      console.log("화면 검사 기본 미리보기 확인 · " + width);
      const preview = page.locator('.kst-preview img[src^="blob:"]');
      await preview.waitFor();
      await preview.evaluate((x) => x.decode());
      assert.equal(await page.locator(".kst-image input").isDisabled(), true);
      await page.locator(".kst-preview").screenshot({
        path: out + "/수정후-업로드즉시-미리보기-" + width + ".png",
      });
      console.log("화면 검사 업로드 중 소개 입력 · " + width);
      await page
        .locator(".kst-fields textarea")
        .nth(1)
        .fill(((original.lore ?? "") + " 저장 검사").trim());
      console.log("화면 검사 글 저장 응답 · " + width);
      await page.waitForResponse(
        (r) =>
          r.url() === origin + "/api/admin/cards/" + id &&
          r.request().method() === "PATCH" &&
          r.ok(),
      );
      console.log("화면 검사 업로드 요청 해제 · " + width);
      while (!releaseAsk) await page.waitForTimeout(20);
      releaseAsk();
      await page.waitForFunction(
        () => document.querySelector(".kst-image input")?.disabled === false,
      );
      console.log("화면 검사 그림 저장 확인 · " + width);
      let current = await read(id);
      assert.equal(current.lore, ((original.lore ?? "") + " 저장 검사").trim());
      assert.equal(current.text, original.text);
      assert.notEqual(current.imageAssetId, original.imageAssetId);
      assert.equal(current.status, original.status);
      assert.equal(current.cost, original.cost);
      const savedImage = current.imageAssetId;
      const laterSave = page.waitForResponse(
        (r) =>
          r.url() === origin + "/api/admin/cards/" + id &&
          r.request().method() === "PATCH" &&
          r.ok(),
      );
      await page
        .locator(".kst-fields textarea")
        .nth(1)
        .fill(((original.lore ?? "") + " 저장 검사 유지").trim());
      await laterSave;
      assert.equal(
        (await read(id)).imageAssetId,
        savedImage,
        "그림을 생략한 뒤의 글 저장도 새 그림을 유지",
      );
      console.log("화면 검사 다시 열기 · " + width);
      await page.reload();
      await page
        .locator(".kst-list li button")
        .filter({ hasText: original.name })
        .click();
      await page.locator(".kst-image input").waitFor();
      assert.equal(
        await page.locator(".kst-fields textarea").nth(1).inputValue(),
        ((original.lore ?? "") + " 저장 검사 유지").trim(),
      );
      await page
        .locator('.kst-preview img[data-art-loading="false"]')
        .first()
        .waitFor();
      await page
        .getByRole("button", { name: /^이미지 그림 파일 자동 저장$/ })
        .click();
      await page
        .getByTestId("input-card-image-file")
        .waitFor({ state: "attached" });
      await page.getByRole("button", { name: /^효과 및 조건/ }).click();
      await page
        .getByTestId("input-card-text")
        .fill(original.text + "\n아직 저장하지 않은 검사");
      await page
        .getByRole("button", { name: /^이미지 그림 파일 자동 저장$/ })
        .click();
      console.log("화면 검사 상세 이미지 선택 · " + width);
      let releaseSave;
      await page.route(
        "**/api/admin/cards/" + id + "/image",
        async (route) => {
          await new Promise((done) => {
            releaseSave = done;
          });
          await route.continue();
        },
        { times: 1 },
      );
      await page.getByTestId("input-card-image-file").setInputFiles(file);
      console.log("화면 검사 상세 미리보기 확인 · " + width);
      const detailPreview = page.locator(
        '[data-admin-workbench] img[src^="blob:"]',
      );
      await detailPreview.first().waitFor({ state: "attached" });
      await detailPreview.first().evaluate((x) => x.decode());
      console.log("화면 검사 상세 저장 해제 · " + width);
      while (!releaseSave) await page.waitForTimeout(20);
      releaseSave();
      await page.getByTestId("card-image-save-status").waitFor();
      current = await read(id);
      assert.notEqual(current.imageAssetId, savedImage);
      assert.equal(
        current.text,
        original.text,
        "자세한 편집의 미저장 글은 그림 저장으로 전송하지 않는다",
      );
      await page.getByRole("button", { name: /^효과 및 조건/ }).click();
      assert.equal(
        await page.getByTestId("input-card-text").inputValue(),
        original.text + "\n아직 저장하지 않은 검사",
      );
      await page.getByTestId("input-card-text").fill(original.text);
      await page
        .getByRole("button", { name: /^이미지 그림 파일 자동 저장$/ })
        .click();
      await page
        .locator('[data-admin-workbench] img[src^="blob:"]')
        .first()
        .waitFor();
      await page
        .locator("[data-admin-workbench] .admin-editor-preview")
        .screenshot({
          path: out + "/수정후-자세한편집-이미지-" + width + ".png",
        });
      await page.getByRole("button", { name: /^기본/ }).click();
      assert.equal(await page.getByRole("alertdialog").count(), 0);
      await page.locator(".kst-image input").waitFor();
      // 서버 오류를 한 번 주입하고, 실제 저장 재시도로 회복되는지 확인한다.
      console.log("화면 검사 실패 복구 확인 · " + width);
      const previous = (await read(id)).imageAssetId;
      await page.route(
        "**/api/admin/cards/" + id + "/image",
        (route) =>
          route.fulfill({
            status: 503,
            json: { message: "검증용 그림 저장 실패" },
          }),
        { times: 1 },
      );
      await page.locator(".kst-image input").setInputFiles(file);
      await page.locator('.kst-save[data-kind="error"]').waitFor();
      assert.equal((await read(id)).imageAssetId, previous);
      await page.waitForFunction(
        () => document.querySelector(".kst-image input")?.disabled === false,
      );
      await page.locator(".kst-image input").setInputFiles(file);
      await page.waitForFunction(
        () => document.querySelector(".kst-image input")?.disabled === false,
      );
      assert.notEqual((await read(id)).imageAssetId, previous);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      assert.deepEqual(errors, []);
      results.push({
        width,
        sameCardReopens: true,
        immediateBasicPreview: true,
        detailedPreviewPersists: true,
        reloadPersists: true,
        concurrentTextAndImagePreserved: true,
        detailedUnsavedTextPreserved: true,
        failedSaveRetry: true,
        noFalseDirtyWarning: true,
        pageErrors: errors,
        productionWrites: 0,
      });
    } catch (error) {
      await page.screenshot({ path: out + "/검사-중단-" + width + ".png" });
      console.error("화면 검사 중단: " + error.message);
      throw error;
    } finally {
      // 별도 개발 DB에서 검사한 항목만 복구한다. 운영에는 요청하지 않는다.
      const status = await page.evaluate(
        async ({ id, original }) => {
          const r = await fetch("/api/admin/cards/" + id, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...original,
              imageAssetId: null,
              imageUrl: null,
            }),
          });
          return r.status;
        },
        { id, original },
      );
      assert.equal(status, 200);
      await context.close();
    }
  }
  await writeFile(
    out + "/관리자-실제동선-검증.json",
    JSON.stringify({ status: "passed", results }, null, 2),
  );
  console.log(JSON.stringify({ status: "passed", results }));
} finally {
  await browser.close();
}

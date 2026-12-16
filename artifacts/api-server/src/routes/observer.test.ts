import assert from "node:assert/strict";
import { test, mock } from "node:test";
import express from "express";
import { once } from "node:events";
import { defaultObserverConfig } from "@workspace/cosmetics";
test("관찰자 공개 읽기·관리자 권한·검증·저장 충돌은 실제 HTTP에서 분리된다", async () => {
  let saves = 0;
  class Conflict extends Error {}
  mock.module("../lib/auth.ts", {
    namedExports: {
      getAuthenticatedUser: async (req: any) =>
        req.headers["x-test-role"]
          ? { role: req.headers["x-test-role"] }
          : null,
    },
  });
  mock.module("../lib/observer-media.ts", {
    namedExports: {
      ObserverConflict: Conflict,
      readObserverConfig: async () => ({
        config: defaultObserverConfig(),
        revision: null,
      }),
      observerImages: async () => [],
      publicObserverArtwork: async () => ({
        ...defaultObserverConfig(),
        imageUrls: {},
      }),
      saveObserverConfig: async (c: any, revision: any) => {
        if (revision === "old")
          throw new Conflict("다른 화면에서 변경됐습니다.");
        saves++;
        return { config: c, revision: "new" };
      },
    },
  });
  const { observerRouter, adminObserverRouter } = await import("./observer");
  const app = express();
  app.use(express.json());
  app.use("/public", observerRouter);
  app.use("/admin", adminObserverRouter);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const a = server.address();
  if (!a || typeof a === "string") throw Error("no port");
  const base = `http://127.0.0.1:${a.port}`;
  try {
    assert.equal((await fetch(base + "/public")).status, 200);
    assert.equal((await fetch(base + "/admin")).status, 401);
    assert.equal(
      (await fetch(base + "/admin", { headers: { "x-test-role": "USER" } }))
        .status,
      403,
    );
    const put = (config: any, revision: any) =>
      fetch(base + "/admin", {
        method: "PUT",
        headers: { "x-test-role": "ADMIN", "Content-Type": "application/json" },
        body: JSON.stringify({ config, revision }),
      });
    assert.equal((await put({ enabled: true }, null)).status, 400);
    assert.equal(saves, 0);
    assert.equal((await put(defaultObserverConfig(), "old")).status, 409);
    assert.equal(saves, 0);
    assert.equal((await put(defaultObserverConfig(), null)).status, 200);
    assert.equal(saves, 1);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    mock.restoreAll();
  }
});

import {previewReady} from './preview-readiness.mjs';
import { localQaDatabaseUrls } from "./local-native-db.mjs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const out = resolve(".local/quality");
await mkdir(out, { recursive: true });
const children = [];
let memoryTimer, fixturePid;
const adminUrl =
  process.env.KO_QUALITY_POSTGRES_ADMIN_URL ??
  "postgresql://agent@127.0.0.1:55432/ko_cosmetics_qa";
const memorySamples = [];
function start(args, env, name, ipc = false) {
  const child = spawn(process.execPath, args, {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe", ...(ipc ? ["ipc"] : [])],
  });
  children.push(child);
  const log = createWriteStream(resolve(out, name + ".log"));
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  child.qualityLogFinished = new Promise((done) => log.once("finish", done));
  child.once("close", () => log.end());
  return child;
}
function wait(child, ready) {
  return new Promise((yes, no) => {
    const timer = setTimeout(() => no(Error("검사 준비 시간 초과")), 180000);
    const done = (value) => {
      clearTimeout(timer);
      yes(value);
    };
    child.once("error", (error) => {
      clearTimeout(timer);
      no(error);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (!ready && code === 0) yes();
      else no(Error("검사 프로세스 종료: " + code));
    });
    if (ready) ready(child, done);
  });
}
try {
  await wait(
    start(
      [
        "--import",
        "./docs/qa/checkpoints/20261006/qa-loader.mjs",
        "scripts/quality/schema.mjs",
      ],
      {},
      "schema",
    ),
  );
  await wait(
    start(
      [
        "--experimental-import-meta-resolve",
        "scripts/quality/build-fixture.mjs",
      ],
      {},
      "build-fixture",
    ),
  );
  const fixture = start(
    [
      "--max-old-space-size=128",
      "--max-semi-space-size=4",
      "--test",
      "--test-isolation=none",
      "--test-reporter=tap",
      ".local/quality/fixture.mjs",
    ],
    {
      MALLOC_ARENA_MAX: "2",
      KO_SHOP_DECKS_BROWSER_MODE: "1",
      KO_SHOP_DECKS_NATIVE: "1",
      KO_SHOP_DECKS_NATIVE_ADMIN_URL: adminUrl,
      KO_SHOP_DECKS_FIXTURE_PORT: "0",
      KO_QUALITY_BROWSER: "1",
    },
    "fixture",
    true,
  );
  fixturePid = fixture.pid;
  const data = await wait(fixture, (child, done) =>
    child.on("message", (message) => {
      if (message.type === "quality-fixture") done(message.fixture);
    }),
  );
  fixture.on("message", (message) => {
    if (message.type === "quality-memory") memorySamples.push(message.memory);
  });
  memoryTimer = setInterval(() => {
    if (fixture.connected) fixture.send({ type: "quality-memory" }, () => {});
  }, 500);
  const config = resolve(out, "preview.config.mts");
  await writeFile(
    config,
    `import {mergeConfig} from ${JSON.stringify(pathToFileURL(resolve("artifacts/ko-game/node_modules/vite/dist/node/index.js")).href)};\nimport base from ${JSON.stringify(pathToFileURL(resolve("artifacts/ko-game/vite.config.ts")).href)};\nexport default mergeConfig(base,{preview:{host:'127.0.0.1',port:5197,strictPort:true,proxy:{'/api':{target:${JSON.stringify(data.origin)},ws:true}}}});`,
  );
  const preview = start(
    [
      resolve("artifacts/ko-game/node_modules/vite/bin/vite.js"),
      "preview",
      "--config",
      config,
    ],
    { PORT: "5197", BASE_PATH: "/" },
    "preview",
  );
  await wait(preview, (child, done) => {
    let text = "";
    child.stdout.on("data", (bytes) => {
      text += bytes;
      if (previewReady(text)) done();
    });
  });
  if (!process.argv.includes("--battlefield-only")) {
    await wait(
      start(
        ["scripts/quality/browser.mjs"],
        {
          KO_QUALITY_ORIGIN: "http://127.0.0.1:5197",
          KO_QUALITY_FIXTURE: JSON.stringify(data),
          KO_QUALITY_OUTPUT: out,
        },
        "browser",
      ),
    );
  }
  await wait(
    start(
      ["scripts/quality/battlefield-browser.mjs"],
      {
        KO_QUALITY_ORIGIN: "http://127.0.0.1:5197",
        KO_QUALITY_FIXTURE: JSON.stringify(data),
        KO_QUALITY_OUTPUT: out,
      },
      "battlefield-browser",
    ),
  );
  const closed = wait(fixture);
  fixture.send({ type: "quality-shutdown" });
  await closed;
  await fixture.qualityLogFinished;
  const tap = await readFile(resolve(out, "fixture.log"), "utf8");
  if (!/^# fail 0$/m.test(tap) || /^not ok /m.test(tap))
    throw Error("로컬 DB/HTTP 검사가 실패했습니다.");
  console.log("로컬 DB와 컴파일된 화면으로 핵심 동선 검사 완료");
} finally {
  clearInterval(memoryTimer);
  if (memorySamples.length)
    await writeFile(
      resolve(out, "server-memory.json"),
      JSON.stringify(
        {
          kind: "isolated-native-PostgreSQL-real-API-fixture; not production RSS",
          samples: memorySamples.length,
          peakRssBytes: Math.max(...memorySamples.map((m) => m.rss)),
          peakHeapUsedBytes: Math.max(...memorySamples.map((m) => m.heapUsed)),
        },
        null,
        2,
      ),
    );
  for (const child of children.reverse())
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise((done) => {
        const timer = setTimeout(() => child.kill("SIGKILL"), 3000);
        child.once("exit", () => {
          clearTimeout(timer);
          done();
        });
      });
    }
  if (fixturePid) {
    // 초기화 중 실패해 after 훅이 등록되지 않은 경우에도 이 자식의 임시 DB만 정리한다.
    const urls = localQaDatabaseUrls(adminUrl, fixturePid);
    const require = createRequire(
      new URL("../../lib/db/package.json", import.meta.url),
    );
    const { Pool } = require("pg");
    const pool = new Pool({
      connectionString: urls.admin,
      connectionTimeoutMillis: 5000,
    });
    try {
      await pool.query(
        "DROP DATABASE IF EXISTS " + urls.name + " WITH (FORCE)",
      );
    } finally {
      await pool.end();
    }
  }
  await rm(resolve(out, "preview.config.mts"), { force: true });
}

/** 로컬 검사만 실행한다. 배포·운영 데이터 쓰기·인프라 생성은 없다. */
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, open, rm } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { resolve } from "node:path";
import { sourceIdentity } from "./evidence.mjs";
import {
  liveCards,
  fixtureCards,
  inspectCatalog,
  assertNoNewMissing,
} from "./catalog.mjs";
import { bundleMetrics, assertBudgets } from "./performance.mjs";
const expectedNode = (
  await readFile(new URL("../../.node-version", import.meta.url), "utf8")
).trim();
if (process.versions.node !== expectedNode)
  throw Error("운영과 같은 Node " + expectedNode + "로 검사해 주세요.");
const out = resolve(".local/quality");
await mkdir(out, { recursive: true });
let lock;
try {
  lock = await open(resolve(out, "running.lock"), "wx");
} catch {
  throw Error(
    "품질 검사가 이미 실행 중이거나 중단된 검사 잠금이 남아 있습니다. 실행 프로세스를 확인해 주세요.",
  );
}
await lock.writeFile(String(process.pid));
const initial = sourceIdentity();
const report = {
  schema: 1,
  ...initial,
  status: "running",
  startedAt: new Date().toISOString(),
  gates: {},
};
const live = process.argv.includes("--live");
async function command(args, logName, extraEnv = {}) {
  console.log("검사: " + logName);
  const log = createWriteStream(resolve(out, logName + ".log"));
  const child = spawn(args[0], args.slice(1), {
    env: { ...process.env, ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  const code = await new Promise((yes, no) => {
    child.once("error", no);
    child.once("exit", yes);
  });
  await new Promise((done) => log.end(done));
  if (code !== 0)
    throw Error(
      logName + " 실패 (자세한 내용: .local/quality/" + logName + ".log)",
    );
}
try {
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  await command(["pnpm", "exec", "tsc", "--build"], "types-libs");
  await command(
    ["pnpm", "--filter", "@workspace/api-server", "typecheck"],
    "types-api",
  );
  await command(
    ["pnpm", "--filter", "@workspace/ko-game", "typecheck"],
    "types-front",
  );
  report.gates.types = "passed";
  await command(
    [
      process.execPath,
      "--test",
      "scripts/deploy/verify-release.test.mjs",
      "scripts/quality/checks.test.mjs",
      "scripts/quality/ci-diagnostics.test.mjs",
      "scripts/quality/preview-readiness.test.mjs",
    ],
    "unit-release",
  );
  const tests = [
    "artifacts/api-server/src/lib/card-effect-audit.test.ts",
    "artifacts/api-server/src/lib/named-card-references.test.ts",
    "artifacts/ko-game/src/game/cards/card-resolution.test.ts",
    "artifacts/ko-game/src/game/engine/garam-20261220.test.ts",
    "artifacts/ko-game/src/game/engine/card-effects-20261231.test.ts",
    "artifacts/ko-game/src/game/engine/legion-effects-20261231.test.ts",
    "artifacts/ko-game/src/audio/audio-manager.test.ts",
    "artifacts/ko-game/src/lib/card-frame-windows-outer.test.ts",
    "artifacts/ko-game/src/lib/card-art-view.test.ts",
    "artifacts/ko-game/src/lib/card-art-focus.test.ts",
    "artifacts/ko-game/src/lib/battle-sprite-framing.test.ts",
    "artifacts/ko-game/src/components/champion-entrance.test.ts",
    "artifacts/ko-game/src/components/champion-presentation-continuity.test.ts",
    "lib/db/qa/battlefield-http.test.ts",
    "lib/db/qa/card-publication-http.test.ts",
    "lib/db/qa/quest-platform-http.test.ts",
    "artifacts/api-server/src/lib/home-menu-media.test.ts",
    "artifacts/api-server/src/routes/admin-home-menu.test.ts",
    "artifacts/api-server/src/online/quick-match-quality.test.ts",
    "artifacts/api-server/src/online/sanitizer.test.ts",
    "artifacts/api-server/src/online/action-parser.test.ts",
    "lib/game-engine/src/battlefield-catalog.test.ts",
    "artifacts/ko-game/src/game/engine/battlefield.test.ts",
    "artifacts/ko-game/src/game/engine/battlefields-live-20261220.test.ts",
    "artifacts/ko-game/src/game/engine/battlefield-custom.test.ts",
    "artifacts/ko-game/src/components/battlefield-cinematic-policy.test.ts",
    "artifacts/ko-game/src/lib/auth-client.test.ts",
    "artifacts/ko-game/src/lib/sized-image.test.ts",
    "artifacts/api-server/src/lib/image-delivery.test.ts",
    "artifacts/api-server/src/lib/image-first-load.test.ts",
    "artifacts/api-server/src/lib/admin-card-image-save.test.ts",
    "artifacts/ko-game/src/lib/startup-client.test.ts",
    "artifacts/ko-game/src/lib/admin-navigation.test.ts",
    "artifacts/ko-game/src/game/engine/latest-effects-20261218.test.ts",
    "artifacts/ko-game/src/game/engine/christmas-effects-20261225.test.ts",
    "artifacts/ko-game/src/game/engine/field-scope-20261216.test.ts",
    "artifacts/ko-game/src/game/engine/disabled-generation-20261213.test.ts",
    "artifacts/ko-game/src/game/engine/reported-effects-20261203.test.ts",
  ];
  await command(
    [
      process.execPath,
      "--experimental-test-module-mocks",
      "--import",
      "./docs/qa/checkpoints/20261006/qa-loader.mjs",
      "--test",
      "--test-concurrency=1",
      ...tests,
    ],
    "unit-core",
    { DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused" },
  );
  report.gates.unit = "passed";
  await command(
    ["pnpm", "--filter", "@workspace/api-server", "build"],
    "build-api",
  );
  await command(
    ["pnpm", "--filter", "@workspace/ko-game", "build"],
    "build-front",
    { VITE_BUILD_REVISION: initial.revision },
  );
  report.gates.build = "passed";
  const catalog = await inspectCatalog(
    live ? await liveCards() : await fixtureCards(),
  );
  report.catalog = { ...catalog, source: live ? "live" : "fixture" };
  await writeFile(
    resolve(out, "catalog.json"),
    JSON.stringify(report.catalog, null, 2),
  );
  const known = JSON.parse(
    await readFile(
      new URL("./known-card-audit-issues.json", import.meta.url),
      "utf8",
    ),
  );
  assertNoNewMissing(catalog, known.issues);
  report.gates.catalog = "passed";
  await command(
    [process.execPath, "scripts/quality/browser-runner.mjs"],
    "browser-runner",
  );
  const browser = JSON.parse(
    await readFile(resolve(out, "browser.json"), "utf8"),
  );
  if (browser.status !== "passed" || browser.results.length !== 8)
    throw Error("핵심 동선 검사 결과가 누락됐습니다.");
  const battlefield = JSON.parse(
    await readFile(resolve(out, "battlefield-browser.json"), "utf8"),
  );
  if (battlefield.status !== "passed" || battlefield.results.length !== 9)
    throw Error("전장 공개 검사 결과가 누락됐습니다.");
  report.gates.browser = "passed";
  const budgets = JSON.parse(
    await readFile(
      new URL("./performance-budgets.json", import.meta.url),
      "utf8",
    ),
  );
  const bundle = await bundleMetrics("artifacts/ko-game/dist/public");
  assertBudgets(bundle, budgets.bundle);
  for (const metrics of browser.performance)
    assertBudgets(metrics, budgets.browser);
  report.performance = {
    bundle,
    browser: browser.performance,
    server: JSON.parse(
      await readFile(resolve(out, "server-memory.json"), "utf8"),
    ),
  };
  report.gates.performance = "passed";
  const final = sourceIdentity();
  if (
    final.revision !== initial.revision ||
    final.sourceHash !== initial.sourceHash
  )
    throw Error("검사 도중 소스가 바뀌어 결과를 승인하지 않습니다.");
  report.status = "passed";
  console.log(
    "모든 필수 검사 통과. 데이터 출처: " +
      report.catalog.source +
      "; 배포는 실행하지 않았습니다.",
  );
} catch (error) {
  report.status = "failed";
  report.failure = error.message;
  process.exitCode = 1;
  console.error(error.message);
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  await lock.close();
  await rm(resolve(out, "running.lock"), { force: true });
}

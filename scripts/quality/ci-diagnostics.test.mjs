import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { diagnostics, annotation } from "./ci-diagnostics.mjs";
test("검사 실패 보고서에서 실제 원인 로그를 포함하고 실행되지 않은 다른 로그는 포함하지 않는다", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ko-diagnostics-"));
  try {
    await writeFile(
      join(dir, "report.json"),
      JSON.stringify({
        status: "failed",
        failure: "unit-core 실패 (자세한 내용)",
        startedAt: new Date().toISOString(),
      }),
    );
    await writeFile(
      join(dir, "unit-core.log"),
      "실제 단언 실패: expected 2, got 3",
    );
    await writeFile(join(dir, "browser.log"), "관계없는 이전 실행");
    const result = await diagnostics(dir);
    assert.ok(result.some((x) => x.includes("실제 단언 실패")));
    assert.ok(!result.some((x) => x.includes("관계없는")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("로그의 퍼센트·줄바꿈·GitHub 명령 모양은 실행되지 않고 한 개 주석의 본문으로 보존한다", () => {
  const result = annotation("100%\n::set-env name=X::oops\r끝");
  assert.equal(result.split("\n").length, 1);
  assert.ok(result.includes("100%25%0A::set-env"));
  assert.ok(result.endsWith("%0D끝"));
});
test("실제 보고서의 failure 필드로 브라우저 하위 프로세스와 DB 로그까지 추적한다", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ko-browser-diagnostics-"));
  try {
    await writeFile(
      join(dir, "report.json"),
      JSON.stringify({
        status: "failed",
        failure: "browser-runner 실패 (자세한 내용)",
        gates: { types: "passed", unit: "passed", build: "passed" },
        startedAt: new Date().toISOString(),
      }),
    );
    await writeFile(join(dir, "browser-runner.log"), "검사 프로세스 종료: 1");
    await writeFile(join(dir, "browser.log"), "실제 브라우저 선택자 시간 초과");
    await writeFile(join(dir, "fixture.log"), "실제 DB 원인 로그");
    const result = await diagnostics(dir);
    assert.ok(result[0].includes("browser-runner 실패"));
    assert.ok(result.some((x) => x.includes("실제 브라우저 선택자")));
    assert.ok(result.some((x) => x.includes("실제 DB 원인")));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

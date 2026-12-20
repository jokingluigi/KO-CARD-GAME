import test from "node:test";
import assert from "node:assert/strict";
import { assertQualityEvidence, REQUIRED_GATES } from "./evidence.mjs";
import { assertNoNewMissing, catalogFingerprint } from "./catalog.mjs";
import { assertBudgets } from "./performance.mjs";
const identity = {
  revision: "a".repeat(40),
  sourceHash: "source",
  clean: true,
};
const good = {
  ...identity,
  schema: 1,
  status: "passed",
  finishedAt: new Date().toISOString(),
  gates: Object.fromEntries(REQUIRED_GATES.map((g) => [g, "passed"])),
  catalog: { source: "live", fingerprint: "catalog" },
};
test("배포 검사는 다른 코드, 미커밋 변경, 오래된 결과, 누락된 동선과 오래된 카드 사본을 거부한다", () => {
  const check = (report = good, id = identity) =>
    assertQualityEvidence(report, id, { catalogFingerprint: "catalog" });
  assert.doesNotThrow(() => check());
  for (const report of [
    { ...good, sourceHash: "other" },
    { ...good, revision: "b".repeat(40) },
    { ...good, status: "failed" },
    { ...good, finishedAt: "invalid" },
    { ...good, finishedAt: "2020-01-01" },
    { ...good, gates: { ...good.gates, browser: "failed" } },
    { ...good, catalog: { source: "fixture", fingerprint: "catalog" } },
    { ...good, catalog: { source: "live", fingerprint: "old" } },
  ])
    assert.throws(() => check(report));
  assert.throws(() => check(good, { ...identity, clean: false }));
});
test("새 누락과 내용이 바뀐 기존 누락은 차단하고 기존 미검증 항목은 숨기지 않는다", () => {
  const old = { id: "a", ruleFingerprint: "old", status: "missing" };
  assert.doesNotThrow(() => assertNoNewMissing({ issues: [old] }, [old]));
  assert.throws(() =>
    assertNoNewMissing({ issues: [{ ...old, ruleFingerprint: "new" }] }, [old]),
  );
  assert.throws(() => assertNoNewMissing({ issues: [old] }, []));
});
test("카드의 순서와 속성 순서는 지문에 영향 없지만 효과와 비활성 변경은 감지한다", () => {
  const a = { id: "a", text: "등장", status: "PUBLISHED" },
    b = { id: "b", text: "퇴장" };
  assert.equal(catalogFingerprint([a, b]), catalogFingerprint([b, a]));
  assert.notEqual(
    catalogFingerprint([a]),
    catalogFingerprint([{ ...a, status: "DISABLED" }]),
  );
});
test("성능 예산은 초과, 누락, 비정상 수치를 차단한다", () => {
  assert.doesNotThrow(() => assertBudgets({ bytes: 100 }, { bytes: 100 }));
  for (const value of [101, NaN, Infinity, undefined])
    assert.throws(() => assertBudgets({ bytes: value }, { bytes: 100 }));
});

test("호스팅 배포는 현재 운영 커밋의 최신 필수 검사 성공만 인정한다", async () => {
  const { verifyHostedQuality } = await import("./hosted.mjs");
  const run = {
    id: 1,
    run_number: 1,
    head_sha: identity.revision,
    head_branch: "production",
    event: "push",
    status: "completed",
    conclusion: "success",
  };
  const check = (runs) =>
    verifyHostedQuality(identity.revision, {
      request: async () => ({
        ok: true,
        json: async () => ({ workflow_runs: runs }),
      }),
    });
  await assert.doesNotReject(() => check([run]));
  for (const runs of [
    [],
    [{ ...run, head_sha: "b".repeat(40) }],
    [{ ...run, event: "pull_request" }],
    [{ ...run, head_branch: "other" }],
    [{ ...run, conclusion: "failure" }],
    [run, { ...run, run_number: 2, status: "in_progress", conclusion: null }],
    [run, { ...run, run_attempt: 2, conclusion: "failure" }],
  ])
    await assert.rejects(() => check(runs));
  await assert.rejects(() =>
    verifyHostedQuality(identity.revision, {
      request: async () => ({ ok: false }),
    }),
  );
});

test("소스 지문은 추적 파일 수정·새 파일·삭제를 감지하고 생성된 검사 결과는 제외한다", async () => {
  const { mkdtempSync, writeFileSync, rmSync, mkdirSync } =
    await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { execFileSync } = await import("node:child_process");
  const { sourceIdentity } = await import("./evidence.mjs");
  const cwd = mkdtempSync(join(tmpdir(), "ko-quality-source-"));
  const git = (...args) => execFileSync("git", args, { cwd, stdio: "ignore" });
  try {
    git("init");
    git("config", "user.email", "local@quality.invalid");
    git("config", "user.name", "Local quality test");
    writeFileSync(join(cwd, ".gitignore"), ".local/\n");
    writeFileSync(join(cwd, "card.ts"), "before");
    git("add", ".");
    git("commit", "-m", "기준");
    const baseline = sourceIdentity(cwd);
    assert.equal(baseline.clean, true);
    mkdirSync(join(cwd, ".local"));
    writeFileSync(join(cwd, ".local", "report.json"), "generated");
    assert.deepEqual(sourceIdentity(cwd), baseline);
    writeFileSync(join(cwd, "card.ts"), "after");
    assert.notEqual(sourceIdentity(cwd).sourceHash, baseline.sourceHash);
    assert.equal(sourceIdentity(cwd).clean, false);
    git("checkout", "--", "card.ts");
    writeFileSync(join(cwd, "new.ts"), "new");
    assert.notEqual(sourceIdentity(cwd).sourceHash, baseline.sourceHash);
    rmSync(join(cwd, "new.ts"));
    rmSync(join(cwd, "card.ts"));
    assert.notEqual(sourceIdentity(cwd).sourceHash, baseline.sourceHash);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("임시 DB 관리는 원격 주소·연결 경로 우회·일반 DB 이름을 거절한다", async () => {
  const { localQaDatabaseUrls } = await import("./local-native-db.mjs");
  assert.equal(
    localQaDatabaseUrls("postgresql://agent@127.0.0.1:5432/postgres", 123).name,
    "shop_decks_qa_123",
  );
  for (const url of [
    "postgresql://remote.example/postgres",
    "postgresql://127.0.0.1/production",
    "postgresql://127.0.0.1/postgres?host=remote.example",
    "https://127.0.0.1/postgres",
  ])
    assert.throws(() => localQaDatabaseUrls(url, 123));
  for (const pid of [0, -1, NaN, "123;DROP DATABASE production"])
    assert.throws(() =>
      localQaDatabaseUrls("postgresql://127.0.0.1/postgres", pid),
    );
});

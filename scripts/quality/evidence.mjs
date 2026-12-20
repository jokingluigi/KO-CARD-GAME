import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
export const REQUIRED_GATES = [
  "types",
  "unit",
  "build",
  "catalog",
  "browser",
  "performance",
];
export function sourceIdentity(cwd = process.cwd()) {
  const git = (args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const files = git([
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "-z",
  ])
    .split("\0")
    .filter(Boolean)
    .sort();
  const hash = createHash("sha256");
  for (const name of [...new Set(files)]) {
    hash.update(name + "\0");
    try {
      hash.update(readFileSync(resolve(cwd, name)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      hash.update("<deleted>");
    }
    hash.update("\0");
  }
  return {
    revision: git(["rev-parse", "HEAD"]),
    sourceHash: hash.digest("hex"),
    clean: !git(["status", "--porcelain"]),
  };
}
export function assertQualityEvidence(
  report,
  identity,
  { now = Date.now(), catalogFingerprint } = {},
) {
  if (!identity.clean)
    throw Error("미커밋 변경이 있어 배포 검증을 승인할 수 없습니다.");
  if (
    report.schema !== 1 ||
    report.status !== "passed" ||
    report.revision !== identity.revision ||
    report.sourceHash !== identity.sourceHash
  )
    throw Error(
      "현재 코드와 일치하는 품질 검사 결과가 없습니다. pnpm quality:release를 실행하세요.",
    );
  const age = now - Date.parse(report.finishedAt);
  if (!Number.isFinite(age) || age < 0 || age > 8 * 60 * 60 * 1000)
    throw Error("품질 검사 결과가 만료됐습니다.");
  if (REQUIRED_GATES.some((gate) => report.gates?.[gate] !== "passed"))
    throw Error("필수 품질 검사가 빠졌습니다.");
  if (
    report.catalog?.source !== "live" ||
    !catalogFingerprint ||
    report.catalog.fingerprint !== catalogFingerprint
  )
    throw Error(
      "현재 운영 카드 내용과 품질 검사 사본이 다릅니다. 운영 읽기 모드로 재검사하세요.",
    );
}
export function readQualityEvidence(cwd = process.cwd()) {
  if (existsSync(resolve(cwd, ".local/quality/running.lock")))
    throw Error(
      "품질 검사가 실행 중이거나 중단된 잠금이 남아 있어 배포를 중단합니다.",
    );
  try {
    return JSON.parse(
      readFileSync(resolve(cwd, ".local/quality/report.json"), "utf8"),
    );
  } catch {
    throw Error(
      "품질 검사 결과가 없습니다. pnpm quality:release -- --live를 먼저 실행하세요.",
    );
  }
}

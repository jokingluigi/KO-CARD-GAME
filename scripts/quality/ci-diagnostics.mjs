/** 다운로드가 막힌 환경에서도 GitHub 검사 주석으로 실제 실패 로그를 읽을 수 있게 한다. */
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const encode = (value) =>
  String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
export async function diagnostics(directory = ".local/quality") {
  let report;
  try {
    report = JSON.parse(
      await readFile(resolve(directory, "report.json"), "utf8"),
    );
  } catch {
    return [
      "검사 보고서가 없습니다. 설치/실행 준비 단계의 실패를 확인해 주세요.",
    ];
  }
  const failure = report.failure ?? report.error;
  const messages = [
    "품질 검사: " +
      JSON.stringify({
        status: report.status,
        failure,
        gates: report.gates,
      }),
  ];
  const name = /^([a-z0-9-]+) 실패/.exec(failure ?? "")?.[1];
  const names = [
    name,
    ...(name === "browser-runner"
      ? ["browser", "battlefield-browser", "fixture", "schema", "build-fixture"]
      : []),
  ].filter(Boolean);
  const started = Date.parse(report.startedAt);
  for (const name of [...new Set(names)]) {
    const path = resolve(directory, name + ".log");
    try {
      if (
        Number.isFinite(started) &&
        (await stat(path)).mtimeMs < started - 2000
      )
        continue;
      const log = await readFile(path, "utf8");
      messages.push(name + ":\n" + log.slice(-10000));
    } catch {}
  }
  return messages;
}
export function annotation(message) {
  return (
    "::error file=.github/workflows/quality-release.yml,title=품질 검사 진단::" +
    encode(message)
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  for (const message of await diagnostics()) console.log(annotation(message));
}

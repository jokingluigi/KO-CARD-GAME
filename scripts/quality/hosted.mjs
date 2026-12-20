/** Render의 수동 승인도 같은 커밋의 GitHub 핵심 동선 검사를 통과해야 한다. */
export async function verifyHostedQuality(revision, { request = fetch } = {}) {
  if (!/^[0-9a-f]{40}$/.test(revision ?? ""))
    throw Error("품질 검사는 전체 커밋 번호가 필요합니다.");
  const response = await request(
    "https://api.github.com/repos/jokingluigi/KO-CARD-GAME/actions/workflows/quality-release.yml/runs?head_sha=" +
      revision +
      "&per_page=20",
    {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "KO-Quality-Release-Guard",
        ...(process.env.GH_TOKEN
          ? { Authorization: "Bearer " + process.env.GH_TOKEN }
          : {}),
      },
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!response.ok)
    throw Error(
      "GitHub 필수 품질 검사 결과를 확인할 수 없어 배포를 중단합니다.",
    );
  const { workflow_runs: runs } = await response.json();
  // 재실행 중인 최신 검사를 과거 성공으로 덮지 않는다.
  const latest = runs
    ?.filter(
      (r) =>
        r.head_sha === revision &&
        r.head_branch === "production" &&
        r.event === "push",
    )
    .sort(
      (a, b) =>
        b.run_number - a.run_number ||
        (b.run_attempt ?? 1) - (a.run_attempt ?? 1),
    )[0];
  if (
    !latest ||
    latest.status !== "completed" ||
    latest.conclusion !== "success"
  )
    throw Error("운영 커밋의 필수 품질 검사가 아직 성공하지 않았습니다.");
  return { revision, runId: latest.id, verified: true };
}

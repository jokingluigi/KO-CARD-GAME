import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .filter((k) => value[k] !== undefined)
        .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value) ?? "null";
}
export const digest = (value) =>
  createHash("sha256").update(canonical(value)).digest("hex");
export function ruleIdentity(card) {
  return Object.fromEntries(
    [
      "id",
      "name",
      "cardType",
      "cost",
      "attack",
      "health",
      "text",
      "keywords",
      "tags",
      "isToken",
      "isChampionToken",
      "rarity",
      "effectId",
      "effectConfig",
      "status",
    ].map((key) => [key, card[key]]),
  );
}
export const catalogFingerprint = (cards) =>
  digest(cards.map(ruleIdentity).sort((a, b) => a.id.localeCompare(b.id)));
export async function liveCards() {
  let token = process.env.DEV_CATALOG_READ_TOKEN;
  if (!token && process.env.RENDER_API_KEY) {
    const r = await fetch(
      "https://api.render.com/v1/services/srv-daml9kqd0e5s73fsnjs0/env-vars?limit=100",
      {
        headers: { Authorization: "Bearer " + process.env.RENDER_API_KEY },
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!r.ok) throw Error("운영 읽기 설정 조회 실패: " + r.status);
    token = (await r.json()).find(
      (entry) => entry.envVar?.key === "DEV_CATALOG_READ_TOKEN",
    )?.envVar.value;
  }
  if (!token) throw Error("운영 카드 검사는 읽기 전용 열쇠가 필요합니다.");
  const r = await fetch(
    "https://ko-card-game-vr69.onrender.com/api/dev/mirror",
    {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(45000),
      cache: "no-store",
    },
  );
  if (!r.ok) throw Error("운영 콘텐츠 읽기 실패: " + r.status);
  const data = await r.json();
  if (!Array.isArray(data.tables?.cards) || !data.tables.cards.length)
    throw Error("운영 카드 사본 형식이 잘못됐습니다.");
  return data.tables.cards;
}
export async function fixtureCards() {
  const data = JSON.parse(
    await readFile(
      new URL(
        "../../artifacts/ko-game/src/game/qa/fixtures/latest-effects-20261218.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  return data.cards;
}
export async function inspectCatalog(cards) {
  const { auditCardCatalog } =
    await import("../../artifacts/api-server/src/lib/card-effect-audit-service.ts");
  const { analyzeEffectText } =
    await import("../../artifacts/api-server/src/lib/structured-effects.ts");
  const availableTags = [...new Set(cards.flatMap((c) => c.tags ?? []))];
  const results = auditCardCatalog(cards, (text) =>
    analyzeEffectText(text, { cardCatalog: cards, availableTags }),
  );
  return {
    fingerprint: catalogFingerprint(cards),
    total: cards.length,
    counts: Object.fromEntries(
      ["missing", "review", "aligned", "none"].map((status) => [
        status,
        results.filter((r) => r.status === status).length,
      ]),
    ),
    // 원본 글·설정·자격 증명을 저장하지 않는다. 경고는 경기 검증 완료를 뜻하지 않는다.
    issues: results
      .filter((r) => r.status === "missing" || r.status === "review")
      .map((r) => ({
        ...r,
        ruleFingerprint: digest(ruleIdentity(cards.find((c) => c.id === r.id))),
      })),
  };
}
export function assertNoNewMissing(audit, known) {
  const unexpected = audit.issues.filter(
    (issue) =>
      issue.status === "missing" &&
      !known.some(
        (k) => k.id === issue.id && k.ruleFingerprint === issue.ruleFingerprint,
      ),
  );
  if (unexpected.length)
    throw Error(
      "새 효과 누락 후보가 있습니다: " + unexpected.map((i) => i.id).join(", "),
    );
}

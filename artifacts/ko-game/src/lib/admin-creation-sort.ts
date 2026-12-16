/** 생성일만 사용한다. 날짜가 없는 과거 자료는 항상 뒤로 보낸다. */
export function compareCreation(
  a: { id: string; createdAt?: unknown },
  b: { id: string; createdAt?: unknown },
  oldest = false,
) {
  const left = typeof a.createdAt === "string" ? Date.parse(a.createdAt) : NaN,
    right = typeof b.createdAt === "string" ? Date.parse(b.createdAt) : NaN;
  if (!Number.isFinite(left) || !Number.isFinite(right))
    return Number.isFinite(left)
      ? -1
      : Number.isFinite(right)
        ? 1
        : a.id.localeCompare(b.id);
  return (oldest ? left - right : right - left) || a.id.localeCompare(b.id);
}

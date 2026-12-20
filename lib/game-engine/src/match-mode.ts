/** 기존 요청은 일반전으로 유지하고 알 수 없는 모드를 일반전으로 바꾸지 않는다. */
export type MatchMode = "STANDARD" | "BATTLEFIELD";
export function parseMatchMode(value: unknown): MatchMode {
  if (value === undefined || value === "STANDARD") return "STANDARD";
  if (value === "BATTLEFIELD") return value;
  throw new Error("대전 모드를 확인해 주세요.");
}

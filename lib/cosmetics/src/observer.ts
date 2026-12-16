/** 관찰자 원고·그림 설정. 전투 규칙과 독립적인 관리자 자료다. */
export const OBSERVER_KINDS = [
  "observe",
  "intrigued",
  "skeptical",
  "startled",
  "relieved",
  "impressed",
] as const;
export type ObserverKind = (typeof OBSERVER_KINDS)[number];
export const OBSERVER_LABELS: Record<ObserverKind, string> = {
  observe: "기본 관찰",
  intrigued: "흥미 · 변신",
  skeptical: "방어 · 회피",
  startled: "큰 타격 · 여러 선수 퇴장",
  relieved: "위기 생존 · 회복",
  impressed: "피니셔 준비 · 사용",
};
export type ObserverReaction = {
  enabled: boolean;
  lines: string[];
  imageId: string | null;
  focusX: number;
  focusY: number;
};
export type ObserverConfig = {
  version: 1;
  enabled: boolean;
  name: string;
  majorInterval: number;
  ordinaryInterval: number;
  reactions: Record<ObserverKind, ObserverReaction>;
};
export type ObserverArtwork = ObserverConfig & {
  imageUrls: Record<ObserverKind, string | null>;
};
export function defaultObserverConfig(): ObserverConfig {
  const lines: Record<ObserverKind, string[]> = {
    observe: ["흐음… 조금 더 지켜볼까.", "어디 한번 볼까?"],
    intrigued: ["잠깐. 그게 이어진다고?", "오, 분위기가 달라졌네."],
    skeptical: ["어라… 막혔네.", "쉽게는 안 통하겠네."],
    startled: ["잠깐, 진짜야?", "방금 건 좀 놀랐는데!"],
    relieved: ["휴… 아직 끝난 게 아니었네.", "아직 버틸 수 있겠어."],
    impressed: ["이건 기록해 둬야겠어!", "이제부터가 진짜겠네."],
  };
  return {
    version: 1,
    enabled: true,
    name: "관찰자",
    majorInterval: 12,
    ordinaryInterval: 35,
    reactions: Object.fromEntries(
      OBSERVER_KINDS.map((k) => [
        k,
        {
          enabled: true,
          lines: lines[k],
          imageId: null,
          focusX: 50,
          focusY: 35,
        },
      ]),
    ) as ObserverConfig["reactions"],
  };
}
export function parseObserverConfig(raw: unknown): ObserverConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as ObserverConfig;
  if (
    v.version !== 1 ||
    typeof v.enabled !== "boolean" ||
    typeof v.name !== "string" ||
    !v.name.trim() ||
    v.name.length > 24 ||
    !Number.isInteger(v.majorInterval) ||
    v.majorInterval < 12 ||
    v.majorInterval > 120 ||
    !Number.isInteger(v.ordinaryInterval) ||
    v.ordinaryInterval < 35 ||
    v.ordinaryInterval > 300 ||
    !v.reactions
  )
    return null;
  const result = defaultObserverConfig();
  result.enabled = v.enabled;
  result.name = v.name.trim();
  result.majorInterval = v.majorInterval;
  result.ordinaryInterval = v.ordinaryInterval;
  for (const k of OBSERVER_KINDS) {
    const r = v.reactions[k];
    if (
      !r ||
      typeof r.enabled !== "boolean" ||
      !Array.isArray(r.lines) ||
      r.lines.length > 12 ||
      r.lines.some(
        (l) => typeof l !== "string" || !l.trim() || l.length > 60,
      ) ||
      !(
        r.imageId === null ||
        (typeof r.imageId === "string" &&
          /^[a-zA-Z0-9_-]{1,100}$/.test(r.imageId))
      ) ||
      ![r.focusX, r.focusY].every(
        (n) => Number.isFinite(n) && n >= 0 && n <= 100,
      )
    )
      return null;
    result.reactions[k] = {
      enabled: r.enabled,
      lines: r.lines.map((l) => l.trim()),
      imageId: r.imageId,
      focusX: r.focusX,
      focusY: r.focusY,
    };
  }
  return result;
}

export type CombatPreferences = {
  quality: "LOW" | "MEDIUM" | "HIGH";
  intensity: "STANDARD" | "STRONG" | "EXTREME";
  reducedMotion: boolean;
  zoom: number;
  flash: number;
  spriteMotion: number;
  confirmEndTurn: boolean;
  quietBoard: boolean;
  detailTextScale: number;
  dialogueTextScale: number;
  highContrastTargets: boolean;
  visualEventCaptions: boolean;
  /** 15. 색약 모드: 빨강·초록 대신 주황·파랑 */
  colorblind: boolean;
  /** 관중석·관중 소리·중계 자막 */
  audience: boolean;
  observerReactions: boolean;
  /** 3차-9. 내 필드 공격력으로 상대를 끝낼 수 있으면 상대 초상화에 조준 표시 */
  lethalHint: boolean;
};
export const COMBAT_PREFERENCES_KEY = "ko-combat-presentation-v1";
export const DEFAULT_COMBAT_PREFERENCES: CombatPreferences = {
  quality: "HIGH",
  intensity: "STRONG",
  reducedMotion: false,
  zoom: 1,
  flash: 1,
  spriteMotion: 1,
  confirmEndTurn: true,
  quietBoard: true,
  detailTextScale: 1,
  dialogueTextScale: 1,
  highContrastTargets: true,
  visualEventCaptions: true,
  colorblind: false,
  // Crowd (wrestling-broadcast) effects are opt-in now that the table is a Hearthstone-style board game.
  audience: false,
  observerReactions: true,
  lethalHint: true,
};
export function parseCombatPreferences(
  value: string | null,
): CombatPreferences {
  try {
    const p = JSON.parse(value ?? "{}");
    return {
      quality: ["LOW", "MEDIUM", "HIGH"].includes(p.quality)
        ? p.quality
        : "HIGH",
      intensity: ["STANDARD", "STRONG", "EXTREME"].includes(p.intensity)
        ? p.intensity
        : "STRONG",
      reducedMotion: p.reducedMotion === true,
      zoom: bounded(p.zoom),
      flash: bounded(p.flash),
      spriteMotion: bounded(p.spriteMotion),
      confirmEndTurn: p.confirmEndTurn !== false,
      quietBoard: p.quietBoard !== false,
      detailTextScale: textScale(p.detailTextScale),
      dialogueTextScale: textScale(p.dialogueTextScale),
      highContrastTargets: p.highContrastTargets !== false,
      visualEventCaptions: p.visualEventCaptions !== false,
      colorblind: p.colorblind === true,
      lethalHint: p.lethalHint !== false,
      // Older saves stored audience:true by default; only an explicit opt-in turns the crowd back on.
      audience: p.crowdOptIn === true,
      observerReactions: p.observerReactions !== false,
    };
  } catch {
    return { ...DEFAULT_COMBAT_PREFERENCES };
  }
}
function textScale(value: unknown) {
  return value === 1.15 || value === 1.3 ? value : 1;
}
function bounded(v: unknown) {
  return typeof v === "number" && Number.isFinite(v)
    ? Math.max(0, Math.min(1, v))
    : 1;
}
let session: CombatPreferences | undefined;
export function readCombatPreferences(): CombatPreferences {
  if (session) return session;
  try {
    return parseCombatPreferences(
      window.localStorage.getItem(COMBAT_PREFERENCES_KEY),
    );
  } catch {
    return { ...DEFAULT_COMBAT_PREFERENCES };
  }
}
export function saveCombatPreferences(value: CombatPreferences) {
  session = value;
  try {
    window.localStorage.setItem(COMBAT_PREFERENCES_KEY, JSON.stringify({ ...value, crowdOptIn: value.audience }));
  } catch {
    /* Session settings still work. */
  }
  window.dispatchEvent(
    new CustomEvent("ko-combat-preferences", { detail: value }),
  );
}
export function impactMultiplier(intensity: CombatPreferences["intensity"]) {
  return intensity === "STANDARD" ? 0.75 : intensity === "EXTREME" ? 1.22 : 1;
}

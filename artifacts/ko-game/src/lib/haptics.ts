/**
 * 진동(햅틱) 한 곳 모음.
 * - 휴대폰: navigator.vibrate (안드로이드 크롬·앱). 아이폰 웹은 기기가 막아 두어 진동이 없다.
 * - 게임패드(엑스박스·듀얼센스 등): 양쪽 모터를 세기·길이를 다르게 울린다 (PC 크롬·데스크톱 앱).
 * 설정의 "진동" 끄기(ko-match-haptics=off)를 따른다.
 */

export type HapticKind =
  | "tap"          // 아주 가벼운 톡 (카드 집기 등)
  | "enter"        // 카드가 필드에 착지
  | "cardBig"      // 비싼/전설 카드 등장
  | "hitLight" | "hitMedium" | "hitHeavy" | "hitMassive"
  | "kill"         // 카드 처치
  | "myTurn"       // 내 차례 시작
  | "quest"        // 피니셔 준비 완료
  | "ability"      // 고유 능력 컷인
  | "finisher"     // 피니셔 (컷인 연출과 박자 맞춤)
  | "victory" | "defeat"
  | "reward"       // 보상 받기
  | "rareReveal"   // 에픽 공개
  | "legendReveal" // 전설·챔피언 공개
  | "menu";        // 메뉴 버튼

/** 휴대폰: [진동, 쉼, 진동, ...] (ms) */
const PHONE: Record<HapticKind, number | number[]> = {
  tap: 8,
  enter: 18,
  cardBig: [40, 35, 70],
  hitLight: 18,
  hitMedium: 45,
  hitHeavy: [70, 30, 45],
  hitMassive: [110, 40, 70, 40, 40],
  kill: [60, 50, 110],
  myTurn: [22, 70, 22],
  quest: [30, 40, 50, 40, 120],
  ability: [25, 40, 90],
  // 등장 쾅 → 심장 두근두근(점점 빨라짐) → 금 가는 순간 정적 → 산산조각 우르르
  finisher: [90, 520, 30, 300, 35, 220, 40, 150, 45, 110, 50, 270, 400, 60, 160, 60, 80],
  victory: [80, 60, 80, 60, 220],
  defeat: [250, 120, 120],
  reward: [15, 30, 15, 30, 45],
  rareReveal: [40, 40, 80],
  legendReveal: [60, 50, 60, 50, 260],
  menu: 6,
};

/** 게임패드: [시작ms, 길이ms, 강한모터, 약한모터] 묶음 */
type Rumble = [number, number, number, number];
const PAD: Partial<Record<HapticKind, Rumble[]>> = {
  enter: [[0, 60, 0.15, 0.3]],
  cardBig: [[0, 90, 0.5, 0.6], [140, 160, 0.7, 0.4]],
  hitLight: [[0, 70, 0.1, 0.45]],
  hitMedium: [[0, 120, 0.45, 0.6]],
  hitHeavy: [[0, 180, 0.8, 0.7], [220, 120, 0.4, 0.3]],
  hitMassive: [[0, 260, 1, 0.9], [300, 200, 0.6, 0.5], [540, 160, 0.3, 0.2]],
  kill: [[0, 90, 0.6, 0.8], [150, 220, 1, 0.6]],
  myTurn: [[0, 50, 0, 0.5], [120, 50, 0, 0.5]],
  quest: [[0, 80, 0.3, 0.5], [120, 80, 0.4, 0.6], [240, 260, 0.8, 0.8]],
  ability: [[0, 70, 0.2, 0.6], [110, 200, 0.7, 0.5]],
  finisher: [
    [0, 260, 0.9, 0.7],
    [780, 60, 0.35, 0], [1040, 60, 0.45, 0], [1260, 60, 0.55, 0], [1420, 60, 0.65, 0], [1560, 60, 0.75, 0],
    [1700, 60, 0, 0.9],
    [1820, 600, 1, 1], [2440, 500, 0.5, 0.35], [2960, 400, 0.2, 0.1],
  ],
  victory: [[0, 120, 0.6, 0.8], [200, 120, 0.6, 0.8], [400, 400, 1, 0.7]],
  defeat: [[0, 500, 0.7, 0.2], [600, 300, 0.3, 0.1]],
  reward: [[0, 60, 0, 0.4], [100, 60, 0, 0.5], [200, 100, 0.2, 0.6]],
  rareReveal: [[0, 140, 0.4, 0.6]],
  legendReveal: [[0, 120, 0.6, 0.7], [180, 120, 0.6, 0.7], [360, 500, 1, 0.8]],
};

export function hapticsEnabled(): boolean {
  try { return window.localStorage.getItem("ko-match-haptics") !== "off"; } catch { return true; }
}

const lastAt = new Map<HapticKind, number>();

type Actuator = { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown>; reset?: () => void };

function padRumble(kind: HapticKind) {
  const pattern = PAD[kind];
  if (!pattern || typeof navigator.getGamepads !== "function") return;
  const pads = Array.from(navigator.getGamepads() ?? []).filter(Boolean) as Gamepad[];
  for (const pad of pads) {
    const actuator = (pad as unknown as { vibrationActuator?: Actuator }).vibrationActuator;
    if (!actuator?.playEffect) continue;
    for (const [startDelay, duration, strongMagnitude, weakMagnitude] of pattern) {
      void actuator.playEffect("dual-rumble", { startDelay, duration, strongMagnitude, weakMagnitude }).catch(() => {});
    }
  }
}

/** 진동 한 번. 같은 종류가 너무 붙어서 오면(80ms 안) 한 번만. */
export function haptic(kind: HapticKind, options: { force?: boolean } = {}) {
  if (typeof window === "undefined") return;
  if (!options.force && !hapticsEnabled()) return;
  const now = performance.now();
  if (now - (lastAt.get(kind) ?? -1e9) < 80) return;
  lastAt.set(kind, now);
  try {
    if (typeof navigator.vibrate === "function" && window.matchMedia?.("(pointer: coarse)").matches) navigator.vibrate(PHONE[kind]);
  } catch { /* 진동이 없는 기기 */ }
  try { padRumble(kind); } catch { /* 게임패드 없음 */ }
}

/** 피해량에 맞는 타격 진동 */
export function hitHaptic(damage: number, finishing = false) {
  if (finishing) return haptic("hitMassive");
  if (damage >= 10) return haptic("hitMassive");
  if (damage >= 6) return haptic("hitHeavy");
  if (damage >= 3) return haptic("hitMedium");
  if (damage > 0) return haptic("hitLight");
}

/** 연출을 건너뛰면 진동도 멈춘다 */
export function stopHaptics() {
  try { if (typeof navigator.vibrate === "function") navigator.vibrate(0); } catch { /* ignore */ }
  try {
    for (const pad of Array.from(navigator.getGamepads?.() ?? [])) (pad as unknown as { vibrationActuator?: Actuator } | null)?.vibrationActuator?.reset?.();
  } catch { /* ignore */ }
}

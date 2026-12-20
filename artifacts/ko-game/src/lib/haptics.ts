import { fxRoot } from './fx-root';
/**
 * 진동(햅틱) 한 곳 모음.
 * - 휴대폰: navigator.vibrate (안드로이드 크롬·앱).
 * - 아이폰(사파리 18 이상): navigator.vibrate 가 없다. 대신 '스위치 모양 체크박스'를 누르면 기기가 '톡' 진동을 내는
 *   점을 이용해, 숨겨 둔 스위치를 코드로 눌러 준다(공개된 방법을 참고해 직접 작성). 세기·길이는 못 바꾸므로
 *   진동 패턴의 '굵은 박자 수'만큼(최대 3번) 톡톡 울린다. 화면을 누른 직후에만 되는 기기도 있다(최선 노력).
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
  | "menu"         // 메뉴 버튼
  | "aim";         // 조준이 '잡을 수 있는' 대상에 걸림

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
  aim: 12,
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

/** 아이폰 '톡' 횟수: 패턴에서 50ms 이상인 굵은 박자만 센다(최소 1, 최대 3). */
export function iosTapCount(pattern: number | number[]) {
  const pulses = (Array.isArray(pattern) ? pattern : [pattern]).filter((_, i) => i % 2 === 0);
  return Math.max(1, Math.min(3, pulses.filter((ms) => ms >= 50).length));
}

let iosSwitch: HTMLLabelElement | null = null;
function iosCapable() {
  if (typeof navigator === "undefined" || typeof document === "undefined") return false;
  if (typeof navigator.vibrate === "function") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}
function iosTap(count: number) {
  try {
    if (!iosSwitch || !iosSwitch.isConnected) {
      const label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("switch", "");
      input.tabIndex = -1;
      label.appendChild(input);
      fxRoot().appendChild(label);
      iosSwitch = label;
    }
    const label = iosSwitch;
    for (let i = 0; i < count; i++) window.setTimeout(() => { try { label.click(); } catch { /* 무시 */ } }, i * 70);
  } catch { /* 진동이 없는 기기 */ }
}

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
    else if (iosCapable() && kind !== "menu") iosTap(iosTapCount(PHONE[kind]));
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

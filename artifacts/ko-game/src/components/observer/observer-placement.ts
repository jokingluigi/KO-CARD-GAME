/** 해설자(관찰자)가 설 자리. 2026-12-30 대표님: "해설자 뜨는 곳이 이상한데 너무 눈에 안 띄지 않음?" → 구석이 아니라 두 진영 사이 가운데 띠에 상반신으로 선다. */
export type Box = { left: number; top: number; right: number; bottom: number };
export type ObserverPlace = { left: number; bottom: number; /** 그림 한 변(px) */ art: number; /** 말풍선이 쓸 수 있는 너비 */ speech: number; phone: boolean };
const SMALLEST = 64, LARGEST = 210, ROOMY = 84;
/**
 * command = 가운데 안내 띠, enemyRow = 상대 카드 줄, firstSlot = 상대 카드 줄의 첫 칸.
 * 카드 칸 왼쪽에 빈 곳이 있으면(PC) 그 너비만큼 크게, 없으면(폰) 상대 카드 줄 아래까지만 크게 그린다. 카드는 절대 가리지 않는다.
 */
export function placeObserver(view: { width: number; height: number }, command: Box, enemyRow: Box | null, firstSlot: Box | null): ObserverPlace | null {
  const wide = command.right - command.left;
  if (wide < 240 || command.bottom - command.top < 24 || command.top < 0 || command.bottom > view.height || command.left < 0) return null;
  const margin = firstSlot ? Math.min(firstSlot.left, command.right) - command.left - 6 : 0;
  const roomy = margin >= ROOMY, above = enemyRow && enemyRow.bottom <= command.top + 4 ? enemyRow.bottom + 2 : roomy ? 0 : command.top;
  const art = Math.floor(Math.min(LARGEST, wide * .34, command.bottom - (roomy ? 4 : above), ...(roomy ? [margin] : [128])));
  if (art < SMALLEST) return null;
  return { left: Math.round(command.left + 2), bottom: Math.round(view.height - command.bottom), art, speech: Math.floor(Math.min(560, wide - art - 4)), phone: view.width < 900 };
}

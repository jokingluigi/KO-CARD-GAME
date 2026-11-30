/**
 * 말풍선 위치 계산(순수 함수).
 *
 * 말한 사람(챔피언 초상화·필드 카드) 옆에 말풍선을 띄우되,
 * 화면 밖으로 나가지 않고, 보호 영역(필드 카드 줄·손패·가운데 조작 줄)을 최대한 가리지 않는 자리를 고른다.
 * 후보 자리를 순서대로 시험해 화면 안이면서 보호 영역과 겹치지 않는 첫 자리를 쓰고,
 * 그런 자리가 없으면 겹치는 넓이가 가장 작은 자리를 쓴다.
 */
export type SpeechRect = { left: number; top: number; width: number; height: number };
/** weight: 가렸을 때의 나쁨 정도(필드·손패·핵심 버튼은 크게). 기본 1 */
export type ProtectedRect = SpeechRect & { weight?: number };
export type SpeechSpot = "above" | "below" | "left" | "right" | "card-top" | "inside";
export type SpeechPlacement = { left: number; top: number; spot: SpeechSpot; tail: "down" | "up" | "left" | "right" | "none"; cost: number };

const GAP = 8;
const MARGIN = 6;

function candidate(spot: SpeechSpot, anchor: SpeechRect, size: { width: number; height: number }, align: "start" | "end") {
  const alignedLeft =
    align === "start" ? anchor.left : anchor.left + anchor.width - size.width;
  switch (spot) {
    case "above":
      return { left: alignedLeft, top: anchor.top - size.height - GAP, tail: "down" as const };
    case "below":
      return { left: alignedLeft, top: anchor.top + anchor.height + GAP, tail: "up" as const };
    case "left":
      return { left: anchor.left - size.width - GAP, top: anchor.top + Math.min(12, anchor.height / 4), tail: "right" as const };
    case "right":
      return { left: anchor.left + anchor.width + GAP, top: anchor.top + Math.min(12, anchor.height / 4), tail: "left" as const };
    case "inside":
      // 마지막 수단: 말한 사람 자신의 그림 윗부분 위(다른 정보 대신 자기 초상화를 일부 가림)
      return { left: alignedLeft, top: anchor.top + 4, tail: "none" as const };
    case "card-top":
      // 말한 카드 그림의 윗부분에 겹쳐 띄운다(다른 카드는 가리지 않음).
      return {
        left: anchor.left + anchor.width / 2 - size.width / 2,
        // 카드 안쪽 그림 윗부분(위로 튀어나가 턴·시간 표시를 가리지 않게)
        top: anchor.top + 4,
        tail: "none" as const,
      };
  }
}

function overlap(a: SpeechRect, b: SpeechRect) {
  const x = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left));
  const y = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));
  return x * y;
}

export function placeSpeech(
  anchor: SpeechRect,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  order: SpeechSpot[],
  protect: ProtectedRect[] = [],
  align: "start" | "end" = "start",
  selfWeight = 2,
): SpeechPlacement {
  let best: (SpeechPlacement & { cost: number }) | null = null;
  for (const spot of order) {
    const raw = candidate(spot, anchor, size, align);
    const fitsRaw =
      raw.left >= MARGIN &&
      raw.top >= MARGIN &&
      raw.left + size.width <= viewport.width - MARGIN &&
      raw.top + size.height <= viewport.height - MARGIN;
    // 화면 안으로 밀어 넣은 위치
    const left = Math.min(Math.max(MARGIN, raw.left), Math.max(MARGIN, viewport.width - MARGIN - size.width));
    const top = Math.min(Math.max(MARGIN, raw.top), Math.max(MARGIN, viewport.height - MARGIN - size.height));
    const box = { left, top, width: size.width, height: size.height };
    const covered = protect.reduce((sum, rect) => sum + overlap(box, rect) * (rect.weight ?? 1), 0);
    // 말한 챔피언 초상화는 최대한 가리지 않는다(가중치 2: 필드·손패·핵심 버튼(3)보다는 덜, 다른 정보보다는 더 나쁨).
    // 카드 위 말풍선은 일부러 겹치므로 비용 없음.
    const selfCover = spot === "card-top" ? 0 : overlap(box, anchor) * selfWeight;
    const cost = covered + selfCover + (fitsRaw ? 0 : 1);
    if (cost === 0) return { left, top, spot, tail: raw.tail, cost: 0 };
    if (!best || cost < best.cost) best = { left, top, spot, tail: fitsRaw ? raw.tail : "none", cost };
  }
  return best!;
}

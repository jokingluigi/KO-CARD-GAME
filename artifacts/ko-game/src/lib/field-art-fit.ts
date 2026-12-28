/**
 * 필드 카드 그림 맞추기 (2026-12-29 대표님: "카드 이미지 안 맞지 않아?").
 *
 * 필드 카드는 인쇄 테두리가 없는데, 테두리 안에 들어가도록 줄여 둔 손패용 크기(58~93%)를 그대로 써서
 * 인물이 작고 카드마다 제각각이었다. 여기서는 그림 속 인물이 실제로 차지하는 자리를 재서
 * 머리 높이와 몸 크기를 똑같이 맞춘다. 새 카드도 그림만 올리면 자동으로 맞는다.
 * 관리자가 정한 그림 크기·위치(손패·도감용)는 읽기만 하고 바꾸지 않는다. 표시 전용.
 */

/** 인물이 차지하는 자리(그림 크기를 1로 본 비율). hx = 머리·어깨의 가로 중심, full = 배경까지 꽉 찬 그림 */
export type ArtBounds = { t: number; b: number; l: number; r: number; hx: number; full: boolean };
/** 카드 칸 기준: 그림을 칸 안에 온전히 넣은(contain) 뒤, 칸 가운데를 기준으로 키우고(scale) 옮긴다(x·y %) */
export type FieldFit = { scale: number; x: number; y: number };

/** 카드 칸의 가로/세로 (1060×1484) */
export const CARD_ASPECT = 1060 / 1484;
/** 머리 끝 높이 / 몸 전체 키 / 좌우로 넘쳐도 되는 폭 (모두 카드 칸 크기 기준) */
const HEAD = .055, BODY = 1.0, SPAN = 1.12, SHORT = .74;

const LIT = 34;

/** 검은 바탕 위 인물의 자리를 잰다. 흩날리는 점 몇 개는 무시한다. */
export function boundsFromPixels(data: ArrayLike<number>, w: number, h: number): ArtBounds | null {
  const rows = new Array<number>(h).fill(0), cols = new Array<number>(w).fill(0);
  const lit = new Uint8Array(w * h);
  let edge = 0, edges = 0;
  const m = Math.max(2, Math.round(w * .035));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const on = (data[i + 3] ?? 255) > 40 && Math.max(data[i]!, data[i + 1]!, data[i + 2]!) > LIT;
    if (on) { lit[y * w + x] = 1; rows[y]!++; cols[x]!++; }
    if (y < m || x < m || x >= w - m) { edges++; if (on) edge++; }
  }
  const need = Math.max(2, Math.round(w * .025));
  const first = (list: number[], from: number, step: number) => {
    for (let i = from; i >= 0 && i < list.length; i += step) if (list[i]! >= need && (list[i + step] ?? 0) >= need) return i;
    return -1;
  };
  const top = first(rows, 0, 1), bottom = first(rows, h - 1, -1), left = first(cols, 0, 1), right = first(cols, w - 1, -1);
  if (top < 0 || left < 0 || bottom - top < h * .08 || right - left < w * .06) return null;
  // 머리·어깨: 위쪽 40%에 있는 점들의 가로 평균. 옆으로 뻗은 무기 때문에 인물이 한쪽으로 쏠리는 것을 막는다
  const until = top + (bottom - top) * .4;
  let sum = 0, n = 0;
  for (let y = top; y <= until; y++) for (let x = left; x <= right; x++) if (lit[y * w + x]) { sum += x + .5; n++; }
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return { t: round(top / h), b: round((bottom + 1) / h), l: round(left / w), r: round((right + 1) / w), hx: round(n ? sum / n / w : .5), full: edge / edges > .2 };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** 잰 자리 → 필드 카드에서의 크기와 위치. aspect = 그림 가로/세로 */
export function fieldFit(bounds: ArtBounds | null, aspect: number): FieldFit {
  // contain으로 넣었을 때 그림이 칸에서 차지하는 비율
  const cw = Math.min(1, aspect / CARD_ASPECT), ch = Math.min(1, CARD_ASPECT / aspect), x0 = (1 - cw) / 2, y0 = (1 - ch) / 2;
  const cover = 1 / Math.min(cw, ch);
  if (!bounds || bounds.full) {
    // 배경까지 그려진 그림: 빈틈없이 채우고 위쪽을 조금 더 보여 준다
    return place(cover, .5 - cover * .5, (1 - cover * ch) * .18 - cover * y0);
  }
  const height = (bounds.b - bounds.t) * ch, width = (bounds.r - bounds.l) * cw;
  // 홀쭉한 인물은 조금 더 키워 얼굴이 잘 보이게 한다(다리는 어차피 이름 칸에 가려진다)
  const body = BODY + .2 * clamp((.68 - width / height * BODY) / .28, 0, 1);
  const scale = clamp(Math.min(body / height, SPAN / width), .8, 2.1);
  const tall = height * scale;
  // 웅크리거나 옆으로 넓은 그림은 이름 칸 위 보이는 자리의 가운데쯤으로 조금 내린다
  const head = HEAD + Math.max(0, SHORT - tall) * .5;
  const centre = (bounds.l + bounds.r) / 2, wide = width * scale;
  // 넓은 그림일수록 전체 가운데를, 좁은 그림일수록 머리 가운데를 따른다
  const cx = centre + (bounds.hx - centre) * clamp((1.1 - wide) / .5, .15, .8);
  let x = .5 - scale * (x0 + cx * cw);
  // 한쪽만 크게 잘리지 않게
  const lx = x + scale * (x0 + bounds.l * cw), rx = x + scale * (x0 + bounds.r * cw);
  if (wide <= 1) x += Math.max(0, .01 - lx) - Math.max(0, rx - .99);
  else x += (1 - rx - lx) / 2 * .8;
  return place(scale, x, head - scale * (y0 + bounds.t * ch));
}
/** 인쇄 테두리 카드(손패·도감)용 크기·위치. 머리는 이름 칸 바로 아래, 몸 키는 카드의 약 84% (12-24에 맞춘 규칙과 같다) */
export function printedFit(bounds: ArtBounds | null, aspect: number): { imageDisplayMode: 'COVER'; imageScale: number; imagePositionX: number; imagePositionY: number } | null {
  if (!bounds || bounds.full) return null;
  const TOP = .125, TALL = .845;
  const wide = Math.max(1, aspect / CARD_ASPECT), high = Math.max(1, CARD_ASPECT / aspect);
  const scale = Math.round(clamp(Math.min(TALL / ((bounds.b - bounds.t) * high), (1 - TOP) / ((1 - bounds.t) * high), .9), .5, .9) * 100) / 100;
  const ih = scale * high, iw = scale * wide, centre = (bounds.l + bounds.r) / 2;
  const pos = (v: number) => Math.round(clamp(v, 0, 100) * 10) / 10;
  return { imageDisplayMode: 'COVER', imageScale: scale, imagePositionX: Math.abs(1 - iw) > .01 ? pos((.5 - centre * iw) / (1 - iw) * 100) : 50, imagePositionY: Math.abs(1 - ih) > .004 ? pos((TOP - bounds.t * ih) / (1 - ih) * 100) : 50 };
}

/** 왼쪽 위 기준 이동량 → 가운데 기준 이동량(흔들림 연출이 가운데에서 커지도록) */
const place = (scale: number, x: number, y: number): FieldFit => ({ scale: round4(scale), x: round4((x - .5 * (1 - scale)) * 100), y: round4((y - .5 * (1 - scale)) * 100) });
const round4 = (v: number) => Math.round(v * 1e4) / 1e4;

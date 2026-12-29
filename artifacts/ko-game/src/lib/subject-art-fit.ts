import { CARD_ASPECT, type ArtBounds, type FieldFit } from './field-art-fit';
import type { CardArtFocus } from './card-art-focus';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export type ArtOpening = { top: number; bottom: number; left: number; right: number };

/** 머리 위치를 기준으로 맞추되 자세·체격과 양쪽으로 뻗은 손·무기는 보존한다. */
export function subjectArtFit(focus: CardArtFocus, bounds: ArtBounds, view: 'card' | 'field', baseScale: number, opening?: ArtOpening): FieldFit | null {
  if (!focus.head) return null;
  const [headX, headTop, headBottom] = focus.head;
  const aspect = focus.aspect;
  if (![aspect, baseScale, headX, headTop, headBottom].every(Number.isFinite) || aspect <= 0 || baseScale <= 0 || headTop < 0 || headBottom > 1 || headBottom <= headTop || headX < 0 || headX > 1) return null;
  if (opening && (!Object.values(opening).every(Number.isFinite) || opening.left < 0 || opening.right > 1 || opening.top < 0 || opening.bottom > 1 || opening.left >= opening.right || opening.top >= opening.bottom)) return null;
  const cw = Math.min(1, aspect / CARD_ASPECT), ch = Math.min(1, CARD_ASPECT / aspect);
  const x0 = (1 - cw) / 2, y0 = (1 - ch) / 2;
  const target = view === 'card'
    ? focus.kind === 'portrait' ? .24 : focus.kind === 'ornate' ? .22 : .18
    : focus.kind === 'portrait' ? .28 : focus.kind === 'ornate' ? .26 : .22;
  // 한 번에 크게 당겨 거대 캐릭터·웅크린 자세의 의미가 달라지지 않게 한다.
  let scale = clamp(target / ((headBottom - headTop) * ch), Math.max(.5, baseScale * .85), Math.min(2.1, baseScale * 1.2));
  const left = view === 'card' ? opening?.left ?? 0 : 0, right = view === 'card' ? opening?.right ?? 1 : 1;
  const span = view === 'card' ? Math.min(1.04, right - left + .08) : 1.12;
  scale = Math.min(scale, span / Math.max(.01, (bounds.r - bounds.l) * cw));
  const top = view === 'card' ? Math.max(.14, (opening?.top ?? 0) + .012) : .07;
  if (view === 'card' && opening) {
    const room = opening.bottom - top - .012;
    if (room <= 0) return null;
    scale = Math.min(scale, room / ((headBottom - headTop) * ch));
  }
  const bleed = (span - (right - left)) / 2;
  // 머리 중심을 따라가되, 한쪽 손·무기만 크게 잘리지 않도록 전체 실루엣도 지킨다.
  const lo = left - bleed - scale * (x0 + bounds.l * cw);
  const hi = right + bleed - scale * (x0 + bounds.r * cw);
  const x = clamp((left + right) / 2 - scale * (x0 + headX * cw), lo, Math.max(lo, hi));
  const y = top - scale * (y0 + headTop * ch);
  return { scale, x: (x - .5 * (1 - scale)) * 100, y: (y - .5 * (1 - scale)) * 100 };
}

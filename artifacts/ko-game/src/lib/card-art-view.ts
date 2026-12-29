import { useSyncExternalStore } from 'react';
import type { ImageDisplaySettings } from '../game/cards/types';
import { CARD_ART_TABLE, type ArtRow } from './card-art-table';
import { boundsFromPixels, fieldFit, printedFit, type ArtBounds, type FieldFit } from './field-art-fit';
import { CARD_ART_FOCUS } from './card-art-focus';
import { subjectArtFit, type ArtOpening } from './subject-art-fit';
import { CARD_ASPECT } from './field-art-fit';

/** 화면에 보일 카드 그림의 크기·위치를 정한다. 저장된 값(DB)은 읽기만 하고 바꾸지 않는다. */
type Seen = { bounds: ArtBounds | null; aspect: number };
const seen = new Map<string, Seen>();
const listeners = new Set<() => void>();

/** 그림 파일 이름(업로드마다 새로 생김). 그림을 바꾸면 이름도 바뀌므로 옛 값이 새 그림에 잘못 붙지 않는다. */
export const artKey = (src: string | null | undefined) => src ? /\/([^/?#]+?)(?:\.\w+)?(?:[?#].*)?$/.exec(src)?.[1] ?? src : '';
const rowOf = (src: string | null | undefined): ArtRow | undefined => { const key = artKey(src); return key && Object.hasOwn(CARD_ART_TABLE, key) ? CARD_ART_TABLE[key] : undefined; };

/** 표에 없는 새 그림이면 화면에 뜬 그림에서 인물 자리를 한 번만 잰다(가로 96칸으로 줄여서, 약 1ms). */
export function noteArtImage(src: string | null | undefined, image: HTMLImageElement): void {
  const key = artKey(src);
  if (!key || seen.has(key) || !image.naturalWidth) return;
  const aspect = image.naturalWidth / image.naturalHeight, row = rowOf(src);
  let bounds: ArtBounds | null = null;
  if (row) bounds = boundsOfRow(row);
  else try {
    const canvas = document.createElement('canvas');
    canvas.width = 96; canvas.height = Math.max(8, Math.min(240, Math.round(96 / aspect)));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context?.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (context) bounds = boundsFromPixels(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch { /* 다른 곳에서 온 그림은 잴 수 없다: 칸을 꽉 채워 보여 준다 */ }
  if (seen.size > 600) seen.clear();
  seen.set(key, { bounds, aspect });
  listeners.forEach((fn) => fn());
}
const boundsOfRow = ({ b: [t, b, l, r, hx], full }: ArtRow): ArtBounds => ({ t, b, l, r, hx, full: Boolean(full) });

/** 필드 카드에서의 크기·위치. 표에 있는 그림은 뜨기 전부터, 새 그림은 재고 나서 정해진다. */
export function fieldArt(src: string | null | undefined): FieldFit | null {
  const known = seen.get(artKey(src));
  if (known) return fieldFit(known.bounds, known.aspect);
  const row = rowOf(src);
  // 표의 그림은 거의 모두 3:4. 아니면 뜬 뒤 실제 비율로 다시 맞춘다
  return row ? fieldFit(boundsOfRow(row), .75) : null;
}

const near = (a: number, b: number) => Math.abs(a - b) < .002;

/** 검토한 원본의 당시 배치에만 적용한다. 이후 관리자 조절·새 그림·스킨을 덮어쓰지 않는다. */
export function focusedCardArt(src: string | null | undefined, requested: ImageDisplaySettings, view: 'card' | 'field', opening?: ArtOpening): FieldFit | null {
  if (requested.imageDisplayMode === 'CUSTOM') return null;
  const key = artKey(src), focus = Object.hasOwn(CARD_ART_FOCUS, key) ? CARD_ART_FOCUS[key] : undefined, row = rowOf(src);
  if (!focus?.head || !row) return null;
  const [mode, scale, x, y] = focus.from;
  const reviewed = requested.imageDisplayMode === mode && near(requested.imageScale, scale) && near(requested.imagePositionX, x) && near(requested.imagePositionY, y);
  const automatic = requested.imageDisplayMode === 'COVER' && requested.imageScale === 1 && requested.imagePositionX === 50 && requested.imagePositionY === 50;
  if (!reviewed && !automatic) return null;
  const printed = resolveCardArt(src, requested);
  const baseScale = view === 'field' ? fieldArt(src)?.scale
    : printed.imageScale * (printed.imageDisplayMode === 'CONTAIN' ? 1 : Math.max(focus.aspect / CARD_ASPECT, CARD_ASPECT / focus.aspect));
  return baseScale ? subjectArtFit(focus, boundsOfRow(row), view, baseScale, opening) : null;
}
/** 손패·도감·상세 보기에서의 크기·위치 */
export function resolveCardArt(src: string | null | undefined, now: ImageDisplaySettings, measure = true, preserveExplicit = false): ImageDisplaySettings {
  if (preserveExplicit) return now;
  const row = rowOf(src);
  if (row) {
    const { from, to } = row;
    if (!from || !to || now.imageDisplayMode !== (from[3] ?? 'COVER') || !near(now.imageScale, from[0]) || !near(now.imagePositionX, from[1]) || !near(now.imagePositionY, from[2])) return now;
    return { imageDisplayMode: 'COVER', imageScale: to[0], imagePositionX: to[1], imagePositionY: to[2] };
  }
  // 새 카드: 관리자가 아직 손대지 않은 기본값일 때만 자동으로 맞춘다
  if (!measure || now.imageDisplayMode !== 'COVER' || now.imageScale !== 1 || now.imagePositionX !== 50 || now.imagePositionY !== 50) return now;
  const known = seen.get(artKey(src));
  return (known && printedFit(known.bounds, known.aspect)) ?? now;
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
/** 이 그림의 인물 자리를 재면 '이 그림을 쓰는 카드만' 다시 그린다(도감 200장이 함께 다시 그려지지 않게) */
export function useArtBounds(src: string | null | undefined): void {
  const key = artKey(src), read = () => seen.get(key);
  useSyncExternalStore(subscribe, read, read);
}

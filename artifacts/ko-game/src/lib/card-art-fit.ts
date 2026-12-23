import type { CardArtFit } from './card-art-fit-20261224';

export type ArtFitCard = Record<string, unknown> & CardArtFit & { id: string; name: string };
const NUMBERS = ['imageScale', 'imagePositionX', 'imagePositionY'] as const;
const near = (a: unknown, b: number) => Math.abs(Number(a) - b) < .001;
const same = (card: Partial<CardArtFit>, fit: CardArtFit) => card.imageDisplayMode === fit.imageDisplayMode && NUMBERS.every((key) => near(card[key], fit[key]));

/** 지금 값이 from과 정확히 같을 때만 to로 바꿀 값을 준다(직접 조절한 카드는 건드리지 않음). */
export function artFitPatch(card: ArtFitCard, from: CardArtFit, to: CardArtFit): CardArtFit | null {
  return same(card, from) ? { ...to } : null;
}
/** 저장 뒤 그림 크기·위치 말고 달라진 값, 또는 제대로 저장되지 않은 값의 이름. */
export function artFitSurprises(before: ArtFitCard, after: ArtFitCard, patch: CardArtFit): string[] {
  const ignored = new Set(['version', 'updatedAt', ...Object.keys(patch)]);
  const changed = Object.keys({ ...before, ...after }).filter((key) => !ignored.has(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return same(after, patch) ? changed : [...changed, '그림 크기'];
}

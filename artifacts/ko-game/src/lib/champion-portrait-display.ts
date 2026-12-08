import type { ImageDisplaySettings } from '../game/cards/types';

/** A new portrait starts with its whole composition visible, not the previous file's crop. */
export const NEW_CHAMPION_PORTRAIT_DISPLAY: Readonly<ImageDisplaySettings> = Object.freeze({
  imageDisplayMode: 'CONTAIN',
  imageScale: 1,
  imagePositionX: 50,
  imagePositionY: 50,
});

import type { CSSProperties } from 'react';
import { championSpriteSkin, championSpriteCandidates, type CosmeticLoadout, type SpritePlacement } from '@workspace/cosmetics';
import type { ChampionState } from '../game/champions/types';
import { battleSpriteFraming } from '../lib/battle-sprite-framing';

export type ChampionSwapArt = { src: string; framing?: CSSProperties; placement?: SpritePlacement };

/** 교대도 전투 캐릭터와 같은 스킨·기본/저체력 스프라이트를 쓴다. */
export function championSwapArt(champion: ChampionState | null | undefined, loadout: CosmeticLoadout | undefined, self: boolean, low: boolean, framed: boolean): ChampionSwapArt | undefined {
  if (!champion) return undefined;
  const skin = championSpriteSkin({championId: champion.id, base: champion.presentationLines?.BATTLE_SPRITE, normal: champion.imageUrl, loadout, finisherId: champion.selectedFinisherId, awakened: false});
  const selected = championSpriteCandidates(skin, {awakened: false, low, reaction: 'IDLE'})[0];
  if (!selected) return undefined;
  const frame = selected.frame;
  const side = frame?.[self ? 'self' : 'opponent'];
  const placement = side && {...side, crop: Boolean(frame?.self.crop)};
  const reference = skin.config?.frames[skin.config.reactions.IDLE ?? 'default'] ?? skin.config?.frames.default;
  return {src: selected.url, placement, framing: framed && frame && frame !== skin.portraitFrame ? battleSpriteFraming(reference?.url, selected.url, placement, self) : undefined};
}

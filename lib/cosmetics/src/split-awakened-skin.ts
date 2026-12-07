import { parseBattleSprite, splitAwakenedSprite } from "./battle-sprite";
import { parseCosmeticDisplay, type CosmeticAssets } from "./index";

/** 이 챔피언 스킨에 각성(폭주) 모습이 들어 있는가: 각성 그림 또는 각성 스프라이트 세트. */
export function skinHasAwakenedLook(assets: CosmeticAssets): boolean {
  const sprite = parseBattleSprite(assets.__battle);
  return Boolean(assets.awakened) || Boolean(sprite?.awakened && Object.keys(sprite.awakened.frames).length);
}

/**
 * 스킨의 각성(폭주) 모습만 꺼내 새 스킨의 이미지로 만든다. 원래 스킨은 건드리지 않는다.
 * - 각성 그림 → 새 스킨의 기본 일러스트 (위치·배율 설정도 같이)
 * - 각성 스프라이트 세트 → 새 스킨의 기본 스프라이트 (각성 단계 없음)
 * - 전투 초상화·VS 화면·토큰 그림은 그대로 복사 (나중에 바꿀 수 있음)
 */
export function splitAwakenedSkinAssets(assets: CosmeticAssets): CosmeticAssets | null {
  if (!skinHasAwakenedLook(assets)) return null;
  const next: CosmeticAssets = { ...assets };
  delete next.awakened;
  delete next.__defaultGrant;
  const display = parseCosmeticDisplay(assets.__display) ?? {};
  const nextDisplay = { ...display };
  delete nextDisplay.awakened;
  if (assets.awakened) {
    next.art = assets.awakened;
    if (display.awakened) nextDisplay.art = display.awakened;
    else delete nextDisplay.art;
  }
  if (Object.keys(nextDisplay).length) next.__display = JSON.stringify(nextDisplay);
  else delete next.__display;
  const sprite = parseBattleSprite(assets.__battle);
  if (sprite?.awakened) {
    const split = splitAwakenedSprite(sprite);
    if (split) next.__battle = JSON.stringify(split);
    else delete next.__battle;
  }
  return next;
}

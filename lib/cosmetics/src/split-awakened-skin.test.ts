import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBattleSprite } from "./battle-sprite";
import { skinHasAwakenedLook, splitAwakenedSkinAssets } from "./split-awakened-skin";

const side = { x: 50, y: 50, scale: 1, flip: false, crop: false };
const f = (n: string) => ({ url: `/api/storage/objects/uploads/cosmetics/${n}.png`, self: side, opponent: side });
const disp = (scale: number) => ({ imageDisplayMode: "CUSTOM", imageScale: scale, imagePositionX: 50, imagePositionY: 50 });

test("스킨의 각성(폭주) 모습을 새 스킨 이미지로 꺼낸다", () => {
  const assets = {
    art: "/api/storage/objects/uploads/cosmetics/art.png",
    awakened: "/api/storage/objects/uploads/cosmetics/rage.png",
    portrait: "/api/storage/objects/uploads/cosmetics/portrait.png",
    __display: JSON.stringify({ art: disp(1), awakened: disp(1.4) }),
    __battle: JSON.stringify({
      version: 1, frames: { default: f("base"), awaken: f("awaken") }, reactions: { AWAKEN: "awaken" },
      awakening: "REPLACE",
      awakened: { version: 1, frames: { default: f("rage-default"), attack: f("rage-attack") }, reactions: { ATTACK: "attack" } },
    }),
  };
  assert.ok(skinHasAwakenedLook(assets));
  const next = splitAwakenedSkinAssets(assets)!;
  assert.equal(next.art, assets.awakened);
  assert.equal(next.awakened, undefined);
  assert.equal(next.portrait, assets.portrait);
  assert.equal(JSON.parse(next.__display!).art.imageScale, 1.4);
  const sprite = parseBattleSprite(next.__battle)!;
  assert.equal(sprite.frames.default!.url, f("rage-default").url);
  assert.equal(sprite.awakened, undefined);
  assert.equal(JSON.parse(assets.__battle).awakened.frames.default.url, f("rage-default").url, "원래 스킨은 그대로");
});

test("각성 모습이 없는 스킨은 분리하지 않는다", () => {
  const assets = { art: "/api/storage/objects/uploads/cosmetics/art.png" };
  assert.equal(skinHasAwakenedLook(assets), false);
  assert.equal(splitAwakenedSkinAssets(assets), null);
});

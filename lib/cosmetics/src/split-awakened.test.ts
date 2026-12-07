import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBattleSprite, splitAwakenedSprite } from "./battle-sprite";

const side = { x: 50, y: 50, scale: 1, flip: false, crop: false };
const f = (n: string) => ({ url: `/api/storage/objects/uploads/cosmetics/${n}.png`, self: side, opponent: side });

test("각성 세트를 독립 챔피언 기본 세트로 꺼낸다", () => {
  const base = parseBattleSprite({
    version: 1,
    frames: { default: f("base"), awaken: f("awaken") },
    reactions: { AWAKEN: "awaken" },
    awakening: "REPLACE",
    awakened: { version: 1, frames: { default: f("a-default"), attack: f("a-attack") }, reactions: { ATTACK: "attack" } },
  })!;
  assert.ok(base);
  const split = splitAwakenedSprite(base)!;
  assert.equal(split.frames.default!.url, f("a-default").url);
  assert.equal(split.reactions.ATTACK, "attack");
  assert.equal(split.awakened, undefined);
  assert.equal(split.awakening, undefined);
  assert.ok(parseBattleSprite(split), "서버 검사를 통과해야 한다");
  assert.equal(base.awakened!.frames.default!.url, f("a-default").url, "원본은 그대로");
});

test("각성 세트가 없으면 null", () => {
  assert.equal(splitAwakenedSprite({ version: 1, frames: { default: f("x") }, reactions: {} }), null);
});

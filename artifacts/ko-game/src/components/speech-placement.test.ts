import test from "node:test";
import assert from "node:assert/strict";
import { placeSpeech } from "./speech-placement";

const viewport = { width: 390, height: 844 };
const size = { width: 160, height: 65 };

test("말풍선: 첫 후보 자리가 비어 있으면 그 자리(말한 사람 위)", () => {
  const anchor = { left: 120, top: 520, width: 150, height: 180 };
  const p = placeSpeech(anchor, size, viewport, ["above", "right"]);
  assert.equal(p.spot, "above");
  assert.equal(p.top, 520 - 65 - 8);
  assert.equal(p.tail, "down");
});

test("말풍선: 필드(가중치 3)를 가리는 자리보다 말한 사람 자신의 그림을 가리는 자리를 고른다", () => {
  const anchor = { left: 120, top: 520, width: 150, height: 180 };
  const field = { left: 0, top: 380, width: 390, height: 130, weight: 3 };
  const p = placeSpeech(anchor, size, viewport, ["above", "inside"], [field]);
  assert.equal(p.spot, "inside");
  assert.ok(p.top >= anchor.top, "필드 위로 올라가지 않는다");
});

test("말풍선: 초상화를 가리는 자리보다 덜 중요한 칸(덱·묘지)을 가리는 자리를 고른다", () => {
  const anchor = { left: 120, top: 520, width: 150, height: 180 };
  const field = { left: 0, top: 380, width: 390, height: 130, weight: 3 };
  const zones = { left: 280, top: 520, width: 105, height: 80, weight: 0.3 };
  const p = placeSpeech(anchor, { width: 100, height: 60 }, viewport, ["above", "right", "inside"], [field, zones]);
  assert.equal(p.spot, "right");
});

test("말풍선: 항상 화면 안에 들어온다", () => {
  const anchor = { left: 330, top: 10, width: 60, height: 80 };
  const p = placeSpeech(anchor, size, viewport, ["above", "right"]);
  assert.ok(p.left >= 0 && p.left + size.width <= viewport.width);
  assert.ok(p.top >= 0 && p.top + size.height <= viewport.height);
});

test("카드 말풍선: 카드 안쪽 윗부분(위로 튀어나가지 않음)", () => {
  const card = { left: 197, top: 389, width: 91, height: 127 };
  const p = placeSpeech(card, { width: 150, height: 60 }, viewport, ["card-top"]);
  assert.equal(p.top, card.top + 4);
  assert.ok(Math.abs(p.left + 75 - (card.left + card.width / 2)) < 1, "카드 가운데 정렬");
});

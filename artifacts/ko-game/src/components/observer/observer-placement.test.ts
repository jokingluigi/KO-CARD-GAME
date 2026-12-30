import { test } from "node:test";
import assert from "node:assert/strict";
import { placeObserver } from "./observer-placement";
const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
test("PC: 카드 칸 왼쪽 빈 곳에 크게 서고 카드 칸을 넘지 않는다", () => {
  const place = placeObserver({ width: 1440, height: 900 }, box(738, 340, 1572, 388), box(738, 112, 1572, 282), box(903, 112, 1036, 282))!;
  assert.ok(place.art >= 140); assert.ok(place.left + place.art <= 903); assert.equal(place.bottom, 900 - 388); assert.equal(place.phone, false);
});
test("폰: 상대 카드 줄 아래에서만 커지고, 말풍선이 화면 밖으로 나가지 않는다", () => {
  const place = placeObserver({ width: 390, height: 844 }, box(10, 359, 379, 408), box(4, 172, 386, 304), box(4, 172, 102, 304))!;
  assert.ok(place.art >= 90 && 408 - place.art >= 304); assert.ok(place.left + place.art + place.speech <= 379); assert.equal(place.phone, true);
});
test("설 자리가 없으면 나오지 않는다", () => {
  assert.equal(placeObserver({ width: 390, height: 844 }, box(10, 359, 200, 408), null, null), null);
  assert.equal(placeObserver({ width: 844, height: 390 }, box(100, 150, 700, 190), box(100, 40, 700, 148), box(110, 40, 180, 148)), null);
  assert.ok(placeObserver({ width: 844, height: 390 }, box(190, 120, 655, 172), box(190, 40, 655, 116), box(302, 40, 362, 116))!.art >= 84);
  assert.equal(placeObserver({ width: 390, height: 400 }, box(10, 380, 379, 430), null, null), null);
});

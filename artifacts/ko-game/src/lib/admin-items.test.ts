import assert from "node:assert/strict";
import test from "node:test";
import { agoText, itemPath, itemSummary, missingOf, rankItems } from "./admin-items";

const cards = [
  { name: "카르자엘, 파괴의 천사", text: "등장:아군 선수를 임명합니다." },
  { name: "파괴의 기사", text: "" },
  { name: "처형", text: "상대 선수를 파괴합니다." },
];
test("이름이 앞에서 맞는 카드가 먼저, 글에만 있는 카드는 나중에 나온다", () => {
  assert.deepEqual(rankItems(cards, "파괴").map((x) => [x.item.name, x.by]), [["파괴의 기사", "name"], ["카르자엘, 파괴의 천사", "name"], ["처형", "text"]]);
});
test("띄어쓰기와 쉼표를 빼먹어도 찾는다", () => {
  assert.equal(rankItems(cards, "카르자엘파괴의천사")[0]?.item.name, "카르자엘, 파괴의 천사");
  assert.deepEqual(rankItems(cards, "  "), []);
});
test("바로 여는 주소와 짧은 설명", () => {
  assert.equal(itemPath("card", "a b"), "/admin/cards?card=a%20b");
  assert.equal(itemPath("champion", "x"), "/admin/champions?champion=x");
  assert.equal(itemSummary({ kind: "card", cardType: "WRESTLER", cost: 6, attack: 3, health: 3, rarity: "LEGENDARY" }), "6코 · 3/3 · 레전더리");
  assert.equal(itemSummary({ kind: "card", cardType: "TECHNIQUE", cost: 1, rarity: "TOKEN", isToken: true }), "1코 · 기술 · 토큰");
});
test("빠진 것은 꼭 있어야 하는 등급에만 알린다", () => {
  assert.deepEqual(missingOf({ cardType: "WRESTLER", rarity: "NORMAL", imageUrl: "x", text: "" }), []);
  assert.deepEqual(missingOf({ cardType: "WRESTLER", rarity: "LEGENDARY", imageUrl: null, text: "", summonLine: "" }), ["image", "text", "summon"]);
  assert.deepEqual(missingOf({ cardType: "WRESTLER", rarity: "EPIC", imageUrl: "x", text: "", keywords: ["TAUNT"] }), []);
  assert.deepEqual(missingOf({ cardType: "TECHNIQUE", rarity: "EPIC", imageUrl: "x", text: "" }), ["text"]);
});
test("얼마나 지났는지 짧게 적는다", () => {
  const now = Date.parse("2026-12-29T12:00:00Z");
  assert.equal(agoText("2026-12-29T11:59:50Z", now), "방금");
  assert.equal(agoText("2026-12-29T09:00:00Z", now), "3시간 전");
  assert.equal(agoText("2026-12-26T12:00:00Z", now), "3일 전");
  assert.equal(agoText(undefined, now), "");
});

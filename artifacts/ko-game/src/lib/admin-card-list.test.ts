import assert from "node:assert/strict";
import test from "node:test";
import { changeInOrder, EMPTY_FILTERS, filterCards, patchNote, type ListCard } from "./admin-card-list";

const card = (over: Partial<ListCard>): ListCard => ({ id: "x", name: "카드", cardType: "WRESTLER", rarity: "NORMAL", cost: 1, attack: 1, health: 1, text: "", status: "PUBLISHED", updatedAt: "2026-01-01", imageUrl: "x", tags: [], keywords: [], ...over });
const cards = [
  card({ id: "a", name: "처형", cardType: "TECHNIQUE", text: "선수를 파괴합니다.", updatedAt: "2026-03-01", cost: 5 }),
  card({ id: "b", name: "파괴의 기사", status: "DISABLED", updatedAt: "2026-02-01", tags: ["ANGEL"], cost: 2 }),
  card({ id: "c", name: "리브", rarity: "LEGENDARY", text: "등장:", summonLine: "", updatedAt: "2026-01-01", cost: 3 }),
];
const ids = (over: object) => filterCards(cards, { ...EMPTY_FILTERS, ...over }, { ANGEL: "천사" }, null).map((c) => c.id);

test("상태·종류·태그·빠진 것으로 거른다", () => {
  assert.deepEqual(ids({}), ["a", "b", "c"]);
  assert.deepEqual(ids({ status: "DISABLED" }), ["b"]);
  assert.deepEqual(ids({ type: "TECHNIQUE" }), ["a"]);
  assert.deepEqual(ids({ tag: "ANGEL" }), ["b"]);
  assert.deepEqual(ids({ missing: "summon" }), ["c"]);
  assert.deepEqual(ids({ sort: "cost" }), ["b", "c", "a"]);
});
test("찾는 말이 이름에 있는 카드가 먼저 나온다", () => {
  assert.deepEqual(ids({ query: "파괴" }), ["b", "a"]);
  assert.deepEqual(ids({ query: "파괴의기사" }), ["b"]);
});
test("능력치 표에서 바꾼 것만 패치노트 글이 된다", () => {
  assert.equal(patchNote({ a: { cost: 6, attack: 1, health: 1 }, b: { cost: 2, attack: 1, health: 1 } }, cards), "· 처형: 비용 6 → 5");
});
test("서로 부르는 카드는 순서가 뒤집혀 있어도 모두 바뀐다", async () => {
  const open = new Set<string>(), order: string[] = [];
  const result = await changeInOrder(["부르는 카드", "불리는 카드"], async (id) => {
    if (id === "부르는 카드" && !open.has("불리는 카드")) return "참조 카드를 먼저 공개해 주세요.";
    open.add(id); order.push(id); return null;
  });
  assert.deepEqual(order, ["불리는 카드", "부르는 카드"]);
  assert.deepEqual(result, { done: 2, failed: [] });
});
test("끝까지 안 되는 카드는 이유와 함께 남는다", async () => {
  let tries = 0;
  const result = await changeInOrder(["가", "나"], async (id) => (id === "가" ? (tries++, "막힘") : null));
  assert.deepEqual(result, { done: 1, failed: [{ id: "가", message: "막힘" }] });
  assert.equal(tries, 2);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseQuickPair } from "./quick-match-quality";
const c = (userId: string, games: number, wins = 0, joinedAt = 1000) => ({
  userId,
  joinedAt,
  experience: { games, wins },
});
test("new players prefer new players; veteran waits widen without permanent starvation", () => {
  assert.equal(chooseQuickPair([c("a", 0), c("b", 20, 15)], 2000), null);
  assert.deepEqual(
    chooseQuickPair([c("a", 0), c("b", 20, 15), c("c", 2, 1)], 2000)?.map(
      (x) => x.userId,
    ),
    ["a", "c"],
  );
  assert.deepEqual(
    chooseQuickPair([c("a", 0), c("b", 20, 15)], 11000)?.map((x) => x.userId),
    ["a", "b"],
  );
});
test("similar recent results win a soft preference; never pairs the same user", () => {
  assert.deepEqual(
    chooseQuickPair([c("a", 20, 10), c("b", 20, 1), c("c", 20, 11)], 2000)?.map(
      (x) => x.userId,
    ),
    ["a", "c"],
  );
  assert.equal(chooseQuickPair([c("a", 0), c("a", 1)], 2000), null);
});

test('전장 대기열은 오래 기다려도 일반전과 섞이지 않으며 같은 모드끼리 연결한다',()=>{
 const standard=c('standard',0), first={...c('battlefield-a',0),mode:'BATTLEFIELD' as const},second={...c('battlefield-b',0),mode:'BATTLEFIELD' as const};
 assert.equal(chooseQuickPair([standard,first],999999),null);
 assert.deepEqual(chooseQuickPair([standard,first,second],999999)?.map(x=>x.userId),['battlefield-a','battlefield-b']);
 assert.deepEqual(chooseQuickPair([first,standard,{...c('standard-b',0),mode:'STANDARD' as const}],999999)?.map(x=>x.userId),['standard','standard-b']);
});

import assert from "node:assert/strict";
import test from "node:test";
import { fillDays, readAdminOverview } from "./admin-overview";

test("한국 날짜로 최근 7일을 이어 주고, 경기가 없던 날은 0이다", () => {
  const days = fillDays([{ day: "2026-12-29", matches: 12, players: 5, online: 3, ai: 8, draft: 1 }], new Date("2026-12-28T15:30:00Z"));
  assert.equal(days.length, 7);
  assert.equal(days.at(-1)!.day, "2026-12-29"); // 한국은 이미 29일 0시 30분
  assert.equal(days.at(-1)!.matches, 12);
  assert.deepEqual(days[0], { day: "2026-12-23", matches: 0, players: 0, online: 0, ai: 0, draft: 0 });
});
test("세 번만 읽고 쓰지 않으며, 값이 비어도 숫자로 돌려준다", async () => {
  const seen: string[] = [];
  const result = await readAdminOverview(async (query) => {
    const text = JSON.stringify(query); seen.push(text);
    return text.includes("FROM users") ? [{ total: 40, today: 2, week: 7 }] : [];
  }, new Date("2026-12-29T05:00:00Z"));
  assert.equal(seen.length, 3);
  assert(seen.every((text) => !/INSERT|UPDATE |DELETE/.test(text)));
  assert.deepEqual(result.users, { total: 40, today: 2, week: 7 });
  assert.equal(result.playingNow, 0);
  assert.equal(result.days.length, 7);
});

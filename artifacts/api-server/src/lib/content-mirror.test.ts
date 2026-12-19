import test from "node:test";
import assert from "node:assert/strict";
import { EXCLUDED_TABLES, MIRRORED_TABLES, mirroredTables, schemaTables } from "./content-mirror";

test("콘텐츠 사본: 스키마의 모든 표가 '복사' 또는 '제외' 중 하나로 정해져 있다", () => {
  const known = new Set<string>([...MIRRORED_TABLES, ...EXCLUDED_TABLES]);
  const missing = [...schemaTables().keys()].filter((name) => !known.has(name));
  assert.deepEqual(missing, [], "새 표는 content-mirror.ts의 MIRRORED_TABLES 또는 EXCLUDED_TABLES에 넣어야 해요");
  const both = MIRRORED_TABLES.filter((name) => (EXCLUDED_TABLES as readonly string[]).includes(name));
  assert.deepEqual(both, []);
});

test("콘텐츠 사본: 계정·보유·재화·경기 기록은 절대 복사하지 않는다", () => {
  for (const name of ["users", "sessions", "password_reset_tokens", "user_card_collections", "decks", "currency_transactions", "online_matches", "reward_grants"])
    assert.ok(!(MIRRORED_TABLES as readonly string[]).includes(name), name);
  assert.equal(mirroredTables().length, MIRRORED_TABLES.length);
});

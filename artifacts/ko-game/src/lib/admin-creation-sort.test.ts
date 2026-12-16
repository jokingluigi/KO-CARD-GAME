import { test } from "node:test";
import assert from "node:assert/strict";
import { compareCreation } from "./admin-creation-sort";
test("추가 순은 수정일·이름·공개 상태와 독립적으로 실제 생성 시각만 따른다", () => {
  const data = [
    { id: "a", createdAt: "2026-01-01", updatedAt: "2026-12-01" },
    { id: "b", createdAt: "2026-02-01", updatedAt: "2026-01-01" },
    { id: "missing", createdAt: null },
    { id: "invalid", createdAt: "invalid" },
  ];
  assert.deepEqual(
    [...data].sort((a, b) => compareCreation(a, b)).map((x) => x.id),
    ["b", "a", "invalid", "missing"],
  );
  assert.deepEqual(
    [...data].sort((a, b) => compareCreation(a, b, true)).map((x) => x.id),
    ["a", "b", "invalid", "missing"],
  );
});

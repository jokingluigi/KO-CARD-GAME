import test from "node:test";
import assert from "node:assert/strict";
import { devCatalogAuthorized } from "../lib/dev-catalog-auth";

const req = (value?: string) => ({ header: (name: string) => (name === "authorization" ? value : undefined) }) as never;
const token = "x".repeat(40);

test("개발용 카탈로그 읽기: 비밀값이 없거나 짧거나 틀리면 닫혀 있다", () => {
  assert.equal(devCatalogAuthorized(req(`Bearer ${token}`), undefined), false);
  assert.equal(devCatalogAuthorized(req("Bearer short"), "short"), false);
  assert.equal(devCatalogAuthorized(req(`Bearer ${"y".repeat(40)}`), token), false);
  assert.equal(devCatalogAuthorized(req(token), token), false);
  assert.equal(devCatalogAuthorized(req(), token), false);
});
test("개발용 카탈로그 읽기: 같은 비밀값이면 열린다", () => {
  assert.equal(devCatalogAuthorized(req(`Bearer ${token}`), token), true);
});

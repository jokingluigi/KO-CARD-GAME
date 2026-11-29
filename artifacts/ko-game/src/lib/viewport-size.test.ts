import test from "node:test";
import assert from "node:assert/strict";

test("viewport-size: 화면 크기를 캐시하고 resize 때만 다시 읽는다", async () => {
  const listeners = new Map<string, () => void>();
  let reads = 0;
  const win = {
    get innerWidth() { reads++; return win.w; },
    get innerHeight() { return win.h; },
    devicePixelRatio: 2,
    w: 390, h: 844,
    addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
  };
  (globalThis as { window?: unknown }).window = win;
  const { viewportWidth, viewportHeight, viewportDpr } = await import("./viewport-size");
  assert.equal(viewportWidth(), 390);
  assert.equal(viewportHeight(), 844);
  assert.equal(viewportDpr(), 2);
  const afterFirst = reads;
  for (let i = 0; i < 100; i++) viewportWidth();
  assert.equal(reads, afterFirst, "반복 호출은 실제 innerWidth를 다시 읽지 않는다");
  win.w = 844; win.h = 390;
  listeners.get("resize")!();
  assert.equal(viewportWidth(), 844);
  assert.equal(viewportHeight(), 390);
  delete (globalThis as { window?: unknown }).window;
});

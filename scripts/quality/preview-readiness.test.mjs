import test from "node:test";
import assert from "node:assert/strict";
import { previewReady } from "./preview-readiness.mjs";
test("실제 CI=true에서 나온 굵기·색상 코드가 섞인 Vite 시작 주소도 인식한다", () => {
  const output =
    "  \x1b[32m➜\x1b[39m  \x1b[1mLocal\x1b[22m:   \x1b[36mhttp://127.0.0.1:\x1b[1m5197\x1b[22m/\x1b[39m\n";
  assert.equal(output.includes("Local:"), false);
  assert.equal(previewReady(output), true);
});
test("일반 시작 문구는 인식하고 다른 포트·아직 완성되지 않은 주소는 기다린다", () => {
  assert.equal(previewReady("Local: http://127.0.0.1:5197/"), true);
  assert.equal(previewReady("Local: http://127.0.0.1:5198/"), false);
  assert.equal(previewReady("Local: http://127.0.0.1:5197"), false);
});

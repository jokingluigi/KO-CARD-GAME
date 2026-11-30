import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./native-feel.css", import.meta.url), "utf8");
const ts = readFileSync(new URL("./native-feel.ts", import.meta.url), "utf8");

test("웹 티 없애기: 관리자 화면·입력칸은 예외", () => {
  assert.match(ts, /startsWith\('\/admin'\)/);
  assert.match(ts, /input, textarea, select/);
  assert.match(css, /:is\(input, textarea, select, \[contenteditable="true"\], \.ko-selectable\)/);
});

test("게임 조작(포인터 끌기·터치 스크롤)을 막는 규칙은 넣지 않는다", () => {
  assert.doesNotMatch(css, /touch-action/);
  assert.doesNotMatch(css, /pointer-events/);
  assert.doesNotMatch(ts, /pointerdown|touchstart|touchmove/);
});

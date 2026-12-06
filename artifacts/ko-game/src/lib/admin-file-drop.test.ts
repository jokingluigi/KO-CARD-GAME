import assert from "node:assert/strict";
import test from "node:test";
import { acceptsFile } from "../components/admin-file-drop";

test("파일 끌어 놓기: 칸이 받는 파일 종류만 받는다", () => {
  assert.equal(acceptsFile("image/png,image/jpeg,image/webp", { name: "a.png", type: "image/png" }), true);
  assert.equal(acceptsFile("image/png,image/jpeg,image/webp", { name: "a.gif", type: "image/gif" }), false);
  assert.equal(acceptsFile("audio/*", { name: "theme.mp3", type: "audio/mpeg" }), true);
  assert.equal(acceptsFile(".mp3,.ogg,.wav", { name: "THEME.MP3", type: "" }), true);
  assert.equal(acceptsFile(".mp3,.ogg,.wav", { name: "cover.png", type: "image/png" }), false);
  assert.equal(acceptsFile("", { name: "any.bin", type: "" }), true);
});

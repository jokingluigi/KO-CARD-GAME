import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { BUILT_IN_LINE_VOICES, isLineVoiceSlot, isLineVoiceVolume, lineKey, resolveLineVoices } from "./line-voice";

const builtIn = [{ cardId: "a", slot: "summonLine" as const, line: "젠장 어떻게든 되라~~~~", url: "/vendor/ko-voice/a.mp3" }];
const row = (patch = {}) => ({ cardId: "a", slot: "summonLine", lineText: "젠장, 어떻게든 되라!", audioAssetId: "/objects/uploads/audio/x.wav", volume: 80, ...patch });

test("띄어쓰기·점·물결만 다르면 같은 대사, 낱말이 바뀌면 다른 대사", () => {
  assert.equal(lineKey("젠장 어떻게든 되라~~~~"), lineKey("젠장, 어떻게든 되라!!"));
  assert.notEqual(lineKey("젠장 어떻게든 되라"), lineKey("에잇 어떻게든 되라"));
  assert.equal(lineKey("......"), "......");
  assert.equal(lineKey(null), "");
});
test("관리자가 정한 목소리가 먼저, 없으면 기본 목소리", () => {
  const cards = [{ id: "a", summonLine: "젠장 어떻게든 되라~~~~", retireLine: "따흐앙!" }];
  assert.deepEqual(resolveLineVoices(cards, [], builtIn), [{ cardId: "a", slot: "summonLine", url: "/vendor/ko-voice/a.mp3", volume: 100 }]);
  assert.deepEqual(resolveLineVoices(cards, [row()], builtIn), [{ cardId: "a", slot: "summonLine", url: "/api/storage/objects/uploads/audio/x.wav", volume: 80 }]);
});
test("끄면 기본 목소리도 나오지 않고, 대사가 바뀌면 옛 목소리가 나오지 않는다", () => {
  assert.deepEqual(resolveLineVoices([{ id: "a", summonLine: "젠장 어떻게든 되라" }], [row({ audioAssetId: "" })], builtIn), []);
  assert.deepEqual(resolveLineVoices([{ id: "a", summonLine: "안녕하세요" }], [], builtIn), []);
  assert.deepEqual(resolveLineVoices([{ id: "a", summonLine: "안녕하세요" }], [row()], builtIn), []);
  assert.deepEqual(resolveLineVoices([{ id: "a", summonLine: null }], [row()], builtIn), []);
});
test("칸 이름과 크기 검사", () => {
  assert.ok(isLineVoiceSlot("retireLine")); assert.ok(isLineVoiceSlot("attackLine")); assert.ok(isLineVoiceSlot("hitSound"));
  assert.ok(!isLineVoiceSlot("name")); assert.ok(!isLineVoiceSlot("destroyLine"));
  assert.ok(isLineVoiceVolume(150)); assert.ok(!isLineVoiceVolume(151)); assert.ok(!isLineVoiceVolume(50.5));
});
test("기본 목소리 파일이 실제로 들어 있고 대사 하나에 하나뿐이다", () => {
  const seen = new Set<string>();
  for (const voice of BUILT_IN_LINE_VOICES) {
    assert.ok(existsSync(new URL(`../../../artifacts/ko-game/public${voice.url}`, import.meta.url)), voice.url);
    assert.ok(lineKey(voice.line)); assert.ok(!seen.has(voice.cardId + voice.slot)); seen.add(voice.cardId + voice.slot);
  }
});
test("공격 대사는 글이 있어야, 피격음은 글이 없어도 나온다", () => {
  const rows = [row({ slot: "attackLine", lineText: "받아라!" }), row({ slot: "hitSound", lineText: "" })];
  assert.deepEqual(resolveLineVoices([{ id: "a", attackLine: "받아라" }], rows).map((voice) => voice.slot), ["attackLine", "hitSound"]);
  assert.deepEqual(resolveLineVoices([{ id: "a", attackLine: null }], rows).map((voice) => voice.slot), ["hitSound"]);
  assert.deepEqual(resolveLineVoices([{ id: "a" }], [row({ slot: "hitSound", audioAssetId: "" })]), []);
  assert.deepEqual(resolveLineVoices([{ id: "a" }], ["hitSound", "hitSound2", "hitSound3"].map((slot) => row({ slot, lineText: "" }))).length, 3);
  assert.ok(isLineVoiceSlot("hitSound3")); assert.ok(!isLineVoiceSlot("hitSound4"));
});

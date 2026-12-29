import assert from "node:assert/strict";
import test from "node:test";
import { lineVoiceMap, neededVoiceUrls, voiceForSpeech } from "./line-voices";
import { noteVoiceMoment, voiceWait } from "./voice-moments";
import { speechSpan, voiceGain, wavBlob } from "../lib/voice-file";

const map = lineVoiceMap([
  { cardId: "rozi", slot: "summonLine", url: "/vendor/ko-voice/in.mp3", volume: 100 },
  { cardId: "rozi", slot: "retireLine", url: "/vendor/ko-voice/out.mp3", volume: 90 },
  { cardId: "foe", slot: "summonLine", url: "/api/storage/objects/uploads/audio/f.wav", volume: 100 },
], "/game");

test("말하는 상황에 맞는 목소리를 고른다", () => {
  assert.equal(voiceForSpeech(map, { definitionId: "rozi", phase: "ENTER_FIELD" }, false)?.url, "/game/vendor/ko-voice/in.mp3");
  assert.equal(voiceForSpeech(map, { definitionId: "rozi", phase: "CARD_RETIRED" }, false)?.volume, 90);
  // 파괴 대사가 따로 없으면 글과 똑같이 리타이어 목소리
  assert.equal(voiceForSpeech(map, { definitionId: "rozi", phase: "CARD_DESTROYED" }, false)?.url, "/game/vendor/ko-voice/out.mp3");
  // 파괴 대사가 따로 있는데 목소리가 없으면 엉뚱한 목소리를 내지 않는다
  assert.equal(voiceForSpeech(map, { definitionId: "rozi", phase: "CARD_DESTROYED" }, true), null);
  assert.equal(voiceForSpeech(map, { definitionId: "없는 카드", phase: "ENTER_FIELD" }, false), null);
});
test("내 손패와 필드의 목소리만 미리 받고 상대 손패는 보지 않는다", () => {
  const card = (definitionId: string) => ({ definitionId });
  const state = { players: [{ id: "me", hand: [card("rozi")], board: [null] }, { id: "op", hand: [card("foe")], board: [null] }] } as never;
  assert.deepEqual(neededVoiceUrls(map, state, "me"), ["/game/vendor/ko-voice/in.mp3", "/game/vendor/ko-voice/out.mp3"]);
  assert.deepEqual(neededVoiceUrls(new Map(), state, "me"), []);
});
test("쿵 하는 순간까지 기다렸다가 말하고, 지났으면 바로 말한다", () => {
  noteVoiceMoment("card-1", 760, 1000);
  assert.equal(voiceWait("card-1", 1050), 710);
  assert.equal(voiceWait("card-1", 5000), 0);
  assert.equal(voiceWait("모르는 카드", 1000), 0);
  noteVoiceMoment("card-2", 99999, 0);
  assert.equal(voiceWait("card-2", 0), 2600);
});
test("올린 목소리는 앞뒤 조용한 곳을 자르고 크기를 맞춘다", () => {
  const rate = 8000, data = new Float32Array(rate * 2);
  for (let i = rate / 2; i < rate; i++) data[i] = Math.sin(i / 3) * 0.05;
  const [start, end] = speechSpan(data, rate);
  assert.ok(start > rate / 2 - 200 && start <= rate / 2 + 5); assert.ok(end >= rate - 5 && end < rate + 1100);
  const cut = data.slice(start, end), gain = voiceGain(cut, rate);
  assert.ok(gain > 2 && gain <= 12); assert.ok(0.05 * gain <= 0.951);
  assert.deepEqual(speechSpan(new Float32Array(100), rate), [0, 0]);
  assert.equal(wavBlob(cut, rate).size, 44 + cut.length * 2);
});

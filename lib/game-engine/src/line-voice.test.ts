import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { BUILT_IN_LINE_VOICES, championLineText, isChampionVoiceSlot, isLineVoiceSlot, isLineVoiceVolume, isVoiceOwnerKind, lineKey, OBSERVER_VOICES, resolveChampionVoices, resolveLineVoices } from "./line-voice";

const builtIn = [{ ownerKind: "CARD" as const, ownerId: "a", slot: "summonLine" as const, line: "젠장 어떻게든 되라~~~~", url: "/vendor/ko-voice/a.mp3" }];
const row = (patch = {}) => ({ ownerKind: "CARD" as const, ownerId: "a", slot: "summonLine", lineText: "젠장, 어떻게든 되라!", audioAssetId: "/objects/uploads/audio/x.wav", volume: 80, ...patch });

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
    assert.ok(voice.ownerKind === "CARD" ? isLineVoiceSlot(voice.slot) : isChampionVoiceSlot(voice.slot), voice.slot);
    assert.ok(lineKey(voice.line)); assert.ok(!seen.has(voice.ownerId + voice.slot)); seen.add(voice.ownerId + voice.slot);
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
test("챔피언 목소리: 시작·고유 능력·교대·감정표현·승패 대사를 제자리에서 찾는다", () => {
  const champion = { id: "c", introLineOne: "시작이다", introLineTwo: null, presentationLines: { ABILITY: "받아라!", SWAP_IN: "내 차례군", BEFORE_QUEST: { HELLO: "안녕", VICTORY: " " }, AFTER_QUEST: { HELLO: "예전 인사" } } };
  assert.equal(championLineText(champion, "ABILITY"), "받아라!"); assert.equal(championLineText(champion, "HELLO"), "안녕"); assert.equal(championLineText(champion, "introLineTwo"), "");
  const voiced = (slot: string, lineText: string, audioAssetId = "/objects/uploads/audio/c.wav") => ({ ownerKind: "CHAMPION" as const, ownerId: "c", slot, lineText, audioAssetId, volume: 100 });
  assert.deepEqual(resolveChampionVoices([champion], [voiced("ABILITY", "받아라"), voiced("HELLO", "안녕!"), voiced("VICTORY", "이겼다")]).map((voice) => voice.text), ["받아라!", "안녕"]);
  // 대사를 바꾸면 옛 목소리가 나오지 않고, 끄면 나오지 않는다
  assert.deepEqual(resolveChampionVoices([champion], [voiced("ABILITY", "옛 대사"), voiced("HELLO", "안녕", "")]), []);
  // 카드와 챔피언의 번호가 같아도 섞이지 않는다
  assert.deepEqual(resolveLineVoices([{ id: "c", summonLine: "시작이다" }], [voiced("introLineOne", "시작이다")]), []);
  assert.ok(isChampionVoiceSlot("ABILITY")); assert.ok(!isChampionVoiceSlot("hitSound")); assert.ok(!isLineVoiceSlot("ABILITY"));
});
test("피니셔 달성 목소리는 피니셔마다 따로 있고, 다른 피니셔의 대사에는 나오지 않는다", () => {
  const champion = { id: "c", questCondition: { finisherChoices: [{ id: "1", cardDefinitionId: "f-1" }, { id: "2", cardDefinitionId: "f-2" }] }, presentationLines: { FINISHER_LINES: { "f-1": "다들 모여요!", "f-2": "저도 따라 할래요!" } } };
  const voiced = (slot: string, lineText: string) => ({ ownerKind: "CHAMPION" as const, ownerId: "c", slot, lineText, audioAssetId: `/objects/uploads/audio/${lineKey(lineText)}.wav`, volume: 100 });
  assert.equal(championLineText(champion, "FINISHER:f-2"), "저도 따라 할래요!"); assert.equal(championLineText(champion, "FINISHER:f-9"), "");
  assert.deepEqual(resolveChampionVoices([champion], [voiced("FINISHER:f-1", "다들 모여요"), voiced("FINISHER:f-2", "옛 대사"), voiced("FINISHER:f-9", "연결 안 된 피니셔")]).map((voice) => voice.text), ["다들 모여요!"]);
  // 피니셔 카드가 연결되지 않은 챔피언은 공통 칸을 쓴다
  const plain = { id: "c", questCondition: { event: "FUSION" }, presentationLines: { QUEST_COMPLETE: "초월했다!" } };
  assert.deepEqual(resolveChampionVoices([plain], [voiced("QUEST_COMPLETE", "초월했다")]).map((voice) => voice.text), ["초월했다!"]);
  assert.equal(championLineText({ ...champion, presentationLines: { QUEST_COMPLETE: "예전 공통" } }, "FINISHER:f-1"), "예전 공통");
  assert.ok(isChampionVoiceSlot("FINISHER:0785ff4f-ce7c-4ab0")); assert.ok(!isChampionVoiceSlot("FINISHER:")); assert.ok(!isChampionVoiceSlot("FINISHER:a/b")); assert.ok(!isLineVoiceSlot("FINISHER:a"));
});


test("해설자 목소리는 카드·챔피언 목록에 섞이지 않고, 파일이 실제로 들어 있다", () => {
  assert.ok(BUILT_IN_LINE_VOICES.every((voice) => isVoiceOwnerKind(voice.ownerKind)));
  for (const [line, url] of OBSERVER_VOICES) { assert.equal(line, lineKey(line)); assert.ok(existsSync(new URL(`../../../artifacts/ko-game/public${url}`, import.meta.url)), url); }
});
test("상대별 승리·패배 목소리는 그 상대 칸의 대사에만 나온다", () => {
  const champion = { id: "c", presentationLines: { BEFORE_QUEST: { VICTORY: "이겼다" }, MATCHUPS: { rival: { BEFORE_QUEST: { VICTORY: "저번의 복수다!" } }, other: { BEFORE_QUEST: { DEFEAT: "또 너냐" } } } } };
  assert.equal(championLineText(champion, "MATCHUP:rival:VICTORY"), "저번의 복수다!"); assert.equal(championLineText(champion, "MATCHUP:rival:DEFEAT"), ""); assert.equal(championLineText(champion, "MATCHUP:none:VICTORY"), "");
  const own = (slot: "MATCHUP:rival:VICTORY" | "MATCHUP:other:DEFEAT", line: string) => ({ ownerKind: "CHAMPION" as const, ownerId: "c", slot, line, url: `/${slot}.mp3` });
  assert.deepEqual(resolveChampionVoices([champion], [], [own("MATCHUP:rival:VICTORY", "저번의 복수다"), own("MATCHUP:other:DEFEAT", "옛 대사")]).map((voice) => voice.text), ["저번의 복수다!"]);
  assert.ok(isChampionVoiceSlot("MATCHUP:rival:VICTORY")); assert.ok(!isChampionVoiceSlot("MATCHUP:rival:HELLO")); assert.ok(!isChampionVoiceSlot("MATCHUP:VICTORY"));
});

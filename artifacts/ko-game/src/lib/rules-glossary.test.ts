import assert from "node:assert/strict";
import test from "node:test";
import {
  RULES_GLOSSARY,
  RULES_TERM_ALIASES,
  rulesGlossaryHelp,
  FULL_RANDOM_DESCRIPTION,
  numericKeywordHelp,
} from "./rules-glossary";
import { rulesReferencePieces } from "./rules-reference-pieces";
test("확정한 일반 용어는 설명이 있고 제외한 8개 용어는 새 설명을 만들지 않는다", () => {
  for (const term of [
    "조건",
    "핀폴",
    "리타이어",
    "파괴",
    "흡수",
    "텍스트 복제",
    "등장",
    "소환",
    "퇴장",
    "콤보",
    "액티브",
    "턴 시작",
    "턴 종료",
    "선발",
    "무작위",
    "완전히 무작위",
    "변신",
    "챔피언 변경",
    "어디에 있든",
    "퀘스트",
    "피니셔",
  ])
    assert.ok(rulesGlossaryHelp(term)?.text, term);
  for (const term of [
    "부활",
    "손패로 가져오기",
    "생성",
    "드로우",
    "현재 체력",
    "최대 체력",
    "토큰",
    "챔피언 토큰",
  ])
    assert.equal(rulesGlossaryHelp(term), undefined, term);
});
test("파괴 설명은 묘지 이동과 퇴장 발동을 안내하지 않는다", () => {
  const h = rulesGlossaryHelp("파괴")!;
  assert.match(h.text, /묘지로 보내지 않고/);
  assert.match(h.text, /퇴장 효과는 발동하지 않/);
  assert.match(h.text, /파괴될 때/);
});
test("완전히 무작위는 합의한 한 문장이고 복제는 별도 문구 없이 등장 발동이 기본이다", () => {
  assert.equal(
    FULL_RANDOM_DESCRIPTION,
    "비활성을 제외하고 미공개 카드·챔피언과 토큰·전용 챔피언까지 포함해 무작위로 선택합니다.",
  );
  assert.match(
    rulesGlossaryHelp("복제")!.text,
    /새로 복제한 등장 효과는 즉시 한 번/,
  );
});
test("발동 시점과 복제 문장 변형은 같은 제목과 설명을 쓴다", () => {
  for (const [alias, term] of Object.entries(RULES_TERM_ALIASES))
    assert.deepEqual(rulesGlossaryHelp(alias), rulesGlossaryHelp(term));
});
test("프로젝트 P만 리타이어 후 남은 체력 흡수로 구체화하며 다른 흡수에는 강제하지 않는다", () => {
  assert.match(
    rulesGlossaryHelp("흡수", "ec5e966c-15ac-4d03-96f8-99014365c47a")!.text,
    /퇴장 효과를 처리한 뒤/,
  );
  assert.match(
    rulesGlossaryHelp("흡수", "ec5e966c-15ac-4d03-96f8-99014365c47a")!.text,
    /남은 체력/,
  );
  assert.equal(
    rulesGlossaryHelp("흡수", "other")!.text,
    RULES_GLOSSARY["흡수"],
  );
});
test("어디에 있든은 공통·발테리우스 설명 모두 덱·손패·필드를 명시한다", () => {
  assert.match(rulesGlossaryHelp("어디에 있든")!.text, /덱·손패·필드/);
  assert.match(rulesGlossaryHelp("어디에 있든")!.text, /묘지나 전투에서 제거된 카드는 포함하지 않/);
  assert.match(
    rulesGlossaryHelp("어디에 있든", "f954e9f9-8fbe-452b-9ec3-1718e52dae0c")!
      .text,
    /덱·손패·필드/,
  );
  assert.match(
    rulesGlossaryHelp("어디에 있든", "f954e9f9-8fbe-452b-9ec3-1718e52dae0c")!
      .text,
    /묘지나 전투에서 제거된 카드는 포함하지 않/,
  );
});
test("긴 용어 우선 인식·인용 카드 이름 유지·원문 보존", () => {
  const names = [
    ...Object.keys(RULES_GLOSSARY),
    ...Object.keys(RULES_TERM_ALIASES),
    "헌터 에델바이스(본모습)",
    "에델바이스(본모습)",
  ];
  const text =
    "완전히 무작위 '헌터 에델바이스(본모습)' 등장:텍스트를 복제합니다. 턴종료:흡수합니다.";
  const pieces = rulesReferencePieces(text, names);
  assert.equal(pieces.map((p) => p.text).join(""), text);
  assert.deepEqual(
    pieces.filter((p) => p.at >= 0).map((p) => p.text),
    [
      "완전히 무작위",
      "헌터 에델바이스(본모습)",
      "등장",
      "텍스트를 복제",
      "턴종료",
      "흡수",
    ],
  );
});

test("아머·회피·카운트다운 수치는 눌린 용어에서 읽고 앞의 다른 수치를 재사용하지 않는다", () => {
  assert.match(
    numericKeywordHelp("ARMOR", "아머", "(3) 뒤 아머(1)")!,
    /3 줄입니다/,
  );
  assert.match(numericKeywordHelp("DODGE", "회피(2)", " 뒤 회피(1)")!, /2회/);
  assert.match(
    numericKeywordHelp("COUNTDOWN", "카운트다운", "(4)")!,
    /카운트다운: 4/,
  );
  assert.equal(numericKeywordHelp("ARMOR", "아머", " 수치 없음"), undefined);
});

test("조건 본문 팝업은 손패 사용 제한을 설명한다",()=>{const result=rulesGlossaryHelp("조건");assert.equal(result?.text,"카드에 적힌 조건이 충족되어야 손패에서 낼 수 있습니다.");assert.ok(rulesReferencePieces("조건: 5턴 이상",Object.keys(RULES_GLOSSARY)).some(p=>p.text==="조건"));});

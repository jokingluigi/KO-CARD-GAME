import assert from "node:assert/strict";
import test from "node:test";
import { guessConfirmAction } from "./admin-confirm-text";

test("공용 확인 창: 질문에 맞는 버튼 글과 위험 표시를 고른다", () => {
  assert.deepEqual(guessConfirmAction(`"좀비 감염" 카드를 지울까요?\n되살릴 수 없어요.`), { label: "지우기", danger: true });
  assert.deepEqual(guessConfirmAction(`"여울" 챔피언을 삭제하시겠습니까?`), { label: "지우기", danger: true });
  assert.deepEqual(guessConfirmAction("홍길동 님에게서 프리즘 10개를 회수할까요?"), { label: "회수하기", danger: true });
  assert.deepEqual(guessConfirmAction("저장하지 않은 변경사항이 있어요.\n버리고 이동할까요?"), { label: "버리고 이동", danger: true });
  assert.deepEqual(guessConfirmAction("서버 점검을 켤까요?"), { label: "점검 켜기", danger: true });
  assert.deepEqual(guessConfirmAction("홍길동 님에게 카드팩 1개를 지급할까요?"), { label: "지급하기", danger: false });
  assert.deepEqual(guessConfirmAction("이 테두리를 기본 그림으로 되돌릴까요?"), { label: "되돌리기", danger: false });
  assert.deepEqual(guessConfirmAction("덱을 모두 비울까요?"), { label: "확인", danger: false });
});

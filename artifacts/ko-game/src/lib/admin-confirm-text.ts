/** Button text and danger tone for an admin confirm question, guessed from its wording. */
export function guessConfirmAction(text: string): { label: string; danger: boolean } {
  if (/지울까요|삭제하시겠|삭제할까요/.test(text)) return { label: "지우기", danger: true };
  if (/회수할까요/.test(text)) return { label: "회수하기", danger: true };
  if (/버리고/.test(text)) return { label: "버리고 이동", danger: true };
  if (/점검을 켤까요/.test(text)) return { label: "점검 켜기", danger: true };
  if (/되돌릴까요/.test(text)) return { label: "되돌리기", danger: false };
  if (/지급할까요/.test(text)) return { label: "지급하기", danger: false };
  return { label: "확인", danger: false };
}

/** 대사 목소리(더빙) 공통 규칙: 서버·게임·관리자 화면이 같이 쓴다. */
export type LineVoiceOwner = "CARD" | "CHAMPION";
export const isLineVoiceOwner = (value: unknown): value is LineVoiceOwner => value === "CARD" || value === "CHAMPION";

/**
 * 대사를 비교하는 열쇠. 띄어쓰기·점·느낌표만 고친 것은 같은 대사로 보고, 낱말이 바뀌면 다른 대사로 본다.
 * (낱말이 바뀌었는데 옛 목소리가 나오면 글과 말이 달라진다)
 */
export function lineKey(text: string | null | undefined): string {
  const raw = (text ?? "").normalize("NFC").trim();
  const letters = raw.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
  return letters || raw.replace(/\s/g, "");
}
export const LINE_VOICE_SLOT = /^[A-Za-z0-9_.:-]{1,120}$/;
export const isLineVoiceVolume = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 200;

/** 게임이 받아 가는 목소리 한 줄 */
export type PublicLineVoice = { kind: LineVoiceOwner; id: string; who: string; key: string; url: string; volume: number };

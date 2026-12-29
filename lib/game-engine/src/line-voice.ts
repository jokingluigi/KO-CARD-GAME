/** 대사 목소리(더빙) 공통 규칙: 서버·게임·관리자 화면이 같이 쓴다. */
export const LINE_VOICE_SLOTS = ["summonLine", "retireLine", "destroyLine"] as const;
export type LineVoiceSlot = (typeof LINE_VOICE_SLOTS)[number];
export const isLineVoiceSlot = (value: unknown): value is LineVoiceSlot => LINE_VOICE_SLOTS.some((slot) => slot === value);
export const isLineVoiceVolume = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 150;

/**
 * 대사를 비교하는 열쇠. 띄어쓰기·점·느낌표만 고친 것은 같은 대사로 보고, 낱말이 바뀌면 다른 대사로 본다.
 * (낱말이 바뀌었는데 옛 목소리가 나오면 글과 말이 달라진다)
 */
export function lineKey(text: string | null | undefined): string {
  const raw = (text ?? "").normalize("NFC").trim();
  const letters = raw.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
  return letters || raw.replace(/\s/g, "");
}

/** 게임에 함께 들어 있는 기본 목소리. 파일은 ko-game/public 아래에 있다. */
export type BuiltInLineVoice = { cardId: string; slot: LineVoiceSlot; line: string; url: string };
export const BUILT_IN_LINE_VOICES: readonly BuiltInLineVoice[] = [
  { cardId: "c651644e-de3b-4e28-b925-a4c9f9bcd29c", slot: "summonLine", line: "젠장 어떻게든 되라~~~~", url: "/vendor/ko-voice/rozi-summon.mp3" },
  { cardId: "c651644e-de3b-4e28-b925-a4c9f9bcd29c", slot: "retireLine", line: "따흐앙!", url: "/vendor/ko-voice/rozi-retire.mp3" },
];

export type LineVoiceCard = { id: string } & Partial<Record<LineVoiceSlot, string | null>>;
/** 관리자가 정한 것. audioAssetId 가 비어 있으면 '이 대사는 소리 끄기' */
export type LineVoiceRow = { cardId: string; slot: string; lineText: string; audioAssetId: string; volume: number };
/** 게임이 받아 가는 목소리 한 줄 */
export type PublicLineVoice = { cardId: string; slot: LineVoiceSlot; url: string; volume: number };

/** 지금 대사와 맞는 목소리만 고른다: 관리자가 정한 것이 먼저, 없으면 기본 목소리. */
export function resolveLineVoices(cards: readonly LineVoiceCard[], rows: readonly LineVoiceRow[], builtIns: readonly BuiltInLineVoice[] = BUILT_IN_LINE_VOICES): PublicLineVoice[] {
  const chosen = new Map(rows.map((row) => [`${row.cardId}:${row.slot}`, row]));
  return cards.flatMap((card) => LINE_VOICE_SLOTS.flatMap((slot): PublicLineVoice[] => {
    const now = lineKey(card[slot]);
    if (!now) return [];
    const row = chosen.get(`${card.id}:${slot}`);
    if (row) return row.audioAssetId && lineKey(row.lineText) === now ? [{ cardId: card.id, slot, url: `/api/storage${row.audioAssetId}`, volume: row.volume }] : [];
    const own = builtIns.find((voice) => voice.cardId === card.id && voice.slot === slot && lineKey(voice.line) === now);
    return own ? [{ cardId: card.id, slot, url: own.url, volume: 100 }] : [];
  }));
}

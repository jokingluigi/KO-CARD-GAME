/** 대사 목소리(더빙) 공통 규칙: 서버·게임·관리자 화면이 같이 쓴다. */
/** 글이 있는 대사 칸 */
export const LINE_TEXT_SLOTS = ["summonLine", "attackLine", "retireLine"] as const;
/** 피격음 칸(카드마다 3개까지). 글 없이 맞을 때 소리만 나고, 맞을 때마다 그중 하나가 나온다 */
export const HIT_SOUND_SLOTS = ["hitSound", "hitSound2", "hitSound3"] as const;
/** 소리를 넣을 수 있는 칸 */
export const LINE_VOICE_SLOTS = [...LINE_TEXT_SLOTS, ...HIT_SOUND_SLOTS] as const;
export type LineVoiceSlot = (typeof LINE_VOICE_SLOTS)[number];
export const isLineVoiceSlot = (value: unknown): value is LineVoiceSlot => LINE_VOICE_SLOTS.some((slot) => slot === value);
export const isTextlessSlot = (slot: string): slot is (typeof HIT_SOUND_SLOTS)[number] => HIT_SOUND_SLOTS.some((hit) => hit === slot);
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

/**
 * 게임에 함께 들어 있는 기본 목소리. 파일은 ko-game/public/vendor/ko-voice 아래에 두고 여기에 한 줄씩 적는다.
 * 상업용으로 써도 되는 방법으로 만든 것만 넣는다(docs/audio/ko-voice/README.md). 지금은 없다.
 */
export type BuiltInLineVoice = { cardId: string; slot: LineVoiceSlot; line: string; url: string };
export const BUILT_IN_LINE_VOICES: readonly BuiltInLineVoice[] = [];

export type LineVoiceCard = { id: string } & Partial<Record<(typeof LINE_TEXT_SLOTS)[number], string | null>>;
/** 관리자가 정한 것. audioAssetId 가 비어 있으면 '이 대사는 소리 끄기' */
export type LineVoiceRow = { cardId: string; slot: string; lineText: string; audioAssetId: string; volume: number };
/** 카드마다 적어 두는 목소리 요청사항. 비어 있으면 줄이 없다. 관리자 화면에서만 쓴다. */
export type VoiceRequestRow = { cardId: string; note: string; updatedAt: string };
export const VOICE_REQUEST_MAX = 500;
/** 게임이 받아 가는 목소리 한 줄 */
export type PublicLineVoice = { cardId: string; slot: LineVoiceSlot; url: string; volume: number };

/** 지금 대사와 맞는 목소리만 고른다: 관리자가 정한 것이 먼저, 없으면 기본 목소리. */
export function resolveLineVoices(cards: readonly LineVoiceCard[], rows: readonly LineVoiceRow[], builtIns: readonly BuiltInLineVoice[] = BUILT_IN_LINE_VOICES): PublicLineVoice[] {
  const chosen = new Map(rows.map((row) => [`${row.cardId}:${row.slot}`, row]));
  return cards.flatMap((card) => LINE_VOICE_SLOTS.flatMap((slot): PublicLineVoice[] => {
    const now = isTextlessSlot(slot) ? "" : lineKey(card[slot]);
    if (!now && !isTextlessSlot(slot)) return [];
    const row = chosen.get(`${card.id}:${slot}`);
    if (row) return row.audioAssetId && lineKey(row.lineText) === now ? [{ cardId: card.id, slot, url: `/api/storage${row.audioAssetId}`, volume: row.volume }] : [];
    const own = builtIns.find((voice) => voice.cardId === card.id && voice.slot === slot && lineKey(voice.line) === now);
    return own ? [{ cardId: card.id, slot, url: own.url, volume: 100 }] : [];
  }));
}

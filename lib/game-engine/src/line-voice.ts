import { BUILT_IN_VOICE_FILES } from "./built-in-voices";
import { finisherReadyLine, linkedFinisherIds } from "./champion-presentation-lines";

/** 대사 목소리(더빙) 공통 규칙: 서버·게임·관리자 화면이 같이 쓴다. */
/** 글이 있는 대사 칸 */
export const LINE_TEXT_SLOTS = ["summonLine", "attackLine", "retireLine"] as const;
/** 피격음 칸(카드마다 3개까지). 글 없이 맞을 때 소리만 나고, 맞을 때마다 그중 하나가 나온다 */
export const HIT_SOUND_SLOTS = ["hitSound", "hitSound2", "hitSound3"] as const;
/** 소리를 넣을 수 있는 칸 */
export const LINE_VOICE_SLOTS = [...LINE_TEXT_SLOTS, ...HIT_SOUND_SLOTS] as const;
export type LineVoiceSlot = (typeof LINE_VOICE_SLOTS)[number];
export const isLineVoiceSlot = (value: unknown): value is LineVoiceSlot => LINE_VOICE_SLOTS.some((slot) => slot === value);
/** 챔피언의 대사 칸. 앞의 둘은 챔피언 표의 시작 대사, 나머지는 대사 묶음(presentationLines)의 이름 그대로다. ABILITY = 고유 능력을 쓸 때, QUEST_COMPLETE = 연결한 피니셔 카드가 없는 챔피언이 준비를 마쳤을 때 */
export const CHAMPION_VOICE_SLOTS = ["introLineOne", "introLineTwo", "ABILITY", "SWAP_IN", "HELLO", "THANKS", "WELL_PLAYED", "SORRY", "OOPS", "THREATEN", "VICTORY", "DEFEAT", "QUEST_COMPLETE"] as const;
/** 피니셔를 달성한 순간의 대사는 피니셔 카드마다 칸이 따로 있다 */
export type FinisherVoiceSlot = `FINISHER:${string}`;
export const finisherVoiceSlot = (cardId: string): FinisherVoiceSlot => `FINISHER:${cardId}`;
/** 정해 둔 상대를 만났을 때만 하는 승리·패배 대사. 상대 챔피언마다 칸이 따로 있다 */
export type MatchupVoiceSlot = `MATCHUP:${string}:${"VICTORY" | "DEFEAT"}`;
export type ChampionVoiceSlot = (typeof CHAMPION_VOICE_SLOTS)[number] | FinisherVoiceSlot | MatchupVoiceSlot;
export const isChampionVoiceSlot = (value: unknown): value is ChampionVoiceSlot => CHAMPION_VOICE_SLOTS.some((slot) => slot === value) || (typeof value === "string" && /^(FINISHER:[\w-]{1,200}|MATCHUP:[\w-]{1,200}:(VICTORY|DEFEAT))$/.test(value));
const matchups = (lines: Record<string, unknown> | null | undefined) => (lines?.MATCHUPS ?? {}) as Record<string, { BEFORE_QUEST?: Record<string, unknown> } | undefined>;
const matchupVoiceSlots = (champion: VoicedChampion): MatchupVoiceSlot[] => Object.keys(matchups(champion.presentationLines)).flatMap((rival) => [`MATCHUP:${rival}:VICTORY` as const, `MATCHUP:${rival}:DEFEAT` as const]);
/** 목소리 주인: 카드 또는 챔피언 */
export type VoiceOwnerKind = "CARD" | "CHAMPION";
export const isVoiceOwnerKind = (value: unknown): value is VoiceOwnerKind => value === "CARD" || value === "CHAMPION";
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
 * 게임에 함께 들어 있는 기본 목소리. 파일은 ko-game/public/vendor/ko-voice, 목록은 built-in-voices.ts 에 있고
 * 둘 다 docs/audio/ko-voice/to_game.py 가 만든다(손으로 고치지 않는다). 상업용으로 써도 되는 방법으로 만든 것만 넣는다.
 */
export type BuiltInLineVoice = { ownerKind: VoiceOwnerKind; ownerId: string; slot: LineVoiceSlot | ChampionVoiceSlot; line: string; url: string };
export const BUILT_IN_LINE_VOICES: readonly BuiltInLineVoice[] = BUILT_IN_VOICE_FILES.flatMap((owner) => { const kind = owner.kind; return kind === "OBSERVER" ? [] : owner.lines.map(([slot, file, line]) => ({ ownerKind: kind, ownerId: owner.id, slot: slot as BuiltInLineVoice["slot"], line, url: `/vendor/ko-voice/${owner.folder}/${file}.mp3` })); });
/** 해설자(관찰자)가 하는 말의 목소리. 관리자 화면에서 말을 바꾸면 글이 맞지 않으므로 소리는 나지 않는다(글과 다른 말을 하지 않게) */
export const OBSERVER_VOICES: ReadonlyMap<string, string> = new Map(BUILT_IN_VOICE_FILES.flatMap((owner) => owner.kind === "OBSERVER" ? owner.lines.map(([, file, line]) => [lineKey(line), `/vendor/ko-voice/${owner.folder}/${file}.mp3`] as const) : []));

export type LineVoiceCard = { id: string } & Partial<Record<(typeof LINE_TEXT_SLOTS)[number], string | null>>;
/** 관리자가 정한 것. audioAssetId 가 비어 있으면 '이 대사는 소리 끄기' */
export type LineVoiceRow = { ownerKind: VoiceOwnerKind; ownerId: string; slot: string; lineText: string; audioAssetId: string; volume: number };
/** 카드·챔피언마다 적어 두는 목소리 요청사항. 비어 있으면 줄이 없다. 관리자 화면에서만 쓴다. */
export type VoiceRequestRow = { ownerKind: VoiceOwnerKind; ownerId: string; note: string; updatedAt: string };
export const VOICE_REQUEST_MAX = 500;
/** 게임이 받아 가는 목소리 한 줄 */
export type PublicLineVoice = { cardId: string; slot: LineVoiceSlot; url: string; volume: number };

/** 지금 대사와 맞는 목소리만 고른다: 관리자가 정한 것이 먼저, 없으면 기본 목소리. */
export function resolveLineVoices(cards: readonly LineVoiceCard[], rows: readonly LineVoiceRow[], builtIns: readonly BuiltInLineVoice[] = BUILT_IN_LINE_VOICES): PublicLineVoice[] {
  const chosen = new Map(rows.flatMap((row) => row.ownerKind === "CARD" ? [[`${row.ownerId}:${row.slot}`, row] as const] : []));
  return cards.flatMap((card) => LINE_VOICE_SLOTS.flatMap((slot): PublicLineVoice[] => {
    const now = isTextlessSlot(slot) ? "" : lineKey(card[slot]);
    if (!now && !isTextlessSlot(slot)) return [];
    const row = chosen.get(`${card.id}:${slot}`);
    if (row) return row.audioAssetId && lineKey(row.lineText) === now ? [{ cardId: card.id, slot, url: `/api/storage${row.audioAssetId}`, volume: row.volume }] : [];
    const own = builtIns.find((voice) => voice.ownerKind === "CARD" && voice.ownerId === card.id && voice.slot === slot && lineKey(voice.line) === now);
    return own ? [{ cardId: card.id, slot, url: own.url, volume: 100 }] : [];
  }));
}

export type VoicedChampion = { id: string; introLineOne?: string | null; introLineTwo?: string | null; presentationLines?: Record<string, unknown> | null; /** 연결한 피니셔(관리자 기록 그대로) */ questCondition?: unknown };
/** 챔피언이 그 칸에서 실제로 하는 말(게임이 쓰는 곳과 같은 자리) */
export function championLineText(champion: VoicedChampion, slot: ChampionVoiceSlot): string {
  if (slot === "introLineOne" || slot === "introLineTwo") return champion[slot]?.trim() ?? "";
  const lines = champion.presentationLines ?? {}, basic = lines.BEFORE_QUEST as Record<string, unknown> | undefined;
  if (slot.startsWith("FINISHER:")) return finisherReadyLine(lines, slot.slice(9));
  if (slot.startsWith("MATCHUP:")) { const [, rival, kind] = slot.split(":"), said = matchups(lines)[rival!]?.BEFORE_QUEST?.[kind!]; return typeof said === "string" ? said.trim() : ""; }
  if (slot === "QUEST_COMPLETE") return linkedFinisherIds(champion.questCondition).length ? "" : finisherReadyLine(lines);
  const text = slot === "ABILITY" || slot === "SWAP_IN" ? lines[slot] : basic?.[slot];
  return typeof text === "string" ? text.trim() : "";
}
/** 게임이 받아 가는 챔피언 목소리. 화면에 뜬 글(text)로 찾는다: 같은 글이면 어디서 말하든 같은 목소리 */
export type PublicChampionVoice = { championId: string; text: string; url: string; volume: number };
export function resolveChampionVoices(champions: readonly VoicedChampion[], rows: readonly LineVoiceRow[], builtIns: readonly BuiltInLineVoice[] = BUILT_IN_LINE_VOICES): PublicChampionVoice[] {
  const chosen = new Map(rows.flatMap((row) => row.ownerKind === "CHAMPION" ? [[`${row.ownerId}:${row.slot}`, row] as const] : []));
  return champions.flatMap((champion) => [...CHAMPION_VOICE_SLOTS, ...linkedFinisherIds(champion.questCondition).map(finisherVoiceSlot), ...matchupVoiceSlots(champion)].flatMap((slot): PublicChampionVoice[] => {
    const text = championLineText(champion, slot), now = lineKey(text);
    if (!now) return [];
    const row = chosen.get(`${champion.id}:${slot}`);
    if (row) return row.audioAssetId && lineKey(row.lineText) === now ? [{ championId: champion.id, text, url: `/api/storage${row.audioAssetId}`, volume: row.volume }] : [];
    const own = builtIns.find((voice) => voice.ownerKind === "CHAMPION" && voice.ownerId === champion.id && voice.slot === slot && lineKey(voice.line) === now);
    return own ? [{ championId: champion.id, text, url: own.url, volume: 100 }] : [];
  }));
}

/** Presentation-only arbitration. Never creates events, mutates combat, or queues reactions. */
export type ChampionCaptionKind =
  "START_ABILITY" | "ABILITY" | "EMOTE" | "REACTION" | "SWAP_IN" | "QUEST_COMPLETE";
export type ChampionCaption = {
  id: string;
  gameId: string;
  playerId: string;
  championId?: string;
  speaker: string;
  text: string;
  kind: ChampionCaptionKind;
  expiresAt: number;
  pausedAt?: number;
};
const priority: Record<ChampionCaptionKind, number> = {
  REACTION: 10,
  EMOTE: 30,
  ABILITY: 40,
  START_ABILITY: 50,
  SWAP_IN: 60,
  QUEST_COMPLETE: 100,
};
/** Korean reading budget: ~7 glyphs/second, plus identification time. Reading can be paused. */
export function championCaptionDuration(text: string, speaker = "") {
  return Math.min(
    30000,
    Math.max(
      3200,
      1100 +
        Array.from(text.trim()).length * 145 +
        Math.min(40, Array.from(speaker).length) * 35,
    ),
  );
}
export function acceptChampionCaptions(
  current: Record<string, ChampionCaption>,
  incoming: ChampionCaption[],
  now: number,
  gameId: string,
) {
  const result: Record<string, ChampionCaption> = Object.fromEntries(
    Object.entries(current).filter(
      ([, line]) =>
        line.gameId === gameId &&
        (line.pausedAt !== undefined || line.expiresAt > now),
    ),
  );
  for (const line of incoming) {
    if (line.gameId !== gameId || !line.text.trim() || line.expiresAt <= now)
      continue;
    const old = result[line.playerId];
    if (
      old &&
      (priority[old.kind] > priority[line.kind] ||
        (old.kind === line.kind && old.text === line.text))
    )
      continue;
    result[line.playerId] = line;
  }
  return result;
}

import type { GameState } from "@/game";
import {
  CHAMPION_EMOTES,
  CHAMPION_EMOTE_LABELS,
  championVoiceLine,
  type ChampionEmote,
} from "@/game/champions/types";
/** Existing authored lines only. There are no authored attack/hurt/heal text fields in this catalog. */
export function captionFromEvent(
  state: GameState,
  event: GameState["events"][number],
  id: string,
  now: number,
  allowQuest: boolean,
): ChampionCaption | null {
  if (state.status === "FINISHED" || !event.playerId) return null;
  const owner = state.players.find((p) => p.id === event.playerId);
  if (!owner?.champion) return null;
  let text: string | null = null,
    kind: ChampionCaptionKind = "REACTION";
  if (event.type === 'CHAMPION_CHANGED') {
    if (state.status !== 'IN_PROGRESS' || event.championId !== owner.champion.id) return null;
    const swapLine = owner.champion.presentationLines?.SWAP_IN;
    text = typeof swapLine === 'string' ? swapLine : null;
    kind = 'SWAP_IN';
  } else if (
    event.type === "CHAMPION_EMOTE" &&
    CHAMPION_EMOTES.includes(event.reason as ChampionEmote)
  ) {
    const emote = event.reason as ChampionEmote;
    text =
      championVoiceLine(
        owner.champion.presentationLines,
        event.tags?.includes("AFTER_QUEST") ?? false,
        emote,
      ) ?? CHAMPION_EMOTE_LABELS[emote];
    kind = "EMOTE";
  } else if (event.type === "CHAMPION_ABILITY_USED") {
    // 능력을 쓰면서 챔피언이 바뀐 경우: 새 챔피언의 입으로 말하지 않는다
    if (event.championId !== owner.champion.id) return null;
    const abilityLine = owner.champion.presentationLines?.ABILITY;
    text = typeof abilityLine === "string" ? abilityLine : null;
    kind = "ABILITY";
  } else if (event.type === "CHAMPION_GAME_START_ABILITY") {
    const ability = owner.champion.gameStartAbility;
    text = ability ? ability.description : null; // 고유 능력 이름은 표시하지 않는다(12-09)
    kind = "START_ABILITY";
  } else if (event.type === "CHAMPION_QUEST_COMPLETED" && allowQuest) {
    text = null; // 달성 대사는 말풍선이 아니라 화면 가운데 '피니셔 준비 완료' 연출이 보여 준다(quest-presentation)
    kind = "QUEST_COMPLETE";
  }
  if (!text?.trim()) return null;
  const speaker = owner.champion.name || "챔피언";
  return {
    id: state.gameId + ":" + id,
    gameId: state.gameId,
    playerId: owner.id,
    championId: owner.champion.id,
    speaker,
    text: text.trim(),
    kind,
    expiresAt: now + championCaptionDuration(text, speaker),
  };
}

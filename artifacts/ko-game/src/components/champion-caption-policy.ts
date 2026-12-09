/** Presentation-only arbitration. Never creates events, mutates combat, or queues reactions. */
export type ChampionCaptionKind =
  "START_ABILITY" | "EMOTE" | "REACTION" | "QUEST_COMPLETE";
export type ChampionCaption = {
  id: string;
  gameId: string;
  playerId: string;
  speaker: string;
  text: string;
  kind: ChampionCaptionKind;
  expiresAt: number;
  pausedAt?: number;
};
const priority: Record<ChampionCaptionKind, number> = {
  REACTION: 10,
  EMOTE: 30,
  START_ABILITY: 50,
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
  if (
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
  } else if (event.type === "CHAMPION_GAME_START_ABILITY") {
    const ability = owner.champion.gameStartAbility;
    text = ability ? ability.description : null; // 고유 능력 이름은 표시하지 않는다(12-09)
    kind = "START_ABILITY";
  } else if (event.type === "CHAMPION_QUEST_COMPLETED" && allowQuest) {
    text = owner.champion.presentationLines?.QUEST_COMPLETE ?? null;
    kind = "QUEST_COMPLETE";
  }
  if (!text?.trim()) return null;
  const speaker = owner.champion.name || "챔피언";
  return {
    id: state.gameId + ":" + id,
    gameId: state.gameId,
    playerId: owner.id,
    speaker,
    text: text.trim(),
    kind,
    expiresAt: now + championCaptionDuration(text, speaker),
  };
}

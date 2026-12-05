/** Presentation-only signal that a champion has just entered the table (match start or mid-match swap). */
export const CHAMPION_ENTRANCE_EVENT = "ko-champion-entrance";
export type ChampionEntranceDetail = { playerId?: string; self?: boolean };
export function announceChampionEntrance(detail: ChampionEntranceDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ChampionEntranceDetail>(CHAMPION_ENTRANCE_EVENT, { detail }));
}
